import { PSU_X_SHIFT_MM, toHorizontalCoords } from '@/lib/caseGeometry';
import {
  AirflowSnapshot, CELL_POROUS_GPU_FINS, CELL_POROUS_RAD, GRID_DX, GRID_NX, GRID_NY,
  MAX_GRID_SLAB, MAX_GRID_TOTAL, getFieldBounds, isFluid, uIndex, vIndex,
} from './airflowField';
import type {
  GpuAirSummary,
  GpuThermalBackend,
  GpuThermalCoefficients,
  GpuThermalResult,
  GpuThermalTickResult,
} from './gpuThermalSolver';

const AIR_CP = 1006; // J/(kg K)
const FACE_AREA = GRID_DX ** 2;
const AIR_THERMAL_DIFFUSIVITY = 1.2e-4; // m²/s, molecular diffusion plus unresolved mixing
const MAX_THERMAL_SUBSTEPS = 2048;
const CASE_WALL_IN_U = 5.0; // W/(m² K), inner air-to-chassis film (series w/ outer film => ~2.5 equivalent)
const PSU_EFFICIENCY = 0.90;
const BOARD_W = 9;
const SSD_W = 3;
const DIMM_W = 2.5;
export const AUXILIARY_DC_W = BOARD_W + SSD_W + 2 * DIMM_W;
const HOTSPOT_TO_GPU = 1 / 0.36; // W/K
const EDGE_TO_GPU = 1 / 0.055;
const VRAM_TO_GPU = 1 / 0.30;

// CPU Package measurements at the idle and light-work preset powers, referenced
// to the nominal 25 °C simulation. The correction fades out at sustained load.
export const IDLE_CPU_W = 22;
export const LIGHT_CPU_W = 48;
const REFERENCE_AMBIENT_C = 25;
const IDLE_CPU_PACKAGE_C = 54;
const LIGHT_CPU_PACKAGE_C = 60;
// Steady-state uncorrected CPU baseline at 25 °C ambient (idle ~37.0 °C, light ~49.5 °C)
// so idle holds ~54 °C and light holds ~60 °C without drifting +2–3 °C high.
const IDLE_PACKAGE_CORRECTION_C = IDLE_CPU_PACKAGE_C - 37.0;
const LIGHT_PACKAGE_CORRECTION_C = LIGHT_CPU_PACKAGE_C - 49.5;
const UNCORRECTED_CPU_W = 90;

function cpuPackageCorrectionC(cpuW: number) {
  if (cpuW <= IDLE_CPU_W) return IDLE_PACKAGE_CORRECTION_C * Math.max(0, cpuW) / IDLE_CPU_W;
  if (cpuW <= LIGHT_CPU_W) {
    const fraction = (cpuW - IDLE_CPU_W) / (LIGHT_CPU_W - IDLE_CPU_W);
    return IDLE_PACKAGE_CORRECTION_C + fraction * (LIGHT_PACKAGE_CORRECTION_C - IDLE_PACKAGE_CORRECTION_C);
  }
  return LIGHT_PACKAGE_CORRECTION_C * Math.max(0, UNCORRECTED_CPU_W - cpuW) / (UNCORRECTED_CPU_W - LIGHT_CPU_W);
}

// J/K. Effective thermal masses of package, AIO coolant, GPU, peripherals, PSU, and chassis shell.
const CAPACITIES = [8, 240, 6, 12, 15, 105, 15, 13, 13, 75, 360] as const;
const INV_CAPACITIES = CAPACITIES.map((c) => 1 / c);
export const THERMAL_NODE_COUNT = CAPACITIES.length;
const CPU = 0, LOOP = 1, HOTSPOT = 2, EDGE = 3, VRAM = 4, GPU = 5, SSD = 6, DIMM1 = 7, DIMM3 = 8, PSU = 9, CHASSIS = 10;
const SLOW_SOAK_NODES = [LOOP, GPU, SSD, DIMM1, DIMM3, PSU, CHASSIS] as const;
const SLOW_SOAK_CAPACITY_JK = SLOW_SOAK_NODES.reduce((sum, idx) => sum + CAPACITIES[idx], 0);

export interface HeatBalance {
  inputW: number;
  exhaustW: number;
  surfaceLossW: number;
  storedW: number;
  residualW: number;
}

export const EMPTY_HEAT_BALANCE: HeatBalance = { inputW: 0, exhaustW: 0, surfaceLossW: 0, storedW: 0, residualW: 0 };

type BoundaryFaces = [Uint8Array, Uint8Array, Uint8Array];
type ThermalAdvanceArgs = [
  dt: number, field: AirflowSnapshot, cells: Uint32Array, boundaries: BoundaryFaces,
  rho: number, cpuW: number, gpuW: number, pumpRpm: number, psuRpm: number, dustBuildup?: number,
];

/**
 * Finite-volume enthalpy transport and a lumped solid/coolant network. Every internal
 * exchange updates both sides with the same heat. The room supplies air at ambient.
 */
export class ThermalModel {
  readonly nodes = new Float64Array(CAPACITIES.length);
  private readonly areas = new Int8Array(MAX_GRID_TOTAL);
  private readonly areaCounts = new Uint32Array(CAPACITIES.length);
  private readonly fluidC = new Uint32Array(MAX_GRID_TOTAL);
  private readonly fluidS = new Uint32Array(MAX_GRID_TOTAL);
  private readonly fluidX = new Uint32Array(MAX_GRID_TOTAL);
  private readonly fluidY = new Uint32Array(MAX_GRID_TOTAL);
  private readonly fluidNode = new Int8Array(MAX_GRID_TOTAL);
  private readonly diffMask = new Uint8Array(MAX_GRID_TOTAL);
  private readonly ambMask = new Uint8Array(MAX_GRID_TOTAL);
  private nx = GRID_NX;
  private ny = GRID_NY;
  private slab = GRID_NX * GRID_NY;
  private gridTotal = MAX_GRID_TOTAL;
  private fluidCount = 0;
  private pureCount = 0;
  private coupledCount = 0;
  private readonly coupledNode = new Uint8Array(MAX_GRID_TOTAL);

  // SoA transport coefficients ordered by grouped fluid index (0..fluidCount-1)
  private readonly tIn0 = new Float32Array(MAX_GRID_TOTAL);
  private readonly tIn1 = new Float32Array(MAX_GRID_TOTAL);
  private readonly tIn2 = new Float32Array(MAX_GRID_TOTAL);
  private readonly tIn3 = new Float32Array(MAX_GRID_TOTAL);
  private readonly tIn4 = new Float32Array(MAX_GRID_TOTAL);
  private readonly tIn5 = new Float32Array(MAX_GRID_TOTAL);
  private readonly tDecay = new Float32Array(MAX_GRID_TOTAL);
  private readonly tExch = new Float32Array(MAX_GRID_TOTAL);

  // Packed 32-byte-per-cell substep buffer: [u32 s, f32 sDecay, f32 sIn0..sIn5]
  private readonly stepBuf = new ArrayBuffer(MAX_GRID_TOTAL * 32);
  private readonly stepU32 = new Uint32Array(this.stepBuf);
  private readonly stepF32 = new Float32Array(this.stepBuf);
  private readonly sExchH = new Float32Array(MAX_GRID_TOTAL);
  private readonly sExchCap = new Float64Array(MAX_GRID_TOTAL);
  private readonly airCondCapSum = new Float64Array(CAPACITIES.length);
  private readonly cellRegionFlags = new Uint8Array(MAX_GRID_TOTAL);
  private readonly cellFlags = new Uint8Array(MAX_GRID_TOTAL);
  private readonly warmWeightBucket = new Float64Array(6);

  // Packed 16-byte-per-boundary buffer: [u32 s, f32 wall, f32 ext, f32 sWallH]
  private readonly boundBuf = new ArrayBuffer(MAX_GRID_TOTAL * 16);
  private readonly boundU32 = new Uint32Array(this.boundBuf);
  private readonly boundF32 = new Float32Array(this.boundBuf);
  private boundaryCount = 0;

  private readonly energyRate = new Float64Array(CAPACITIES.length);
  private readonly power = new Float64Array(CAPACITIES.length);
  private readonly airConductance = new Float64Array(CAPACITIES.length);
  private readonly beforeNodes = new Float64Array(CAPACITIES.length);
  private readonly nodeOffset = new Float64Array(CAPACITIES.length);
  private readonly nodeDecayRates = new Float64Array(CAPACITIES.length);
  private readonly warmRise = new Float64Array(CAPACITIES.length);
  private readonly warmWeight = new Float64Array(CAPACITIES.length);
  private air = new Float32Array(MAX_GRID_TOTAL + 2 * MAX_GRID_SLAB);
  private nextAir = new Float32Array(MAX_GRID_TOTAL + 2 * MAX_GRID_SLAB);
  private topologyDirty = true;
  private transportDirty = true;
  private cachedMaxAirRate = 0;
  private cachedWallConductance = 0;
  private cachedDust = -1;
  private cachedDensity = 0;
  private lastSubstepH = -1;
  private lastAirCapacity = -1;
  private slowClimbCPerMin = 0;
  private gpuCoefficients?: GpuThermalCoefficients;
  private airGpuResident = false;
  private lastAirSum = 0;
  private lastGpuSummary?: GpuAirSummary;
  private lastGpuH = 0;
  private emaCpuTickMs = 0;
  private lastFilledAmbientC = NaN;
  private lastFilledTemp?: Float32Array;

  get isAirGpuResident() { return this.airGpuResident; }
  get lastThermalSummary() { return this.lastGpuSummary; }
  get lastSubstepStepH() { return this.lastGpuH; }

  markTransportDirty() {
    this.transportDirty = true;
  }

  reset(ambientC: number, cpuW: number) {
    this.nodes.fill(ambientC);
    this.air.fill(0);
    this.nextAir.fill(0);
    this.slowClimbCPerMin = 0;
    // Low-power simulations start with an already-running desktop.
    if (cpuW === IDLE_CPU_W || cpuW === LIGHT_CPU_W) {
      const idle = cpuW === IDLE_CPU_W;
      this.nodes[CPU] = ambientC + (idle ? IDLE_CPU_PACKAGE_C : LIGHT_CPU_PACKAGE_C) - REFERENCE_AMBIENT_C;
      this.nodes[LOOP] = ambientC + (idle ? 3.2 : 5.8);
      this.nodes[PSU] = ambientC + (idle ? 0.8 : 1.6);
      this.nodes[CHASSIS] = ambientC + (idle ? 0.5 : 1.0);
    }
    this.transportDirty = true;
    this.lastSubstepH = -1;
    this.airGpuResident = false;
    this.lastAirSum = 0;
    this.lastGpuSummary = undefined;
    this.lastFilledAmbientC = NaN;
    this.lastFilledTemp = undefined;
  }

  rebuild(field: AirflowSnapshot, cells: Uint32Array, gpuPlenumCells?: Uint32Array, hosePocketCells?: Uint32Array) {
    const b = getFieldBounds(field);
    const nx = b.nx;
    const ny = b.ny;
    const slab = nx * ny;
    this.nx = nx;
    this.ny = ny;
    this.slab = slab;
    this.gridTotal = slab * b.nz;
    this.topologyDirty = true;
    this.transportDirty = true;
    this.lastSubstepH = -1;
    this.airGpuResident = false;
    this.lastAirSum = 0;
    this.lastGpuSummary = undefined;
    this.lastFilledAmbientC = NaN;
    this.lastFilledTemp = undefined;
    this.air.fill(0);
    this.nextAir.fill(0);
    this.areas.fill(-1);
    this.areaCounts.fill(0);
    this.cellRegionFlags.fill(0);
    if (gpuPlenumCells) {
      for (let i = 0; i < gpuPlenumCells.length; i++) this.cellRegionFlags[gpuPlenumCells[i]] |= 2;
    }
    if (hosePocketCells) {
      for (let i = 0; i < hosePocketCells.length; i++) this.cellRegionFlags[hosePocketCells[i]] |= 4;
    }

    const isVertical = b.layout === 'verticalAerodeck';
    const cellCount = cells.length;
    let pureCount = 0;
    for (let index = 0; index < cellCount; index++) {
      const c = cells[index];
      const wx = b.xMinMm + (c % nx + 0.5) * 10;
      const wy = b.yMinMm + (Math.floor(c / nx) % ny + 0.5) * 10;
      const wz = b.zMinMm + (Math.floor(c / slab) + 0.5) * 10;
      const [x, y, z] = isVertical ? toHorizontalCoords([wx, wy, wz]) : [wx, wy, wz];
      const type = field.cellType[c];
      let node = -1;
      if (type === CELL_POROUS_RAD) node = LOOP;
      else if (type === CELL_POROUS_GPU_FINS) node = GPU;
      else if (x >= 120 && x < 195 && y >= 106 && y <= 137 && z >= 12 && z < 36) node = SSD;
      else if (x >= 166 && x < 189 && y >= 145 && y <= 244 && z >= 34 && z <= 55) node = DIMM1;
      else if (x >= 189 && x <= 214 && y >= 145 && y <= 244 && z >= 34 && z <= 55) node = DIMM3;
      else if (x >= 333 + PSU_X_SHIFT_MM && x <= 415 + PSU_X_SHIFT_MM && y >= 155 && y <= 276 && z <= 140) node = PSU;
      if (node >= 0) this.areaCounts[node]++;
      else pureCount++;
      this.areas[c] = node;
    }

    this.fluidCount = cellCount;
    this.pureCount = pureCount;
    this.coupledCount = cellCount - pureCount;

    let pureIdx = 0;
    let coupledIdx = pureCount;
    for (let index = 0; index < cellCount; index++) {
      const c = cells[index];
      const node = this.areas[c];
      const dst = node < 0 ? pureIdx++ : coupledIdx++;
      const i = c % nx;
      const j = Math.floor(c / nx) % ny;
      const k = Math.floor(c / slab);
      this.fluidC[dst] = c;
      this.fluidS[dst] = c + slab;
      this.fluidX[dst] = uIndex(i, j, k, nx, ny);
      this.fluidY[dst] = vIndex(i, j, k, nx, ny);
      this.fluidNode[dst] = node;
      if (node >= 0) this.coupledNode[dst - pureCount] = node;
      let reg = this.cellRegionFlags[c];
      if (node === LOOP) reg |= 1 << 3;
      else if (node === GPU) reg |= 2 << 3;
      else if (node === SSD) reg |= 3 << 3;
      else if (node === DIMM1 || node === DIMM3) reg |= 4 << 3;
      else if (node === PSU) reg |= 5 << 3;
      this.cellFlags[dst] = reg;
      let mask = 0;
      if (i > 0 && this.isTransportCell(field, c - 1)) mask |= 1;
      if (i < nx - 1 && this.isTransportCell(field, c + 1)) mask |= 2;
      if (j > 0 && this.isTransportCell(field, c - nx)) mask |= 4;
      if (j < ny - 1 && this.isTransportCell(field, c + nx)) mask |= 8;
      if (this.isTransportCell(field, c - slab)) mask |= 16;
      if (this.isTransportCell(field, c + slab)) mask |= 32;
      this.diffMask[dst] = mask;
    }
  }

  private rebuildBoundaries([ambX, ambY, ambZ]: BoundaryFaces) {
    const count = this.fluidCount;
    const nx = this.nx;
    const slab = this.slab;
    for (let idx = 0; idx < count; idx++) {
      const left = this.fluidX[idx];
      const bottom = this.fluidY[idx];
      const back = this.fluidC[idx];
      let mask = 0;
      if (ambX[left]) mask |= 1;
      if (ambX[left + 1]) mask |= 2;
      if (ambY[bottom]) mask |= 4;
      if (ambY[bottom + nx]) mask |= 8;
      if (ambZ[back]) mask |= 16;
      if (ambZ[back + slab]) mask |= 32;
      this.ambMask[idx] = mask;
    }
    this.topologyDirty = false;
  }

  temperatures() {
    const t = this.nodes;
    return { cpu: t[CPU], edge: t[EDGE], hotspot: t[HOTSPOT], vram: t[VRAM], ssd: t[SSD], dimm1: t[DIMM1], dimm3: t[DIMM3] };
  }

  get coolantC() { return this.nodes[LOOP]; }
  get hotspotC() { return this.nodes[HOTSPOT]; }
  get gpuHeatsinkC() { return this.nodes[GPU]; }
  get psuC() { return this.nodes[PSU]; }
  get chassisC() { return this.nodes[CHASSIS]; }
  get lastSlowClimbCPerMin() { return this.slowClimbCPerMin; }

  /** Captures a copy of node temperatures before a soak macro step. */
  snapshotNodes() {
    return Float64Array.from(this.nodes);
  }

  /** Extrapolates slow thermal soak masses across a macro interval with exact exponential damping per node. */
  extrapolateSlowSoak(before: Float64Array, preDt: number, jumpSeconds: number, field: AirflowSnapshot, cells: Uint32Array) {
    const amb = field.ambientC;
    const preLoop = this.nodes[LOOP];
    const preGpu = this.nodes[GPU];
    const preChassis = this.nodes[CHASSIS];
    const invDt = 1 / Math.max(1e-6, preDt);
    for (const n of SLOW_SOAK_NODES) {
      const rate = (this.nodes[n] - before[n]) * invDt;
      const decay = this.nodeDecayRates[n];
      const scale = decay > 1e-6 ? Math.min(jumpSeconds, (1 - Math.exp(-decay * jumpSeconds)) / decay) : jumpSeconds;
      const delta = Math.max(-5, Math.min(5, rate * scale));
      this.nodes[n] = Math.max(amb, Math.min(125, this.nodes[n] + delta));
    }
    const loopShift = this.nodes[LOOP] - preLoop;
    const gpuShift = this.nodes[GPU] - preGpu;
    const chassisShift = this.nodes[CHASSIS] - preChassis;
    this.nodes[CPU] = Math.max(amb, Math.min(130, this.nodes[CPU] + loopShift));
    this.nodes[HOTSPOT] = Math.max(amb, Math.min(130, this.nodes[HOTSPOT] + gpuShift));
    this.nodes[EDGE] = Math.max(amb, Math.min(130, this.nodes[EDGE] + gpuShift));
    this.nodes[VRAM] = Math.max(amb, Math.min(130, this.nodes[VRAM] + gpuShift));

    const airShift = 0.5 * (loopShift + chassisShift);
    if (Math.abs(airShift) > 1e-4) {
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        field.temp[c] = Math.max(amb, Math.min(115, field.temp[c] + airShift));
      }
    }
    this.airGpuResident = false;
    this.lastGpuSummary = undefined;
  }

  async syncAirFromGpu(gpu: GpuThermalBackend, field: AirflowSnapshot): Promise<void> {
    if (!this.airGpuResident || !gpu.syncAir) return;
    const ok = await gpu.syncAir(this.air, this.gridTotal + 2 * this.slab);
    if (ok) {
      const amb = field.ambientC;
      field.temp.fill(amb);
      const fluidCount = this.fluidCount;
      for (let idx = 0; idx < fluidCount; idx++) {
        field.temp[this.fluidC[idx]] = amb + this.air[this.fluidS[idx]];
      }
    }
    this.airGpuResident = false;
    this.lastGpuSummary = undefined;
  }

  airWarmingFromSummary(summary: GpuAirSummary, h: number) {
    const safeH = Math.max(1e-12, h);
    const read = (bucket: number) => {
      const w = this.warmWeightBucket[bucket];
      return w > 0 ? summary.warmRise[bucket - 1] / (safeH * w) : 0;
    };
    return {
      loop: read(1),
      gpu: read(2),
      ssd: read(3),
      dimm: read(4),
      psu: read(5),
    };
  }

  /** Conductance-weighted air temperature rise above ambient seen by each air-coupled node. */
  airWarmingAddedC(field: AirflowSnapshot, _cells: Uint32Array) {
    const weightedRise = this.warmRise;
    const weightSum = this.warmWeight;
    weightedRise.fill(0);
    weightSum.fill(0);
    const amb = field.ambientC;
    const pureCount = this.pureCount;
    const coupledCount = this.coupledCount;
    const useUnit = this.transportDirty;
    const temp = field.temp;
    for (let k = 0; k < coupledCount; k++) {
      const idx = pureCount + k;
      const c = this.fluidC[idx];
      const node = this.coupledNode[k];
      const weight = useUnit ? 1 : this.tExch[idx] || 1;
      weightedRise[node] += weight * (temp[c] - amb);
      weightSum[node] += weight;
    }
    const read = (node: number) => (weightSum[node] > 0 ? weightedRise[node] / weightSum[node] : 0);
    const dimmWeight = weightSum[DIMM1] + weightSum[DIMM3];
    return {
      loop: read(LOOP),
      gpu: read(GPU),
      ssd: read(SSD),
      dimm: dimmWeight > 0 ? (weightedRise[DIMM1] + weightedRise[DIMM3]) / dimmWeight : 0,
      psu: read(PSU),
    };
  }

  advance(...args: ThermalAdvanceArgs): HeatBalance {
    return this.advanceSteps(args).next().value as HeatBalance;
  }

  async advanceAsync(gpu: GpuThermalBackend, ...args: ThermalAdvanceArgs): Promise<HeatBalance> {
    const steps = this.advanceSteps(args, gpu);
    const step = steps.next();
    return step.done ? step.value : steps.next(await step.value).value as HeatBalance;
  }

  async advanceMultiAsync(
    gpu: GpuThermalBackend,
    tickCount: number,
    options: { readbackAir: boolean },
    ...args: ThermalAdvanceArgs
  ): Promise<{ heatBalance: HeatBalance; airSummary?: GpuAirSummary; h: number }[]> {
    const advanceMulti = gpu.advanceMulti;
    if (!advanceMulti || !gpu.available || tickCount <= 1) {
      const hb = await this.advanceAsync(gpu, ...args);
      return [{ heatBalance: hb, airSummary: this.lastGpuSummary, h: this.lastGpuH }];
    }
    // Prepare transport & substep coefficients once via advanceSteps without running GPU yet.
    const [dt, field, _cells, boundaries, rho, cpuW, gpuW, pumpRpm, psuRpm, dustBuildup = 0] = args;
    const savedGpu = gpu;
    // Run a lightweight prepare by calling advanceSteps with a one-shot probe that captures the request.
    let capturedReq: Parameters<GpuThermalBackend['advance']>[0] | undefined;
    const probeGpu: GpuThermalBackend = {
      available: true,
      async advance(req) {
        capturedReq = req;
        return undefined;
      },
      dispose() {},
    };
    const steps = this.advanceSteps(args, probeGpu);
    const first = steps.next();
    if (first.done || !capturedReq) {
      const hb = first.done ? first.value : (await this.advanceAsync(savedGpu, ...args));
      return [{ heatBalance: hb, airSummary: this.lastGpuSummary, h: this.lastGpuH }];
    }
    const req = capturedReq;
    const ticks = await advanceMulti.call(savedGpu, {
      ...req,
      tickCount,
      uploadAir: !this.airGpuResident,
      readbackAir: options.readbackAir,
      cpuEstimateMs: this.emaCpuTickMs * tickCount,
    });
    if (!ticks || ticks.length !== tickCount) {
      this.airGpuResident = false;
      const hb = steps.next(undefined).value as HeatBalance;
      return [{ heatBalance: hb, airSummary: undefined, h: req.h }];
    }

    const amb = field.ambientC;
    const airCapacity = rho * AIR_CP * GRID_DX ** 3;
    let inputW = BOARD_W;
    for (let n = 0; n < this.power.length; n++) inputW += this.power[n];
    this.airGpuResident = !options.readbackAir;
    this.lastGpuH = req.h;
    const results: { heatBalance: HeatBalance; airSummary?: GpuAirSummary; h: number }[] = [];
    let prevAirSum = req.uploadAir !== false ? this.lastAirSum : this.lastAirSum;
    const prevNodes = Float64Array.from(this.beforeNodes);

    for (let t = 0; t < ticks.length; t++) {
      const tr = ticks[t];
      const nextNodes = tr.nodes!;
      let storedJ = ((tr.airSummary?.airSum ?? prevAirSum) - prevAirSum) * airCapacity;
      let slowDeltaJ = 0;
      for (let n = 0; n < CAPACITIES.length; n++) {
        const cur = amb + nextNodes[n];
        storedJ += CAPACITIES[n] * (cur - prevNodes[n]);
        prevNodes[n] = cur;
      }
      for (let i = 0; i < SLOW_SOAK_NODES.length; i++) {
        const n = SLOW_SOAK_NODES[i];
        slowDeltaJ += CAPACITIES[n] * ((amb + nextNodes[n]) - (t === 0 ? this.beforeNodes[n] : amb + ticks[t - 1].nodes![n]));
      }
      this.slowClimbCPerMin = (slowDeltaJ / (SLOW_SOAK_CAPACITY_JK * dt)) * 60;
      prevAirSum = tr.airSummary?.airSum ?? prevAirSum;
      this.lastAirSum = prevAirSum;
      this.lastGpuSummary = tr.airSummary;
      const storedW = storedJ / dt;
      results.push({
        heatBalance: {
          inputW,
          exhaustW: tr.exhaustW,
          surfaceLossW: tr.surfaceLossW,
          storedW,
          residualW: inputW - tr.exhaustW - tr.surfaceLossW - storedW,
        },
        airSummary: tr.airSummary,
        h: req.h,
      });
    }
    if (options.readbackAir) {
      const temp = field.temp;
      temp.fill(amb);
      for (let idx = 0; idx < this.fluidCount; idx++) {
        temp[this.fluidC[idx]] = amb + this.air[this.fluidS[idx]];
      }
    }
    return results;
  }

  private *advanceSteps(
    [dt, field, _cells, boundaries, rho, cpuW, gpuW, pumpRpm, psuRpm, dustBuildup = 0]: ThermalAdvanceArgs,
    gpu?: GpuThermalBackend,
  ): Generator<Promise<GpuThermalResult | undefined>, HeatBalance, GpuThermalResult | undefined> {
    if (this.topologyDirty) this.rebuildBoundaries(boundaries);

    const fluidCount = this.fluidCount;
    const pureCount = this.pureCount;
    const coupledCount = this.coupledCount;
    const airCapacity = rho * AIR_CP * GRID_DX ** 3;
    const diffusion = AIR_THERMAL_DIFFUSIVITY / GRID_DX ** 2;
    const nodes = this.nodes;
    const amb = field.ambientC;
    const rates = this.energyRate;
    const power = this.power;
    const dust = Math.max(0, Math.min(1, dustBuildup));
    const finFouling = 1 - 0.18 * dust;
    const boardFouling = 1 - 0.12 * dust;

    // GPU board power shares, estimated SSD/RAM/board draw and PSU conversion losses.
    power[CPU] = cpuW;
    power[HOTSPOT] = 0.25 * gpuW;
    power[EDGE] = 0.58 * gpuW;
    power[VRAM] = 0.13 * gpuW;
    power[GPU] = 0.04 * gpuW;
    power[SSD] = SSD_W;
    power[DIMM1] = DIMM_W;
    power[DIMM3] = DIMM_W;
    power[PSU] = (cpuW + gpuW + AUXILIARY_DC_W) * (1 / PSU_EFFICIENCY - 1);
    const boardRate = BOARD_W / (fluidCount * airCapacity);
    let inputW = BOARD_W;
    for (let n = 0; n < power.length; n++) inputW += power[n];
    // Mechanical pump stall leaves only thermosiphon natural convection (~0.08 nominal flow).
    const pumpRatio = pumpRpm <= 10 ? 0.08 : Math.max(0.3, pumpRpm / 2744);
    const packageResistance = cpuPackageCorrectionC(cpuW) / Math.max(cpuW, 1);
    const cpuConductance = 1 / (0.285 + 0.105 / pumpRatio ** 0.65 + packageResistance);
    const psuToRoom = (1.3 + 5.5 * (psuRpm / 3000) ** 0.7) * boardFouling;
    const airConductance = this.airConductance;
    const rebuildTransport = this.transportDirty || this.cachedDust !== dust || this.cachedDensity !== rho;

    const fluidC = this.fluidC;
    const fluidS = this.fluidS;
    const tIn0 = this.tIn0, tIn1 = this.tIn1, tIn2 = this.tIn2;
    const tIn3 = this.tIn3, tIn4 = this.tIn4, tIn5 = this.tIn5;
    const tDecay = this.tDecay, tExch = this.tExch;
    const temp = field.temp;

    let maxRate = 0;
    let initialAirC = 0;
    let wallConductanceSum = 0;
    if (rebuildTransport) {
      airConductance.fill(0);
      let boundCount = 0;
      const u = field.u, v = field.v, w = field.w;
      const invDx = 1 / GRID_DX;
      const wallFaceUnit = CASE_WALL_IN_U * FACE_AREA / airCapacity;

      for (let idx = 0; idx < fluidCount; idx++) {
        const c = fluidC[idx];
        const left = this.fluidX[idx];
        const bottom = this.fluidY[idx];
        const ux = u[left], px = -u[left + 1];
        const uy = v[bottom], py = -v[bottom + this.nx];
        const uz = w[c], pz = -w[c + this.slab];
        const aMask = this.ambMask[idx];
        const dMask = this.diffMask[idx];

        const b0 = aMask & 1, b1 = aMask & 2, b2 = aMask & 4, b3 = aMask & 8, b4 = aMask & 16, b5 = aMask & 32;
        const d0 = !b0 && (dMask & 1) ? diffusion : 0;
        const d1 = !b1 && (dMask & 2) ? diffusion : 0;
        const d2 = !b2 && (dMask & 4) ? diffusion : 0;
        const d3 = !b3 && (dMask & 8) ? diffusion : 0;
        const d4 = !b4 && (dMask & 16) ? diffusion : 0;
        const d5 = !b5 && (dMask & 32) ? diffusion : 0;

        tIn0[idx] = (b0 || ux <= 0 ? 0 : ux * invDx) + d0;
        tIn1[idx] = (b1 || px <= 0 ? 0 : px * invDx) + d1;
        tIn2[idx] = (b2 || uy <= 0 ? 0 : uy * invDx) + d2;
        tIn3[idx] = (b3 || py <= 0 ? 0 : py * invDx) + d3;
        tIn4[idx] = (b4 || uz <= 0 ? 0 : uz * invDx) + d4;
        tIn5[idx] = (b5 || pz <= 0 ? 0 : pz * invDx) + d5;

        const l = ux < 0 ? -ux : 0, r = px < 0 ? -px : 0, b = uy < 0 ? -uy : 0;
        const t = py < 0 ? -py : 0, a = uz < 0 ? -uz : 0, f = pz < 0 ? -pz : 0;
        const ext = ((b0 ? l : 0) + (b1 ? r : 0) + (b2 ? b : 0) + (b3 ? t : 0) + (b4 ? a : 0) + (b5 ? f : 0)) * invDx;
        let wallFaces = 0;
        if (b0) wallFaces++;
        if (b1) wallFaces++;
        if (b2) wallFaces++;
        if (b3) wallFaces++;
        if (b4) wallFaces++;
        if (b5) wallFaces++;
        const wVal = wallFaces * wallFaceUnit;
        if (wVal > 0) {
          const bo = boundCount * 4;
          this.boundU32[bo] = fluidS[idx];
          this.boundF32[bo + 1] = wVal;
          this.boundF32[bo + 2] = ext;
          boundCount++;
          wallConductanceSum += wVal * airCapacity;
        }

        const sx = ux - px;
        const sy = uy - py;
        const sz = uz - pz;
        const lowSpeed = sx * sx + sy * sy + sz * sz < 0.09 ? 1 : 0;
        this.cellFlags[idx] = (this.cellFlags[idx] & ~1) | lowSpeed;

        const node = this.fluidNode[idx];
        let exVal = 0;
        if (node >= 0) {
          const speed = node === LOOP ? Math.abs(uz - pz) * 0.5 : Math.hypot(ux - px, uy - py, uz - pz) * 0.5;
          // Total UA if every voxel in a component saw this air speed. Natural convection
          // remains at zero forced flow. Air temperature is resolved across the exchanger.
          const ua = node === LOOP ? (2.2 + 21 * speed ** 0.64) * finFouling
            : node === GPU ? (1.4 + 10.5 * speed ** 0.63) * finFouling
            : node === PSU ? 0.42 * boardFouling
            : node === SSD ? (0.15 + 0.16 * Math.sqrt(speed)) * boardFouling
            : (0.18 + 0.18 * Math.sqrt(speed)) * boardFouling;
          const conductance = ua / this.areaCounts[node];
          exVal = conductance / airCapacity;
          airConductance[node] += conductance;
        }
        tExch[idx] = exVal;
        const dec = (l + r + b + t + a + f) * invDx + d0 + d1 + d2 + d3 + d4 + d5 + exVal + wVal;
        tDecay[idx] = dec;
        if (dec > maxRate) maxRate = dec;
        const offset = temp[c] - amb;
        this.air[fluidS[idx]] = offset;
        initialAirC += offset;
      }
      this.boundaryCount = boundCount;
      this.cachedMaxAirRate = maxRate;
      this.cachedWallConductance = wallConductanceSum;
      this.cachedDust = dust;
      this.cachedDensity = rho;
      this.transportDirty = false;
      this.lastSubstepH = -1;
    } else {
      maxRate = this.cachedMaxAirRate;
      wallConductanceSum = this.cachedWallConductance;
      if (!this.airGpuResident) {
        const airArr = this.air;
        for (let idx = 0; idx < fluidCount; idx++) {
          const offset = temp[fluidC[idx]] - amb;
          airArr[fluidS[idx]] = offset;
          initialAirC += offset;
        }
      } else {
        initialAirC = this.lastAirSum;
      }
    }

    const chassisToRoom = wallConductanceSum * boardFouling;
    // Effective slow-soak relaxation rates toward ambient (fast die nodes ride on LOOP/GPU).
    this.nodeDecayRates[LOOP] = airConductance[LOOP] / CAPACITIES[LOOP];
    this.nodeDecayRates[GPU] = airConductance[GPU] / CAPACITIES[GPU];
    this.nodeDecayRates[SSD] = airConductance[SSD] / CAPACITIES[SSD];
    this.nodeDecayRates[DIMM1] = airConductance[DIMM1] / CAPACITIES[DIMM1];
    this.nodeDecayRates[DIMM3] = airConductance[DIMM3] / CAPACITIES[DIMM3];
    this.nodeDecayRates[PSU] = (psuToRoom + airConductance[PSU]) / CAPACITIES[PSU];
    this.nodeDecayRates[CHASSIS] = (wallConductanceSum + chassisToRoom) / CAPACITIES[CHASSIS];
    maxRate = Math.max(
      maxRate,
      cpuConductance / CAPACITIES[CPU],
      (cpuConductance + airConductance[LOOP]) / CAPACITIES[LOOP],
      HOTSPOT_TO_GPU / CAPACITIES[HOTSPOT],
      EDGE_TO_GPU / CAPACITIES[EDGE],
      VRAM_TO_GPU / CAPACITIES[VRAM],
      (HOTSPOT_TO_GPU + EDGE_TO_GPU + VRAM_TO_GPU + airConductance[GPU]) / CAPACITIES[GPU],
      airConductance[SSD] / CAPACITIES[SSD],
      airConductance[DIMM1] / CAPACITIES[DIMM1],
      airConductance[DIMM3] / CAPACITIES[DIMM3],
      (psuToRoom + airConductance[PSU]) / CAPACITIES[PSU],
      (wallConductanceSum + chassisToRoom) / CAPACITIES[CHASSIS],
    );
    const before = this.beforeNodes;
    before.set(nodes);
    // Positivity/CFL limit includes outgoing advection, diffusion and all thermal links.
    const count = Math.max(1, Math.ceil(dt * maxRate / 0.85));
    if (!Number.isFinite(count) || count > MAX_THERMAL_SUBSTEPS || !Number.isFinite(inputW)) {
      throw new Error('The thermal simulation became unstable.');
    }

    const h = dt / count;
    const stepU32 = this.stepU32, stepF32 = this.stepF32;
    const sExchH = this.sExchH, sExchCap = this.sExchCap;
    const airCondCapSum = this.airCondCapSum;
    const boundaryCount = this.boundaryCount;
    const boundU32 = this.boundU32, boundF32 = this.boundF32;

    if (h !== this.lastSubstepH || airCapacity !== this.lastAirCapacity) {
      this.gpuCoefficients = undefined;
      for (let idx = 0, o = 0; idx < fluidCount; idx++, o += 8) {
        stepU32[o] = fluidS[idx];
        stepF32[o + 1] = h * tDecay[idx];
        stepF32[o + 2] = h * tIn0[idx];
        stepF32[o + 3] = h * tIn1[idx];
        stepF32[o + 4] = h * tIn2[idx];
        stepF32[o + 5] = h * tIn3[idx];
        stepF32[o + 6] = h * tIn4[idx];
        stepF32[o + 7] = h * tIn5[idx];
      }
      airCondCapSum.fill(0);
      this.warmWeightBucket.fill(0);
      for (let k = 0; k < coupledCount; k++) {
        const ex = tExch[pureCount + k];
        const cap = ex * airCapacity;
        sExchH[k] = h * ex;
        sExchCap[k] = cap;
        const node = this.coupledNode[k];
        airCondCapSum[node] += cap;
        const bucket = (this.cellFlags[pureCount + k] >> 3) & 7;
        if (bucket > 0) this.warmWeightBucket[bucket] += ex;
      }
      for (let b = 0, bo = 0; b < boundaryCount; b++, bo += 4) {
        boundF32[bo + 3] = h * boundF32[bo + 1];
      }
      this.lastSubstepH = h;
      this.lastAirCapacity = airCapacity;
    }

    const hBoard = h * boardRate;
    let accelerated: GpuThermalResult | undefined;
    if (gpu?.available) {
      this.gpuCoefficients ??= {
        fluidCount, pureCount, coupledCount, boundaryCount, nx: this.nx, slab: this.slab,
        airLength: this.gridTotal + 2 * this.slab, step: stepU32,
        coupledNodes: this.coupledNode, exchangeH: sExchH, exchangeCapacity: sExchCap,
        boundary: boundU32, cellFlags: this.cellFlags, airCapacity,
      };
      const loss = airCondCapSum.slice();
      loss[CHASSIS] += wallConductanceSum;
      const uploadAir = !this.airGpuResident;
      accelerated = yield gpu.advance({
        coefficients: this.gpuCoefficients, count, h, hBoard, air: this.air,
        nodes, ambientC: amb, power, nodeCapacity: CAPACITIES, airConductance: loss,
        solidLinks: [[CPU, LOOP, cpuConductance], [HOTSPOT, GPU, HOTSPOT_TO_GPU], [EDGE, GPU, EDGE_TO_GPU], [VRAM, GPU, VRAM_TO_GPU]],
        roomLinks: [[PSU, psuToRoom], [CHASSIS, chassisToRoom]], chassisNode: CHASSIS,
        uploadAir, readbackAir: false, cpuEstimateMs: this.emaCpuTickMs,
      });
    }

    let finalAirC = 0;
    let exhaustW = 0;
    let surfaceLossW = 0;
    if (accelerated) {
      exhaustW = accelerated.exhaustW;
      surfaceLossW = accelerated.surfaceLossW;
      this.lastGpuSummary = accelerated.airSummary;
      this.lastGpuH = h;
      this.airGpuResident = !accelerated.airSynced;
      if (accelerated.airSummary) {
        finalAirC = accelerated.airSummary.airSum;
        this.lastAirSum = finalAirC;
      }
      if (accelerated.airSynced) {
        temp.fill(amb);
        const finalAir = this.air;
        for (let idx = 0; idx < fluidCount; idx++) {
          const offset = finalAir[fluidS[idx]];
          temp[fluidC[idx]] = amb + offset;
          if (!accelerated.airSummary) finalAirC += offset;
        }
        this.lastAirSum = finalAirC;
      }
    } else {
      this.airGpuResident = false;
      this.lastGpuSummary = undefined;
      const tCpu0 = performance.now();
      const cpuRes = this.integrateSubsteps(
        count, h, amb, hBoard, cpuConductance, psuToRoom, chassisToRoom, airCapacity, wallConductanceSum,
      );
      const cpuMs = performance.now() - tCpu0;
      this.emaCpuTickMs = this.emaCpuTickMs === 0 ? cpuMs : this.emaCpuTickMs * 0.75 + cpuMs * 0.25;
      exhaustW = cpuRes.exhaustW;
      surfaceLossW = cpuRes.surfaceLossW;
      const cellFlags = this.cellFlags;
      const tExch = this.tExch;
      let airMax = 0;
      let gpuPlenumSum = 0;
      let hosePocketSum = 0;
      let stagnantHotCount = 0;
      const warmRise: [number, number, number, number, number] = [0, 0, 0, 0, 0];
      if (temp !== this.lastFilledTemp || amb !== this.lastFilledAmbientC) {
        temp.fill(amb);
        this.lastFilledTemp = temp;
        this.lastFilledAmbientC = amb;
      }
      const finalAir = this.air;
      for (let idx = 0; idx < fluidCount; idx++) {
        const offset = finalAir[fluidS[idx]];
        temp[fluidC[idx]] = amb + offset;
        finalAirC += offset;
        if (offset > airMax) airMax = offset;
        const flags = cellFlags[idx];
        if ((flags & 1) !== 0 && offset >= 10) stagnantHotCount++;
        if ((flags & 2) !== 0) gpuPlenumSum += offset;
        if ((flags & 4) !== 0) hosePocketSum += offset;
        const bucket = (flags >> 3) & 7;
        if (bucket >= 1 && bucket <= 5) {
          warmRise[bucket - 1] += tExch[idx] * offset;
        }
      }
      for (let b = 0; b < 5; b++) warmRise[b] *= h;
      this.lastAirSum = finalAirC;
      this.lastGpuSummary = { airSum: finalAirC, airMax, gpuPlenumSum, hosePocketSum, stagnantHotCount, warmRise };
      this.lastGpuH = h;
    }
    let storedJ = (finalAirC - initialAirC) * airCapacity;
    for (let n = 0; n < CAPACITIES.length; n++) storedJ += CAPACITIES[n] * (nodes[n] - before[n]);
    let slowDeltaJ = 0;
    for (let i = 0; i < SLOW_SOAK_NODES.length; i++) {
      const n = SLOW_SOAK_NODES[i];
      slowDeltaJ += CAPACITIES[n] * (nodes[n] - before[n]);
    }
    this.slowClimbCPerMin = (slowDeltaJ / (SLOW_SOAK_CAPACITY_JK * dt)) * 60;
    const storedW = storedJ / dt;
    return { inputW, exhaustW, surfaceLossW, storedW, residualW: inputW - exhaustW - surfaceLossW - storedW };
  }

  private integrateSubsteps(
    count: number, h: number, amb: number, hBoard: number, cpuConductance: number,
    psuToRoom: number, chassisToRoom: number, airCapacity: number, wallConductanceSum: number,
  ) {
    let exhaustW = 0;
    let wallW = 0;
    const { nodes, energyRate: rates, power, pureCount, coupledCount, boundaryCount,
      stepU32, stepF32, sExchH, sExchCap, airCondCapSum, boundU32, boundF32 } = this;
    const nodeOffset = this.nodeOffset;
    const coupledNode = this.coupledNode;
    const pureEnd = pureCount * 8;
    const boundEnd = boundaryCount * 4;
    let air = this.air;
    let next = this.nextAir;
    const nx = this.nx;
    const slab = this.slab;

    for (let step = 0; step < count; step++) {
      rates.set(power);
      const cpuToLoop = cpuConductance * (nodes[CPU] - nodes[LOOP]);
      const hotspotToSink = (nodes[HOTSPOT] - nodes[GPU]) * HOTSPOT_TO_GPU;
      const edgeToSink = (nodes[EDGE] - nodes[GPU]) * EDGE_TO_GPU;
      const vramToSink = (nodes[VRAM] - nodes[GPU]) * VRAM_TO_GPU;
      const psuLoss = psuToRoom * (nodes[PSU] - amb);
      const chassisOffset = nodes[CHASSIS] - amb;
      const chassisLoss = chassisToRoom * chassisOffset;
      rates[CPU] -= cpuToLoop;
      rates[LOOP] += cpuToLoop;
      rates[HOTSPOT] -= hotspotToSink;
      rates[EDGE] -= edgeToSink;
      rates[VRAM] -= vramToSink;
      rates[GPU] += hotspotToSink + edgeToSink + vramToSink;
      rates[PSU] -= psuLoss;
      rates[CHASSIS] -= chassisLoss;
      wallW += psuLoss + chassisLoss;

      for (let n = 0; n < CAPACITIES.length; n++) nodeOffset[n] = nodes[n] - amb;
      rates[LOOP] -= airCondCapSum[LOOP] * nodeOffset[LOOP];
      rates[GPU] -= airCondCapSum[GPU] * nodeOffset[GPU];
      rates[SSD] -= airCondCapSum[SSD] * nodeOffset[SSD];
      rates[DIMM1] -= airCondCapSum[DIMM1] * nodeOffset[DIMM1];
      rates[DIMM3] -= airCondCapSum[DIMM3] * nodeOffset[DIMM3];
      rates[PSU] -= airCondCapSum[PSU] * nodeOffset[PSU];

      for (let o = 0; o < pureEnd; o += 8) {
        const s = stepU32[o];
        const at = air[s];
        next[s] = at + (
          stepF32[o + 2] * air[s - 1] + stepF32[o + 3] * air[s + 1]
          + stepF32[o + 4] * air[s - nx] + stepF32[o + 5] * air[s + nx]
          + stepF32[o + 6] * air[s - slab] + stepF32[o + 7] * air[s + slab]
          - stepF32[o + 1] * at + hBoard
        );
      }
      for (let k = 0, o = pureEnd; k < coupledCount; k++, o += 8) {
        const s = stepU32[o];
        const at = air[s];
        const node = coupledNode[k];
        const solid = nodeOffset[node];
        rates[node] += sExchCap[k] * at;
        next[s] = at + (
          stepF32[o + 2] * air[s - 1] + stepF32[o + 3] * air[s + 1]
          + stepF32[o + 4] * air[s - nx] + stepF32[o + 5] * air[s + nx]
          + stepF32[o + 6] * air[s - slab] + stepF32[o + 7] * air[s + slab]
          - stepF32[o + 1] * at + hBoard + sExchH[k] * solid
        );
      }

      let out = 0;
      let wallAirSum = 0;
      for (let bo = 0; bo < boundEnd; bo += 4) {
        const s = boundU32[bo];
        const at = air[s];
        next[s] += chassisOffset * boundF32[bo + 3];
        out += boundF32[bo + 2] * at;
        wallAirSum += boundF32[bo + 1] * at;
      }
      exhaustW += out * airCapacity;
      rates[CHASSIS] += wallAirSum * airCapacity - chassisOffset * wallConductanceSum;
      const tmp = air;
      air = next;
      next = tmp;
      for (let n = 0; n < CAPACITIES.length; n++) nodes[n] += h * rates[n] * INV_CAPACITIES[n];
    }
    this.air = air;
    this.nextAir = next;
    return { exhaustW: exhaustW / count, surfaceLossW: wallW / count };
  }

  private isTransportCell(field: AirflowSnapshot, c: number) {
    return c >= 0 && c < this.gridTotal && isFluid(field.cellType[c]);
  }
}
