import {
  AERODECK_FAN_CENTERS, AERODECK_FAN_START_MM, AERODECK_ROOF_IO_Y, AERODECK_Y0, AERODECK_Y1,
  BOTTOM_FAN_CENTERS, BOTTOM_FAN_START_MM, BOTTOM_FAN_WIDTH_MM, CASE_FRONT_MM, CASE_X_SCALE,
  CaseLayoutId, DESK_GAP_MM, GPU_TOP_CABLE_SOLID_BOUNDS, GPU_TOP_CABLE_WAKE_BOUNDS, HOSE_PATH,
  PSU_SIDE_CABLE_BOUNDS, PSU_X_SHIFT_MM, RADIATOR_X_SHIFT_MM,
  VERTICAL_CASE_DEPTH_MM, VERTICAL_DESK_GAP_MM, VERTICAL_TABLE_Y_MM, Vec3, clamp, nearestFloorEdge, toHorizontalCoords,
} from '@/lib/caseGeometry';
import {
  type ControlKey,
  FanControlOutput,
  FanControlRuntime,
  type ProfileDefinition,
  ProfileId,
  RPM_CALIBRATION,
  SensorReadings,
  getProfile,
  gpuCurveDuty,
  interpolateCurve,
} from '@/lib/fanProfiles';
import { type BottomFanMod, CHASSIS_FAN_BANKS, ratedFanRpm, type ChassisFanBank, type FanDirection, type FanHardwareOverrides, type RadiatorDirection } from '@/lib/fanHardware';
import {
  AirflowSnapshot, CELL_AIR, CELL_AMBIENT, CELL_POROUS_GPU_FINS, CELL_POROUS_MESH, CELL_POROUS_RAD, CELL_SOLID,
  GRID_DX, GRID_NX, GRID_NY, GRID_NZ, GRID_TOTAL, GridBounds, HORIZONTAL_GRID_BOUNDS,
  MAX_GRID_TOTAL, SliceAxis, SliceMetric, SliceTextureData, VERTICAL_AERODECK_GRID_BOUNDS,
  cellIndex, extractAirSlice, gridBoundsForLayout, gridCellAt, isFluid, sampleAirScalar, sampleVelocity,
  uIndex, vIndex, wIndex,
} from './airflowField';
import { estimateCoolingPower } from './coolingComparison';
import { PressureProjector } from './pressureProjector';
import { AUXILIARY_DC_W, EMPTY_HEAT_BALANCE, IDLE_CPU_W, LIGHT_CPU_W, HeatBalance, ThermalModel } from './thermalModel';
import type { GpuAirSummary, GpuThermalBackend } from './gpuThermalSolver';

export {
  CELL_AIR, CELL_AMBIENT, CELL_POROUS_GPU_FINS, CELL_POROUS_MESH, CELL_POROUS_RAD, CELL_SOLID,
  GRID_DX, GRID_NX, GRID_NY, GRID_NZ, GRID_TOTAL,
} from './airflowField';
export type { SliceAxis, SliceMetric, SliceTextureData } from './airflowField';

const MMH2O_TO_PA = 9.80665;
const M3S_TO_CFM = 2118.880003;
const FACE_AREA = GRID_DX ** 2;
const AIR_KINEMATIC_VISCOSITY = 1.55e-5;
const CONTROLLER_INTERVAL = 1; // Fan Control PWM slew is per update.

const MAX_U_LEN = Math.max(
  (HORIZONTAL_GRID_BOUNDS.nx + 1) * HORIZONTAL_GRID_BOUNDS.ny * HORIZONTAL_GRID_BOUNDS.nz,
  (VERTICAL_AERODECK_GRID_BOUNDS.nx + 1) * VERTICAL_AERODECK_GRID_BOUNDS.ny * VERTICAL_AERODECK_GRID_BOUNDS.nz,
);
const MAX_V_LEN = Math.max(
  HORIZONTAL_GRID_BOUNDS.nx * (HORIZONTAL_GRID_BOUNDS.ny + 1) * HORIZONTAL_GRID_BOUNDS.nz,
  VERTICAL_AERODECK_GRID_BOUNDS.nx * (VERTICAL_AERODECK_GRID_BOUNDS.ny + 1) * VERTICAL_AERODECK_GRID_BOUNDS.nz,
);
const MAX_W_LEN = Math.max(
  HORIZONTAL_GRID_BOUNDS.nx * HORIZONTAL_GRID_BOUNDS.ny * (HORIZONTAL_GRID_BOUNDS.nz + 1),
  VERTICAL_AERODECK_GRID_BOUNDS.nx * VERTICAL_AERODECK_GRID_BOUNDS.ny * (VERTICAL_AERODECK_GRID_BOUNDS.nz + 1),
);
const MAX_DESK_LEN = Math.max(
  HORIZONTAL_GRID_BOUNDS.nx * HORIZONTAL_GRID_BOUNDS.nz,
  VERTICAL_AERODECK_GRID_BOUNDS.nx * VERTICAL_AERODECK_GRID_BOUNDS.nz,
);

export type WorkloadPresetId =
  | 'idle' | 'light' | 'gpu' | 'cpu' | 'gaming' | 'gaming4k' | 'combined'
  | 'dota2' | 'valorant' | 'tarkov';

export interface PhysicsUncertainties {
  hoseObstruction: number; // 0.25..2.0 (1.0 nominal)
  filterDrag: number; // External radiator filter, 0.3..2.2 (1.0 nominal)
  floorFilterDrag?: number; // Defaults to filterDrag for the workbench's shared filter control.
  deskGapMm?: number; // Sub-grid tabletop clearance, 8 mm in the rendered geometry.
  gpuRecirculation: number; // lateral GPU fin resistance multiplier (1.0 nominal)
  meshPorosity: number; // 0.3..1.8 (1.0 nominal)
  dustBuildup?: number; // 0..1 (0 = clean, 1 = heavy filter + fin + mesh fouling)
  cableObstruction?: number; // 0..2.0 (1.0 nominal GPU-top & PSU-side cable pile)
}

export interface SimulationFaults {
  loseCpuSensor: boolean;
  loseGpuSensor: boolean;
  loseGpuHotspotOnly?: boolean;
  loseSsdSensor?: boolean;
  loseDimmSensor?: boolean;
  stallTopFans: boolean;
  stallBottomFans: boolean;
  stallRadiatorFans?: boolean;
  stallAerodeckFans?: boolean;
  stallPump?: boolean;
  burstActive: boolean;
}

export type ActuatorKey = ControlKey | 'gpu' | 'psu';

export interface ManualFanOverrides {
  channels?: Partial<Record<ActuatorKey, number>>;
  rotors?: Partial<Record<string, number>>;
}

export interface SimulationInputs {
  profileId: ProfileId;
  ambientC: number;
  cpuWatts: number;
  gpuWatts: number;
  gpuZeroRpm: boolean;
  uncertainties: PhysicsUncertainties;
  faults: SimulationFaults;
  manualFans?: ManualFanOverrides;
}

type FanSpeeds = {
  radiator: number;
  top: number;
  bottom?: number;
  pump: number;
  gpu: number;
  psu: number;
  aerodeck?: number;
};

export interface CFDDiagnostics {
  noiseDba: number;
  dustBuildup: number;
  unfilteredIntakeCfm: number;
  filteredIntakeCfm: number;
  dustIngressMgHr: number;
  filterLoadMgHr: number;
  backflowCfm: number;
  bypassPct: number;
  stagnantHotPct: number;
  meanAirTempC: number;
  maxAirTempC: number;
  hosePocketTempC: number;
  gpuIntakeTempC: number;
  cpuCoolantDeltaC: number;
  gpuHotspotDeltaC: number;
  negativePressurePa: number;
  cfmPerWatt: number;
  psuC: number;
  gpuHeatsinkC: number;
  caseShellTempC: number;
  caseAirRiseC: number;
  caseShellRiseC: number;
  coolantRiseC: number;
  psuRiseC: number;
  soakRateCPerMin: number;
  radAirAddedC: number;
  gpuAirAddedC: number;
  ssdAirAddedC: number;
  dimmAirAddedC: number;
}

export interface CFDMetrics {
  simTimeSec: number;
  caseLayout?: CaseLayoutId;
  radiatorDirection?: RadiatorDirection;
  topDirection?: FanDirection;
  bottomMod?: BottomFanMod;
  bottomSpacers?: boolean;
  fanHardware?: FanHardwareOverrides;
  fansStoppedByPwm?: ChassisFanBank[];
  physicalTemps: Record<'cpu' | 'edge' | 'hotspot' | 'vram' | 'ssd' | 'dimm1' | 'dimm3', number>;
  reportedReadings: SensorReadings;
  coolantC: number;
  duties: FanSpeeds;
  rpms: FanSpeeds;
  rotorDuties?: Record<string, number>;
  rotorRpms?: Record<string, number>;
  rotorFlowsCfm?: Record<string, number>;
  flowsCfm: {
    radiator: number;
    radiatorRear: number;
    radiatorMid: number;
    radiatorFront: number;
    bottom?: number;
    bottomBypass: number;
    aerodeck?: number;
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
  diagnostics: CFDDiagnostics;
}

export const WORKLOAD_PRESETS: Record<
  WorkloadPresetId,
  { label: string; cpuWatts: number; gpuWatts: number; note: string }
> = {
  idle: {
    label: 'Warm idle',
    cpuWatts: IDLE_CPU_W,
    gpuWatts: 18,
    note: 'Desktop idle with low CPU and GPU power.',
  },
  light: {
    label: 'Light desktop',
    cpuWatts: LIGHT_CPU_W,
    gpuWatts: 45,
    note: 'Browsing, media playback, and light 3D work.',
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
  gaming4k: {
    label: '4K gaming',
    cpuWatts: 72,
    gpuWatts: 270,
    note: 'GPU-heavy gaming scenario with an estimated 270 W GPU load.',
  },
  dota2: {
    label: '1080p Dota 2',
    cpuWatts: 65,
    gpuWatts: 110,
    note: 'Simulated teamfight with a moderate GPU load.',
  },
  valorant: {
    label: '1080p Valorant',
    cpuWatts: 55,
    gpuWatts: 75,
    note: 'Simulated high-refresh competitive play with a light GPU load.',
  },
  tarkov: {
    label: '1080p Escape from Tarkov',
    cpuWatts: 80,
    gpuWatts: 165,
    note: 'Simulated raid with a heavier CPU and GPU load.',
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
  dustBuildup: 0,
};

export const DEFAULT_FAULTS: SimulationFaults = {
  loseCpuSensor: false,
  loseGpuSensor: false,
  loseGpuHotspotOnly: false,
  loseSsdSensor: false,
  loseDimmSensor: false,
  stallTopFans: false,
  stallBottomFans: false,
  stallRadiatorFans: false,
  stallPump: false,
  burstActive: false,
};

const INITIAL_INPUTS: SimulationInputs = {
  profileId: 'alpha4', ambientC: 25, cpuWatts: IDLE_CPU_W, gpuWatts: 18, gpuZeroRpm: true,
  uncertainties: DEFAULT_UNCERTAINTIES, faults: DEFAULT_FAULTS,
};

// CPU and GPU die readings run 2 °C hot against the measured rig. This trims the
// reported metrics everywhere (workbench, benchmarker, profile comparison) while fan
// curves keep reading the raw solver nodes.
const DIE_TEMP_CALIBRATION_C = -2;

function calibrateDieTemp(value: number | null, ambientC: number) {
  return value === null ? null : Math.max(ambientC, value + DIE_TEMP_CALIBRATION_C);
}

function calibrateDieTemps(
  temps: Record<'cpu' | 'edge' | 'hotspot' | 'vram' | 'ssd' | 'dimm1' | 'dimm3', number>,
  ambientC: number,
) {
  return {
    ...temps,
    cpu: calibrateDieTemp(temps.cpu, ambientC)!,
    edge: calibrateDieTemp(temps.edge, ambientC)!,
    hotspot: calibrateDieTemp(temps.hotspot, ambientC)!,
    vram: calibrateDieTemp(temps.vram, ambientC)!,
  };
}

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
  aerodeck: {
    rpm: 3000,
    points: [[0, 6.9], [10, 5.95], [20, 5], [30, 4.12], [40, 3.65], [45, 3.55], [50, 3.26], [55, 2.88], [60, 2.3], [70, 1.08], [77, 0]],
    stoppedDrag: 70,
  },
  top: { rpm: 2015, points: [[0, 1.73], [50, 0]], stoppedDrag: 170 },
  gpu: { rpm: 3843, points: [[0, 3.26], [35, 0]], stoppedDrag: 32 },
} satisfies Record<string, { rpm: number; points: [number, number][]; stoppedDrag: number }>;

type FanBank = keyof typeof FAN_CURVES;
type BoundaryFace = {
  axis: 0 | 1 | 2;
  index: number;
  sign: number;
  x: number;
  y: number;
  z: number;
  cell: number;
  filtered: boolean;
  rearBleed: boolean;
  frontBleed: boolean;
};

const NOISE_BANKS: ReadonlyArray<[key: keyof FanSpeeds, refRpm: number, refDba: number, slope: number, hasFilter: boolean]> = [
  ['radiator', 2100, 38.5, 42, true],
  ['top', 2015, 39.5, 40, false],
  ['bottom', 3000, 44.5, 42, true],
  ['aerodeck', 3000, 44.5, 42, true],
  ['gpu', 3843, 43.0, 42, false],
  ['pump', 3169, 25.5, 28, false],
  ['psu', 3000, 37.0, 38, false],
];

interface BaseVoxelParams {
  hoseObs: number;
  cableObs: number;
  filt: number;
  floorFilter: number;
  gpuRecirc: number;
  meshPor: number;
  dust: number;
  isVertical: boolean;
  hasBottom: boolean;
  hasSideFilter: boolean;
}

function inBounds3(x: number, y: number, z: number, min: Vec3, max: Vec3): boolean {
  return x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2];
}

/** Voxelizes a point inside the base B4-mATX chassis envelope in canonical horizontal coordinates. */
function classifyBaseChassisCell(x: number, y: number, z: number, p: BaseVoxelParams) {
  const radiatorX = x - RADIATOR_X_SHIFT_MM;
  const { hoseObs, cableObs, filt, floorFilter, gpuRecirc, meshPor, dust, isVertical, hasBottom } = p;

  let type: number = CELL_AIR;
  let dxDrag = 0.05;
  let dyDrag = 0.05;
  let dzDrag = 0.05;
  let rsZone = -1;
  let botZone = -1;
  let topZone = -1;
  let gpuZone = -1;

  // Motherboard PCB & VRM/chipset/RAM solids (far side z = 0..12)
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
  const inTopTrayWall =
    x >= 32 && x <= 288 && y >= 260 && y <= 283 && ((z >= 24 && z <= 34) || (z >= 153 && z <= 163));
  const inGpuPcb = x >= 12 && x <= 237 && y >= 85 && y <= 96 && z >= 12 && z <= 143;
  const inGpuTipSolid = x >= 286 && x <= 300 && y >= 50 && y <= 96 && z >= 12 && z <= 144;
  const inGpuBackplateEdges =
    x >= 237 && x <= 286 && y >= 88 && y <= 96 && (z < 38 || z > 121) && z >= 12 && z <= 144;

  if (
    inMoboPcb || inRearVrm || inTopVrm || inChipset || inRam || inPumpBlock || inPsuBox ||
    inFrontIoBezel || inRearIoShield || inRearAcBezel || inRearBottomSill || inTopTrayWall ||
    inGpuPcb || inGpuTipSolid || inGpuBackplateEdges
  ) {
    type = CELL_SOLID;
  }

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
    if (x >= 45 && x <= 155 && y >= 175 && y <= 260 && z >= 45 && z <= 135) {
      dyDrag += 42 * hoseObs;
    }
    if (
      (cableObs >= 0.4 &&
        (inBounds3(x, y, z, GPU_TOP_CABLE_SOLID_BOUNDS.screenCoreMin, GPU_TOP_CABLE_SOLID_BOUNDS.screenCoreMax) ||
          inBounds3(x, y, z, GPU_TOP_CABLE_SOLID_BOUNDS.midGpuCoreMin, GPU_TOP_CABLE_SOLID_BOUNDS.midGpuCoreMax))) ||
      (cableObs >= 0.5 &&
        inBounds3(x, y, z, PSU_SIDE_CABLE_BOUNDS.solidMin, PSU_SIDE_CABLE_BOUNDS.solidMax))
    ) {
      type = CELL_SOLID;
    } else if (cableObs > 0.05) {
      if (inBounds3(x, y, z, GPU_TOP_CABLE_WAKE_BOUNDS.cutoutMin, GPU_TOP_CABLE_WAKE_BOUNDS.cutoutMax)) {
        dxDrag += 28 * cableObs;
        dyDrag += 85 * cableObs;
        dzDrag += 28 * cableObs;
      } else if (inBounds3(x, y, z, GPU_TOP_CABLE_WAKE_BOUNDS.pileMin, GPU_TOP_CABLE_WAKE_BOUNDS.pileMax)) {
        dxDrag += 18 * cableObs;
        dyDrag += 36 * cableObs;
        dzDrag += 18 * cableObs;
      }
      if (inBounds3(x, y, z, PSU_SIDE_CABLE_BOUNDS.sideWakeMin, PSU_SIDE_CABLE_BOUNDS.sideWakeMax)) {
        dxDrag += 24 * cableObs;
        dyDrag += 32 * cableObs;
        dzDrag += 26 * cableObs;
      } else if (inBounds3(x, y, z, PSU_SIDE_CABLE_BOUNDS.underPsuWakeMin, PSU_SIDE_CABLE_BOUNDS.underPsuWakeMax)) {
        dxDrag += 14 * cableObs;
        dyDrag += 22 * cableObs;
        dzDrag += 14 * cableObs;
      }
    }
  }

  if (type === CELL_AIR && x >= 12 && x <= 300 && y >= 45 && y <= 88 && z >= 12 && z <= 144) {
    type = CELL_POROUS_GPU_FINS;
    const inScreenCutout = x >= 237 && x <= 286 && z >= 38 && z <= 121;
    dxDrag = 75 * (1 + 0.35 * dust);
    dyDrag = (inScreenCutout ? 12 : 30) * (1 + 0.55 * dust);
    dzDrag = 6.5 * gpuRecirc * (1 + 0.55 * dust);
    for (let g = 0; g < 3; g++) {
      if (y <= 60 && Math.hypot(x - GPU_FAN_X[g], z - 78) <= GPU_FAN_R[g]) gpuZone = g;
    }
  }

  if (type === CELL_AIR && radiatorX >= 12 && radiatorX <= 408 && y >= 127 && y <= 247 && z >= 130 && z < 160) {
    type = CELL_POROUS_RAD;
    dxDrag = 160 * (1 + 0.4 * dust);
    dyDrag = 160 * (1 + 0.4 * dust);
    dzDrag = 55 * (1 + 0.65 * dust);
  }

  if (type === CELL_AIR && z >= 157 && y >= 127 && y <= 247) {
    for (let f = 0; f < 3; f++) {
      if (Math.hypot(radiatorX - SIDE_FAN_X[f], y - 187) <= 58) rsZone = f;
    }
    if (z < 180 && radiatorX >= 12 && radiatorX <= 408 && rsZone < 0) {
      type = CELL_SOLID;
    } else if (z >= 180) {
      type = CELL_POROUS_MESH;
      const inExtFilter = p.hasSideFilter && x >= 30 && x <= 390 && y >= 127 && y <= 247;
      dzDrag += inExtFilter ? 8.5 * filt + 2.5 / meshPor : 3.5 / meshPor;
      dxDrag += 8;
      dyDrag += 8;
    }
  }

  if (type === CELL_AIR && y < 35 && z >= 35 && z <= 155) {
    const slot = BOTTOM_FAN_CENTERS.findIndex((center) => x >= center - BOTTOM_FAN_WIDTH_MM / 2 && x < center + BOTTOM_FAN_WIDTH_MM / 2);
    if (slot >= 0) {
      if (hasBottom) {
        if (Math.hypot(x - BOTTOM_FAN_CENTERS[slot], z - 95) <= 58) botZone = slot;
        if (y >= 10 && y < 31 && botZone < 0) type = CELL_SOLID;
      }
      if (y < 10) {
        type = CELL_POROUS_MESH;
        const overFilter = x >= 8 * CASE_X_SCALE && x <= 412 * CASE_X_SCALE && z >= 20 && z <= 170;
        // With Vertical AeroDeck mounted in front, the magnetic filter relocates onto the AeroDeck inlet face.
        dyDrag += overFilter ? (isVertical ? 1.5 / meshPor : 4.8 * floorFilter + 1.5 / meshPor) : 0.8;
      }
    }
  }
  if (isVertical && type === CELL_AIR && y < 10 && x >= 8 * CASE_X_SCALE && x <= 412 * CASE_X_SCALE && z >= 20 && z <= 170) {
    type = CELL_POROUS_MESH;
    dyDrag += 1.5 / meshPor;
  }

  if (type === CELL_AIR && y >= 260 && x >= 32 && x <= 388) {
    if (z >= 34 && z <= 154 && x <= 284) {
      for (let f = 0; f < 2; f++) {
        if (Math.hypot(x - TOP_FAN_X[f], z - 94) <= 58) topZone = f;
      }
      if (y >= 270 && y < 280 && topZone < 0) type = CELL_SOLID;
    }
    if (type === CELL_AIR && y >= 280) {
      type = CELL_POROUS_MESH;
      const overTopFans = x >= 36 && x <= 284 && z >= 34 && z <= 154;
      dyDrag += overTopFans ? 2.0 / meshPor : 10.5 / meshPor;
    }
  }

  if (type === CELL_AIR) {
    if (x >= 0 && x < 10 && y >= 50 && y < 260) {
      type = CELL_POROUS_MESH;
      dxDrag += (y < 92 ? 16 : 6.5) / meshPor;
    } else if (x >= CASE_FRONT_MM - 10) {
      type = CELL_POROUS_MESH;
      dxDrag += 4.2 / meshPor;
    } else if (z < 10 || z >= 180) {
      type = CELL_POROUS_MESH;
      dzDrag += 4.8 / meshPor;
    }
  }

  return { type, dxDrag, dyDrag, dzDrag, rsZone, botZone, topZone, gpuZone };
}

function maxAbs(arr: Float32Array): number {
  let m = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    const av = v < 0 ? -v : v;
    if (av > m) m = av;
  }
  return m;
}

export class B4CFDSolver {
  private bounds: GridBounds = HORIZONTAL_GRID_BOUNDS;
  cellType!: Uint8Array;
  u!: Float32Array;
  v!: Float32Array;
  w!: Float32Array;
  private readonly uTmp = new Float32Array(MAX_U_LEN);
  private readonly vTmp = new Float32Array(MAX_V_LEN);
  private readonly wTmp = new Float32Array(MAX_W_LEN);

  p!: Float32Array;
  div!: Float32Array;
  temp!: Float32Array;

  // Anisotropic quadratic/linear cell drag factors (1/s equivalents at 1 m/s)
  private readonly dragX = new Float32Array(MAX_GRID_TOTAL);
  private readonly dragY = new Float32Array(MAX_GRID_TOTAL);
  private readonly dragZ = new Float32Array(MAX_GRID_TOTAL);
  private readonly rsZone = new Int8Array(MAX_GRID_TOTAL);
  private readonly botZone = new Int8Array(MAX_GRID_TOTAL);
  private readonly topZone = new Int8Array(MAX_GRID_TOTAL);
  private readonly gpuZone = new Int8Array(MAX_GRID_TOTAL);
  private readonly aerodeckZone = new Int8Array(MAX_GRID_TOTAL);
  private readonly louverZone = new Uint8Array(MAX_GRID_TOTAL);
  private readonly spacerSlot = new Uint8Array(MAX_GRID_TOTAL);

  // Exterior screen conductance for open boundary faces (0 = sealed, >0 = permeable to P_ext=0)
  private readonly condX = new Float32Array(MAX_U_LEN);
  private readonly condY = new Float32Array(MAX_V_LEN);
  private readonly deskGapDrag = new Float32Array(MAX_DESK_LEN);
  private readonly condZ = new Float32Array(MAX_W_LEN);
  private readonly ambX = new Uint8Array(MAX_U_LEN);
  private readonly ambY = new Uint8Array(MAX_V_LEN);
  private readonly ambZ = new Uint8Array(MAX_W_LEN);

  private readonly runtime = new FanControlRuntime();
  private readonly thermal = new ThermalModel();
  private readonly pressure = new PressureProjector();
  private cells = new Uint32Array(0);
  private openings: BoundaryFace[] = [];
  private readonly fanFacesX = new Int8Array(MAX_U_LEN);
  private readonly fanFacesY = new Int8Array(MAX_V_LEN);
  private readonly fanFacesZ = new Int8Array(MAX_W_LEN);
  private readonly fanDisks: { bank: FanBank; slot: number; rotorId: string; faces: number[] }[] = [
    ...Array.from({ length: 3 }, (_, slot) => ({ bank: 'bottom' as const, slot, rotorId: `bottom-${slot}`, faces: [] as number[] })),
    ...Array.from({ length: 2 }, (_, slot) => ({ bank: 'top' as const, slot, rotorId: `top-${slot}`, faces: [] as number[] })),
    ...Array.from({ length: 3 }, (_, slot) => ({ bank: 'gpu' as const, slot, rotorId: `gpu-${slot}`, faces: [] as number[] })),
    ...Array.from({ length: 3 }, (_, slot) => ({ bank: 'radiator' as const, slot, rotorId: `side-${slot}`, faces: [] as number[] })),
    ...Array.from({ length: 3 }, (_, slot) => ({ bank: 'aerodeck' as const, slot, rotorId: `aerodeck-${slot}`, faces: [] as number[] })),
  ];
  private readonly fanPressure = new Float32Array(this.fanDisks.length);
  private readonly fanDrag = new Float32Array(this.fanDisks.length);
  private readonly flowSolvedDiskRpms = new Float32Array(this.fanDisks.length).fill(-1);

  // Precompiled active face topology for momentum/drag updates
  private ambUCount = 0;
  private readonly ambUFi = new Uint32Array(MAX_U_LEN);
  private readonly ambUDrag = new Float32Array(MAX_U_LEN);
  private intUCount = 0;
  private readonly intUFi = new Uint32Array(MAX_U_LEN);
  private readonly intUYm = new Uint32Array(MAX_U_LEN);
  private readonly intUYp = new Uint32Array(MAX_U_LEN);
  private readonly intUZm = new Uint32Array(MAX_U_LEN);
  private readonly intUZp = new Uint32Array(MAX_U_LEN);
  private readonly intUVBase = new Uint32Array(MAX_U_LEN);
  private readonly intUWBase = new Uint32Array(MAX_U_LEN);
  private readonly intUDisk = new Int8Array(MAX_U_LEN);
  private readonly intUDrag = new Float32Array(MAX_U_LEN);

  private ambVCount = 0;
  private readonly ambVFi = new Uint32Array(MAX_V_LEN);
  private readonly ambVDrag = new Float32Array(MAX_V_LEN);
  private readonly ambVDesk = new Float32Array(MAX_V_LEN);
  private intVCount = 0;
  private readonly intVFi = new Uint32Array(MAX_V_LEN);
  private readonly intVXm = new Uint32Array(MAX_V_LEN);
  private readonly intVXp = new Uint32Array(MAX_V_LEN);
  private readonly intVZm = new Uint32Array(MAX_V_LEN);
  private readonly intVZp = new Uint32Array(MAX_V_LEN);
  private readonly intVUBase = new Uint32Array(MAX_V_LEN);
  private readonly intVWBase = new Uint32Array(MAX_V_LEN);
  private readonly intVCB = new Uint32Array(MAX_V_LEN);
  private readonly intVDisk = new Int8Array(MAX_V_LEN);
  private readonly intVLouver = new Uint8Array(MAX_V_LEN);
  private readonly intVDrag = new Float32Array(MAX_V_LEN);

  private ambWCount = 0;
  private readonly ambWFi = new Uint32Array(MAX_W_LEN);
  private readonly ambWDrag = new Float32Array(MAX_W_LEN);
  private intWCount = 0;
  private readonly intWFi = new Uint32Array(MAX_W_LEN);
  private readonly intWXm = new Uint32Array(MAX_W_LEN);
  private readonly intWXp = new Uint32Array(MAX_W_LEN);
  private readonly intWYm = new Uint32Array(MAX_W_LEN);
  private readonly intWYp = new Uint32Array(MAX_W_LEN);
  private readonly intWUBase = new Uint32Array(MAX_W_LEN);
  private readonly intWVBase = new Uint32Array(MAX_W_LEN);
  private readonly intWDisk = new Int8Array(MAX_W_LEN);
  private readonly intWDrag = new Float32Array(MAX_W_LEN);

  // Precompiled active cell/face subsets for snapshot diagnostics
  private readonly cellFaceX = new Uint32Array(MAX_GRID_TOTAL);
  private readonly cellFaceY = new Uint32Array(MAX_GRID_TOTAL);
  private gpuPlenumCells = new Uint32Array(0);
  private topPlenumCells = new Uint32Array(0);
  private hosePocketCells = new Uint32Array(0);
  private radRearFaces = new Uint32Array(0);
  private radMidFaces = new Uint32Array(0);
  private radFrontFaces = new Uint32Array(0);
  private botOutletFaces = new Uint32Array(0);
  private botBypassFaces = new Uint32Array(0);
  private aerodeckOutletFaces = new Uint32Array(0);
  private topRearFaces = new Uint32Array(0);
  private topCenterFaces = new Uint32Array(0);
  private gpuScreenFaces = new Uint32Array(0);
  private gpuSideBackFaces = new Uint32Array(0);
  private gpuSideFrontFaces = new Uint32Array(0);

  private lastGeometryKey = '';
  private simTime = 0;
  private controllerElapsed = 0;
  private soakRateCPerMin = 0;
  private lastMaxDiv = Infinity;
  private lastMeanAirC = 25;
  private flowSolvedGeometryKey = '';
  private flowSolvedAmbientC = NaN;
  private flowSolvedWorkloadKey = '';
  private flowSolvedMeanAirC = NaN;
  private flowSolvedRpms = { radiator: -1, top: -1, bottom: -1, aerodeck: -1, gpu: -1 };
  private flowSettleTicks = 0;
  private gpuSpinning = false;
  private profile!: ProfileDefinition;
  private controlFaultKey = '';
  private commands: FanControlOutput = { radiator: 0, top: 0, bottom: 0, pump: 75 };
  private duties: FanSpeeds = { radiator: 0, top: 0, bottom: 0, pump: 75, gpu: 0, psu: 0 };
  private rpms: FanSpeeds = { ...this.duties };
  private rotorDuties: Record<string, number> = {};
  private rotorRpms: Record<string, number> = {};
  private heatBalance = EMPTY_HEAT_BALANCE;
  private field!: AirflowSnapshot;
  private lastMetrics!: CFDMetrics;
  private flowVersion = 0;
  private flowCache?: {
    version: number;
    caseMean: number;
    gpuPlenumP: number;
    topPlenumP: number;
    hosePocketP: number;
    maxDiv: number;
    flowsCfm: CFDMetrics['flowsCfm'];
    rotorFlowsCfm: Record<string, number>;
    filteredIntakeCfm: number;
    unfilteredIntakeCfm: number;
    dustIngressMgHr: number;
    filterLoadMgHr: number;
    backflowCfm: number;
    bypassPct: number;
    activeCoolingCfm: number;
  };

  constructor(inputs?: SimulationInputs, private gpuThermal?: GpuThermalBackend) {
    this.configureBounds('horizontal');
    this.reset(inputs?.ambientC ?? 25, inputs);
  }

  setGpuThermal(gpuThermal?: GpuThermalBackend) {
    this.gpuThermal = gpuThermal;
  }

  get gridBounds(): GridBounds {
    return this.bounds;
  }

  private configureBounds(layout: CaseLayoutId) {
    const next = gridBoundsForLayout(layout);
    if (this.cellType && this.bounds.layout === next.layout) return;
    this.bounds = next;
    this.cellType = new Uint8Array(next.total);
    this.u = new Float32Array((next.nx + 1) * next.ny * next.nz);
    this.v = new Float32Array(next.nx * (next.ny + 1) * next.nz);
    this.w = new Float32Array(next.nx * next.ny * (next.nz + 1));
    this.p = new Float32Array(next.total);
    this.div = new Float32Array(next.total);
    this.temp = new Float32Array(next.total);
    this.field = {
      layout: next.layout,
      nx: next.nx,
      ny: next.ny,
      nz: next.nz,
      xMinMm: next.xMinMm,
      yMinMm: next.yMinMm,
      zMinMm: next.zMinMm,
      ambientC: this.field?.ambientC ?? 25,
      cellType: this.cellType,
      u: this.u,
      v: this.v,
      w: this.w,
      p: this.p,
      temp: this.temp,
      inlets: new Float32Array(0),
      roomVents: new Float32Array(0),
    };
  }

  private getGeometryKey(
    u: PhysicsUncertainties,
    layout: CaseLayoutId,
    hasBottom: boolean,
    hasSideFilter: boolean,
    bottomMod?: BottomFanMod,
    bottomSpacers = false,
  ): string {
    return [layout, hasBottom ? 1 : 0, hasSideFilter ? 1 : 0, bottomMod ?? 'none', bottomSpacers ? 1 : 0, u.hoseObstruction, u.cableObstruction ?? 1.0, u.filterDrag, u.gpuRecirculation, u.meshPorosity,
      u.floorFilterDrag ?? u.filterDrag, u.deskGapMm ?? DESK_GAP_MM, u.dustBuildup ?? 0]
      .map((value) => (typeof value === 'number' ? value.toFixed(3) : value)).join(':');
  }

  /**
   * Voxelizes exact millimeter CAD coordinates from caseGeometry.ts into the active grid bounds.
   */
  rebuildGeometry(unc: PhysicsUncertainties) {
    const layout: CaseLayoutId = this.profile?.caseLayout ?? 'horizontal';
    const hasBottom = this.profile ? Boolean(this.profile.controls.bottom) : true;
    const hasSideFilter = this.profile?.radiatorDirection !== 'exhaust';
    const bottomMod = this.profile?.bottomMod;
    const bottomSpacers = Boolean(this.profile?.bottomSpacers);
    this.configureBounds(layout);
    const key = this.getGeometryKey(unc, layout, hasBottom, hasSideFilter, bottomMod, bottomSpacers);
    if (key === this.lastGeometryKey) return;
    this.lastGeometryKey = key;

    const b = this.bounds;
    const isVertical = layout === 'verticalAerodeck';
    const hasUpperGpuLouver = isVertical && hasBottom && bottomMod === 'upperGpuLouver';
    const hasBottomSpacers = isVertical && hasBottom && bottomSpacers;
    const dust = clamp(unc.dustBuildup ?? 0, 0, 1);
    const hoseObs = clamp(unc.hoseObstruction, 0.25, 2.2);
    const cableObs = clamp(unc.cableObstruction ?? 1.0, 0, 2.0);
    const filt = clamp(unc.filterDrag * (1 + 1.15 * dust), 0.25, 3.2);
    const floorFilter = clamp((unc.floorFilterDrag ?? unc.filterDrag) * (1 + 1.45 * dust), 0.25, 3.5);
    const baseGapMm = clamp(unc.deskGapMm ?? DESK_GAP_MM, 3, 30);
    const deskGap = (isVertical ? VERTICAL_DESK_GAP_MM * (baseGapMm / DESK_GAP_MM) : baseGapMm) / 1000;
    const gpuRecirc = clamp(unc.gpuRecirculation, 0.2, 2.2);
    const meshPor = clamp(unc.meshPorosity * (1 - 0.32 * dust), 0.25, 2.0);
    const baseParams: BaseVoxelParams = { hoseObs, cableObs, filt, floorFilter, gpuRecirc, meshPor, dust, isVertical, hasBottom, hasSideFilter };
    const adRoofY = AERODECK_ROOF_IO_Y;

    for (let k = 0; k < b.nz; k++) {
      const z = b.zMinMm + (k + 0.5) * 10;
      for (let j = 0; j < b.ny; j++) {
        const y = b.yMinMm + (j + 0.5) * 10;
        for (let i = 0; i < b.nx; i++) {
          const x = b.xMinMm + (i + 0.5) * 10;
          const idx = cellIndex(i, j, k, b.nx, b.ny);

          this.rsZone[idx] = -1;
          this.botZone[idx] = -1;
          this.topZone[idx] = -1;
          this.gpuZone[idx] = -1;
          this.aerodeckZone[idx] = -1;
          this.louverZone[idx] = 0;
          this.spacerSlot[idx] = 0;

          if (!isVertical) {
            const rearFanOverhang = x >= BOTTOM_FAN_START_MM && x < 0 && y < 35 && z >= 35 && z <= 155;
            if ((x < 0 && !rearFanOverhang) || x >= CASE_FRONT_MM) {
              this.cellType[idx] = CELL_AMBIENT;
              this.dragX[idx] = 0.05;
              this.dragY[idx] = 0.05;
              this.dragZ[idx] = 0.05;
              continue;
            }
            const res = classifyBaseChassisCell(x, y, z, baseParams);
            this.cellType[idx] = res.type;
            this.dragX[idx] = res.dxDrag;
            this.dragY[idx] = res.dyDrag;
            this.dragZ[idx] = res.dzDrag;
            this.rsZone[idx] = res.rsZone;
            this.botZone[idx] = res.botZone;
            this.topZone[idx] = res.topZone;
            this.gpuZone[idx] = res.gpuZone;
            continue;
          }

          // Vertical AeroDeck layout: base chassis rotated 90° CCW + AeroDeck attached on +X.
          const [xh, yh, zh] = toHorizontalCoords([x, y, z]);
          const rearFanOverhang = hasBottom && xh >= BOTTOM_FAN_START_MM && xh < 0 && yh < 35 && z >= 35 && z <= 155;
          const inMainCase = (x >= 0 && x < VERTICAL_CASE_DEPTH_MM && y >= 0 && y < CASE_FRONT_MM) || rearFanOverhang;
          const inAerodeck = x >= VERTICAL_CASE_DEPTH_MM && x < 330 && y >= AERODECK_Y0 && y < AERODECK_Y1;

          if (!inMainCase && !inAerodeck) {
            this.cellType[idx] = CELL_AMBIENT;
            this.dragX[idx] = 0.05;
            this.dragY[idx] = 0.05;
            this.dragZ[idx] = 0.05;
          } else if (inAerodeck) {
            let type: number = CELL_AIR;
            let dxDrag = 0.05;
            const dyDrag = 0.05;
            const dzDrag = 0.05;
            if (y < AERODECK_FAN_START_MM || y >= adRoofY || z < 10 || z >= 180) {
              // Bottom rail, relocated roof I/O housing, and tempered glass side frames seal the shroud.
              type = CELL_SOLID;
            } else {
              const slot = AERODECK_FAN_CENTERS.findIndex((center) => y >= center - BOTTOM_FAN_WIDTH_MM / 2 && y < center + BOTTOM_FAN_WIDTH_MM / 2);
              const inCircle = slot >= 0 && Math.hypot(y - AERODECK_FAN_CENTERS[slot], z - 95) <= 58;
              if (x < 300) {
                type = CELL_AIR;
              } else if (x < 320) {
                if (inCircle) this.aerodeckZone[idx] = slot;
                else type = CELL_SOLID;
              } else {
                type = CELL_POROUS_MESH;
                if (inCircle) this.aerodeckZone[idx] = slot;
                dxDrag += 4.8 * floorFilter + 1.5 / meshPor;
              }
            }
            this.cellType[idx] = type;
            this.dragX[idx] = dxDrag;
            this.dragY[idx] = dyDrag;
            this.dragZ[idx] = dzDrag;
          } else {
            const res = classifyBaseChassisCell(xh, yh, zh, baseParams);
            this.cellType[idx] = res.type;
            this.dragX[idx] = res.dyDrag;
            this.dragY[idx] = res.dxDrag;
            this.dragZ[idx] = res.dzDrag;
            this.rsZone[idx] = res.rsZone;
            this.botZone[idx] = res.botZone;
            this.topZone[idx] = res.topZone;
            this.gpuZone[idx] = res.gpuZone;
            if (hasUpperGpuLouver && (i === 26 || i === 27) && y >= 225 && y < 350 && z >= 35 && z < 155) {
              if (y >= 340) {
                this.cellType[idx] = CELL_SOLID;
              } else if (this.cellType[idx] === CELL_AIR) {
                this.louverZone[idx] = 1;
                this.dragZ[idx] += 18;
                if (i === 27) this.dragX[idx] += 14;
                else if (y >= 300) this.dragX[idx] += 220;
              }
            }
            if (hasBottomSpacers && (i === 26 || i === 27) && y >= BOTTOM_FAN_START_MM && y < 225 && z >= 35 && z < 155) {
              const slot = y < 105 ? 0 : 1;
              const inBore = Math.hypot(y - BOTTOM_FAN_CENTERS[slot], z - 95) <= 58;
              if (i === 27 && !inBore) {
                this.cellType[idx] = CELL_SOLID;
              } else if (inBore && this.cellType[idx] === CELL_AIR) {
                this.spacerSlot[idx] = slot + 1;
                this.dragY[idx] += 14;
                this.dragZ[idx] += 14;
              }
            }
          }
        }
      }
    }

    this.rebuildFaceMasks(meshPor, filt, floorFilter, deskGap, dust, hasSideFilter, hasUpperGpuLouver, hasBottomSpacers);
    this.rebuildTopology(hasSideFilter);
  }

  private rebuildFaceMasks(
    meshPor: number,
    filt: number,
    floorFilter: number,
    deskGap: number,
    dust: number,
    hasSideFilter: boolean,
    hasUpperGpuLouver: boolean,
    hasBottomSpacers: boolean,
  ) {
    const b = this.bounds;
    const { nx, ny, nz, slab, xMinMm, yMinMm } = b;
    const isVertical = b.layout === 'verticalAerodeck';
    const baseOpenCond = clamp(0.45 * meshPor, 0.12, 0.95);
    const radCond = 0.55 / (1 + 0.35 * dust);
    const gpuFinCond = 0.72 / (1 + 0.3 * dust);
    const floorFilterDropVal = clamp(1 / (0.65 + 0.35 * floorFilter), 0.35, 1.1);

    const cellPermeability = (t: number): number => {
      if (t === CELL_SOLID || t === CELL_AMBIENT) return 0;
      if (t === CELL_POROUS_RAD) return radCond;
      if (t === CELL_POROUS_GPU_FINS) return gpuFinCond;
      if (t === CELL_POROUS_MESH) return clamp(0.55 * meshPor / (0.65 + 0.35 * filt), 0.14, 0.95);
      return 1.0;
    };

    // X-faces
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        const y = yMinMm + (j + 0.5) * 10;
        for (let i = 0; i <= nx; i++) {
          const fi = uIndex(i, j, k, nx, ny);
          const left = i > 0 ? this.cellType[cellIndex(i - 1, j, k, nx, ny)] : CELL_AMBIENT;
          const right = i < nx ? this.cellType[cellIndex(i, j, k, nx, ny)] : CELL_AMBIENT;
          if (left === CELL_SOLID || right === CELL_SOLID || (left === CELL_AMBIENT && right === CELL_AMBIENT)) {
            this.condX[fi] = 0;
            this.ambX[fi] = 0;
          } else if (left === CELL_AMBIENT || right === CELL_AMBIENT) {
            const inner = left === CELL_AMBIENT ? right : left;
            if (isVertical && right === CELL_AMBIENT && i >= nx - 1 && y >= AERODECK_FAN_START_MM && y <= AERODECK_ROOF_IO_Y && k >= 1 && k <= 17) {
              this.condX[fi] = cellPermeability(inner) * clamp(0.75 * meshPor, 0.25, 1.0) * floorFilterDropVal;
            } else {
              const slotScale = !isVertical && i <= 2 && j >= 5 && j <= 9 ? 0.35 : 0.85;
              this.condX[fi] = cellPermeability(inner) * baseOpenCond * slotScale;
            }
            this.ambX[fi] = left === CELL_AMBIENT ? 1 : 2;
          } else {
            const louverExitBaffle = hasUpperGpuLouver && i === 26 && y >= 300 && y < 345 && k >= 3 && k <= 14;
            this.condX[fi] = louverExitBaffle ? 0.04 : Math.min(cellPermeability(left), cellPermeability(right));
            this.ambX[fi] = 0;
          }
        }
      }
    }

    // Y-faces
    for (let k = 0; k < nz; k++) {
      const z = (k + 0.5) * 10;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i < nx; i++) {
          const fi = vIndex(i, j, k, nx, ny);
          const bot = j > 0 ? this.cellType[cellIndex(i, j - 1, k, nx, ny)] : CELL_AMBIENT;
          const top = j < ny ? this.cellType[cellIndex(i, j, k, nx, ny)] : CELL_AMBIENT;
          if (bot === CELL_SOLID || top === CELL_SOLID || (bot === CELL_AMBIENT && top === CELL_AMBIENT)) {
            this.condY[fi] = 0;
            this.ambY[fi] = 0;
          } else if (bot === CELL_AMBIENT || top === CELL_AMBIENT) {
            const inner = bot === CELL_AMBIENT ? top : bot;
            if (!isVertical) {
              const floorDrop = j === 0 && i >= 3 && i <= 42 ? floorFilterDropVal : 1.0;
              this.condY[fi] = cellPermeability(inner) * clamp(0.75 * meshPor, 0.25, 1.0) * floorDrop;
            } else {
              const slotScale = bot === CELL_AMBIENT && k >= 5 && k <= 9 ? 0.35 : 0.85;
              this.condY[fi] = cellPermeability(inner) * baseOpenCond * slotScale;
            }
            this.ambY[fi] = bot === CELL_AMBIENT ? 1 : 2;
            if (bot === CELL_AMBIENT) {
              const x = xMinMm + (i + 0.5) * 10;
              const maxX = isVertical ? VERTICAL_CASE_DEPTH_MM : CASE_FRONT_MM;
              const length = nearestFloorEdge(x, z, maxX).distanceMm / 1000;
              const faceYMm = yMinMm + j * 10;
              const localGap = isVertical ? Math.max(deskGap, (faceYMm - VERTICAL_TABLE_Y_MM) / 1000) : deskGap;
              this.deskGapDrag[i + nx * k] = 6 * AIR_KINEMATIC_VISCOSITY * length ** 2 / (GRID_DX * localGap ** 3);
            }
          } else {
            const cB = cellIndex(i, j - 1, k, nx, ny);
            const crossSpacerWall = hasBottomSpacers && (i === 26 || i === 27)
              && this.spacerSlot[cB] !== this.spacerSlot[cB + nx];
            this.condY[fi] = crossSpacerWall
              ? (i === 27 ? 0 : 0.12)
              : Math.min(cellPermeability(bot), cellPermeability(top));
            this.ambY[fi] = 0;
          }
        }
      }
    }

    // Z-faces
    for (let k = 0; k <= nz; k++) {
      for (let j = 0; j < ny; j++) {
        const y = yMinMm + (j + 0.5) * 10;
        for (let i = 0; i < nx; i++) {
          const fi = wIndex(i, j, k, nx, ny);
          const back = k > 0 ? this.cellType[cellIndex(i, j, k - 1, nx, ny)] : CELL_AMBIENT;
          const front = k < nz ? this.cellType[cellIndex(i, j, k, nx, ny)] : CELL_AMBIENT;
          if (back === CELL_SOLID || front === CELL_SOLID || (back === CELL_AMBIENT && front === CELL_AMBIENT)) {
            this.condZ[fi] = 0;
            this.ambZ[fi] = 0;
          } else if (back === CELL_AMBIENT || front === CELL_AMBIENT) {
            const inner = back === CELL_AMBIENT ? front : back;
            const x = xMinMm + (i + 0.5) * 10;
            const [xh, yh] = isVertical ? toHorizontalCoords([x, y, 0]) : [x, y, 0];
            const radX = xh - RADIATOR_X_SHIFT_MM;
            const isSideFilterArea = hasSideFilter && k === nz && radX >= 30 && radX <= 390 && yh >= 127 && yh <= 247;
            const fDrop = isSideFilterArea ? clamp(1 / (0.6 + 0.45 * filt), 0.3, 1.1) : baseOpenCond;
            this.condZ[fi] = cellPermeability(inner) * fDrop;
            this.ambZ[fi] = back === CELL_AMBIENT ? 1 : 2;
          } else {
            const cBk = cellIndex(i, j, k - 1, nx, ny);
            const crossSpacerWall = hasBottomSpacers && (i === 26 || i === 27)
              && this.spacerSlot[cBk] !== this.spacerSlot[cBk + slab];
            this.condZ[fi] = crossSpacerWall
              ? (i === 27 ? 0 : 0.12)
              : Math.min(cellPermeability(back), cellPermeability(front));
            this.ambZ[fi] = 0;
          }
        }
      }
    }
  }

  private rebuildTopology(hasSideFilter: boolean) {
    const b = this.bounds;
    const { nx, ny, nz, slab, xMinMm, yMinMm } = b;
    const isVertical = b.layout === 'verticalAerodeck';
    const hasBottom = this.profile ? Boolean(this.profile.controls.bottom) : true;
    const hasUpperGpuLouver = isVertical && hasBottom && this.profile?.bottomMod === 'upperGpuLouver';
    const uStrideY = nx + 1;
    const uStrideZ = uStrideY * ny;
    const vStrideZ = nx * (ny + 1);

    const cells: number[] = [];
    const openings: BoundaryFace[] = [];
    const gpuPlenum: number[] = [];
    const topPlenum: number[] = [];
    const hosePocket: number[] = [];
    const radRear: number[] = [];
    const radMid: number[] = [];
    const radFront: number[] = [];
    const botOutlet: number[] = [];
    const botBypass: number[] = [];
    const aerodeckOutlet: number[] = [];
    const topRear: number[] = [];
    const topCenter: number[] = [];
    const gpuScreen: number[] = [];
    const gpuSideBack: number[] = [];
    const gpuSideFront: number[] = [];

    this.fanFacesX.fill(-1, 0, this.u.length);
    this.fanFacesY.fill(-1, 0, this.v.length);
    this.fanFacesZ.fill(-1, 0, this.w.length);
    for (const disk of this.fanDisks) disk.faces.length = 0;
    for (let k = 0; k < nz; k++) {
      const z = (k + 0.5) * 10;
      for (let j = 0; j < ny; j++) {
        const y = yMinMm + (j + 0.5) * 10;
        for (let i = 0; i < nx; i++) {
          const x = xMinMm + (i + 0.5) * 10;
          const [xh, yh] = isVertical ? toHorizontalCoords([x, y, z]) : [x, y, z];
          const c = cellIndex(i, j, k, nx, ny);
          const ct = this.cellType[c];
          if (!isFluid(ct)) {
            this.p[c] = 0;
            this.div[c] = 0;
            this.temp[c] = this.field.ambientC;
            continue;
          }
          const idx = cells.length;
          cells.push(c);
          const left = uIndex(i, j, k, nx, ny), right = left + 1;
          const bottom = vIndex(i, j, k, nx, ny), top = bottom + nx;
          const back = wIndex(i, j, k, nx, ny), front = back + slab;
          this.cellFaceX[idx] = left;
          this.cellFaceY[idx] = bottom;

          const pushOpening = (axis: 0 | 1 | 2, index: number, sign: number, ox: number, oy: number, oz: number) => {
            const [oxh, oyh] = isVertical ? toHorizontalCoords([ox, oy, oz]) : [ox, oy, oz];
            const isSideFilter = hasSideFilter && axis === 2 && sign > 0 && oz >= 180 && oxh >= 30 && oxh <= 390 && oyh >= 127 && oyh <= 247;
            const isFloorFilter = !isVertical
              ? (axis === 1 && sign < 0 && oy < 10 && ox >= 8 * CASE_X_SCALE && ox <= 412 * CASE_X_SCALE && oz >= 20 && oz <= 170)
              : (axis === 0 && sign > 0 && ox >= 320 && oy >= AERODECK_FAN_START_MM && oy <= AERODECK_ROOF_IO_Y && oz >= 10 && oz <= 180);
            openings.push({
              axis,
              index,
              sign,
              x: ox,
              y: oy,
              z: oz,
              cell: c,
              filtered: isSideFilter || isFloorFilter,
              rearBleed: !isVertical ? (axis === 0 && sign < 0 && ox < 10) : (axis === 1 && sign < 0 && oy < 10),
              frontBleed: !isVertical ? (axis === 0 && sign > 0 && ox >= CASE_FRONT_MM - 6) : (axis === 1 && sign > 0 && oy >= CASE_FRONT_MM - 6),
            });
          };
          if (this.ambX[left]) pushOpening(0, left, -1, x - 4, y, z);
          if (this.ambX[right]) pushOpening(0, right, 1, x + 4, y, z);
          if (this.ambY[bottom]) pushOpening(1, bottom, -1, x, y - 4, z);
          if (this.ambY[top]) pushOpening(1, top, 1, x, y + 4, z);
          if (this.ambZ[back]) pushOpening(2, back, -1, x, y, z - 4);
          if (this.ambZ[front]) pushOpening(2, front, 1, x, y, z + 4);

          if (yh >= 15 && yh <= 48 && xh >= 15 && xh <= 295 && z >= 25 && z <= 145) gpuPlenum.push(c);
          if (yh >= 245 && yh <= 270 && xh >= 35 && xh <= 280 && z >= 35 && z <= 150) topPlenum.push(c);
          if (xh >= 40 && xh <= 145 && yh >= 170 && yh <= 245 && z >= 45 && z <= 125) hosePocket.push(c);

          if (ct === CELL_POROUS_RAD && k === 13) {
            if (xh < 150 + RADIATOR_X_SHIFT_MM) radRear.push(back);
            else if (xh < 270 + RADIATOR_X_SHIFT_MM) radMid.push(back);
            else radFront.push(back);
          }
          if (!isVertical) {
            if (j === 3 && this.botZone[cellIndex(i, 2, k, nx, ny)] >= 0) {
              botOutlet.push(bottom);
              if (x >= 300) botBypass.push(bottom);
            }
            if (j === 28 && this.topZone[cellIndex(i, 27, k, nx, ny)] >= 0) {
              if (x < 160) topRear.push(bottom);
              else topCenter.push(bottom);
            }
            if (j === 9 && x >= 237 && x <= 286 && z >= 38 && z <= 121) gpuScreen.push(bottom);
          } else {
            if (hasBottom && i === 27 && this.botZone[cellIndex(28, j, k, nx, ny)] >= 0) {
              botOutlet.push(right);
              if (y >= 300 && !hasUpperGpuLouver) botBypass.push(right);
            } else if (!hasBottom && i === 27 && y >= 300 && y < 345 && z >= 35 && z <= 155) {
              botBypass.push(right);
            }
            if (hasUpperGpuLouver && i === 26 && y >= 300 && y < 345 && z >= 35 && z < 155) {
              botBypass.push(left);
            }
            if (i === 31 && this.aerodeckZone[cellIndex(32, j, k, nx, ny)] >= 0) {
              aerodeckOutlet.push(right);
            }
            if (i === 3 && this.topZone[c] >= 0) {
              if (y < 160) topRear.push(left);
              else topCenter.push(left);
            }
            if (i === 21 && y >= 237 && y <= 286 && z >= 38 && z <= 121) gpuScreen.push(left);
          }
          if (ct === CELL_POROUS_GPU_FINS && yh >= 55 && yh <= 88 && xh >= 15 && xh <= 285) {
            if (k === 13) gpuSideFront.push(front);
            if (k === 1) gpuSideBack.push(back);
          }

          if (!isVertical && j > 0 && this.condY[bottom] > 0 && !this.ambY[bottom]) {
            const other = c - nx;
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
          } else if (isVertical && i > 0 && this.condX[left] > 0 && !this.ambX[left]) {
            const other = c - 1;
            let disk = -1;
            if (i === 29 || i === 30) disk = Math.max(this.botZone[c], this.botZone[other]);
            else if (i === 3 || i === 4) {
              const zone = Math.max(this.topZone[c], this.topZone[other]);
              if (zone >= 0) disk = 3 + zone;
            } else if (i === 25 || i === 26) {
              const zone = Math.max(this.gpuZone[c], this.gpuZone[other]);
              if (zone >= 0) disk = 5 + zone;
            } else if (i === 33 || i === 34) {
              const zone = Math.max(this.aerodeckZone[c], this.aerodeckZone[other]);
              if (zone >= 0) disk = 11 + zone;
            }
            if (disk >= 0) {
              this.fanFacesX[left] = disk;
              if (i === 29 || i === 3 || i === 25 || i === 33) this.fanDisks[disk].faces.push(left);
            }
          }
          if ((k === 16 || k === 17) && this.condZ[back] > 0) {
            const zone = Math.max(this.rsZone[c], this.rsZone[c - slab]);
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
    this.gpuPlenumCells = Uint32Array.from(gpuPlenum);
    this.topPlenumCells = Uint32Array.from(topPlenum);
    this.hosePocketCells = Uint32Array.from(hosePocket);
    this.radRearFaces = Uint32Array.from(radRear);
    this.radMidFaces = Uint32Array.from(radMid);
    this.radFrontFaces = Uint32Array.from(radFront);
    this.botOutletFaces = Uint32Array.from(botOutlet);
    this.botBypassFaces = Uint32Array.from(botBypass);
    this.aerodeckOutletFaces = Uint32Array.from(aerodeckOutlet);
    this.topRearFaces = Uint32Array.from(topRear);
    this.topCenterFaces = Uint32Array.from(topCenter);
    this.gpuScreenFaces = Uint32Array.from(gpuScreen);
    this.gpuSideBackFaces = Uint32Array.from(gpuSideBack);
    this.gpuSideFrontFaces = Uint32Array.from(gpuSideFront);

    this.compileActiveFaces(nx, ny, nz, slab, uStrideY, uStrideZ, vStrideZ);
    this.pressure.rebuild(
      this.cells,
      [this.condX.subarray(0, this.u.length), this.condY.subarray(0, this.v.length), this.condZ.subarray(0, this.w.length)],
      [this.ambX.subarray(0, this.u.length), this.ambY.subarray(0, this.v.length), this.ambZ.subarray(0, this.w.length)],
      nx,
      ny,
    );
    this.thermal.rebuild(this.field, this.cells, this.gpuPlenumCells, this.hosePocketCells);
  }

  private compileActiveFaces(nx: number, ny: number, nz: number, slab: number, uStrideY: number, uStrideZ: number, vStrideZ: number) {
    let ambU = 0, intU = 0;
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const fi = uIndex(i, j, k, nx, ny);
          if (this.condX[fi] === 0) {
            this.u[fi] = 0;
            continue;
          }
          if (this.ambX[fi] !== 0) {
            const inner = this.ambX[fi] === 1 ? cellIndex(i, j, k, nx, ny) : cellIndex(i - 1, j, k, nx, ny);
            this.ambUFi[ambU] = fi;
            this.ambUDrag[ambU] = Math.max(1.2, this.dragX[inner]);
            ambU++;
            continue;
          }
          const cL = cellIndex(i - 1, j, k, nx, ny);
          this.intUFi[intU] = fi;
          this.intUYm[intU] = j > 0 ? fi - uStrideY : fi;
          this.intUYp[intU] = j < ny - 1 ? fi + uStrideY : fi;
          this.intUZm[intU] = k > 0 ? fi - uStrideZ : fi;
          this.intUZp[intU] = k < nz - 1 ? fi + uStrideZ : fi;
          this.intUVBase[intU] = vIndex(i - 1, j, k, nx, ny);
          this.intUWBase[intU] = wIndex(i - 1, j, k, nx, ny);
          this.intUDisk[intU] = this.fanFacesX[fi];
          this.intUDrag[intU] = 0.5 * (this.dragX[cL] + this.dragX[cL + 1]);
          intU++;
        }
      }
    }
    this.ambUCount = ambU;
    this.intUCount = intU;

    let ambV = 0, intV = 0;
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i < nx; i++) {
          const fi = vIndex(i, j, k, nx, ny);
          if (this.condY[fi] === 0) {
            this.v[fi] = 0;
            continue;
          }
          if (this.ambY[fi] !== 0) {
            const inner = this.ambY[fi] === 1 ? cellIndex(i, j, k, nx, ny) : cellIndex(i, j - 1, k, nx, ny);
            this.ambVFi[ambV] = fi;
            this.ambVDrag[ambV] = Math.max(1.2, this.dragY[inner]);
            this.ambVDesk[ambV] = this.ambY[fi] === 1 ? this.deskGapDrag[i + nx * k] : 0;
            ambV++;
            continue;
          }
          const cB = cellIndex(i, j - 1, k, nx, ny);
          this.intVFi[intV] = fi;
          this.intVXm[intV] = i > 0 ? fi - 1 : fi;
          this.intVXp[intV] = i < nx - 1 ? fi + 1 : fi;
          this.intVZm[intV] = k > 0 ? fi - vStrideZ : fi;
          this.intVZp[intV] = k < nz - 1 ? fi + vStrideZ : fi;
          this.intVUBase[intV] = uIndex(i, j - 1, k, nx, ny);
          this.intVWBase[intV] = wIndex(i, j - 1, k, nx, ny);
          this.intVCB[intV] = cB;
          this.intVDisk[intV] = this.fanFacesY[fi];
          this.intVLouver[intV] = (this.louverZone[cB] || this.louverZone[cB + nx]) ? 1 : 0;
          this.intVDrag[intV] = 0.5 * (this.dragY[cB] + this.dragY[cB + nx]);
          intV++;
        }
      }
    }
    this.ambVCount = ambV;
    this.intVCount = intV;

    let ambW = 0, intW = 0;
    for (let k = 0; k <= nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const fi = wIndex(i, j, k, nx, ny);
          if (this.condZ[fi] === 0) {
            this.w[fi] = 0;
            continue;
          }
          if (this.ambZ[fi] !== 0) {
            const inner = this.ambZ[fi] === 1 ? cellIndex(i, j, k, nx, ny) : cellIndex(i, j, k - 1, nx, ny);
            this.ambWFi[ambW] = fi;
            this.ambWDrag[ambW] = Math.max(1.2, this.dragZ[inner]);
            ambW++;
            continue;
          }
          const cBack = cellIndex(i, j, k - 1, nx, ny);
          this.intWFi[intW] = fi;
          this.intWXm[intW] = i > 0 ? fi - 1 : fi;
          this.intWXp[intW] = i < nx - 1 ? fi + 1 : fi;
          this.intWYm[intW] = j > 0 ? fi - nx : fi;
          this.intWYp[intW] = j < ny - 1 ? fi + nx : fi;
          this.intWUBase[intW] = uIndex(i, j, k - 1, nx, ny);
          this.intWVBase[intW] = vIndex(i, j, k - 1, nx, ny);
          this.intWDisk[intW] = this.fanFacesZ[fi];
          this.intWDrag[intW] = 0.5 * (this.dragZ[cBack] + this.dragZ[cBack + slab]);
          intW++;
        }
      }
    }
    this.ambWCount = ambW;
    this.intWCount = intW;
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
      const cell = gridCellAt(x, y, z, this.bounds);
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
    const c = gridCellAt(x, y, z, this.bounds);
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
    const loseGpuAll = faults.loseGpuSensor;
    return {
      ...t,
      cpu: faults.loseCpuSensor ? null : t.cpu,
      edge: loseGpuAll ? null : t.edge,
      hotspot: loseGpuAll || faults.loseGpuHotspotOnly ? null : t.hotspot,
      vram: loseGpuAll ? null : t.vram,
      ssd: faults.loseSsdSensor ? null : t.ssd,
      dimm1: faults.loseDimmSensor ? null : t.dimm1,
      dimm3: faults.loseDimmSensor ? null : t.dimm3,
    };
  }

  private seriesFanMismatch(): { ratedRpmRatio: number; pressureMismatch: number } {
    const adModel = this.profile.fanHardware?.aerodeck;
    const botModel = this.profile.fanHardware?.bottom;
    const adRatedRpm = adModel ? ratedFanRpm(adModel) : FAN_CURVES.aerodeck.rpm;
    const botRatedRpm = botModel ? ratedFanRpm(botModel) : FAN_CURVES.bottom.rpm;
    const adMaxH2o = adModel?.pressureByCfm[0]?.[1] ?? FAN_CURVES.aerodeck.points[0][1];
    const botMaxH2o = botModel?.pressureByCfm[0]?.[1] ?? FAN_CURVES.bottom.points[0][1];
    return {
      ratedRpmRatio: Math.max(adRatedRpm, botRatedRpm) / Math.max(1, Math.min(adRatedRpm, botRatedRpm)),
      pressureMismatch: Math.abs(adMaxH2o - botMaxH2o) / Math.max(1e-3, Math.max(adMaxH2o, botMaxH2o)),
    };
  }

  private updateFanPressure(density: number) {
    const isVertical = this.bounds.layout === 'verticalAerodeck';
    const adRpm = this.rpms.aerodeck ?? 0;
    const botRpm = this.rpms.bottom ?? 0;
    const seriesActive = isVertical && adRpm > 5 && botRpm > 5;
    const { ratedRpmRatio, pressureMismatch } = seriesActive
      ? this.seriesFanMismatch()
      : { ratedRpmRatio: 1, pressureMismatch: 0 };
    this.fanDisks.forEach(({ bank, slot, rotorId, faces }, disk) => {
      if (!faces.length) {
        this.fanPressure[disk] = 0;
        this.fanDrag[disk] = 0;
        return;
      }
      const config = FAN_CURVES[bank];
      const model = bank === 'gpu' ? undefined : this.profile.fanHardware?.[bank];
      const diskRpm = this.rotorRpms[rotorId] ?? this.rpms[bank] ?? 0;
      const ratio = diskRpm / (model ? ratedFanRpm(model) : config.rpm);
      const points = model?.pressureByCfm ?? config.points;
      const side = bank === 'radiator';
      const top = bank === 'top';
      const radExhaust = side && this.profile?.radiatorDirection === 'exhaust';
      const topIntake = top && this.profile?.topDirection === 'intake';
      const velocity = side ? this.w : isVertical ? this.u : this.v;
      const sign = side
        ? (radExhaust ? 1 : -1)
        : top && topIntake
          ? (isVertical ? 1 : -1)
          : (isVertical ? -1 : 1);
      let referenceCfm = 0;
      if (ratio > 0) {
        for (const f of faces) referenceCfm += sign * velocity[f];
        referenceCfm *= FACE_AREA * M3S_TO_CFM / ratio;
      }
      let pressureScale = 1;
      if (seriesActive && bank === 'bottom' && ratio > 0) {
        const pairedAdRpm = this.rotorRpms[`aerodeck-${slot}`] ?? adRpm;
        const swirlFactor = clamp(1 - 0.14 * clamp(ratedRpmRatio - 1.15, 0, 0.5) - 0.06 * pressureMismatch, 0.88, 1);
        const starveFactor = diskRpm > pairedAdRpm
          ? clamp(1 - 0.40 * (diskRpm / Math.max(100, pairedAdRpm) - 1), 0.50, 1)
          : 1;
        pressureScale = swirlFactor * starveFactor;
      }
      // Fan affinity laws, with the pressure jump distributed over two grid faces.
      this.fanPressure[disk] = ratio > 0
        ? sign * MMH2O_TO_PA * interpolateCurve(points, Math.max(0, referenceCfm)) * ratio ** 2 * density / 1.2 * pressureScale
        : 0;
      this.fanDrag[disk] = ratio > 0 ? 0 : config.stoppedDrag;
    });
  }

  private applyFanMomentumAndDrag(dt: number, density: number) {
    this.updateFanPressure(density);
    const { nx, ny, slab } = this.bounds;
    const uStrideY = nx + 1;
    const uStrideZ = uStrideY * ny;
    const vStrideZ = nx * (ny + 1);
    const fanAcceleration = dt / (density * 2 * GRID_DX);
    const buoyancy = 9.81 / (this.field.ambientC + 273.15);
    // Upwind momentum predictor followed by a pressure projection.
    const u = this.u, v = this.v, w = this.w;
    const uTmp = this.uTmp, vTmp = this.vTmp, wTmp = this.wTmp;
    uTmp.set(u);
    vTmp.set(v);
    wTmp.set(w);

    const advection = dt / GRID_DX;
    const viscosity = AIR_KINEMATIC_VISCOSITY * dt / GRID_DX ** 2;
    const fanPressure = this.fanPressure;
    const fanDrag = this.fanDrag;

    // Update U (ambient boundaries + interior active X-faces)
    const ambUCount = this.ambUCount, ambUFi = this.ambUFi, ambUDrag = this.ambUDrag;
    for (let idx = 0; idx < ambUCount; idx++) {
      const fi = ambUFi[idx];
      const uOld = uTmp[fi];
      u[fi] = uOld / (1 + dt * ambUDrag[idx] * (1 + 0.65 * (uOld < 0 ? -uOld : uOld)));
    }
    const intUCount = this.intUCount, intUFi = this.intUFi;
    const intUYm = this.intUYm, intUYp = this.intUYp, intUZm = this.intUZm, intUZp = this.intUZp;
    const intUVBase = this.intUVBase, intUWBase = this.intUWBase, intUDisk = this.intUDisk, intUDrag = this.intUDrag;
    for (let idx = 0; idx < intUCount; idx++) {
      const fi = intUFi[idx];
      const uOld = uTmp[fi];
      const vb = intUVBase[idx];
      const wb = intUWBase[idx];
      const vAvg = 0.25 * (vTmp[vb] + vTmp[vb + 1] + vTmp[vb + nx] + vTmp[vb + nx + 1]);
      const wAvg = 0.25 * (wTmp[wb] + wTmp[wb + 1] + wTmp[wb + slab] + wTmp[wb + slab + 1]);
      const xm = uTmp[fi - 1], xp = uTmp[fi + 1];
      const ym = uTmp[intUYm[idx]], yp = uTmp[intUYp[idx]];
      const zm = uTmp[intUZm[idx]], zp = uTmp[intUZp[idx]];
      let uAdv = uOld
        - advection * (upwind(uOld, xm, xp, uOld) + upwind(uOld, ym, yp, vAvg) + upwind(uOld, zm, zp, wAvg))
        + viscosity * (xm + xp + ym + yp + zm + zp - 6 * uOld);
      const disk = intUDisk[idx];
      let drag = intUDrag[idx];
      if (disk >= 0) {
        drag += fanDrag[disk];
        uAdv += fanAcceleration * fanPressure[disk];
      }
      u[fi] = uAdv / (1 + dt * drag * (1 + 0.65 * (uOld < 0 ? -uOld : uOld)));
    }

    // Update V (ambient boundaries + interior Y-faces with fan disks and Boussinesq buoyancy)
    const ambVCount = this.ambVCount, ambVFi = this.ambVFi, ambVDrag = this.ambVDrag, ambVDesk = this.ambVDesk;
    for (let idx = 0; idx < ambVCount; idx++) {
      const fi = ambVFi[idx];
      const vOld = vTmp[fi];
      v[fi] = vOld / (1 + dt * (ambVDesk[idx] + ambVDrag[idx] * (1 + 0.65 * (vOld < 0 ? -vOld : vOld))));
    }
    const intVCount = this.intVCount, intVFi = this.intVFi;
    const intVXm = this.intVXm, intVXp = this.intVXp, intVZm = this.intVZm, intVZp = this.intVZp;
    const intVUBase = this.intVUBase, intVWBase = this.intVWBase;
    const intVCB = this.intVCB, intVDisk = this.intVDisk, intVLouver = this.intVLouver, intVDrag = this.intVDrag;
    const temp = this.temp;
    const ambientC = this.field.ambientC;
    const buoyDt = dt * buoyancy;
    for (let idx = 0; idx < intVCount; idx++) {
      const fi = intVFi[idx];
      const vOld = vTmp[fi];
      const ub = intVUBase[idx];
      const wb = intVWBase[idx];
      const uAvg = 0.25 * (uTmp[ub] + uTmp[ub + 1] + uTmp[ub + uStrideY] + uTmp[ub + uStrideY + 1]);
      const wAvg = 0.25 * (wTmp[wb] + wTmp[wb + nx] + wTmp[wb + slab] + wTmp[wb + slab + nx]);
      const xm = vTmp[intVXm[idx]], xp = vTmp[intVXp[idx]];
      const ym = vTmp[fi - nx], yp = vTmp[fi + nx];
      const zm = vTmp[intVZm[idx]], zp = vTmp[intVZp[idx]];
      let vAdv = vOld
        - advection * (upwind(vOld, xm, xp, uAvg) + upwind(vOld, ym, yp, vOld) + upwind(vOld, zm, zp, wAvg))
        + viscosity * (xm + xp + ym + yp + zm + zp - 6 * vOld);
      const cB = intVCB[idx];
      vAdv += buoyDt * (0.5 * (temp[cB] + temp[cB + nx]) - ambientC);
      const disk = intVDisk[idx];
      let drag = intVDrag[idx];
      if (disk >= 0) {
        drag += fanDrag[disk];
        vAdv += fanAcceleration * fanPressure[disk];
      }
      if (intVLouver[idx]) {
        const uThrough = uAvg < 0 ? -uAvg : 0;
        const vTarget = -1.15 * uThrough;
        const kTurn = 140;
        v[fi] = (vAdv + dt * kTurn * vTarget) / (1 + dt * (kTurn + drag * (1 + 0.65 * (vOld < 0 ? -vOld : vOld))));
      } else {
        v[fi] = vAdv / (1 + dt * drag * (1 + 0.65 * (vOld < 0 ? -vOld : vOld)));
      }
    }

    // Update W (ambient boundaries + interior Z-faces including RS120 radiator intake)
    const ambWCount = this.ambWCount, ambWFi = this.ambWFi, ambWDrag = this.ambWDrag;
    for (let idx = 0; idx < ambWCount; idx++) {
      const fi = ambWFi[idx];
      const wOld = wTmp[fi];
      w[fi] = wOld / (1 + dt * ambWDrag[idx] * (1 + 0.65 * (wOld < 0 ? -wOld : wOld)));
    }
    const intWCount = this.intWCount, intWFi = this.intWFi;
    const intWXm = this.intWXm, intWXp = this.intWXp, intWYm = this.intWYm, intWYp = this.intWYp;
    const intWUBase = this.intWUBase, intWVBase = this.intWVBase;
    const intWDisk = this.intWDisk, intWDrag = this.intWDrag;
    for (let idx = 0; idx < intWCount; idx++) {
      const fi = intWFi[idx];
      const wOld = wTmp[fi];
      const ub = intWUBase[idx];
      const vb = intWVBase[idx];
      const uAvg = 0.25 * (uTmp[ub] + uTmp[ub + 1] + uTmp[ub + uStrideZ] + uTmp[ub + uStrideZ + 1]);
      const vAvg = 0.25 * (vTmp[vb] + vTmp[vb + nx] + vTmp[vb + vStrideZ] + vTmp[vb + vStrideZ + nx]);
      const xm = wTmp[intWXm[idx]], xp = wTmp[intWXp[idx]];
      const ym = wTmp[intWYm[idx]], yp = wTmp[intWYp[idx]];
      const zm = wTmp[fi - slab], zp = wTmp[fi + slab];
      let wAdv = wOld
        - advection * (upwind(wOld, xm, xp, uAvg) + upwind(wOld, ym, yp, vAvg) + upwind(wOld, zm, zp, wOld))
        + viscosity * (xm + xp + ym + yp + zm + zp - 6 * wOld);
      const disk = intWDisk[idx];
      let drag = intWDrag[idx];
      if (disk >= 0) {
        drag += fanDrag[disk];
        wAdv += fanAcceleration * fanPressure[disk];
      }
      w[fi] = wAdv / (1 + dt * drag * (1 + 0.65 * (wOld < 0 ? -wOld : wOld)));
    }
  }

  private relaxAirflow(density: number, passes: number) {
    for (let pass = 0; pass < passes; pass++) {
      const dt = Math.min(0.0035, 0.75 * GRID_DX / Math.max(0.01, maxAbs(this.u) + maxAbs(this.v) + maxAbs(this.w)));
      this.applyFanMomentumAndDrag(dt, density);
      this.pressure.project(
        this.field,
        this.cells,
        [this.condX.subarray(0, this.u.length), this.condY.subarray(0, this.v.length), this.condZ.subarray(0, this.w.length)],
        [this.ambX.subarray(0, this.u.length), this.ambY.subarray(0, this.v.length), this.ambZ.subarray(0, this.w.length)],
        density, dt, this.simTime === 0 && pass === 0 ? 100 : 60,
      );
    }
  }

  private computeNoiseDba(rpms: FanSpeeds, filterDrag: number, dust: number): number {
    const turb = 2.2 * dust + 1.2 * Math.max(0, filterDrag - 1);
    const hasSideFilter = this.profile?.radiatorDirection !== 'exhaust';
    let energy = 10 ** 1.8; // 18 dBA ambient room floor
    let seriesEnergy = 0;
    const adRpm = rpms.aerodeck ?? 0;
    const botRpm = rpms.bottom ?? 0;
    const seriesActive = this.bounds.layout === 'verticalAerodeck' && adRpm > 5 && botRpm > 5;
    const rotorGroups: Partial<Record<keyof FanSpeeds, { prefix: string; count: number }>> = {
      radiator: { prefix: 'side', count: 3 },
      top: { prefix: 'top', count: 2 },
      bottom: { prefix: 'bottom', count: 3 },
      aerodeck: { prefix: 'aerodeck', count: 3 },
      gpu: { prefix: 'gpu', count: 3 },
    };
    for (let i = 0; i < NOISE_BANKS.length; i++) {
      const [key, defaultRefRpm, defaultRefDba, defaultSlope, hasFilter] = NOISE_BANKS[i];
      const hwNoise = (key === 'radiator' || key === 'top' || key === 'bottom' || key === 'aerodeck')
        ? this.profile.fanHardware?.[key]?.noise
        : undefined;
      const refRpm = hwNoise?.refRpm ?? defaultRefRpm;
      const refDba = hwNoise?.refDba ?? defaultRefDba;
      const slope = hwNoise?.slope ?? defaultSlope;
      const rpm = rpms[key] ?? 0;
      const group = rotorGroups[key];
      let bankEnergy = 0;
      if (group && this.rotorRpms[`${group.prefix}-0`] !== undefined) {
        for (let slot = 0; slot < group.count; slot++) {
          const rRpm = this.rotorRpms[`${group.prefix}-${slot}`] ?? rpm;
          if (rRpm <= 5) continue;
          const ratio = clamp(rRpm / refRpm, 0.08, 1.5);
          const applyFilterTurb = hasFilter && (key !== 'radiator' || hasSideFilter);
          const louverTurb = key === 'bottom' && this.profile?.bottomMod === 'upperGpuLouver'
            ? 0.8 * (clamp(rRpm / 3000, 0, 1) ** 2)
            : 0;
          const spl = refDba + slope * Math.log10(ratio) + (applyFilterTurb ? turb : 0.4 * turb) + louverTurb;
          bankEnergy += (1 / group.count) * (10 ** (spl / 10));
        }
      } else if (rpm > 5) {
        const ratio = clamp(rpm / refRpm, 0.08, 1.5);
        const applyFilterTurb = hasFilter && (key !== 'radiator' || hasSideFilter);
        const louverTurb = key === 'bottom' && this.profile?.bottomMod === 'upperGpuLouver'
          ? 0.8 * (clamp(rpm / 3000, 0, 1) ** 2)
          : 0;
        const spl = refDba + slope * Math.log10(ratio) + (applyFilterTurb ? turb : 0.4 * turb) + louverTurb;
        bankEnergy = 10 ** (spl / 10);
      }
      if (bankEnergy <= 0) continue;
      if (seriesActive && (key === 'aerodeck' || key === 'bottom')) {
        seriesEnergy += bankEnergy;
      } else {
        energy += bankEnergy;
      }
    }
    if (seriesActive && seriesEnergy > 0) {
      const { ratedRpmRatio, pressureMismatch } = this.seriesFanMismatch();
      const rpmGap = Math.abs(adRpm - botRpm);
      const meanRpm = 0.5 * (adRpm + botRpm);
      const speedScale = clamp((meanRpm - 400) / 1400, 0.25, 1);
      const mismatchScale = clamp(0.35 + 1.3 * clamp(ratedRpmRatio - 1.0, 0, 0.5) + 0.35 * pressureMismatch, 0.35, 1.0);
      const beatFactor = clamp(1 - rpmGap / 120, 0, 1) * (rpmGap >= 5 ? 1 : 0.35);
      const beatPenaltyDb = 3.2 * mismatchScale * speedScale * beatFactor;
      const chokePenaltyDb = botRpm > adRpm
        ? clamp(((botRpm - adRpm) / Math.max(300, adRpm)) * 8, 0, 5.0)
        : 0;
      energy += seriesEnergy * 10 ** ((beatPenaltyDb + chokePenaltyDb) / 10);
    }
    return 10 * Math.log10(energy);
  }

  private computeMetricsSnapshot(inputs: SimulationInputs, airSummary?: GpuAirSummary, thermalH = 0): CFDMetrics {
    const ambientC = inputs.ambientC;
    const rawReported = this.getReportedReadings(inputs.faults);
    const reported = {
      ...rawReported,
      cpu: calibrateDieTemp(rawReported.cpu, ambientC),
      edge: calibrateDieTemp(rawReported.edge, ambientC),
      hotspot: calibrateDieTemp(rawReported.hotspot, ambientC),
      vram: calibrateDieTemp(rawReported.vram, ambientC),
    };
    const { duties, rpms } = this;
    const dust = clamp(inputs.uncertainties.dustBuildup ?? 0, 0, 1);
    const { layout } = this.bounds;
    const isVertical = layout === 'verticalAerodeck';
    const radDir: RadiatorDirection = this.profile?.radiatorDirection ?? 'intake';
    const topDir: FanDirection = this.profile?.topDirection ?? 'exhaust';
    const bottomMod = this.profile?.bottomMod;
    const bottomSpacers = Boolean(this.profile?.bottomSpacers);
    const fanHardware = this.profile.fanHardware;
    const powerW = estimateCoolingPower(rpms, fanHardware, this.rotorRpms);
    const hasBottom = this.duties.bottom !== undefined;
    const hasAerodeck = this.duties.aerodeck !== undefined || isVertical;
    const fansStoppedByPwm = fanHardware && CHASSIS_FAN_BANKS.filter((bank) =>
      fanHardware[bank] && this.commands[bank] !== undefined && (this.commands[bank] === 0 || (this.commands[bank] ?? 0) < fanHardware[bank].rpmByPwm[0][0]));
    const physicalTemps = calibrateDieTemps(this.thermal.temperatures(), ambientC);
    const cellCount = this.cells.length;
    const pGpuCnt = this.gpuPlenumCells.length;
    const pHoseCnt = this.hosePocketCells.length;

    if (airSummary && this.flowCache && this.flowCache.version === this.flowVersion) {
      const fc = this.flowCache;
      const meanAirTempC = cellCount > 0 ? ambientC + airSummary.airSum / cellCount : ambientC;
      const maxAirTempC = cellCount > 0 ? ambientC + airSummary.airMax : ambientC;
      const gpuIntakeTempC = pGpuCnt > 0 ? ambientC + airSummary.gpuPlenumSum / pGpuCnt : ambientC;
      const hosePocketTempC = pHoseCnt > 0 ? ambientC + airSummary.hosePocketSum / pHoseCnt : ambientC;
      const stagnantHotPct = cellCount > 0 ? (airSummary.stagnantHotCount / cellCount) * 100 : 0;
      this.lastMaxDiv = fc.maxDiv;
      this.lastMeanAirC = meanAirTempC;
      const caseShellTempC = this.thermal.chassisC;
      const airAdded = this.thermal.airWarmingFromSummary(airSummary, thermalH);
      return {
        simTimeSec: this.simTime,
        ...(isVertical ? { caseLayout: layout } : {}),
        ...(radDir === 'exhaust' ? { radiatorDirection: radDir } : {}),
        ...(topDir === 'intake' ? { topDirection: topDir } : {}),
        ...(bottomMod ? { bottomMod } : {}),
        ...(bottomSpacers ? { bottomSpacers: true } : {}),
        ...(fanHardware ? { fanHardware } : {}),
        ...(fansStoppedByPwm?.length ? { fansStoppedByPwm } : {}),
        physicalTemps,
        reportedReadings: reported,
        coolantC: this.thermal.coolantC,
        duties,
        rpms,
        rotorDuties: { ...this.rotorDuties },
        rotorRpms: { ...this.rotorRpms },
        flowsCfm: fc.flowsCfm,
        rotorFlowsCfm: fc.rotorFlowsCfm,
        pressuresPa: {
          caseMean: fc.caseMean,
          gpuPlenum: fc.gpuPlenumP,
          topPlenum: fc.topPlenumP,
          hosePocket: fc.hosePocketP,
        },
        maxDivergence: fc.maxDiv,
        heatBalance: this.heatBalance,
        diagnostics: {
          noiseDba: this.computeNoiseDba(rpms, inputs.uncertainties.filterDrag, dust),
          dustBuildup: dust,
          unfilteredIntakeCfm: fc.unfilteredIntakeCfm,
          filteredIntakeCfm: fc.filteredIntakeCfm,
          dustIngressMgHr: fc.dustIngressMgHr,
          filterLoadMgHr: fc.filterLoadMgHr,
          backflowCfm: fc.backflowCfm,
          bypassPct: fc.bypassPct,
          stagnantHotPct,
          meanAirTempC,
          maxAirTempC,
          hosePocketTempC,
          gpuIntakeTempC,
          cpuCoolantDeltaC: physicalTemps.cpu - this.thermal.coolantC,
          gpuHotspotDeltaC: physicalTemps.hotspot - physicalTemps.edge,
          negativePressurePa: Math.max(0, -fc.caseMean),
          cfmPerWatt: powerW > 0 ? fc.activeCoolingCfm / powerW : 0,
          psuC: this.thermal.psuC,
          gpuHeatsinkC: this.thermal.gpuHeatsinkC,
          caseShellTempC,
          caseAirRiseC: meanAirTempC - ambientC,
          caseShellRiseC: caseShellTempC - ambientC,
          coolantRiseC: this.thermal.coolantC - ambientC,
          psuRiseC: this.thermal.psuC - ambientC,
          soakRateCPerMin: this.soakRateCPerMin,
          radAirAddedC: airAdded.loop,
          gpuAirAddedC: airAdded.gpu,
          ssdAirAddedC: airAdded.ssd,
          dimmAirAddedC: airAdded.dimm,
        },
      };
    }

    const faceArea = FACE_AREA;
    let radRear = 0;
    let radMid = 0;
    let radFront = 0;
    const { nx, slab } = this.bounds;
    let botTotal = 0;
    let botBypass = 0;
    let aerodeckTotal = 0;
    let topRear = 0;
    let topCenter = 0;
    let gpuScreen = 0;
    let gpuSide = 0;
    let rearBleed = 0;
    let frontBleed = 0;
    let netIn = 0;
    let netOut = 0;
    let filteredIn = 0;
    let unfilteredIn = 0;
    let backflowM3s = 0;
    let maxDiv = 0;

    let pSum = 0;
    const cells = this.cells;
    const cellFaceX = this.cellFaceX;
    const cellFaceY = this.cellFaceY;
    const u = this.u, v = this.v, w = this.w, p = this.p, div = this.div, temp = this.temp;

    let tSum = 0;
    let maxAirTempC = ambientC;
    let stagnantHotCount = 0;
    const invDx = 1 / GRID_DX;

    // 1. Interior fluid cell divergence, mean pressure/temperature, and stagnant hot pockets
    for (let i = 0; i < cellCount; i++) {
      const idx = cells[i];
      const fx = cellFaceX[i];
      const fy = cellFaceY[i];
      const uL = u[fx], uR = u[fx + 1];
      const vB = v[fy], vT = v[fy + nx];
      const wBk = w[idx], wFr = w[idx + slab];

      const dVal = (uR - uL + vT - vB + wFr - wBk) * invDx;
      div[idx] = dVal;
      const ad = dVal < 0 ? -dVal : dVal;
      if (ad > maxDiv) maxDiv = ad;
      pSum += p[idx];

      const tCell = temp[idx];
      tSum += tCell;
      if (tCell > maxAirTempC) maxAirTempC = tCell;
      if (tCell - ambientC >= 10) {
        const sx = uL + uR, sy = vB + vT, sz = wBk + wFr;
        if (sx * sx + sy * sy + sz * sz < 0.09) stagnantHotCount++;
      }
    }

    let pGpuSum = 0, tGpuSum = 0;
    const gpuPlenum = this.gpuPlenumCells;
    for (let i = 0; i < gpuPlenum.length; i++) {
      const c = gpuPlenum[i];
      pGpuSum += p[c];
      tGpuSum += temp[c];
    }
    let pTopSum = 0;
    const topPlenum = this.topPlenumCells;
    for (let i = 0; i < topPlenum.length; i++) pTopSum += p[topPlenum[i]];
    let pHoseSum = 0, tHoseSum = 0;
    const hosePocket = this.hosePocketCells;
    for (let i = 0; i < hosePocket.length; i++) {
      const c = hosePocket[i];
      pHoseSum += p[c];
      tHoseSum += temp[c];
    }

    const radSign = radDir === 'exhaust' ? 1 : -1;
    const topSign = topDir === 'intake' ? -1 : 1;
    const radRearFaces = this.radRearFaces;
    for (let i = 0; i < radRearFaces.length; i++) {
      const q = radSign * w[radRearFaces[i]] * faceArea;
      if (q < 0) backflowM3s -= q;
      radRear += q;
    }
    const radMidFaces = this.radMidFaces;
    for (let i = 0; i < radMidFaces.length; i++) {
      const q = radSign * w[radMidFaces[i]] * faceArea;
      if (q < 0) backflowM3s -= q;
      radMid += q;
    }
    const radFrontFaces = this.radFrontFaces;
    for (let i = 0; i < radFrontFaces.length; i++) {
      const q = radSign * w[radFrontFaces[i]] * faceArea;
      if (q < 0) backflowM3s -= q;
      radFront += q;
    }

    const botOutletFaces = this.botOutletFaces;
    for (let i = 0; i < botOutletFaces.length; i++) {
      const f = botOutletFaces[i];
      const q = (isVertical ? -u[f] : v[f]) * faceArea;
      if (q < 0) backflowM3s -= q;
      botTotal += q;
    }
    const botBypassFaces = this.botBypassFaces;
    for (let i = 0; i < botBypassFaces.length; i++) {
      const f = botBypassFaces[i];
      botBypass += (isVertical ? -u[f] : v[f]) * faceArea;
    }
    const aerodeckOutletFaces = this.aerodeckOutletFaces;
    for (let i = 0; i < aerodeckOutletFaces.length; i++) {
      const q = -u[aerodeckOutletFaces[i]] * faceArea;
      if (q < 0) backflowM3s -= q;
      aerodeckTotal += q;
    }

    const topRearFaces = this.topRearFaces;
    for (let i = 0; i < topRearFaces.length; i++) {
      const f = topRearFaces[i];
      const q = topSign * (isVertical ? -u[f] : v[f]) * faceArea;
      if (q < 0) backflowM3s -= q;
      topRear += q;
    }
    const topCenterFaces = this.topCenterFaces;
    for (let i = 0; i < topCenterFaces.length; i++) {
      const f = topCenterFaces[i];
      const q = topSign * (isVertical ? -u[f] : v[f]) * faceArea;
      if (q < 0) backflowM3s -= q;
      topCenter += q;
    }

    const gpuScreenFaces = this.gpuScreenFaces;
    for (let i = 0; i < gpuScreenFaces.length; i++) {
      const f = gpuScreenFaces[i];
      const vb = isVertical ? -u[f] : v[f];
      if (vb > 0) gpuScreen += vb * faceArea;
    }
    const gpuSideFrontFaces = this.gpuSideFrontFaces;
    for (let i = 0; i < gpuSideFrontFaces.length; i++) {
      const wf = w[gpuSideFrontFaces[i]];
      if (wf > 0) gpuSide += wf * faceArea;
    }
    const gpuSideBackFaces = this.gpuSideBackFaces;
    for (let i = 0; i < gpuSideBackFaces.length; i++) {
      const wb = -w[gpuSideBackFaces[i]];
      if (wb > 0) gpuSide += wb * faceArea;
    }

    const openings = this.openings;
    for (let i = 0; i < openings.length; i++) {
      const op = openings[i];
      const vel = op.axis === 0 ? u[op.index] : op.axis === 1 ? v[op.index] : w[op.index];
      const q = op.sign * vel * faceArea;
      if (q > 0) netOut += q;
      else {
        const inQ = -q;
        netIn += inQ;
        if (op.filtered) filteredIn += inQ;
        else unfilteredIn += inQ;
      }
      if (op.rearBleed) rearBleed += q;
      if (op.frontBleed) frontBleed += q;
    }

    const radTotal = radRear + radMid + radFront;
    const topTotal = topRear + topCenter;
    const caseMean = cellCount > 0 ? pSum / cellCount : 0;
    const filteredIntakeCfm = filteredIn * M3S_TO_CFM;
    const unfilteredIntakeCfm = unfilteredIn * M3S_TO_CFM;
    // Indoor PM (~35 ug/m^3 -> 0.0595 mg/hr per CFM); dust filters trap ~78%.
    const mgPerHrPerCfm = 0.0595;
    const filterLoadMgHr = filteredIntakeCfm * mgPerHrPerCfm * 0.78;
    const dustIngressMgHr = unfilteredIntakeCfm * mgPerHrPerCfm + filteredIntakeCfm * mgPerHrPerCfm * 0.22;
    const rotorFlowsCfm: Record<string, number> = {};
    for (const { bank, rotorId, faces } of this.fanDisks) {
      if (!faces.length) continue;
      const side = bank === 'radiator';
      const top = bank === 'top';
      const radExhaust = side && radDir === 'exhaust';
      const topIntake = top && topDir === 'intake';
      const velocity = side ? w : isVertical ? u : v;
      const sign = side
        ? (radExhaust ? 1 : -1)
        : top && topIntake
          ? (isVertical ? 1 : -1)
          : (isVertical ? -1 : 1);
      let q = 0;
      for (const f of faces) q += sign * velocity[f];
      rotorFlowsCfm[rotorId] = Math.max(0, q * faceArea * M3S_TO_CFM);
    }
    const bottomCfm = botTotal * M3S_TO_CFM;
    const bypassCfm = botBypass * M3S_TO_CFM;
    const aerodeckCfm = aerodeckTotal * M3S_TO_CFM;
    const frontIntakeCfm = hasBottom ? bottomCfm : aerodeckCfm;
    const activeCoolingCfm = Math.max(0, radTotal * M3S_TO_CFM) + Math.max(0, frontIntakeCfm) + Math.max(0, topTotal * M3S_TO_CFM);
    const meanAirTempC = cellCount > 0 ? tSum / cellCount : ambientC;
    this.lastMaxDiv = maxDiv;
    this.lastMeanAirC = meanAirTempC;
    const caseShellTempC = this.thermal.chassisC;
    const airAdded = this.thermal.airWarmingAddedC(this.field, this.cells);
    const pTopCnt = topPlenum.length;
    const flowsCfm: CFDMetrics['flowsCfm'] = {
      radiator: radTotal * M3S_TO_CFM,
      radiatorRear: radRear * M3S_TO_CFM,
      radiatorMid: radMid * M3S_TO_CFM,
      radiatorFront: radFront * M3S_TO_CFM,
      ...(hasBottom ? { bottom: bottomCfm } : {}),
      bottomBypass: bypassCfm,
      ...(hasAerodeck ? { aerodeck: aerodeckCfm } : {}),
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
    };
    const gpuPlenumP = pGpuCnt > 0 ? pGpuSum / pGpuCnt : 0;
    const topPlenumP = pTopCnt > 0 ? pTopSum / pTopCnt : 0;
    const hosePocketP = pHoseCnt > 0 ? pHoseSum / pHoseCnt : 0;
    const backflowCfm = backflowM3s * M3S_TO_CFM;
    const bypassPct = frontIntakeCfm > 0.5 ? clamp((Math.max(0, bypassCfm) / frontIntakeCfm) * 100, 0, 100) : 0;
    this.flowCache = {
      version: this.flowVersion,
      caseMean,
      gpuPlenumP,
      topPlenumP,
      hosePocketP,
      maxDiv,
      flowsCfm,
      rotorFlowsCfm,
      filteredIntakeCfm,
      unfilteredIntakeCfm,
      dustIngressMgHr,
      filterLoadMgHr,
      backflowCfm,
      bypassPct,
      activeCoolingCfm,
    };

    return {
      simTimeSec: this.simTime,
      ...(isVertical ? { caseLayout: layout } : {}),
      ...(radDir === 'exhaust' ? { radiatorDirection: radDir } : {}),
      ...(topDir === 'intake' ? { topDirection: topDir } : {}),
      ...(bottomMod ? { bottomMod } : {}),
      ...(bottomSpacers ? { bottomSpacers: true } : {}),
      ...(fanHardware ? { fanHardware } : {}),
      ...(fansStoppedByPwm?.length ? { fansStoppedByPwm } : {}),
      physicalTemps,
      reportedReadings: reported,
      coolantC: this.thermal.coolantC,
      duties,
      rpms,
      rotorDuties: { ...this.rotorDuties },
      rotorRpms: { ...this.rotorRpms },
      flowsCfm: {
        radiator: radTotal * M3S_TO_CFM,
        radiatorRear: radRear * M3S_TO_CFM,
        radiatorMid: radMid * M3S_TO_CFM,
        radiatorFront: radFront * M3S_TO_CFM,
        ...(hasBottom ? { bottom: bottomCfm } : {}),
        bottomBypass: bypassCfm,
        ...(hasAerodeck ? { aerodeck: aerodeckCfm } : {}),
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
      rotorFlowsCfm,
      pressuresPa: {
        caseMean,
        gpuPlenum: pGpuCnt > 0 ? pGpuSum / pGpuCnt : 0,
        topPlenum: pTopCnt > 0 ? pTopSum / pTopCnt : 0,
        hosePocket: pHoseCnt > 0 ? pHoseSum / pHoseCnt : 0,
      },
      maxDivergence: maxDiv,
      heatBalance: this.heatBalance,
      diagnostics: {
        noiseDba: this.computeNoiseDba(rpms, inputs.uncertainties.filterDrag, dust),
        dustBuildup: dust,
        unfilteredIntakeCfm,
        filteredIntakeCfm,
        dustIngressMgHr,
        filterLoadMgHr,
        backflowCfm: backflowM3s * M3S_TO_CFM,
        bypassPct: frontIntakeCfm > 0.5 ? clamp((Math.max(0, bypassCfm) / frontIntakeCfm) * 100, 0, 100) : 0,
        stagnantHotPct: cellCount > 0 ? (stagnantHotCount / cellCount) * 100 : 0,
        meanAirTempC,
        maxAirTempC,
        hosePocketTempC: pHoseCnt > 0 ? tHoseSum / pHoseCnt : ambientC,
        gpuIntakeTempC: pGpuCnt > 0 ? tGpuSum / pGpuCnt : ambientC,
        cpuCoolantDeltaC: physicalTemps.cpu - this.thermal.coolantC,
        gpuHotspotDeltaC: physicalTemps.hotspot - physicalTemps.edge,
        negativePressurePa: Math.max(0, -caseMean),
        cfmPerWatt: powerW > 0 ? activeCoolingCfm / powerW : 0,
        psuC: this.thermal.psuC,
        gpuHeatsinkC: this.thermal.gpuHeatsinkC,
        caseShellTempC,
        caseAirRiseC: meanAirTempC - ambientC,
        caseShellRiseC: caseShellTempC - ambientC,
        coolantRiseC: this.thermal.coolantC - ambientC,
        psuRiseC: this.thermal.psuC - ambientC,
        soakRateCPerMin: this.soakRateCPerMin,
        radAirAddedC: airAdded.loop,
        gpuAirAddedC: airAdded.gpu,
        ssdAirAddedC: airAdded.ssd,
        dimmAirAddedC: airAdded.dimm,
      },
    };
  }


  private effectiveCpuWatts(inputs: SimulationInputs) {
    return inputs.cpuWatts + (inputs.faults.burstActive ? 42 : 0);
  }

  private refreshFanCommands(inputs: SimulationInputs, dt: number, steady: boolean) {
    this.commands = this.runtime.step(this.profile, this.getReportedReadings(inputs.faults), dt, steady, {
      ambientC: inputs.ambientC,
      dustBuildup: inputs.uncertainties.dustBuildup,
    });
  }

  private getFaultKey(faults: SimulationFaults): string {
    return [
      faults.loseCpuSensor,
      faults.loseGpuSensor,
      faults.loseGpuHotspotOnly,
      faults.loseSsdSensor,
      faults.loseDimmSensor,
      faults.stallAerodeckFans,
    ].map((flag) => Number(Boolean(flag))).join(':');
  }

  private chassisFanRpmAtDuty(bank: ChassisFanBank, duty: number): number {
    const model = this.profile.fanHardware?.[bank];
    if (!model) return interpolateCurve(RPM_CALIBRATION[bank === 'aerodeck' ? 'bottom' : bank], duty);
    return duty === 0 || duty < model.rpmByPwm[0][0] ? 0 : interpolateCurve(model.rpmByPwm, duty);
  }

  private actuatorRpmAtDuty(bank: ActuatorKey, duty: number, stalled = false): number {
    if (stalled) return 0;
    const d = clamp(duty, 0, 100);
    if (bank === 'gpu') return d <= 0 ? 0 : interpolateCurve(RPM_CALIBRATION.gpu, d);
    if (bank === 'pump') return interpolateCurve(RPM_CALIBRATION.pump, d);
    if (bank === 'psu') return d > 0 ? 750 + 22.5 * d : 0;
    return this.chassisFanRpmAtDuty(bank, d);
  }

  private updateActuators(inputs: SimulationInputs) {
    // The GPU driver has its own temperature control. Model separate start/stop points
    // around 50°C to represent Zero RPM without numerical chatter.
    this.gpuSpinning = !inputs.gpuZeroRpm || this.thermal.hotspotC >= (this.gpuSpinning ? 47 : 53);
    const autoGpu = this.gpuSpinning ? gpuCurveDuty(inputs.profileId, this.thermal.hotspotC, false) : 0;
    const systemDcW = this.effectiveCpuWatts(inputs) + inputs.gpuWatts + AUXILIARY_DC_W;
    const autoPsu = systemDcW > 340 ? clamp(20 + (systemDcW - 340) / 510 * 80, 20, 100) : 0;
    const manualChannels = inputs.manualFans?.channels;
    const manualRotors = inputs.manualFans?.rotors;
    const hasBottom = Boolean(this.profile.controls.bottom);
    const hasAerodeck = this.commands.aerodeck !== undefined || this.bounds.layout === 'verticalAerodeck';

    const channelDuties: FanSpeeds = {
      radiator: inputs.faults.stallRadiatorFans ? 0 : clamp(manualChannels?.radiator ?? this.commands.radiator, 0, 100),
      top: inputs.faults.stallTopFans ? 0 : clamp(manualChannels?.top ?? this.commands.top, 0, 100),
      ...(hasBottom ? { bottom: inputs.faults.stallBottomFans ? 0 : clamp(manualChannels?.bottom ?? (this.commands.bottom ?? 0), 0, 100) } : {}),
      ...(hasAerodeck ? { aerodeck: inputs.faults.stallAerodeckFans ? 0 : clamp(manualChannels?.aerodeck ?? (this.commands.aerodeck ?? 0), 0, 100) } : {}),
      pump: inputs.faults.stallPump ? 0 : clamp(manualChannels?.pump ?? this.commands.pump, 0, 100),
      gpu: clamp(manualChannels?.gpu ?? autoGpu, 0, 100),
      psu: clamp(manualChannels?.psu ?? autoPsu, 0, 100),
    };

    const nextRotorDuties: Record<string, number> = {};
    const nextRotorRpms: Record<string, number> = {};
    const resolveBank = (
      bank: Exclude<ActuatorKey, 'pump' | 'psu'>,
      prefix: string,
      count: number,
      stalled: boolean,
    ) => {
      const chDuty = channelDuties[bank] ?? 0;
      let dutySum = 0;
      let rpmSum = 0;
      let anyOverride = false;
      for (let slot = 0; slot < count; slot++) {
        const rotorId = `${prefix}-${slot}`;
        const override = manualRotors?.[rotorId];
        if (override !== undefined) anyOverride = true;
        const rDuty = stalled ? 0 : clamp(override ?? chDuty, 0, 100);
        const rRpm = this.actuatorRpmAtDuty(bank, rDuty, stalled);
        nextRotorDuties[rotorId] = rDuty;
        nextRotorRpms[rotorId] = rRpm;
        dutySum += rDuty;
        rpmSum += rRpm;
      }
      if (anyOverride) {
        channelDuties[bank] = dutySum / count;
        return rpmSum / count;
      }
      return this.actuatorRpmAtDuty(bank, chDuty, stalled);
    };

    const radRpm = resolveBank('radiator', 'side', 3, Boolean(inputs.faults.stallRadiatorFans));
    const topRpm = resolveBank('top', 'top', 2, Boolean(inputs.faults.stallTopFans));
    const botRpm = hasBottom ? resolveBank('bottom', 'bottom', 3, Boolean(inputs.faults.stallBottomFans)) : undefined;
    const adRpm = hasAerodeck ? resolveBank('aerodeck', 'aerodeck', 3, Boolean(inputs.faults.stallAerodeckFans)) : undefined;
    const gpuRpm = resolveBank('gpu', 'gpu', 3, false);

    const psuDuty = clamp(manualRotors?.['psu-0'] ?? channelDuties.psu, 0, 100);
    const psuRpm = this.actuatorRpmAtDuty('psu', psuDuty, false);
    channelDuties.psu = psuDuty;
    nextRotorDuties['psu-0'] = psuDuty;
    nextRotorRpms['psu-0'] = psuRpm;

    this.rotorDuties = nextRotorDuties;
    this.rotorRpms = nextRotorRpms;
    this.duties = channelDuties;
    this.rpms = {
      radiator: radRpm,
      top: topRpm,
      ...(hasBottom ? { bottom: botRpm } : {}),
      ...(hasAerodeck ? { aerodeck: adRpm } : {}),
      pump: this.actuatorRpmAtDuty('pump', channelDuties.pump, Boolean(inputs.faults.stallPump)),
      gpu: gpuRpm,
      psu: psuRpm,
    };
  }

  /**
   * Advances the thermal network and air enthalpy through the requested time.
   * Momentum is relaxed on the faster airflow time scale and held during each thermal interval.
   */
  step(
    inputs: SimulationInputs,
    dtSeconds = 0.25,
    options?: { steadyFan?: boolean; fluidSubsteps?: number; skipFlow?: boolean },
  ): CFDMetrics {
    return this.stepSteps(inputs, dtSeconds, options).next().value as CFDMetrics;
  }

  stepAsync(
    inputs: SimulationInputs,
    dtSeconds = 0.25,
    options?: { steadyFan?: boolean; fluidSubsteps?: number; skipFlow?: boolean },
  ): Promise<CFDMetrics> {
    return this.runAsyncSteps(this.stepSteps(inputs, dtSeconds, options, this.gpuThermal));
  }

  private async runAsyncSteps(steps: Generator<Promise<HeatBalance>, CFDMetrics, HeatBalance>): Promise<CFDMetrics> {
    let step = steps.next();
    while (!step.done) step = steps.next(await step.value);
    return step.value;
  }

  private *stepSteps(
    inputs: SimulationInputs,
    dtSeconds: number,
    options?: { steadyFan?: boolean; fluidSubsteps?: number; skipFlow?: boolean },
    gpu?: GpuThermalBackend,
  ): Generator<Promise<HeatBalance>, CFDMetrics, HeatBalance> {
    if (!(dtSeconds > 0) || !Number.isFinite(dtSeconds)) return this.lastMetrics;
    this.field.ambientC = inputs.ambientC;
    this.rebuildGeometry(inputs.uncertainties);
    const density = 101325 / (287.05 * (273.15 + inputs.ambientC));
    const latestProfile = getProfile(inputs.profileId);
    if (latestProfile !== this.profile) {
      const nextProfile = latestProfile;
      const isHotEdit =
        nextProfile.id === this.profile.id ||
        nextProfile.baseProfileId === this.profile.id ||
        this.profile.baseProfileId === nextProfile.id;
      const prevLayout = this.bounds.layout;
      const nextLayout = nextProfile.caseLayout ?? 'horizontal';
      const prevHasBottom = Boolean(this.profile.controls.bottom);
      const nextHasBottom = Boolean(nextProfile.controls.bottom);
      const prevRadDir = this.profile.radiatorDirection ?? 'intake';
      const nextRadDir = nextProfile.radiatorDirection ?? 'intake';
      const prevTopDir = this.profile.topDirection ?? 'exhaust';
      const nextTopDir = nextProfile.topDirection ?? 'exhaust';
      const prevBottomMod = this.profile.bottomMod;
      const nextBottomMod = nextProfile.bottomMod;
      const prevBottomSpacers = Boolean(this.profile.bottomSpacers);
      const nextBottomSpacers = Boolean(nextProfile.bottomSpacers);
      const hardwareChanged = this.profile.fanHardware !== nextProfile.fanHardware;
      if (isHotEdit) this.runtime.clearCurveMemory();
      else this.runtime.reset();
      this.profile = nextProfile;
      if (prevLayout !== nextLayout || prevHasBottom !== nextHasBottom || prevRadDir !== nextRadDir || prevTopDir !== nextTopDir || prevBottomMod !== nextBottomMod || prevBottomSpacers !== nextBottomSpacers || hardwareChanged) {
        if (prevLayout !== nextLayout) {
          this.configureBounds(nextLayout);
          this.u.fill(0);
          this.v.fill(0);
          this.w.fill(0);
          this.p.fill(0);
          this.div.fill(0);
          this.temp.fill(Number.isFinite(this.lastMeanAirC) ? this.lastMeanAirC : inputs.ambientC);
        }
        this.lastGeometryKey = '';
        this.rebuildGeometry(inputs.uncertainties);
        this.flowSolvedGeometryKey = '';
      }
      this.flowSolvedDiskRpms.fill(-1);
      this.refreshFanCommands(inputs, 0, true);
      this.controllerElapsed = 0;
      this.flowSolvedWorkloadKey = '';
    }
    const faultKey = this.getFaultKey(inputs.faults);
    const dust = clamp(inputs.uncertainties.dustBuildup ?? 0, 0, 1);
    let remaining = dtSeconds;
    let flowSolved = false;

    while (remaining > 1e-9) {
      if (this.controllerElapsed >= CONTROLLER_INTERVAL - 1e-9 || options?.steadyFan || this.controlFaultKey !== faultKey) {
        this.refreshFanCommands(inputs, this.controllerElapsed, Boolean(options?.steadyFan));
        this.controllerElapsed = 0;
        this.controlFaultKey = faultKey;
      }
      const dt = Math.min(remaining, CONTROLLER_INTERVAL - this.controllerElapsed);
      this.updateActuators(inputs);
      const substeps = options?.fluidSubsteps ?? (this.simTime === 0 ? 10 : 4);
      if (!options?.skipFlow && substeps > 0 && !flowSolved) {
        const workloadKey = `${this.effectiveCpuWatts(inputs)}:${inputs.gpuWatts}:${faultKey}`;
        const diskRpmChanged = this.fanDisks.some(
          (d, idx) => Math.abs((this.rotorRpms[d.rotorId] ?? 0) - this.flowSolvedDiskRpms[idx]) > 0.5,
        );
        const rpmChanged =
          diskRpmChanged ||
          Math.abs(this.rpms.radiator - this.flowSolvedRpms.radiator) > 0.5 ||
          Math.abs(this.rpms.top - this.flowSolvedRpms.top) > 0.5 ||
          Math.abs((this.rpms.bottom ?? 0) - this.flowSolvedRpms.bottom) > 0.5 ||
          Math.abs((this.rpms.aerodeck ?? 0) - this.flowSolvedRpms.aerodeck) > 0.5 ||
          Math.abs(this.rpms.gpu - this.flowSolvedRpms.gpu) > 0.5;
        const tempChanged = Math.abs(this.lastMeanAirC - this.flowSolvedMeanAirC) >= 0.35;
        const stateChanged =
          this.simTime === 0 ||
          this.flowSolvedGeometryKey !== this.lastGeometryKey ||
          this.flowSolvedAmbientC !== inputs.ambientC ||
          this.flowSolvedWorkloadKey !== workloadKey;

        if (stateChanged || rpmChanged) this.flowSettleTicks = 2;
        if (stateChanged || rpmChanged || tempChanged || this.flowSettleTicks > 0 || this.lastMaxDiv >= 1.5) {
          if (gpu && this.thermal.isAirGpuResident) {
            yield this.thermal.syncAirFromGpu(gpu, this.field) as unknown as Promise<HeatBalance>;
          }
          const passes = stateChanged || rpmChanged ? substeps : Math.min(substeps, 2);
          this.relaxAirflow(density, passes);
          this.flowVersion++;
          this.thermal.markTransportDirty();
          this.flowSolvedGeometryKey = this.lastGeometryKey;
          this.flowSolvedAmbientC = inputs.ambientC;
          this.flowSolvedWorkloadKey = workloadKey;
          this.flowSolvedMeanAirC = this.lastMeanAirC;
          this.flowSolvedRpms.radiator = this.rpms.radiator;
          this.flowSolvedRpms.top = this.rpms.top;
          this.flowSolvedRpms.bottom = this.rpms.bottom ?? 0;
          this.flowSolvedRpms.aerodeck = this.rpms.aerodeck ?? 0;
          this.flowSolvedRpms.gpu = this.rpms.gpu;
          for (let i = 0; i < this.fanDisks.length; i++) {
            this.flowSolvedDiskRpms[i] = this.rotorRpms[this.fanDisks[i].rotorId] ?? 0;
          }
          if (this.flowSettleTicks > 0) this.flowSettleTicks--;
        }
        flowSolved = true;
      }
      const thermalArgs = [
        dt, this.field, this.cells, [this.ambX, this.ambY, this.ambZ], density,
        this.effectiveCpuWatts(inputs), inputs.gpuWatts, this.rpms.pump, this.rpms.psu, dust,
      ] satisfies Parameters<ThermalModel['advance']>;
      this.heatBalance = gpu?.available
        ? yield this.thermal.advanceAsync(gpu, ...thermalArgs)
        : this.thermal.advance(...thermalArgs);
      const soakAlpha = 1 - Math.exp(-dt / 6);
      this.soakRateCPerMin += soakAlpha * (this.thermal.lastSlowClimbCPerMin - this.soakRateCPerMin);
      this.controllerElapsed += dt;
      this.simTime += dt;
      remaining -= dt;
    }
    this.lastMetrics = this.computeMetricsSnapshot(
      inputs,
      this.thermal.lastThermalSummary,
      this.thermal.lastSubstepStepH,
    );
    return this.lastMetrics;
  }

  async stepBatchAsync(
    inputs: SimulationInputs,
    tickDts: readonly number[],
    options?: { steadyFan?: boolean; fluidSubsteps?: number; skipFlow?: boolean },
  ): Promise<CFDMetrics[]> {
    const gpu = this.gpuThermal;
    if (tickDts.length <= 1 || !gpu?.available || !gpu.advanceMulti) {
      return [await this.stepAsync(inputs, tickDts[0] ?? 0.25, options)];
    }
    const dt = tickDts[0];
    if (!tickDts.every((d) => Math.abs(d - dt) < 1e-9)) {
      const out: CFDMetrics[] = [];
      for (const d of tickDts) out.push(await this.stepAsync(inputs, d, options));
      return out;
    }

    const first = await this.stepAsync(inputs, dt, options);
    const restCount = tickDts.length - 1;
    if (restCount <= 0) return [first];

    // Check if the remaining ticks in this 1 s controller window are steady enough for a multi-tick GPU batch.
    const gpuThreshold = this.gpuSpinning ? 47 : 53;
    const nearGpuThreshold = inputs.gpuZeroRpm && Math.abs(this.thermal.hotspotC - gpuThreshold) <= 6;
    const canBatch =
      gpu.available &&
      this.flowSettleTicks === 0 &&
      this.lastMaxDiv < 1.5 &&
      Math.abs(this.lastMeanAirC - this.flowSolvedMeanAirC) < 0.18 &&
      !nearGpuThreshold &&
      this.controllerElapsed + restCount * dt <= CONTROLLER_INTERVAL + 1e-9;

    if (!canBatch) {
      const out: CFDMetrics[] = [first];
      for (let i = 1; i < tickDts.length; i++) {
        out.push(await this.stepAsync(inputs, tickDts[i], options));
      }
      return out;
    }

    const density = 101325 / (287.05 * (273.15 + inputs.ambientC));
    const dust = clamp(inputs.uncertainties.dustBuildup ?? 0, 0, 1);
    const thermalArgs = [
      dt, this.field, this.cells, [this.ambX, this.ambY, this.ambZ], density,
      this.effectiveCpuWatts(inputs), inputs.gpuWatts, this.rpms.pump, this.rpms.psu, dust,
    ] satisfies Parameters<ThermalModel['advance']>;

    const batchResults = await this.thermal.advanceMultiAsync(gpu, restCount, { readbackAir: false }, ...thermalArgs);
    const out: CFDMetrics[] = [first];
    if (batchResults.length === restCount) {
      for (let i = 0; i < batchResults.length; i++) {
        const res = batchResults[i];
        this.heatBalance = res.heatBalance;
        const soakAlpha = 1 - Math.exp(-dt / 6);
        this.soakRateCPerMin += soakAlpha * (this.thermal.lastSlowClimbCPerMin - this.soakRateCPerMin);
        this.controllerElapsed += dt;
        this.simTime += dt;
        this.lastMetrics = this.computeMetricsSnapshot(inputs, res.airSummary, res.h);
        out.push(this.lastMetrics);
      }
    } else {
      // Spillover ran tick 1 on CPU; run any remaining ticks normally.
      const res0 = batchResults[0];
      this.heatBalance = res0.heatBalance;
      const soakAlpha = 1 - Math.exp(-dt / 6);
      this.soakRateCPerMin += soakAlpha * (this.thermal.lastSlowClimbCPerMin - this.soakRateCPerMin);
      this.controllerElapsed += dt;
      this.simTime += dt;
      this.lastMetrics = this.computeMetricsSnapshot(inputs, res0.airSummary, res0.h);
      out.push(this.lastMetrics);
      for (let i = 2; i < tickDts.length; i++) {
        out.push(await this.stepAsync(inputs, tickDts[i], options));
      }
    }
    return out;
  }

  /** Advances multi-second thermal soak efficiently by pairing exact 0.5 s boundary solves with slow-mass extrapolation. */
  stepThermalMacro(inputs: SimulationInputs, dtMacro = 10, fluidSubsteps = 0): CFDMetrics {
    return this.macroSteps(inputs, dtMacro, fluidSubsteps).next().value as CFDMetrics;
  }

  stepThermalMacroAsync(inputs: SimulationInputs, dtMacro = 10, fluidSubsteps = 0): Promise<CFDMetrics> {
    return this.runAsyncSteps(this.macroSteps(inputs, dtMacro, fluidSubsteps, this.gpuThermal));
  }

  private *macroSteps(
    inputs: SimulationInputs, dtMacro: number, fluidSubsteps: number, gpu?: GpuThermalBackend,
  ): Generator<Promise<HeatBalance>, CFDMetrics, HeatBalance> {
    if (dtMacro <= 1.5 || !Number.isFinite(dtMacro)) return yield* this.stepSteps(inputs, dtMacro, { fluidSubsteps }, gpu);
    const preDt = 0.5;
    const postDt = 0.5;
    const jump = dtMacro - preDt - postDt;
    const before = this.thermal.snapshotNodes();
    yield* this.stepSteps(inputs, preDt, { fluidSubsteps }, gpu);
    if (gpu && this.thermal.isAirGpuResident) {
      yield this.thermal.syncAirFromGpu(gpu, this.field) as unknown as Promise<HeatBalance>;
    }
    this.thermal.extrapolateSlowSoak(before, preDt, jump, this.field, this.cells);
    this.simTime += jump;
    this.controllerElapsed += jump;
    const result = yield* this.stepSteps(inputs, postDt, { fluidSubsteps: fluidSubsteps > 0 ? Math.min(2, fluidSubsteps) : 0 }, gpu);
    const soakAlpha = 1 - Math.exp(-jump / 6);
    this.soakRateCPerMin += soakAlpha * (this.thermal.lastSlowClimbCPerMin - this.soakRateCPerMin);
    result.diagnostics.soakRateCPerMin = this.soakRateCPerMin;
    return result;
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
    this.profile = getProfile(inputs.profileId);
    this.configureBounds(this.profile.caseLayout ?? 'horizontal');
    this.u.fill(0);
    this.v.fill(0);
    this.w.fill(0);
    this.p.fill(0);
    this.div.fill(0);
    this.temp.fill(ambientC);
    this.field.ambientC = ambientC;
    this.thermal.reset(ambientC, inputs.cpuWatts);
    this.lastGeometryKey = '';
    this.rebuildGeometry(inputs.uncertainties);
    this.simTime = 0;
    this.controllerElapsed = 0;
    this.soakRateCPerMin = 0;
    this.lastMaxDiv = Infinity;
    this.lastMeanAirC = ambientC;
    this.flowVersion++;
    this.flowCache = undefined;
    this.flowSolvedGeometryKey = '';
    this.flowSolvedAmbientC = NaN;
    this.flowSolvedWorkloadKey = '';
    this.flowSolvedMeanAirC = NaN;
    this.flowSolvedRpms = { radiator: -1, top: -1, bottom: -1, aerodeck: -1, gpu: -1 };
    this.flowSolvedDiskRpms.fill(-1);
    this.flowSettleTicks = 0;
    this.controlFaultKey = this.getFaultKey(inputs.faults);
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
