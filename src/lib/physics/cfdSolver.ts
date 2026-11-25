import { BOTTOM_FAN_CENTERS, BOTTOM_FAN_START_MM, BOTTOM_FAN_WIDTH_MM, CASE_FRONT_MM, CASE_X_SCALE, DESK_GAP_MM, HOSE_PATH, PSU_X_SHIFT_MM, RADIATOR_X_SHIFT_MM, Vec3, clamp, nearestFloorEdge } from '@/lib/caseGeometry';
import {
  ControlKey,
  FanControlRuntime,
  PROFILES,
  ProfileId,
  RPM_CALIBRATION,
  SensorReadings,
  gpuCurveDuty,
  interpolateCurve,
} from '@/lib/fanProfiles';
import {
  AirflowSnapshot, CELL_AIR, CELL_AMBIENT, CELL_POROUS_GPU_FINS, CELL_POROUS_MESH, CELL_POROUS_RAD, CELL_SOLID,
  GRID_DX, GRID_NX, GRID_NY, GRID_NZ, GRID_TOTAL, SliceAxis, SliceMetric, SliceTextureData, X_MIN_MM,
  cellIndex, extractAirSlice, gridCellAt, isFluid, sampleAirScalar, sampleVelocity, slicePositionMm, uIndex, vIndex, wIndex,
} from './airflowField';
import { PressureProjector } from './pressureProjector';
import { AUXILIARY_DC_W, EMPTY_HEAT_BALANCE, HeatBalance, ThermalModel } from './thermalModel';

export {
  CELL_AIR, CELL_AMBIENT, CELL_POROUS_GPU_FINS, CELL_POROUS_MESH, CELL_POROUS_RAD, CELL_SOLID,
  GRID_DX, GRID_NX, GRID_NY, GRID_NZ, GRID_TOTAL,
} from './airflowField';
export type { SliceAxis, SliceMetric, SliceTextureData } from './airflowField';

const Y_MIN_MM = 0;
const Z_MIN_MM = 0;

const MMH2O_TO_PA = 9.80665;
const M3S_TO_CFM = 2118.880003;
const FACE_AREA = GRID_DX ** 2;
const AIR_KINEMATIC_VISCOSITY = 1.55e-5;
const CONTROLLER_INTERVAL = 1; // Fan Control PWM slew is per update.

export type WorkloadPresetId = 'idle' | 'light' | 'gpu' | 'cpu' | 'gaming' | 'combined';

export interface PhysicsUncertainties {
  hoseObstruction: number; // 0.25..2.0 (1.0 nominal)
  filterDrag: number; // 0.3..2.2 (1.0 nominal)
  gpuRecirculation: number; // lateral GPU fin resistance multiplier (1.0 nominal)
  meshPorosity: number; // 0.3..1.8 (1.0 nominal)
}

export interface SimulationFaults {
  loseCpuSensor: boolean;
  loseGpuSensor: boolean;
  stallTopFans: boolean;
  stallBottomFans: boolean;
  burstActive: boolean;
}

export interface SimulationInputs {
  profileId: ProfileId;
  ambientC: number;
  cpuWatts: number;
  gpuWatts: number;
  gpuZeroRpm: boolean;
  uncertainties: PhysicsUncertainties;
  faults: SimulationFaults;
}

type FanSpeeds = Record<ControlKey | 'gpu' | 'psu', number>;

export interface CFDMetrics {
  simTimeSec: number;
  physicalTemps: Record<'cpu' | 'edge' | 'hotspot' | 'vram' | 'ssd' | 'dimm1' | 'dimm3', number>;
  reportedReadings: SensorReadings;
  coolantC: number;
  duties: Record<ControlKey | 'gpu' | 'psu', number>;
  rpms: Record<ControlKey | 'gpu' | 'psu', number>;
  flowsCfm: {
    radiator: number;
    radiatorRear: number;
    radiatorMid: number;
    radiatorFront: number;
    bottom: number;
    bottomBypass: number;
    top: number;
    topRear: number;
    topCenter: number;
    gpuScreenCooling: number;
    gpuSideFins: number;
    rearPassiveBleed: number;
    frontPassiveBleed: number;
    netIntake: number;
    netExhaust: number;
    balanceErrorCfm: number;
  };
  pressuresPa: {
    caseMean: number;
    gpuPlenum: number;
    topPlenum: number;
    hosePocket: number;
  };
  maxDivergence: number;
  heatBalance: HeatBalance;
}

export const WORKLOAD_PRESETS: Record<
  WorkloadPresetId,
  { label: string; cpuWatts: number; gpuWatts: number; note: string }
> = {
  idle: {
    label: 'Warm idle',
    cpuWatts: 22,
    gpuWatts: 18,
    note: 'Desktop idle with low CPU and GPU power.',
  },
  light: {
    label: 'Light desktop',
    cpuWatts: 48,
    gpuWatts: 45,
    note: 'Browser + light 3D/media bursts without waking slim top exhaust.',
  },
  gpu: {
    label: 'GPU compute',
    cpuWatts: 28,
    gpuWatts: 215,
    note: 'Sustained RX 9070 GRE D3D11/ray load (Screen Cooling + side fin dump).',
  },
  cpu: {
    label: 'Sustained CPU',
    cpuWatts: 142,
    gpuWatts: 20,
    note: 'All-core 9800X3D render (RS120 static pressure + pump loop dominate).',
  },
  gaming: {
    label: '1440p gaming',
    cpuWatts: 76,
    gpuWatts: 235,
    note: 'Mixed CPU + GPU gaming load testing top vs. bottom fan balance.',
  },
  combined: {
    label: 'Combined torture',
    cpuWatts: 138,
    gpuWatts: 255,
    note: 'Max thermal soak across radiator, GPU Screen Cooling, PSU, SSD, and RAM.',
  },
};

export const DEFAULT_UNCERTAINTIES: PhysicsUncertainties = {
  hoseObstruction: 1.0,
  filterDrag: 1.0,
  gpuRecirculation: 1.0,
  meshPorosity: 1.0,
};

export const DEFAULT_FAULTS: SimulationFaults = {
  loseCpuSensor: false, loseGpuSensor: false, stallTopFans: false, stallBottomFans: false, burstActive: false,
};

const INITIAL_INPUTS: SimulationInputs = {
  profileId: 'alpha4', ambientC: 25, cpuWatts: 22, gpuWatts: 18, gpuZeroRpm: true,
  uncertainties: DEFAULT_UNCERTAINTIES, faults: DEFAULT_FAULTS,
};

function pointToSegmentDistSq(p: Vec3, a: Vec3, b: Vec3): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const lenSq = abx * abx + aby * aby + abz * abz || 1;
  const t = clamp(((p[0] - a[0]) * abx + (p[1] - a[1]) * aby + (p[2] - a[2]) * abz) / lenSq, 0, 1);
  const dx = p[0] - (a[0] + t * abx);
  const dy = p[1] - (a[1] + t * aby);
  const dz = p[2] - (a[2] + t * abz);
  return dx * dx + dy * dy + dz * dz;
}

function hoseMinDist(x: number, y: number, z: number): number {
  let minSq = 1e9;
  const pt: Vec3 = [x, y, z];
  for (const dy of [-9.5, 9.5]) {
    for (let s = 0; s < HOSE_PATH.length - 1; s++) {
      const a: Vec3 = [HOSE_PATH[s][0], HOSE_PATH[s][1] + dy, HOSE_PATH[s][2]];
      const b: Vec3 = [HOSE_PATH[s + 1][0], HOSE_PATH[s + 1][1] + dy, HOSE_PATH[s + 1][2]];
      const dSq = pointToSegmentDistSq(pt, a, b);
      if (dSq < minSq) minSq = dSq;
    }
  }
  return Math.sqrt(minSq);
}

function upwind(value: number, before: number, after: number, speed: number) {
  return speed * (speed >= 0 ? value - before : after - value);
}

const SIDE_FAN_X = [90, 210, 330] as const;
const TOP_FAN_X = [99, 222] as const;
const GPU_FAN_X = [60, 153, 246] as const;
const GPU_FAN_R = [45, 42.5, 45] as const;

const FAN_CURVES = {
  // Corsair RS120 endpoints. Stock slim-fan and GPU fan curves use estimated endpoints.
  radiator: { rpm: 2100, points: [[0, 4.15], [72.8, 0]], stoppedDrag: 30 },
  // Arctic's 3000 RPM P12 Pro Reverse P-Q curve, sampled from the manufacturer's plot.
  bottom: { rpm: 3000, points: [[0, 4.5], [20, 3.63], [32, 2.72], [43, 2.6], [55, 1.7], [65, 0.72], [73, 0]], stoppedDrag: 70 },
  top: { rpm: 2015, points: [[0, 1.73], [50, 0]], stoppedDrag: 170 },
  gpu: { rpm: 3843, points: [[0, 3.26], [35, 0]], stoppedDrag: 32 },
} satisfies Record<string, { rpm: number; points: [number, number][]; stoppedDrag: number }>;

type FanBank = keyof typeof FAN_CURVES;
type BoundaryFace = { axis: 0 | 1 | 2; index: number; sign: number; x: number; y: number; z: number };

export class B4CFDSolver {
  readonly cellType = new Uint8Array(GRID_TOTAL);
  readonly u = new Float32Array((GRID_NX + 1) * GRID_NY * GRID_NZ);
  readonly v = new Float32Array(GRID_NX * (GRID_NY + 1) * GRID_NZ);
  readonly w = new Float32Array(GRID_NX * GRID_NY * (GRID_NZ + 1));
  private readonly uTmp = new Float32Array((GRID_NX + 1) * GRID_NY * GRID_NZ);
  private readonly vTmp = new Float32Array(GRID_NX * (GRID_NY + 1) * GRID_NZ);
  private readonly wTmp = new Float32Array(GRID_NX * GRID_NY * (GRID_NZ + 1));

  readonly p = new Float32Array(GRID_TOTAL);
  readonly div = new Float32Array(GRID_TOTAL);
  readonly temp = new Float32Array(GRID_TOTAL);

  // Anisotropic quadratic/linear cell drag factors (1/s equivalents at 1 m/s)
  private readonly dragX = new Float32Array(GRID_TOTAL);
  private readonly dragY = new Float32Array(GRID_TOTAL);
  private readonly dragZ = new Float32Array(GRID_TOTAL);
  private readonly rsZone = new Int8Array(GRID_TOTAL);
  private readonly botZone = new Int8Array(GRID_TOTAL);
  private readonly topZone = new Int8Array(GRID_TOTAL);
  private readonly gpuZone = new Int8Array(GRID_TOTAL);

  // Exterior screen conductance for open boundary faces (0 = sealed, >0 = permeable to P_ext=0)
  private readonly condX = new Float32Array((GRID_NX + 1) * GRID_NY * GRID_NZ);
  private readonly condY = new Float32Array(GRID_NX * (GRID_NY + 1) * GRID_NZ);
  private readonly deskGapDrag = new Float32Array(GRID_NX * GRID_NZ);
  private readonly condZ = new Float32Array(GRID_NX * GRID_NY * (GRID_NZ + 1));
  private readonly ambX = new Uint8Array((GRID_NX + 1) * GRID_NY * GRID_NZ);
  private readonly ambY = new Uint8Array(GRID_NX * (GRID_NY + 1) * GRID_NZ);
  private readonly ambZ = new Uint8Array(GRID_NX * GRID_NY * (GRID_NZ + 1));

  private readonly runtime = new FanControlRuntime();
  private readonly thermal = new ThermalModel();
  private readonly pressure = new PressureProjector();
  private cells = new Uint32Array(0);
  private openings: BoundaryFace[] = [];
  private readonly fanFacesY = new Int8Array(this.v.length);
  private readonly fanFacesZ = new Int8Array(this.w.length);
  private readonly fanDisks: { bank: FanBank; faces: number[] }[] = [
    ...Array.from({ length: 3 }, () => ({ bank: 'bottom' as const, faces: [] as number[] })),
    ...Array.from({ length: 2 }, () => ({ bank: 'top' as const, faces: [] as number[] })),
    ...Array.from({ length: 3 }, () => ({ bank: 'gpu' as const, faces: [] as number[] })),
    ...Array.from({ length: 3 }, () => ({ bank: 'radiator' as const, faces: [] as number[] })),
  ];
  private readonly fanPressure = new Float32Array(this.fanDisks.length);
  private readonly fanDrag = new Float32Array(this.fanDisks.length);
  private lastGeometryKey = '';
  private simTime = 0;
  private controllerElapsed = 0;
  private gpuSpinning = false;
  private controlProfile: ProfileId | null = null;
  private controlFaultKey = '';
  private commands: Record<ControlKey, number> = { radiator: 0, top: 0, bottom: 0, pump: 75 };
  private duties: FanSpeeds = { ...this.commands, gpu: 0, psu: 0 };
  private rpms: FanSpeeds = { ...this.duties };
  private heatBalance = EMPTY_HEAT_BALANCE;
  private readonly field: AirflowSnapshot = {
    ambientC: 25, cellType: this.cellType, u: this.u, v: this.v, w: this.w, p: this.p, temp: this.temp,
    inlets: new Float32Array(0), roomVents: new Float32Array(0),
  };
  private lastMetrics!: CFDMetrics;

  constructor(inputs?: SimulationInputs) {
    this.reset(inputs?.ambientC ?? 25, inputs);
  }

  private getGeometryKey(u: PhysicsUncertainties): string {
    return `${u.hoseObstruction.toFixed(3)}:${u.filterDrag.toFixed(3)}:${u.gpuRecirculation.toFixed(3)}:${u.meshPorosity.toFixed(3)}`;
  }

  /**
   * Voxelizes exact millimeter CAD coordinates from caseGeometry.ts into the 44x29x19 grid.
   */
  rebuildGeometry(unc: PhysicsUncertainties) {
    const key = this.getGeometryKey(unc);
    if (key === this.lastGeometryKey) return;
    this.lastGeometryKey = key;

    const hoseObs = clamp(unc.hoseObstruction, 0.25, 2.2);
    const filt = clamp(unc.filterDrag, 0.25, 2.5);
    const gpuRecirc = clamp(unc.gpuRecirculation, 0.2, 2.2);
    const meshPor = clamp(unc.meshPorosity, 0.25, 2.0);

    for (let k = 0; k < GRID_NZ; k++) {
      const z = Z_MIN_MM + (k + 0.5) * 10;
      for (let j = 0; j < GRID_NY; j++) {
        const y = Y_MIN_MM + (j + 0.5) * 10;
        for (let i = 0; i < GRID_NX; i++) {
          const xMm = X_MIN_MM + (i + 0.5) * 10;
          const x = xMm;
          const radiatorX = x - RADIATOR_X_SHIFT_MM;
          const idx = cellIndex(i, j, k);

          this.rsZone[idx] = -1;
          this.botZone[idx] = -1;
          this.topZone[idx] = -1;
          this.gpuZone[idx] = -1;

          let type = CELL_AIR;
          let dxDrag = 0.05;
          let dyDrag = 0.05;
          let dzDrag = 0.05;

          const rearFanOverhang = xMm >= BOTTOM_FAN_START_MM && xMm < 0 && y < 35 && z >= 35 && z <= 155;
          if ((xMm < 0 && !rearFanOverhang) || xMm >= CASE_FRONT_MM) {
            type = CELL_AMBIENT;
          }

          if (type === CELL_AIR) {
            // Motherboard PCB & VRM/chipset/RAM solids (far side k = 0,1,2)
            const inMoboPcb = x >= 14 && x <= 258 && y >= 27 && y <= 271 && z <= 12;
            const inRearVrm = x >= 17 && x <= 46 && y >= 160 && y <= 261 && z <= 31;
            const inTopVrm = x >= 58 && x <= 134 && y >= 235 && y <= 252 && z <= 28;
            const inChipset = x >= 219 && x <= 245 && y >= 102 && y <= 127 && z <= 24;
            const inRam = x >= 173 && x <= 205 && y >= 146 && y <= 239 && z >= 12 && z <= 42;
            const inPumpBlock = x >= 102 && x <= 154 && y >= 184 && y <= 234 && z >= 12 && z <= 79;
            const inPsuBox = x >= 344 + PSU_X_SHIFT_MM && x <= 409 + PSU_X_SHIFT_MM && y >= 166 && y <= 266 && z >= 5 && z <= 130;
            const inFrontIoBezel = x >= 389 * CASE_X_SCALE && y >= 280;
            const inRearIoShield = x >= 0 && x <= 10 && y >= 145 && y <= 266 && z >= 9 && z <= 44;
            const inRearAcBezel = x >= 0 && x <= 10 && y >= 260 && z >= 124 && z <= 162;
            const inRearBottomSill = x >= 0 && x <= 10 && y >= 31 && y <= 48 && z >= 25 && z <= 170;

            // Dropped top fan tray walls flanking [32..288] x [260..282] at z=27 and z=157
            const inTopTrayWall =
              x >= 32 && x <= 288 && y >= 260 && y <= 283 && ((z >= 24 && z <= 34) || (z >= 153 && z <= 163));

            // GPU PCB blocks upward flow over x = 13..237 (leaves Screen Cooling cutout x = 237..286 open!)
            const inGpuPcb = x >= 12 && x <= 237 && y >= 85 && y <= 96 && z >= 12 && z <= 143;
            const inGpuTipSolid = x >= 286 && x <= 300 && y >= 50 && y <= 96 && z >= 12 && z <= 144;
            const inGpuBackplateEdges =
              x >= 237 &&
              x <= 286 &&
              y >= 88 &&
              y <= 96 &&
              (z < 38 || z > 121) &&
              z >= 12 &&
              z <= 144;

            if (
              inMoboPcb ||
              inRearVrm ||
              inTopVrm ||
              inChipset ||
              inRam ||
              inPumpBlock ||
              inPsuBox ||
              inFrontIoBezel ||
              inRearIoShield ||
              inRearAcBezel ||
              inRearBottomSill ||
              inTopTrayWall ||
              inGpuPcb ||
              inGpuTipSolid ||
              inGpuBackplateEdges
            ) {
              type = CELL_SOLID;
            }
          }

          // Vertically stacked left-exit (-X) S-fold hoses under rear top fan
          if (type === CELL_AIR) {
            const hd = hoseMinDist(x, y, z);
            const coreR = 5.5 + 3.2 * clamp(hoseObs, 0.3, 1.5);
            const wakeR = 13 + 7 * hoseObs;
            if (hd <= coreR) {
              type = CELL_SOLID;
            } else if (hd <= wakeR) {
              const wakeFrac = (1 - (hd - coreR) / Math.max(2, wakeR - coreR)) * hoseObs;
              dxDrag += 22 * wakeFrac;
              dyDrag += 55 * wakeFrac;
              dzDrag += 22 * wakeFrac;
            }
            // Vertical separation wake directly beneath rear top slim fan (x = 45..155, y = 175..260, z = 45..135)
            if (x >= 45 && x <= 155 && y >= 175 && y <= 260 && z >= 45 && z <= 135) {
              dyDrag += 42 * hoseObs;
            }

            // Velcro ATX/EPS bundle on PSU left (x = 309..330, y = 160..215, z = 82..112)
            if (x >= 306 && x <= 333 && y >= 155 && y <= 215 && z >= 80 && z <= 115) {
              dxDrag += 6;
              dyDrag += 9;
              dzDrag += 6;
            }
          }

          // GPU shroud, transverse heatsink fins & Screen Cooling cutout
          if (type === CELL_AIR && x >= 12 && x <= 300 && y >= 45 && y <= 88 && z >= 12 && z <= 144) {
            // Transverse YZ heatsink fins: low drag along Z, moderate Y (higher outside Screen Cooling), high X
            type = CELL_POROUS_GPU_FINS;
            const inScreenCutout = x >= 237 && x <= 286 && z >= 38 && z <= 121;
            dxDrag = 75;
            dyDrag = inScreenCutout ? 12 : 30;
            dzDrag = 6.5 * gpuRecirc;

            for (let g = 0; g < 3; g++) {
              if (y <= 60 && Math.hypot(x - GPU_FAN_X[g], z - 78) <= GPU_FAN_R[g]) {
                this.gpuZone[idx] = g;
              }
            }
          }

          // Side 360 radiator (20 FPI, x = 12..408, y = 127..247, z = 130..157)
          if (type === CELL_AIR && radiatorX >= 12 && radiatorX <= 408 && y >= 127 && y <= 247 && z >= 130 && z < 160) {
            type = CELL_POROUS_RAD;
            // Tubular channels guide flow straight along -Z while resisting transverse slip
            dxDrag = 160;
            dyDrag = 160;
            dzDrag = 55;
          }

          // 3x RS120 fan planes (z = 160..180) + external filter/mesh (k = 18 -> z = 180..190)
          if (type === CELL_AIR && z >= 157 && y >= 127 && y <= 247) {
            for (let f = 0; f < 3; f++) {
              if (Math.hypot(radiatorX - SIDE_FAN_X[f], y - 187) <= 58) {
                this.rsZone[idx] = f;
              }
            }
            if (z < 180 && radiatorX >= 12 && radiatorX <= 408 && this.rsZone[idx] < 0) {
              type = CELL_SOLID;
            } else if (z >= 180) {
              type = CELL_POROUS_MESH;
              const inExtFilter = x >= 30 && x <= 390 && y >= 127 && y <= 247;
              const filterK = inExtFilter ? 8.5 * filt + 2.5 / meshPor : 3.5 / meshPor;
              dzDrag += filterK;
              dxDrag += 8;
              dyDrag += 8;
            }
          }

          // Apply each square fan housing and its circular opening independently.
          if (type === CELL_AIR && y < 35 && z >= 35 && z <= 155) {
            const slot = BOTTOM_FAN_CENTERS.findIndex((center) => xMm >= center - BOTTOM_FAN_WIDTH_MM / 2 && xMm < center + BOTTOM_FAN_WIDTH_MM / 2);
            if (slot >= 0) {
              if (Math.hypot(xMm - BOTTOM_FAN_CENTERS[slot], z - 95) <= 58) this.botZone[idx] = slot;
              if (y >= 10 && y < 31 && this.botZone[idx] < 0) type = CELL_SOLID;
              else if (y < 10) {
                type = CELL_POROUS_MESH;
              const overFilter = x >= 8 * CASE_X_SCALE && x <= 412 * CASE_X_SCALE && z >= 20 && z <= 170;
                dyDrag += overFilter ? 4.8 * filt + 1.5 / meshPor : 0.8;
              }
            }
          }

          // Top slim exhaust zone (x = 36..284, y = 260..290, z = 34..154) & roof mesh / steel deck
          if (type === CELL_AIR && y >= 260 && x >= 32 && x <= 388) {
            if (z >= 34 && z <= 154 && x <= 284) {
              for (let f = 0; f < 2; f++) {
                if (Math.hypot(x - TOP_FAN_X[f], z - 94) <= 58) {
                  this.topZone[idx] = f;
                }
              }
              if (y >= 270 && y < 280 && this.topZone[idx] < 0) {
                type = CELL_SOLID;
              }
            }
            if (type === CELL_AIR && y >= 280) {
              type = CELL_POROUS_MESH;
              const overTopFans = x >= 36 && x <= 284 && z >= 34 && z <= 154;
              // Fan zone passes straight through roof mesh; outer steel deck has dual-layer resistance
              dyDrag += overTopFans ? 2.0 / meshPor : 10.5 / meshPor;
            }
          }

          // Passive mesh walls along boundaries (rear x=0, front x=415, far z=5, side z=185)
          if (type === CELL_AIR) {
            if (x >= 0 && x < 10 && y >= 50 && y < 260) {
              type = CELL_POROUS_MESH;
              const inGpuSlots = y < 92;
              dxDrag += (inGpuSlots ? 16 : 6.5) / meshPor;
            } else if (x >= CASE_FRONT_MM - 10) {
              type = CELL_POROUS_MESH;
              dxDrag += 4.2 / meshPor;
            } else if (z < 10 || z >= 180) {
              type = CELL_POROUS_MESH;
              dzDrag += 4.8 / meshPor;
            }
          }

          this.cellType[idx] = type;
          this.dragX[idx] = dxDrag;
          this.dragY[idx] = dyDrag;
          this.dragZ[idx] = dzDrag;
        }
      }
    }

    this.rebuildFaceMasks(meshPor, filt);
    this.rebuildTopology();
  }

  private rebuildFaceMasks(meshPor: number, filt: number) {
    const baseOpenCond = clamp(0.45 * meshPor, 0.12, 0.95);
    const radCond = 0.55;
    const gpuFinCond = 0.72;

    const cellPermeability = (t: number): number => {
      if (t === CELL_SOLID || t === CELL_AMBIENT) return 0;
      if (t === CELL_POROUS_RAD) return radCond;
      if (t === CELL_POROUS_GPU_FINS) return gpuFinCond;
      if (t === CELL_POROUS_MESH) return clamp(0.55 * meshPor / (0.65 + 0.35 * filt), 0.14, 0.95);
      return 1.0;
    };

    // X-faces
    for (let k = 0; k < GRID_NZ; k++) {
      for (let j = 0; j < GRID_NY; j++) {
        for (let i = 0; i <= GRID_NX; i++) {
          const fi = uIndex(i, j, k);
          const left = i > 0 ? this.cellType[cellIndex(i - 1, j, k)] : CELL_AMBIENT;
          const right = i < GRID_NX ? this.cellType[cellIndex(i, j, k)] : CELL_AMBIENT;
          if (left === CELL_SOLID || right === CELL_SOLID || (left === CELL_AMBIENT && right === CELL_AMBIENT)) {
            this.condX[fi] = 0;
            this.ambX[fi] = 0;
          } else if (left === CELL_AMBIENT || right === CELL_AMBIENT) {
            const inner = left === CELL_AMBIENT ? right : left;
            // Rear I/O slots (y = 50..92) have tighter opening than front mesh
            const slotScale = i <= 2 && j >= 5 && j <= 9 ? 0.35 : 0.85;
            this.condX[fi] = cellPermeability(inner) * baseOpenCond * slotScale;
            this.ambX[fi] = left === CELL_AMBIENT ? 1 : 2;
          } else {
            this.condX[fi] = Math.min(cellPermeability(left), cellPermeability(right));
            this.ambX[fi] = 0;
          }
        }
      }
    }

    // Y-faces
    for (let k = 0; k < GRID_NZ; k++) {
      for (let j = 0; j <= GRID_NY; j++) {
        for (let i = 0; i < GRID_NX; i++) {
          const fi = vIndex(i, j, k);
          const bot = j > 0 ? this.cellType[cellIndex(i, j - 1, k)] : CELL_AMBIENT;
          const top = j < GRID_NY ? this.cellType[cellIndex(i, j, k)] : CELL_AMBIENT;
          if (bot === CELL_SOLID || top === CELL_SOLID || (bot === CELL_AMBIENT && top === CELL_AMBIENT)) {
            this.condY[fi] = 0;
            this.ambY[fi] = 0;
          } else if (bot === CELL_AMBIENT || top === CELL_AMBIENT) {
            const inner = bot === CELL_AMBIENT ? top : bot;
            const floorFilterDrop = j === 0 && i >= 3 && i <= 42 ? clamp(1 / (0.65 + 0.35 * filt), 0.35, 1.1) : 1.0;
            this.condY[fi] = cellPermeability(inner) * clamp(0.75 * meshPor, 0.25, 1.0) * floorFilterDrop;
            this.ambY[fi] = bot === CELL_AMBIENT ? 1 : 2;
            if (j === 0) {
              const x = X_MIN_MM + (i + 0.5) * 10;
              const z = (k + 0.5) * 10;
              const length = nearestFloorEdge(x, z).distanceMm / 1000;
              const gap = DESK_GAP_MM / 1000;
              // Parallel-plate viscous loss. Mean sideways speed grows with the
              // tributary path length, approximately |vNormal| * length / (2 * gap).
              this.deskGapDrag[i + GRID_NX * k] = 6 * AIR_KINEMATIC_VISCOSITY * length ** 2 / (GRID_DX * gap ** 3);
            }
          } else {
            this.condY[fi] = Math.min(cellPermeability(bot), cellPermeability(top));
            this.ambY[fi] = 0;
          }
        }
      }
    }

    // Z-faces
    for (let k = 0; k <= GRID_NZ; k++) {
      for (let j = 0; j < GRID_NY; j++) {
        for (let i = 0; i < GRID_NX; i++) {
          const fi = wIndex(i, j, k);
          const back = k > 0 ? this.cellType[cellIndex(i, j, k - 1)] : CELL_AMBIENT;
          const front = k < GRID_NZ ? this.cellType[cellIndex(i, j, k)] : CELL_AMBIENT;
          if (back === CELL_SOLID || front === CELL_SOLID || (back === CELL_AMBIENT && front === CELL_AMBIENT)) {
            this.condZ[fi] = 0;
            this.ambZ[fi] = 0;
          } else if (back === CELL_AMBIENT || front === CELL_AMBIENT) {
            const inner = back === CELL_AMBIENT ? front : back;
            const x = X_MIN_MM + (i + 0.5) * 10 - RADIATOR_X_SHIFT_MM;
            const isSideFilterArea = k === GRID_NZ && x >= 30 && x <= 390 && j >= 12 && j <= 24;
            const fDrop = isSideFilterArea ? clamp(1 / (0.6 + 0.45 * filt), 0.3, 1.1) : baseOpenCond;
            this.condZ[fi] = cellPermeability(inner) * fDrop;
            this.ambZ[fi] = back === CELL_AMBIENT ? 1 : 2;
          } else {
            this.condZ[fi] = Math.min(cellPermeability(back), cellPermeability(front));
            this.ambZ[fi] = 0;
          }
        }
      }
    }
  }

  private rebuildTopology() {
    const cells: number[] = [];
    const openings: BoundaryFace[] = [];
    this.fanFacesY.fill(-1);
    this.fanFacesZ.fill(-1);
    for (const disk of this.fanDisks) disk.faces.length = 0;
    for (let k = 0; k < GRID_NZ; k++) {
      const z = (k + 0.5) * 10;
      for (let j = 0; j < GRID_NY; j++) {
        const y = (j + 0.5) * 10;
        for (let i = 0; i < GRID_NX; i++) {
          const x = X_MIN_MM + (i + 0.5) * 10;
          const c = cellIndex(i, j, k);
          if (!isFluid(this.cellType[c])) {
            this.p[c] = 0;
            this.div[c] = 0;
            this.temp[c] = this.field.ambientC;
            continue;
          }
          cells.push(c);
          const left = uIndex(i, j, k), right = left + 1;
          const bottom = vIndex(i, j, k), top = bottom + GRID_NX;
          const back = wIndex(i, j, k), front = back + GRID_NX * GRID_NY;
          if (this.ambX[left]) openings.push({ axis: 0, index: left, sign: -1, x: x - 4, y, z });
          if (this.ambX[right]) openings.push({ axis: 0, index: right, sign: 1, x: x + 4, y, z });
          if (this.ambY[bottom]) openings.push({ axis: 1, index: bottom, sign: -1, x, y: y - 4, z });
          if (this.ambY[top]) openings.push({ axis: 1, index: top, sign: 1, x, y: y + 4, z });
          if (this.ambZ[back]) openings.push({ axis: 2, index: back, sign: -1, x, y, z: z - 4 });
          if (this.ambZ[front]) openings.push({ axis: 2, index: front, sign: 1, x, y, z: z + 4 });

          if (j > 0 && this.condY[bottom] > 0 && !this.ambY[bottom]) {
            const other = c - GRID_NX;
            let disk = -1;
            if (j === 1 || j === 2) disk = Math.max(this.botZone[c], this.botZone[other]);
            else if (j === 27 || j === 28) {
              const zone = Math.max(this.topZone[c], this.topZone[other]);
              if (zone >= 0) disk = 3 + zone;
            } else if (j === 5 || j === 6) {
              const zone = Math.max(this.gpuZone[c], this.gpuZone[other]);
              if (zone >= 0) disk = 5 + zone;
            }
            if (disk >= 0) {
              this.fanFacesY[bottom] = disk;
              if (j === 2 || j === 28 || j === 5) this.fanDisks[disk].faces.push(bottom);
            }
          }
          if ((k === 16 || k === 17) && this.condZ[back] > 0) {
            const zone = Math.max(this.rsZone[c], this.rsZone[c - GRID_NX * GRID_NY]);
            if (zone >= 0) {
              const disk = 8 + zone;
              this.fanFacesZ[back] = disk;
              if (k === 17) this.fanDisks[disk].faces.push(back);
            }
          }
        }
      }
    }
    this.cells = Uint32Array.from(cells);
    this.openings = openings;
    this.pressure.rebuild(this.cells, [this.condX, this.condY, this.condZ], [this.ambX, this.ambY, this.ambZ]);
    this.thermal.rebuild(this.field, this.cells);
  }

  getFieldSnapshot(): AirflowSnapshot {
    const faces = [this.u, this.v, this.w];
    const inlets: number[] = [];
    const roomVents: number[] = [];
    let cumulative = 0;
    let cumulativeRoom = 0;
    for (const { axis, index, sign, x, y, z } of this.openings) {
      const speed = sign * faces[axis][index];
      if (speed < 0) {
        cumulative -= speed * FACE_AREA;
        inlets.push(x, y, z, axis, cumulative);
      }
      if (Math.abs(speed) < 0.015) continue;
      const cell = gridCellAt(x, y, z);
      cumulativeRoom += Math.abs(speed) * FACE_AREA;
      roomVents.push(x + (axis === 0 ? 2 * sign : 0), y + (axis === 1 ? 2 * sign : 0),
        z + (axis === 2 ? 2 * sign : 0), axis, sign, speed,
        speed > 0 ? this.temp[cell] : this.field.ambientC, cumulativeRoom);
    }
    return {
      ...this.field,
      cellType: this.cellType.slice(),
      u: this.u.slice(), v: this.v.slice(), w: this.w.slice(),
      p: this.p.slice(), temp: this.temp.slice(), inlets: Float32Array.from(inlets), roomVents: Float32Array.from(roomVents),
    };
  }

  sampleField(x: number, y: number, z: number) {
    const c = gridCellAt(x, y, z);
    const isAir = c >= 0 && isFluid(this.cellType[c]);
    const velocity = new Float32Array(3);
    if (isAir) sampleVelocity(this.field, x, y, z, velocity);
    return {
      vx: velocity[0], vy: velocity[1], vz: velocity[2],
      tempC: isAir ? sampleAirScalar(this.field, this.temp, x, y, z) : this.field.ambientC,
      pressurePa: isAir ? sampleAirScalar(this.field, this.p, x, y, z) : 0,
    };
  }

  private getReportedReadings(faults: SimulationFaults): SensorReadings {
    const t = this.thermal.temperatures();
    return {
      ...t,
      cpu: faults.loseCpuSensor ? null : t.cpu,
      edge: faults.loseGpuSensor ? null : t.edge,
      hotspot: faults.loseGpuSensor ? null : t.hotspot,
      vram: faults.loseGpuSensor ? null : t.vram,
    };
  }

  private updateFanPressure(density: number) {
    this.fanDisks.forEach(({ bank, faces }, disk) => {
      const config = FAN_CURVES[bank];
      const ratio = this.rpms[bank] / config.rpm;
      const side = bank === 'radiator';
      const velocity = side ? this.w : this.v;
      const sign = side ? -1 : 1;
      let referenceCfm = 0;
      if (ratio > 0) {
        for (const f of faces) referenceCfm += sign * velocity[f];
        referenceCfm *= FACE_AREA * M3S_TO_CFM / ratio;
      }
      // Fan affinity laws, with the pressure jump distributed over two grid faces.
      this.fanPressure[disk] = ratio > 0
        ? sign * MMH2O_TO_PA * interpolateCurve(config.points, Math.max(0, referenceCfm)) * ratio ** 2 * density / 1.2
        : 0;
      this.fanDrag[disk] = ratio > 0 ? 0 : config.stoppedDrag;
    });
  }

  private applyFanMomentumAndDrag(dt: number, density: number) {
    this.updateFanPressure(density);
    const fanAcceleration = dt / (density * 2 * GRID_DX);
    const buoyancy = 9.81 / (this.field.ambientC + 273.15);
    // Upwind momentum predictor followed by a pressure projection.
    this.uTmp.set(this.u);
    this.vTmp.set(this.v);
    this.wTmp.set(this.w);

    const advection = dt / GRID_DX;
    const viscosity = AIR_KINEMATIC_VISCOSITY * dt / GRID_DX ** 2;

    // Update U (X-faces, including ambient boundaries i=0, NX and rear x=0 vents)
    for (let k = 0; k < GRID_NZ; k++) {
      for (let j = 0; j < GRID_NY; j++) {
        for (let i = 0; i <= GRID_NX; i++) {
          const fi = uIndex(i, j, k);
          if (this.condX[fi] === 0) {
            this.u[fi] = 0;
            continue;
          }
          if (this.ambX[fi] !== 0) {
            const inner = this.ambX[fi] === 1 ? cellIndex(i, j, k) : cellIndex(i - 1, j, k);
            const uOld = this.uTmp[fi];
            const drag = Math.max(1.2, this.dragX[inner]);
            this.u[fi] = uOld / (1 + dt * drag * (1 + 0.65 * Math.abs(uOld)));
            continue;
          }
          const cL = cellIndex(i - 1, j, k);
          const cR = cellIndex(i, j, k);
          const uOld = this.uTmp[fi];
          const vAvg =
            0.25 *
            (this.vTmp[vIndex(i - 1, j, k)] +
              this.vTmp[vIndex(i, j, k)] +
              this.vTmp[vIndex(i - 1, j + 1, k)] +
              this.vTmp[vIndex(i, j + 1, k)]);
          const wAvg =
            0.25 *
            (this.wTmp[wIndex(i - 1, j, k)] +
              this.wTmp[wIndex(i, j, k)] +
              this.wTmp[wIndex(i - 1, j, k + 1)] +
              this.wTmp[wIndex(i, j, k + 1)]);

          // Upwind advection
          const xm = this.uTmp[uIndex(Math.max(0, i - 1), j, k)], xp = this.uTmp[uIndex(Math.min(GRID_NX, i + 1), j, k)];
          const ym = this.uTmp[uIndex(i, Math.max(0, j - 1), k)], yp = this.uTmp[uIndex(i, Math.min(GRID_NY - 1, j + 1), k)];
          const zm = this.uTmp[uIndex(i, j, Math.max(0, k - 1))], zp = this.uTmp[uIndex(i, j, Math.min(GRID_NZ - 1, k + 1))];
          const uAdv = uOld
            - advection * (upwind(uOld, xm, xp, uOld) + upwind(uOld, ym, yp, vAvg) + upwind(uOld, zm, zp, wAvg))
            + viscosity * (xm + xp + ym + yp + zm + zp - 6 * uOld);
          const drag = 0.5 * (this.dragX[cL] + this.dragX[cR]);
          this.u[fi] = uAdv / (1 + dt * drag * (1 + 0.65 * Math.abs(uOld)));
        }
      }
    }

    // Update V (Y-faces: bottom, top and GPU fan disks and Boussinesq buoyancy).
    for (let k = 0; k < GRID_NZ; k++) {
      for (let j = 0; j <= GRID_NY; j++) {
        for (let i = 0; i < GRID_NX; i++) {
          const fi = vIndex(i, j, k);
          if (this.condY[fi] === 0) {
            this.v[fi] = 0;
            continue;
          }
          if (this.ambY[fi] !== 0) {
            const inner = this.ambY[fi] === 1 ? cellIndex(i, j, k) : cellIndex(i, j - 1, k);
            const vOld = this.vTmp[fi];
            const drag = Math.max(1.2, this.dragY[inner]);
            const desk = j === 0 ? this.deskGapDrag[i + GRID_NX * k] : 0;
            this.v[fi] = vOld / (1 + dt * (desk + drag * (1 + 0.65 * Math.abs(vOld))));
            continue;
          }
          const cB = cellIndex(i, j - 1, k);
          const cT = cellIndex(i, j, k);
          const vOld = this.vTmp[fi];
          const uAvg =
            0.25 *
            (this.uTmp[uIndex(i, j - 1, k)] +
              this.uTmp[uIndex(i + 1, j - 1, k)] +
              this.uTmp[uIndex(i, j, k)] +
              this.uTmp[uIndex(i + 1, j, k)]);
          const wAvg =
            0.25 *
            (this.wTmp[wIndex(i, j - 1, k)] +
              this.wTmp[wIndex(i, j, k)] +
              this.wTmp[wIndex(i, j - 1, k + 1)] +
              this.wTmp[wIndex(i, j, k + 1)]);

          const xm = this.vTmp[vIndex(Math.max(0, i - 1), j, k)], xp = this.vTmp[vIndex(Math.min(GRID_NX - 1, i + 1), j, k)];
          const ym = this.vTmp[vIndex(i, Math.max(0, j - 1), k)], yp = this.vTmp[vIndex(i, Math.min(GRID_NY, j + 1), k)];
          const zm = this.vTmp[vIndex(i, j, Math.max(0, k - 1))], zp = this.vTmp[vIndex(i, j, Math.min(GRID_NZ - 1, k + 1))];
          let vAdv = vOld
            - advection * (upwind(vOld, xm, xp, uAvg) + upwind(vOld, ym, yp, vOld) + upwind(vOld, zm, zp, wAvg))
            + viscosity * (xm + xp + ym + yp + zm + zp - 6 * vOld);

          const dT = 0.5 * (this.temp[cB] + this.temp[cT]) - this.field.ambientC;
          vAdv += dt * buoyancy * dT;
          const disk = this.fanFacesY[fi];
          const drag = 0.5 * (this.dragY[cB] + this.dragY[cT]) + (disk >= 0 ? this.fanDrag[disk] : 0);
          if (disk >= 0) vAdv += fanAcceleration * this.fanPressure[disk];
          this.v[fi] = vAdv / (1 + dt * drag * (1 + 0.65 * Math.abs(vOld)));
        }
      }
    }

    // Update W (Z-faces: Corsair RS120 side intake pushing -Z)
    for (let k = 0; k <= GRID_NZ; k++) {
      for (let j = 0; j < GRID_NY; j++) {
        for (let i = 0; i < GRID_NX; i++) {
          const fi = wIndex(i, j, k);
          if (this.condZ[fi] === 0) {
            this.w[fi] = 0;
            continue;
          }
          if (this.ambZ[fi] !== 0) {
            const inner = this.ambZ[fi] === 1 ? cellIndex(i, j, k) : cellIndex(i, j, k - 1);
            const wOld = this.wTmp[fi];
            const drag = Math.max(1.2, this.dragZ[inner]);
            this.w[fi] = wOld / (1 + dt * drag * (1 + 0.65 * Math.abs(wOld)));
            continue;
          }
          const cBack = cellIndex(i, j, k - 1);
          const cFront = cellIndex(i, j, k);
          const wOld = this.wTmp[fi];
          const uAvg =
            0.25 *
            (this.uTmp[uIndex(i, j, k - 1)] +
              this.uTmp[uIndex(i + 1, j, k - 1)] +
              this.uTmp[uIndex(i, j, k)] +
              this.uTmp[uIndex(i + 1, j, k)]);
          const vAvg =
            0.25 *
            (this.vTmp[vIndex(i, j, k - 1)] +
              this.vTmp[vIndex(i, j + 1, k - 1)] +
              this.vTmp[vIndex(i, j, k)] +
              this.vTmp[vIndex(i, j + 1, k)]);

          const xm = this.wTmp[wIndex(Math.max(0, i - 1), j, k)], xp = this.wTmp[wIndex(Math.min(GRID_NX - 1, i + 1), j, k)];
          const ym = this.wTmp[wIndex(i, Math.max(0, j - 1), k)], yp = this.wTmp[wIndex(i, Math.min(GRID_NY - 1, j + 1), k)];
          const zm = this.wTmp[wIndex(i, j, Math.max(0, k - 1))], zp = this.wTmp[wIndex(i, j, Math.min(GRID_NZ, k + 1))];
          let wAdv = wOld
            - advection * (upwind(wOld, xm, xp, uAvg) + upwind(wOld, ym, yp, vAvg) + upwind(wOld, zm, zp, wOld))
            + viscosity * (xm + xp + ym + yp + zm + zp - 6 * wOld);

          const disk = this.fanFacesZ[fi];
          const drag = 0.5 * (this.dragZ[cBack] + this.dragZ[cFront]) + (disk >= 0 ? this.fanDrag[disk] : 0);
          if (disk >= 0) wAdv += fanAcceleration * this.fanPressure[disk];
          this.w[fi] = wAdv / (1 + dt * drag * (1 + 0.65 * Math.abs(wOld)));
        }
      }
    }
  }

  private relaxAirflow(density: number, passes: number) {
    for (let pass = 0; pass < passes; pass++) {
      let maxU = 0, maxV = 0, maxW = 0;
      for (let f = 0; f < this.u.length; f++) maxU = Math.max(maxU, Math.abs(this.u[f]));
      for (let f = 0; f < this.v.length; f++) maxV = Math.max(maxV, Math.abs(this.v[f]));
      for (let f = 0; f < this.w.length; f++) maxW = Math.max(maxW, Math.abs(this.w[f]));
      const dt = Math.min(0.0035, 0.75 * GRID_DX / Math.max(0.01, maxU + maxV + maxW));
      this.applyFanMomentumAndDrag(dt, density);
      this.pressure.project(
        this.field, this.cells, [this.condX, this.condY, this.condZ], [this.ambX, this.ambY, this.ambZ],
        density, dt, this.simTime === 0 && pass === 0 ? 100 : 60,
      );
    }
  }

  private computeMetricsSnapshot(inputs: SimulationInputs): CFDMetrics {
    const reported = this.getReportedReadings(inputs.faults);
    const { duties, rpms } = this;
    const faceArea = FACE_AREA;
    let radRear = 0;
    let radMid = 0;
    let radFront = 0;
    let botTotal = 0;
    let botBypass = 0;
    let topRear = 0;
    let topCenter = 0;
    let gpuScreen = 0;
    let gpuSide = 0;
    let rearBleed = 0;
    let frontBleed = 0;
    let netIn = 0;
    let netOut = 0;
    let maxDiv = 0;

    let pSum = 0;
    let pCount = 0;
    let pGpuSum = 0;
    let pGpuCnt = 0;
    let pTopSum = 0;
    let pTopCnt = 0;
    let pHoseSum = 0;
    let pHoseCnt = 0;

    // 1. Exterior boundary mass balance across every ambient-adjacent face
    for (let k = 0; k < GRID_NZ; k++) {
      for (let j = 0; j < GRID_NY; j++) {
        for (let i = 0; i < GRID_NX; i++) {
          const idx = cellIndex(i, j, k);
          const ct = this.cellType[idx];
          if (ct === CELL_SOLID || ct === CELL_AMBIENT) continue;
          const x = X_MIN_MM + (i + 0.5) * 10;
          const y = Y_MIN_MM + (j + 0.5) * 10;
          const z = Z_MIN_MM + (k + 0.5) * 10;

          this.div[idx] = (
            this.u[uIndex(i + 1, j, k)] - this.u[uIndex(i, j, k)]
            + this.v[vIndex(i, j + 1, k)] - this.v[vIndex(i, j, k)]
            + this.w[wIndex(i, j, k + 1)] - this.w[wIndex(i, j, k)]
          ) / GRID_DX;
          maxDiv = Math.max(maxDiv, Math.abs(this.div[idx]));
          pSum += this.p[idx];
          pCount++;

          if (y >= 15 && y <= 48 && x >= 15 && x <= 295 && z >= 25 && z <= 145) {
            pGpuSum += this.p[idx];
            pGpuCnt++;
          }
          if (y >= 245 && y <= 270 && x >= 35 && x <= 280 && z >= 35 && z <= 150) {
            pTopSum += this.p[idx];
            pTopCnt++;
          }
          if (x >= 40 && x <= 145 && y >= 170 && y <= 245 && z >= 45 && z <= 125) {
            pHoseSum += this.p[idx];
            pHoseCnt++;
          }

          // Radiator outlet plane at k = 13 (w points -Z into case)
          if (ct === CELL_POROUS_RAD && k === 13) {
            const q = -this.w[wIndex(i, j, 13)] * faceArea;
            if (x < 150 + RADIATOR_X_SHIFT_MM) radRear += q;
            else if (x < 270 + RADIATOR_X_SHIFT_MM) radMid += q;
            else radFront += q;
          }

          // Bottom fan outlet plane at j = 3 (y = 30 mm)
          if (j === 3 && this.botZone[cellIndex(i, 2, k)] >= 0) {
            const q = this.v[vIndex(i, 3, k)] * faceArea;
            botTotal += q;
            if (x >= 300) botBypass += q;
          }

          // Top exhaust outlet plane at j = 28 (y = 280 mm)
          if (j === 28 && this.topZone[cellIndex(i, 27, k)] >= 0) {
            const q = this.v[vIndex(i, 28, k)] * faceArea;
            if (x < 160) topRear += q;
            else topCenter += q;
          }

          // GPU Screen Cooling outlet at y = 90 mm (x = 237..286, z = 38..121).
          if (j === 9 && x >= 237 && x <= 286 && z >= 38 && z <= 121) {
            gpuScreen += Math.max(0, this.v[vIndex(i, 9, k)]) * faceArea;
          }

          // GPU lateral fin discharge through the two faces of the porous fin bank.
          if (ct === CELL_POROUS_GPU_FINS && y >= 55 && y <= 88 && x >= 15 && x <= 285) {
            if (k === 13) gpuSide += Math.max(0, this.w[wIndex(i, j, 14)]) * faceArea;
            if (k === 1) gpuSide += Math.max(0, -this.w[wIndex(i, j, 1)]) * faceArea;
          }

        }
      }
    }

    const velocities = [this.u, this.v, this.w];
    for (const { axis, index, sign, x } of this.openings) {
      const q = sign * velocities[axis][index] * faceArea;
      if (q > 0) netOut += q;
      else netIn -= q;
      if (axis === 0 && sign < 0 && x < 10) rearBleed += q;
      if (axis === 0 && sign > 0 && x >= CASE_FRONT_MM - 6) frontBleed += q;
    }

    const radTotal = radRear + radMid + radFront;
    const topTotal = topRear + topCenter;

    return {
      simTimeSec: this.simTime,
      physicalTemps: this.thermal.temperatures(),
      reportedReadings: reported,
      coolantC: this.thermal.coolantC,
      duties,
      rpms,
      flowsCfm: {
        radiator: radTotal * M3S_TO_CFM,
        radiatorRear: radRear * M3S_TO_CFM,
        radiatorMid: radMid * M3S_TO_CFM,
        radiatorFront: radFront * M3S_TO_CFM,
        bottom: botTotal * M3S_TO_CFM,
        bottomBypass: botBypass * M3S_TO_CFM,
        top: topTotal * M3S_TO_CFM,
        topRear: topRear * M3S_TO_CFM,
        topCenter: topCenter * M3S_TO_CFM,
        gpuScreenCooling: gpuScreen * M3S_TO_CFM,
        gpuSideFins: gpuSide * M3S_TO_CFM,
        rearPassiveBleed: rearBleed * M3S_TO_CFM,
        frontPassiveBleed: frontBleed * M3S_TO_CFM,
        netIntake: netIn * M3S_TO_CFM,
        netExhaust: netOut * M3S_TO_CFM,
        balanceErrorCfm: Math.abs(netIn - netOut) * M3S_TO_CFM,
      },
      pressuresPa: {
        caseMean: pCount > 0 ? pSum / pCount : 0,
        gpuPlenum: pGpuCnt > 0 ? pGpuSum / pGpuCnt : 0,
        topPlenum: pTopCnt > 0 ? pTopSum / pTopCnt : 0,
        hosePocket: pHoseCnt > 0 ? pHoseSum / pHoseCnt : 0,
      },
      maxDivergence: maxDiv,
      heatBalance: this.heatBalance,
    };
  }


  private effectiveCpuWatts(inputs: SimulationInputs) {
    return inputs.cpuWatts + (inputs.faults.burstActive ? 42 : 0);
  }

  private refreshFanCommands(inputs: SimulationInputs, dt: number, steady: boolean) {
    this.commands = this.runtime.step(PROFILES[inputs.profileId], this.getReportedReadings(inputs.faults), dt, steady);
  }

  private updateActuators(inputs: SimulationInputs) {
    // The GPU driver has its own temperature control. Model separate start/stop points
    // around 50°C to represent Zero RPM without numerical chatter.
    this.gpuSpinning = !inputs.gpuZeroRpm || this.thermal.hotspotC >= (this.gpuSpinning ? 47 : 53);
    const gpu = this.gpuSpinning ? gpuCurveDuty(inputs.profileId, this.thermal.hotspotC, false) : 0;
    const systemDcW = this.effectiveCpuWatts(inputs) + inputs.gpuWatts + AUXILIARY_DC_W;
    const psu = systemDcW > 340 ? clamp(20 + (systemDcW - 340) / 510 * 80, 20, 100) : 0;
    this.duties = {
      ...this.commands,
      top: inputs.faults.stallTopFans ? 0 : this.commands.top,
      bottom: inputs.faults.stallBottomFans ? 0 : this.commands.bottom,
      gpu,
      psu,
    };
    const d = this.duties;
    this.rpms = {
      radiator: interpolateCurve(RPM_CALIBRATION.radiator, d.radiator),
      top: interpolateCurve(RPM_CALIBRATION.top, d.top),
      bottom: interpolateCurve(RPM_CALIBRATION.bottom, d.bottom),
      pump: interpolateCurve(RPM_CALIBRATION.pump, d.pump),
      gpu: interpolateCurve(RPM_CALIBRATION.gpu, d.gpu),
      psu: psu > 0 ? 750 + 22.5 * psu : 0,
    };
  }

  /**
   * Advances the thermal network and air enthalpy through the requested time.
   * Momentum is relaxed on the faster airflow time scale and held during each thermal interval.
   */
  step(inputs: SimulationInputs, dtSeconds = 0.25, options?: { steadyFan?: boolean; fluidSubsteps?: number }): CFDMetrics {
    if (!(dtSeconds > 0) || !Number.isFinite(dtSeconds)) return this.lastMetrics;
    this.field.ambientC = inputs.ambientC;
    this.rebuildGeometry(inputs.uncertainties);
    const density = 101325 / (287.05 * (273.15 + inputs.ambientC));
    if (this.controlProfile !== inputs.profileId) {
      this.runtime.reset();
      this.controlProfile = inputs.profileId;
      this.refreshFanCommands(inputs, 0, true);
    }
    const faultKey = Number(inputs.faults.loseCpuSensor) + ':' + Number(inputs.faults.loseGpuSensor);
    let remaining = dtSeconds;

    while (remaining > 1e-9) {
      if (this.controllerElapsed >= CONTROLLER_INTERVAL - 1e-9 || options?.steadyFan || this.controlFaultKey !== faultKey) {
        this.refreshFanCommands(inputs, this.controllerElapsed, Boolean(options?.steadyFan));
        this.controllerElapsed = 0;
        this.controlFaultKey = faultKey;
      }
      const dt = Math.min(remaining, CONTROLLER_INTERVAL - this.controllerElapsed);
      this.updateActuators(inputs);
      this.relaxAirflow(density, options?.fluidSubsteps ?? (this.simTime === 0 ? 10 : 4));
      this.heatBalance = this.thermal.advance(
        dt, this.field, this.cells, [this.ambX, this.ambY, this.ambZ], density,
        this.effectiveCpuWatts(inputs), inputs.gpuWatts, this.rpms.pump, this.rpms.psu,
      );
      this.controllerElapsed += dt;
      this.simTime += dt;
      remaining -= dt;
    }
    this.lastMetrics = this.computeMetricsSnapshot(inputs);
    return this.lastMetrics;
  }

  /** Offline coarse soak with settled controller targets. */
  equilibrate(inputs: SimulationInputs, thermalIterations = 32): CFDMetrics {
    for (let iter = 0; iter < thermalIterations; iter++) {
      this.step(inputs, 1, { steadyFan: true });
    }
    return this.lastMetrics;
  }

  getMetrics(): CFDMetrics {
    return this.lastMetrics;
  }

  reset(ambientC = 25, inputs: SimulationInputs = { ...INITIAL_INPUTS, ambientC }) {
    this.runtime.reset();
    this.u.fill(0);
    this.v.fill(0);
    this.w.fill(0);
    this.p.fill(0);
    this.div.fill(0);
    this.temp.fill(ambientC);
    this.field.ambientC = ambientC;
    this.thermal.reset(ambientC);
    this.rebuildGeometry(inputs.uncertainties);
    this.simTime = 0;
    this.controllerElapsed = 0;
    this.controlProfile = inputs.profileId;
    this.controlFaultKey = Number(inputs.faults.loseCpuSensor) + ':' + Number(inputs.faults.loseGpuSensor);
    this.gpuSpinning = false;
    this.heatBalance = EMPTY_HEAT_BALANCE;
    this.refreshFanCommands(inputs, 0, true);
    this.updateActuators(inputs);
    this.lastMetrics = this.computeMetricsSnapshot(inputs);
  }

  extractSlice(axis: SliceAxis, fraction: number, metric: SliceMetric): SliceTextureData {
    return extractAirSlice(this.field, axis, fraction, metric);
  }
}
