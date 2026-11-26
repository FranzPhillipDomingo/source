import { PSU_X_SHIFT_MM } from '@/lib/caseGeometry';
import {
  AirflowSnapshot, CELL_POROUS_GPU_FINS, CELL_POROUS_RAD, GRID_DX, GRID_NX, GRID_NY, GRID_TOTAL,
  X_MIN_MM, isFluid, uIndex, vIndex, wIndex,
} from './airflowField';

const AIR_CP = 1006; // J/(kg K)
const FACE_AREA = GRID_DX ** 2;
const SLAB = GRID_NX * GRID_NY;
const AIR_THERMAL_DIFFUSIVITY = 1.2e-4; // m²/s, molecular diffusion plus unresolved mixing
const MAX_THERMAL_SUBSTEPS = 2048;
const CASE_WALL_U = 2.5; // W/(m² K), effective case-to-room film coefficient
const PSU_EFFICIENCY = 0.90;
const BOARD_W = 9;
const SSD_W = 3;
const DIMM_W = 2.5;
export const AUXILIARY_DC_W = BOARD_W + SSD_W + 2 * DIMM_W;
const HOTSPOT_TO_GPU = 1 / 0.36; // W/K
const EDGE_TO_GPU = 1 / 0.055;
const VRAM_TO_GPU = 1 / 0.30;

// J/K. Effective thermal masses of the package, AIO liquid + metal, GPU, and peripherals.
const CAPACITIES = [8, 240, 6, 12, 15, 105, 15, 13, 13, 75] as const;
const CPU = 0, LOOP = 1, HOTSPOT = 2, EDGE = 3, VRAM = 4, GPU = 5, SSD = 6, DIMM1 = 7, DIMM3 = 8, PSU = 9;

export interface HeatBalance {
  inputW: number;
  exhaustW: number;
  surfaceLossW: number;
  storedW: number;
  residualW: number;
}

export const EMPTY_HEAT_BALANCE: HeatBalance = { inputW: 0, exhaustW: 0, surfaceLossW: 0, storedW: 0, residualW: 0 };

type BoundaryFaces = [Uint8Array, Uint8Array, Uint8Array];

/**
 * Finite-volume enthalpy transport and a lumped solid/coolant network. Every internal
 * exchange updates both sides with the same heat. The room supplies air at ambient.
 */
export class ThermalModel {
  readonly nodes = new Float64Array(CAPACITIES.length);
  private readonly areas = new Int8Array(GRID_TOTAL);
  private readonly areaCounts = new Uint32Array(CAPACITIES.length);
  private readonly incoming = new Float32Array(GRID_TOTAL * 6);
  private readonly decay = new Float32Array(GRID_TOTAL);
  private readonly exchange = new Float32Array(GRID_TOTAL);
  private readonly exhaust = new Float32Array(GRID_TOTAL);
  private readonly wall = new Float32Array(GRID_TOTAL);
  private readonly boundaryCells = new Uint32Array(GRID_TOTAL);
  private boundaryCount = 0;
  private readonly energyRate = new Float64Array(CAPACITIES.length);
  private readonly power = new Float64Array(CAPACITIES.length);
  private readonly airConductance = new Float64Array(CAPACITIES.length);
  private air = new Float32Array(GRID_TOTAL + 2 * SLAB);
  private nextAir = new Float32Array(GRID_TOTAL + 2 * SLAB);
  private transportDirty = true;
  private cachedMaxAirRate = 0;
  private cachedDust = -1;
  private cachedDensity = 0;

  markTransportDirty() {
    this.transportDirty = true;
  }

  reset(ambientC: number) {
    this.nodes.fill(ambientC);
    this.transportDirty = true;
  }

  rebuild(field: AirflowSnapshot, cells: Uint32Array) {
    this.transportDirty = true;
    this.areas.fill(-1);
    this.areaCounts.fill(0);
    for (const c of cells) {
      const x = X_MIN_MM + (c % GRID_NX + 0.5) * 10;
      const y = (Math.floor(c / GRID_NX) % GRID_NY + 0.5) * 10;
      const z = (Math.floor(c / SLAB) + 0.5) * 10;
      const type = field.cellType[c];
      let node = -1;
      if (type === CELL_POROUS_RAD) node = LOOP;
      else if (type === CELL_POROUS_GPU_FINS) node = GPU;
      else if (x >= 120 && x < 195 && y >= 106 && y <= 137 && z >= 12 && z < 36) node = SSD;
      else if (x >= 166 && x < 189 && y >= 145 && y <= 244 && z >= 34 && z <= 55) node = DIMM1;
      else if (x >= 189 && x <= 214 && y >= 145 && y <= 244 && z >= 34 && z <= 55) node = DIMM3;
      else if (x >= 333 + PSU_X_SHIFT_MM && x <= 415 + PSU_X_SHIFT_MM && y >= 155 && y <= 276 && z <= 140) node = PSU;
      if (node >= 0) this.areaCounts[node]++;
      this.areas[c] = node;
    }
  }

  temperatures() {
    const t = this.nodes;
    return { cpu: t[CPU], edge: t[EDGE], hotspot: t[HOTSPOT], vram: t[VRAM], ssd: t[SSD], dimm1: t[DIMM1], dimm3: t[DIMM3] };
  }

  get coolantC() { return this.nodes[LOOP]; }
  get hotspotC() { return this.nodes[HOTSPOT]; }

  advance(
    dt: number,
    field: AirflowSnapshot,
    cells: Uint32Array,
    boundaries: BoundaryFaces,
    rho: number,
    cpuW: number,
    gpuW: number,
    pumpRpm: number,
    psuRpm: number,
    dustBuildup = 0,
  ): HeatBalance {
    const airCapacity = rho * AIR_CP * GRID_DX ** 3;
    const diffusion = AIR_THERMAL_DIFFUSIVITY / GRID_DX ** 2;
    const nodes = this.nodes;
    const amb = field.ambientC;
    const [ambX, ambY, ambZ] = boundaries;
    const exchange = this.exchange;
    const exterior = this.exhaust;
    const wall = this.wall;
    const decay = this.decay;
    const area = this.areas;
    const incoming = this.incoming;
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
    const boardRate = BOARD_W / (cells.length * airCapacity);
    const inputW = power.reduce((sum, watts) => sum + watts, BOARD_W);
    // Mechanical pump stall leaves only thermosiphon natural convection (~0.08 nominal flow).
    const pumpRatio = pumpRpm <= 10 ? 0.08 : Math.max(0.3, pumpRpm / 2744);
    const cpuConductance = 1 / (0.285 + 0.105 / pumpRatio ** 0.65);
    const psuToRoom = (1.3 + 5.5 * (psuRpm / 3000) ** 0.7) * boardFouling;
    const airConductance = this.airConductance;
    const boundaryCells = this.boundaryCells;
    const rebuildTransport = this.transportDirty || this.cachedDust !== dust || this.cachedDensity !== rho;

    this.air.fill(0);
    this.nextAir.fill(0);
    let maxRate = 0;
    let initialAirC = 0;
    if (rebuildTransport) {
      airConductance.fill(0);
      this.boundaryCount = 0;
      for (const c of cells) {
        const i = c % GRID_NX;
        const j = Math.floor(c / GRID_NX) % GRID_NY;
        const k = Math.floor(c / SLAB);
        const left = uIndex(i, j, k), right = left + 1;
        const bottom = vIndex(i, j, k), top = bottom + GRID_NX;
        const back = wIndex(i, j, k), front = back + SLAB;
        const ux = field.u[left], px = -field.u[right];
        const uy = field.v[bottom], py = -field.v[top];
        const uz = field.w[back], pz = -field.w[front];
        const b0 = ambX[left], b1 = ambX[right], b2 = ambY[bottom], b3 = ambY[top], b4 = ambZ[back], b5 = ambZ[front];
        const o = c * 6;
        const d0 = !b0 && i > 0 && this.isTransportCell(field, c - 1) ? diffusion : 0;
        const d1 = !b1 && i < GRID_NX - 1 && this.isTransportCell(field, c + 1) ? diffusion : 0;
        const d2 = !b2 && j > 0 && this.isTransportCell(field, c - GRID_NX) ? diffusion : 0;
        const d3 = !b3 && j < GRID_NY - 1 && this.isTransportCell(field, c + GRID_NX) ? diffusion : 0;
        const d4 = !b4 && this.isTransportCell(field, c - SLAB) ? diffusion : 0;
        const d5 = !b5 && this.isTransportCell(field, c + SLAB) ? diffusion : 0;
        incoming[o] = (b0 ? 0 : Math.max(0, ux) / GRID_DX) + d0;
        incoming[o + 1] = (b1 ? 0 : Math.max(0, px) / GRID_DX) + d1;
        incoming[o + 2] = (b2 ? 0 : Math.max(0, uy) / GRID_DX) + d2;
        incoming[o + 3] = (b3 ? 0 : Math.max(0, py) / GRID_DX) + d3;
        incoming[o + 4] = (b4 ? 0 : Math.max(0, uz) / GRID_DX) + d4;
        incoming[o + 5] = (b5 ? 0 : Math.max(0, pz) / GRID_DX) + d5;
        const l = Math.max(0, -ux), r = Math.max(0, -px), b = Math.max(0, -uy);
        const t = Math.max(0, -py), a = Math.max(0, -uz), f = Math.max(0, -pz);
        exterior[c] = ((b0 ? l : 0) + (b1 ? r : 0) + (b2 ? b : 0) + (b3 ? t : 0) + (b4 ? a : 0) + (b5 ? f : 0)) / GRID_DX;
        wall[c] = (Number(Boolean(b0)) + Number(Boolean(b1)) + Number(Boolean(b2))
          + Number(Boolean(b3)) + Number(Boolean(b4)) + Number(Boolean(b5))) * CASE_WALL_U * FACE_AREA / airCapacity;
        if (wall[c] > 0) boundaryCells[this.boundaryCount++] = c;

        const node = area[c];
        if (node >= 0) {
          const speed = node === LOOP ? Math.abs(uz - pz) / 2 : Math.hypot(ux - px, uy - py, uz - pz) / 2;
          // Total UA if every voxel in a component saw this air speed. Natural convection
          // remains at zero forced flow. Air temperature is resolved across the exchanger.
          const ua = node === LOOP ? (2.2 + 21 * speed ** 0.64) * finFouling
            : node === GPU ? (1.4 + 10.5 * speed ** 0.63) * finFouling
            : node === PSU ? 0.42 * boardFouling
            : node === SSD ? (0.15 + 0.16 * Math.sqrt(speed)) * boardFouling
            : (0.18 + 0.18 * Math.sqrt(speed)) * boardFouling;
          const conductance = ua / this.areaCounts[node];
          exchange[c] = conductance / airCapacity;
          airConductance[node] += conductance;
        } else {
          exchange[c] = 0;
        }
        decay[c] = (l + r + b + t + a + f) / GRID_DX + d0 + d1 + d2 + d3 + d4 + d5 + exchange[c] + wall[c];
        maxRate = Math.max(maxRate, decay[c]);
        const offset = field.temp[c] - amb;
        this.air[c + SLAB] = offset;
        initialAirC += offset;
      }
      this.cachedMaxAirRate = maxRate;
      this.cachedDust = dust;
      this.cachedDensity = rho;
      this.transportDirty = false;
    } else {
      maxRate = this.cachedMaxAirRate;
      for (let index = 0; index < cells.length; index++) {
        const c = cells[index];
        const offset = field.temp[c] - amb;
        this.air[c + SLAB] = offset;
        initialAirC += offset;
      }
    }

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
    );
    const before = nodes.slice();
    // Positivity/CFL limit includes outgoing advection, diffusion and all thermal links.
    const count = Math.max(1, Math.ceil(dt * maxRate / 0.85));
    if (!Number.isFinite(count) || count > MAX_THERMAL_SUBSTEPS || !Number.isFinite(inputW)) {
      throw new Error('The thermal simulation became unstable.');
    }
    let exhaustW = 0;
    let wallW = 0;

    const h = dt / count;
    for (let step = 0; step < count; step++) {
      rates.set(power);
      const cpuToLoop = cpuConductance * (nodes[CPU] - nodes[LOOP]);
      const hotspotToSink = (nodes[HOTSPOT] - nodes[GPU]) * HOTSPOT_TO_GPU;
      const edgeToSink = (nodes[EDGE] - nodes[GPU]) * EDGE_TO_GPU;
      const vramToSink = (nodes[VRAM] - nodes[GPU]) * VRAM_TO_GPU;
      const psuLoss = psuToRoom * (nodes[PSU] - amb);
      rates[CPU] -= cpuToLoop;
      rates[LOOP] += cpuToLoop;
      rates[HOTSPOT] -= hotspotToSink;
      rates[EDGE] -= edgeToSink;
      rates[VRAM] -= vramToSink;
      rates[GPU] += hotspotToSink + edgeToSink + vramToSink;
      rates[PSU] -= psuLoss;
      wallW += psuLoss;

      const air = this.air;
      const next = this.nextAir;
      for (let index = 0; index < cells.length; index++) {
        const c = cells[index];
        const s = c + SLAB;
        const o = c * 6;
        const at = air[s];
        const node = area[c];
        let source = boardRate;
        if (node >= 0) {
          const g = exchange[c];
          const solid = nodes[node] - amb;
          source += g * solid;
          rates[node] -= g * (solid - at) * airCapacity;
        }
        next[s] = at + h * (
          incoming[o] * air[s - 1] + incoming[o + 1] * air[s + 1]
          + incoming[o + 2] * air[s - GRID_NX] + incoming[o + 3] * air[s + GRID_NX]
          + incoming[o + 4] * air[s - SLAB] + incoming[o + 5] * air[s + SLAB]
          - decay[c] * at + source
        );
      }
      let out = 0;
      let skin = 0;
      for (let index = 0; index < this.boundaryCount; index++) {
        const c = boundaryCells[index];
        const at = air[c + SLAB];
        out += exterior[c] * at;
        skin += wall[c] * at;
      }
      exhaustW += out * airCapacity;
      wallW += skin * airCapacity;
      this.air = next;
      this.nextAir = air;
      for (let n = 0; n < nodes.length; n++) nodes[n] += h * rates[n] / CAPACITIES[n];
    }
    exhaustW /= count;
    wallW /= count;

    let finalAirC = 0;
    field.temp.fill(amb);
    for (const c of cells) {
      const offset = this.air[c + SLAB];
      field.temp[c] = amb + offset;
      finalAirC += offset;
    }
    let storedJ = (finalAirC - initialAirC) * airCapacity;
    for (let n = 0; n < nodes.length; n++) storedJ += CAPACITIES[n] * (nodes[n] - before[n]);
    const storedW = storedJ / dt;
    const surfaceLossW = wallW;
    return { inputW, exhaustW, surfaceLossW, storedW, residualW: inputW - exhaustW - surfaceLossW - storedW };
  }

  private isTransportCell(field: AirflowSnapshot, c: number) {
    return c >= 0 && c < GRID_TOTAL && isFluid(field.cellType[c]);
  }
}
