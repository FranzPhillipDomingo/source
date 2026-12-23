import { clamp } from '@/lib/caseGeometry';
import {
  CONTROL_KEYS,
  FanControlRuntime,
  RPM_CALIBRATION,
  getEnvironmentCurveShift,
  interpolateCurve,
  type ControlKey,
  type CurvePoint,
  type GraphSpec,
  type ProfileDefinition,
  type SensorKey,
  type SensorReadings,
  type TriggerSpec,
} from '@/lib/fanProfiles';
import { DRAFT_PROFILE_ID, isFallbackPlumbingCurve } from '@/lib/profileEditor';
import {
  DUST_STRESS_MIN_BUILDUP,
  benchmarkStageEnvironment,
  hasSevereThermalOverrun,
  type BenchmarkReading,
  type BenchmarkResult,
  type BenchmarkStage,
  type BenchmarkSuiteId,
} from './benchmark';
import { bankFocusHeadroomC, type AutoTuneGoalId, type RpmSweepSummary } from './autoTuneSweep';
export type { AutoTuneGoalId };
import { WORKLOAD_PRESETS, type SimulationInputs } from './cfdSolver';
import {
  COOLING_TARGETS,
  hasCustomThermalLimits,
  resolveThermalLimits,
  type ThermalLimits,
  type ThermalLimitsInput,
} from './coolingComparison';

export interface AutoTunePolicyOptions {
  ignoreEfficiency?: boolean;
  thermalLimits?: ThermalLimitsInput;
}

export type AutoTuneDepthId = 'quick' | 'deep' | 'thorough';
export type AutoTuneProximityId = 'close' | 'balanced' | 'explore';
export type AutoTuneSearchMode = 'explore' | 'refine' | 'polish' | 'reheat';

export const AUTO_TUNE_GOALS: Record<
  AutoTuneGoalId,
  { label: string; shortLabel: string; description: string }
> = {
  balanced: {
    label: 'Balanced Score',
    shortLabel: 'Balanced',
    description: 'Maximizes overall Benchmarker score with zero raw-score regression.',
  },
  coolEfficient: {
    label: 'Cool & Efficient',
    shortLabel: 'Cool + Eff',
    description: 'Prioritizes lowest temperatures at the most efficient RPM, stopping right at each bank’s diminishing-returns knee.',
  },
  cooling: {
    label: 'Max Cooling',
    shortLabel: 'Max Cooling',
    description: 'Prioritizes lowest peak temperatures and maximum thermal & heat-soak headroom under heavy loads.',
  },
  efficiency: {
    label: 'Efficiency',
    shortLabel: 'Efficiency',
    description: 'Maximizes heat rejected per fan watt (J/J) and eliminates wasted RPM while preserving safe thermal margins.',
  },
  quiet: {
    label: 'Quiet',
    shortLabel: 'Quiet',
    description: 'Minimizes mean and peak dBA acoustic output while preserving safe thermal margins.',
  },
};

export const AUTO_TUNE_DEPTHS: Record<
  AutoTuneDepthId,
  { label: string; rounds: number; batchSize: number; checkpointEvery: number; description: string }
> = {
  quick: {
    label: 'Quick',
    rounds: 4,
    batchSize: 6,
    checkpointEvery: 0,
    description: '4 rounds × 6 candidates (~2–5 min). Fast knee-guided polish.',
  },
  deep: {
    label: 'Deep',
    rounds: 12,
    batchSize: 8,
    checkpointEvery: 0,
    description: '12 rounds × 8 candidates (~10–25 min). Thorough multi-bank search.',
  },
  thorough: {
    label: 'Thorough (Hours)',
    rounds: 40,
    batchSize: 10,
    checkpointEvery: 8,
    description: 'Up to 40 rounds × 10 candidates with Round-8 full-suite checkpoints.',
  },
};

export const AUTO_TUNE_PROXIMITIES: Record<
  AutoTuneProximityId,
  { label: string; weight: number; maxDutyDelta: number; maxTempDelta: number; description: string }
> = {
  close: {
    label: 'Stay Close',
    weight: 0.15,
    maxDutyDelta: 12,
    maxTempDelta: 4,
    description: 'Tightly anchored near the starting profile (±12% duty, ±4 °C).',
  },
  balanced: {
    label: 'Balanced',
    weight: 0.06,
    maxDutyDelta: 28,
    maxTempDelta: 8,
    description: 'Moderate room to reshape curves around knees (±28% duty, ±8 °C).',
  },
  explore: {
    label: 'Explore',
    weight: 0.01,
    maxDutyDelta: 55,
    maxTempDelta: 14,
    description: 'Wide search freedom while preserving topology & fallbacks (±55% duty, ±14 °C).',
  },
};

// Balanced 5-scenario high-correlation screening slice covering clean sweep, 1080p/bursts,
// sustained macro heat-soak, warm room + dust, and sensor/hardware faults.
export const AUTO_TUNE_SCREENING_STAGES: readonly BenchmarkStage[] = [
  // Scenario 1: Clean Sweep & Cooldown
  { workload: 'idle', seconds: 12, category: 'baseline', label: 'Screen · Idle', startsScenario: true },
  { workload: 'gaming', seconds: 20, category: 'gaming', label: 'Screen · 1440p Gaming' },
  { workload: 'gaming4k', seconds: 20, category: 'gaming', label: 'Screen · 4K Gaming' },
  { workload: 'combined', seconds: 24, category: 'torture', label: 'Screen · Combined load' },
  { workload: 'idle', seconds: 18, category: 'cooldown', label: 'Screen · Cooldown' },
  { workload: 'cpu', seconds: 20, category: 'compute', label: 'Screen · CPU compute' },
  { workload: 'gpu', seconds: 20, category: 'compute', label: 'Screen · GPU compute' },

  // Scenario 2: 1080p Gaming & Bursts
  { workload: 'light', seconds: 18, category: 'burst', burstPattern: true, label: 'Screen · Light + bursts', startsScenario: true },
  { workload: 'valorant', seconds: 18, category: 'gaming', label: 'Screen · Valorant' },
  { workload: 'dota2', seconds: 18, category: 'gaming', label: 'Screen · Dota 2' },
  { workload: 'tarkov', seconds: 20, category: 'gaming', label: 'Screen · Tarkov' },
  { workload: 'idle', seconds: 16, category: 'cooldown', label: 'Screen · 1080p cooldown' },

  // Scenario 3: Sustained Heat Soak (macro-accelerated)
  { workload: 'gaming', seconds: 300, simulatedSampleSeconds: 15, category: 'gaming', label: 'Screen · Sustained 1440p', startsScenario: true },
  { workload: 'combined', seconds: 300, simulatedSampleSeconds: 18, category: 'torture', label: 'Screen · Sustained combined' },
  { workload: 'idle', seconds: 180, simulatedSampleSeconds: 15, category: 'cooldown', label: 'Screen · Sustained cooldown' },

  // Scenario 4: Room Warming & Dust
  { workload: 'gaming4k', seconds: 20, category: 'ambientStress', ambientDeltaC: 5, label: 'Screen · Warm 4K', startsScenario: true },
  { workload: 'gaming4k', seconds: 20, category: 'dustStress', ambientDeltaC: 5, dustBuildup: DUST_STRESS_MIN_BUILDUP, label: 'Screen · Warm + dust 4K' },
  { workload: 'combined', seconds: 28, category: 'dustStress', ambientDeltaC: 5, dustBuildup: DUST_STRESS_MIN_BUILDUP, label: 'Screen · Warm + dust combined' },
  { workload: 'idle', seconds: 16, category: 'cooldown', ambientDeltaC: 5, dustBuildup: DUST_STRESS_MIN_BUILDUP, label: 'Screen · Warm + dust cooldown' },

  // Scenario 5: Sensor Faults & Fan Stalls
  { workload: 'cpu', seconds: 12, category: 'sensorFault', faults: { loseCpuSensor: true }, label: 'Screen · CPU sensor lost', startsScenario: true },
  { workload: 'gaming', seconds: 12, category: 'sensorFault', faults: { loseGpuHotspotOnly: true }, label: 'Screen · GPU hotspot lost' },
  { workload: 'gaming4k', seconds: 12, category: 'sensorFault', faults: { loseGpuSensor: true, loseSsdSensor: true }, label: 'Screen · GPU+SSD lost' },
  { workload: 'gaming', seconds: 14, category: 'hardwareFault', faults: { stallTopFans: true }, label: 'Screen · Top fans stalled' },
  { workload: 'gaming', seconds: 14, category: 'hardwareFault', faults: { stallRadiatorFans: true }, label: 'Screen · Radiator fans stalled' },
];

export interface TunableGraphTarget {
  curveName: string;
  banks: ControlKey[];
  sensor: SensorKey;
  idleAnchorCount: number;
  shelfEndIdx: number;
  emergencyLimitT: number;
  allFlatHigh: boolean;
}

export interface TunableTriggerTarget {
  curveName: string;
  banks: ControlKey[];
  sensor: SensorKey;
}

export interface TunableFlatTarget {
  curveName: string;
  banks: ControlKey[];
}

export interface TunableControlTarget {
  bank: ControlKey;
  canTuneMinPercent: boolean;
}

export interface TunableTargets {
  graphs: TunableGraphTarget[];
  triggers: TunableTriggerTarget[];
  flats: TunableFlatTarget[];
  controls: TunableControlTarget[];
  excludedCurves: Set<string>;
}

export interface CandidateProposal {
  profile: ProfileDefinition;
  changeSummary: string;
  operator: string;
}

export interface AutoTuneScoreBreakdown {
  objective: number;
  rawScore: number;
  hardPenalty: number;
  diminishingReturnsPenalty: number;
  softGuardPenalty: number;
  proximityPenalty: number;
  goalBonus: number;
  distance: number;
  overKneeBanks: Array<{ bank: ControlKey; observedDuty: number; kneeDuty: number; headroomC: number }>;
}

export interface EvaluatedCandidate {
  profile: ProfileDefinition;
  result: BenchmarkResult;
  score: AutoTuneScoreBreakdown;
  changeSummary: string;
  round: number;
  operator?: string;
}

export interface ProfileDiffEntry {
  kind: 'graph' | 'trigger' | 'flat' | 'control';
  target: string;
  summary: string;
}

export interface AutoTuneCandidatePoint {
  id: string;
  pass: number;
  round: number;
  operator: string;
  changeSummary: string;
  rawScore: number;
  objective: number;
  noiseMeanDba: number;
  minHeadroomC: number;
  distance: number;
  isBaseline?: boolean;
}

export interface AutoTuneRoundLogSummary {
  pass?: number;
  round: number;
  bestRawScore: number;
  bestObjective: number;
  deltaRawScore: number;
  sigma: number;
  candidatesInRound: number;
  note: string;
  noiseMeanDba?: number;
  minHeadroomC?: number;
  mode?: AutoTuneSearchMode;
}

export interface AutoTunePassRecord {
  pass: number;
  profile: ProfileDefinition;
  rawScore: number;
  objective: number;
  deltaFromOriginal: number;
  deltaFromPrevPass: number;
  noiseMeanDba: number;
  minHeadroomC?: number;
  diffCount: number;
  roundsRun: number;
  candidatesEvaluated: number;
  promoted: boolean;
  note: string;
}

export interface AutoTuneFinalResult {
  baseProfile: ProfileDefinition;
  tunedProfile: ProfileDefinition;
  baseline: EvaluatedCandidate;
  winner: EvaluatedCandidate;
  improved: boolean;
  stoppedEarly: boolean;
  verifiedOnTargetSuite: boolean;
  targetSuiteId: BenchmarkSuiteId;
  goal?: AutoTuneGoalId;
  ignoreEfficiency?: boolean;
  thermalLimits?: ThermalLimits;
  sweepSummary: RpmSweepSummary;
  diff: ProfileDiffEntry[];
  roundLog: AutoTuneRoundLogSummary[];
  roundsCompleted: number;
  candidatesEvaluated: number;
  passesCompleted: number;
  converged: boolean;
  passHistory: AutoTunePassRecord[];
  evaluatedHistory: AutoTuneCandidatePoint[];
  wallMs: number;
}

export interface ActiveCurveInfo {
  activityWeight: number;
  observedMinT: number;
  observedMaxT: number;
  activePointIndices: number[];
}

export type ActiveCurveProfile = Record<string, ActiveCurveInfo>;

export interface IncumbentDiagnostics {
  needsThermal: boolean;
  hotSensors: SensorKey[];
  hotBanks: ControlKey[];
  needsQuiet: boolean;
  noisyBanks: ControlKey[];
  needsPressureBalance: boolean;
  needsSeriesFix: boolean;
  needsStabilityFix: boolean;
  needsCooldownFix: boolean;
  weakestSubScore: keyof BenchmarkResult['subScores'];
  dutyErrorByBank: Partial<Record<ControlKey, number>>;
}

const FALLBACK_NAME_RE = /\b(fallback|missing|present|sensor|no simultaneous-load)\b/i;
const SENSOR_LIMIT_BY_KEY: Record<SensorKey, number> = {
  cpu: COOLING_TARGETS[0][2],
  hotspot: COOLING_TARGETS[1][2],
  edge: COOLING_TARGETS[2][2],
  vram: COOLING_TARGETS[3][2],
  ssd: COOLING_TARGETS[4][2],
  dimm1: COOLING_TARGETS[5][2],
  dimm3: COOLING_TARGETS[6][2],
};

const IDLE_MIN_T: Record<SensorKey, number> = {
  cpu: 56,
  hotspot: 48,
  edge: 44,
  vram: 46,
  ssd: 44,
  dimm1: 42,
  dimm3: 42,
};

const BANK_PRIMARY_SENSORS: Record<ControlKey, readonly SensorKey[]> = {
  radiator: ['cpu', 'ssd'],
  pump: ['cpu'],
  bottom: ['hotspot', 'edge', 'vram', 'ssd'],
  aerodeck: ['hotspot', 'edge', 'vram', 'ssd'],
  top: ['ssd', 'hotspot', 'cpu', 'dimm1', 'dimm3'],
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function estimateBankRpm(profile: ProfileDefinition, bank: ControlKey, duty: number): number {
  const clamped = clamp(duty, 0, 100);
  if (bank !== 'pump') {
    const hw = profile.fanHardware?.[bank];
    if (hw && hw.rpmByPwm.length >= 2) {
      if (clamped < hw.rpmByPwm[0][0]) return 0;
      return interpolateCurve(hw.rpmByPwm, clamped);
    }
  }
  const cal = RPM_CALIBRATION[bank];
  if (bank !== 'pump') {
    const firstNonZero = cal.find(([, rpm]) => rpm > 0);
    if (firstNonZero && clamped < firstNonZero[0]) return 0;
  }
  return interpolateCurve(cal, clamped);
}

export function dutyForTargetRpm(profile: ProfileDefinition, bank: ControlKey, targetRpm: number): number {
  const table = bank !== 'pump' && profile.fanHardware?.[bank]?.rpmByPwm?.length
    ? profile.fanHardware[bank]!.rpmByPwm
    : RPM_CALIBRATION[bank];
  if (targetRpm <= 0) return 0;
  if (targetRpm <= table[0][1]) return table[0][0];
  for (let i = 1; i < table.length; i++) {
    const [d0, r0] = table[i - 1];
    const [d1, r1] = table[i];
    if (targetRpm <= r1) {
      if (r1 <= r0) return d1;
      const frac = (targetRpm - r0) / (r1 - r0);
      return round1(d0 + frac * (d1 - d0));
    }
  }
  return 100;
}

export function extractTunableTargets(
  profile: ProfileDefinition,
  thermalLimits?: ThermalLimitsInput,
): TunableTargets {
  const limits = resolveThermalLimits(thermalLimits);
  const byName = new Map(profile.curves.map((c) => [c.name, c]));
  const excludedCurves = new Set<string>();
  const graphBanks = new Map<string, Set<ControlKey>>();
  const triggerBanks = new Map<string, Set<ControlKey>>();
  const flatBanks = new Map<string, Set<ControlKey>>();

  const markExcludedSubtree = (name: string, seen = new Set<string>()) => {
    if (seen.has(name)) return;
    seen.add(name);
    excludedCurves.add(name);
    const curve = byName.get(name);
    if (curve?.kind === 'mix') {
      for (const child of curve.children) markExcludedSubtree(child, seen);
    }
  };

  for (const curve of profile.curves) {
    if (isFallbackPlumbingCurve(curve) || FALLBACK_NAME_RE.test(curve.name)) {
      markExcludedSubtree(curve.name);
    } else if (curve.kind === 'mix' && curve.operation === 4) {
      markExcludedSubtree(curve.name);
    }
  }

  const visitControlCurve = (bank: ControlKey, name: string, isDirectOrMax: boolean, seen = new Set<string>()) => {
    if (seen.has(name) || excludedCurves.has(name)) return;
    seen.add(name);
    const curve = byName.get(name);
    if (!curve) return;
    if (curve.kind === 'graph') {
      if (!graphBanks.has(name)) graphBanks.set(name, new Set());
      graphBanks.get(name)!.add(bank);
    } else if (curve.kind === 'trigger') {
      if (!triggerBanks.has(name)) triggerBanks.set(name, new Set());
      triggerBanks.get(name)!.add(bank);
    } else if (curve.kind === 'flat') {
      if (curve.percent > 0 && isDirectOrMax) {
        if (!flatBanks.has(name)) flatBanks.set(name, new Set());
        flatBanks.get(name)!.add(bank);
      }
    } else if (curve.kind === 'mix') {
      for (const child of curve.children) {
        visitControlCurve(bank, child, isDirectOrMax && curve.operation === 0, seen);
      }
    }
  };

  const controls: TunableControlTarget[] = [];
  for (const bank of CONTROL_KEYS) {
    const ctrl = profile.controls[bank];
    if (!ctrl) continue;
    controls.push({ bank, canTuneMinPercent: bank === 'pump' });
    visitControlCurve(bank, ctrl.curve, true);
  }

  const graphs: TunableGraphTarget[] = [];
  for (const [curveName, banks] of graphBanks) {
    const curve = byName.get(curveName) as GraphSpec;
    let idleAnchorCount = 0;
    for (const [t] of curve.points) {
      if (t <= 45) idleAnchorCount++;
      else break;
    }
    if (idleAnchorCount === 0 && curve.points.length > 0) idleAnchorCount = 1;
    const allFlatHigh =
      curve.points.length > 0 &&
      curve.points.every((p) => Math.abs(p[1] - curve.points[0][1]) < 1e-6) &&
      curve.points[0][1] > 35;

    let shelfEndIdx = 0;
    if (!allFlatHigh) {
      while (
        shelfEndIdx + 1 < curve.points.length - 1 &&
        Math.abs(curve.points[shelfEndIdx + 1][1] - curve.points[0][1]) < 1e-6
      ) {
        shelfEndIdx++;
      }
    }

    graphs.push({
      curveName,
      banks: [...banks],
      sensor: curve.sensor,
      idleAnchorCount: Math.min(idleAnchorCount, Math.max(1, curve.points.length - 1)),
      shelfEndIdx,
      emergencyLimitT: Math.max(35, limits[curve.sensor] - 5),
      allFlatHigh,
    });
  }

  const triggers: TunableTriggerTarget[] = [...triggerBanks].map(([curveName, banks]) => ({
    curveName,
    banks: [...banks],
    sensor: (byName.get(curveName) as TriggerSpec).sensor,
  }));

  const flats: TunableFlatTarget[] = [...flatBanks].map(([curveName, banks]) => ({
    curveName,
    banks: [...banks],
  }));

  return { graphs, triggers, flats, controls, excludedCurves };
}

const SAFETY_SCENARIOS: ReadonlyArray<{
  readings: SensorReadings;
  floors: Partial<Record<ControlKey, number>>;
  idleMax?: number;
}> = [
  {
    readings: { cpu: 50, edge: 32, hotspot: 36, vram: 36, ssd: 34, dimm1: 34, dimm3: 34 },
    floors: {},
    idleMax: 35,
  },
  {
    readings: { cpu: null, edge: 68, hotspot: 80, vram: 70, ssd: 52, dimm1: 48, dimm3: 48 },
    floors: { radiator: 60, top: 50, pump: 80 },
  },
  {
    readings: { cpu: 72, edge: null, hotspot: null, vram: null, ssd: 52, dimm1: 48, dimm3: 48 },
    floors: { top: 45, bottom: 45, aerodeck: 45 },
  },
  {
    readings: { cpu: 72, edge: 68, hotspot: null, vram: 70, ssd: 52, dimm1: 48, dimm3: 48 },
    floors: { top: 45, bottom: 45, aerodeck: 45 },
  },
  {
    readings: { cpu: 72, edge: 68, hotspot: 80, vram: 70, ssd: null, dimm1: 48, dimm3: 48 },
    floors: { top: 42 },
  },
  {
    readings: { cpu: 72, edge: 68, hotspot: 80, vram: 70, ssd: 52, dimm1: null, dimm3: null },
    floors: { top: 30 },
  },
];

export function passesStaticSafetyCheck(
  candidate: ProfileDefinition,
  original: ProfileDefinition,
  options?: { ignoreEfficiency?: boolean },
): boolean {
  const origByName = new Map(original.curves.map((c) => [c.name, c]));
  for (const bank of CONTROL_KEYS) {
    const ctrl = candidate.controls[bank];
    if (!ctrl) continue;
    if (!Number.isFinite(ctrl.stepUp) || !Number.isFinite(ctrl.stepDown) || ctrl.stepUp < 1 || ctrl.stepDown < 1) {
      return false;
    }
    if (!Number.isFinite(ctrl.minPercent) || ctrl.minPercent < 0 || ctrl.minPercent > ctrl.maxPercent) {
      return false;
    }
  }
  for (const curve of candidate.curves) {
    if (curve.kind === 'graph') {
      if (curve.points.length < 2) return false;
      if (
        !Number.isFinite(curve.upDelay) || curve.upDelay < 0 ||
        !Number.isFinite(curve.downDelay) || curve.downDelay < 0 ||
        !Number.isFinite(curve.hystUp) || curve.hystUp < 0 ||
        !Number.isFinite(curve.hystDown) || curve.hystDown < 0
      ) {
        return false;
      }
      const orig = origByName.get(curve.name);
      const origNonDec =
        orig?.kind === 'graph' &&
        orig.points.every((p, idx) => idx === 0 || p[1] >= orig.points[idx - 1][1] - 1e-6);
      for (let i = 0; i < curve.points.length; i++) {
        const [t, d] = curve.points[i];
        if (!Number.isFinite(t) || !Number.isFinite(d) || d < 0 || d > 100) return false;
        if (i > 0) {
          if (t <= curve.points[i - 1][0]) return false;
          if (origNonDec && d < curve.points[i - 1][1] - 1e-6) return false;
        }
      }
    } else if (curve.kind === 'trigger') {
      if (
        !Number.isFinite(curve.idleTemp) || !Number.isFinite(curve.loadTemp) ||
        !Number.isFinite(curve.idleSpeed) || !Number.isFinite(curve.loadSpeed) ||
        !Number.isFinite(curve.upDelay) || !Number.isFinite(curve.downDelay) ||
        curve.idleTemp >= curve.loadTemp ||
        curve.idleSpeed < 0 || curve.loadSpeed > 100 || curve.idleSpeed > curve.loadSpeed ||
        curve.upDelay < 0 || curve.downDelay < 0
      ) {
        return false;
      }
    }
  }

  const origRt = new FanControlRuntime();
  const candRt = new FanControlRuntime();
  for (const scenario of SAFETY_SCENARIOS) {
    origRt.reset();
    candRt.reset();
    const origOut = origRt.step(original, scenario.readings, 1, true);
    const candOut = candRt.step(candidate, scenario.readings, 1, true);

    if (scenario.idleMax !== undefined && !options?.ignoreEfficiency) {
      for (const bank of ['top', 'bottom', 'aerodeck'] as const) {
        const o = origOut[bank];
        const c = candOut[bank];
        if (o !== undefined && c !== undefined && o < scenario.idleMax && c >= scenario.idleMax) {
          return false;
        }
      }
    }

    for (const [bank, floor] of Object.entries(scenario.floors) as Array<[ControlKey, number]>) {
      const o = origOut[bank];
      const c = candOut[bank];
      if (o !== undefined && c !== undefined && o >= floor && c < floor) {
        return false;
      }
    }
  }
  return true;
}

export function profileDistance(
  candidate: ProfileDefinition,
  base: ProfileDefinition,
  targets: TunableTargets = extractTunableTargets(base),
): number {
  const baseByName = new Map(base.curves.map((c) => [c.name, c]));
  const candByName = new Map(candidate.curves.map((c) => [c.name, c]));
  let sqSum = 0;
  let count = 0;

  for (const g of targets.graphs) {
    const bc = baseByName.get(g.curveName);
    const cc = candByName.get(g.curveName);
    if (bc?.kind !== 'graph' || cc?.kind !== 'graph') continue;
    const len = Math.min(bc.points.length, cc.points.length);
    for (let i = 0; i < len; i++) {
      sqSum += ((cc.points[i][0] - bc.points[i][0]) / 20) ** 2;
      sqSum += ((cc.points[i][1] - bc.points[i][1]) / 100) ** 2;
      count += 2;
    }
    sqSum += ((cc.upDelay - bc.upDelay) / 10) ** 2;
    sqSum += ((cc.downDelay - bc.downDelay) / 15) ** 2;
    sqSum += ((cc.hystUp - bc.hystUp) / 5) ** 2;
    sqSum += ((cc.hystDown - bc.hystDown) / 5) ** 2;
    count += 4;
  }
  for (const t of targets.triggers) {
    const bc = baseByName.get(t.curveName);
    const cc = candByName.get(t.curveName);
    if (bc?.kind !== 'trigger' || cc?.kind !== 'trigger') continue;
    sqSum += ((cc.loadTemp - bc.loadTemp) / 20) ** 2;
    sqSum += ((cc.idleTemp - bc.idleTemp) / 20) ** 2;
    sqSum += ((cc.loadSpeed - bc.loadSpeed) / 100) ** 2;
    sqSum += ((cc.idleSpeed - bc.idleSpeed) / 100) ** 2;
    sqSum += ((cc.upDelay - bc.upDelay) / 10) ** 2;
    sqSum += ((cc.downDelay - bc.downDelay) / 15) ** 2;
    count += 6;
  }
  for (const f of targets.flats) {
    const bc = baseByName.get(f.curveName);
    const cc = candByName.get(f.curveName);
    if (bc?.kind === 'flat' && cc?.kind === 'flat') {
      sqSum += ((cc.percent - bc.percent) / 100) ** 2;
      count++;
    }
  }
  for (const c of targets.controls) {
    const bc = base.controls[c.bank];
    const cc = candidate.controls[c.bank];
    if (!bc || !cc) continue;
    sqSum += ((cc.stepUp - bc.stepUp) / 100) ** 2;
    sqSum += ((cc.stepDown - bc.stepDown) / 30) ** 2;
    count += 2;
    if (c.canTuneMinPercent) {
      sqSum += ((cc.minPercent - bc.minPercent) / 100) ** 2;
      count++;
    }
  }
  return count > 0 ? clamp(Math.sqrt(sqSum / count), 0, 1) : 0;
}

const CLEAN_LOAD_CATEGORIES = new Set(['gaming', 'torture', 'compute']);

function stageFocusHeadroom(bank: ControlKey, r: BenchmarkReading, thermalLimits?: ThermalLimitsInput): number {
  return bankFocusHeadroomC(bank, {
    cpu: r.cpuPeakC,
    hotspot: r.hotspotPeakC,
    edge: r.edgePeakC,
    vram: r.vramPeakC,
    ssd: r.ssdPeakC,
    dimm1: r.dimmPeakC,
    dimm3: r.dimmPeakC,
    coolant: r.coolantPeakC,
  }, thermalLimits);
}

export function evaluateDiminishingReturnsPenalty(
  result: BenchmarkResult,
  stages: readonly BenchmarkStage[],
  sweep: RpmSweepSummary,
  options?: AutoTunePolicyOptions,
): {
  penalty: number;
  overKneeBanks: Array<{ bank: ControlKey; observedDuty: number; kneeDuty: number; headroomC: number }>;
} {
  if (options?.ignoreEfficiency) {
    return { penalty: 0, overKneeBanks: [] };
  }
  const overKneeBanks: Array<{ bank: ControlKey; observedDuty: number; kneeDuty: number; headroomC: number }> = [];
  let penalty = 0;

  for (const bankInfo of sweep.banks) {
    if (!bankInfo.badDiminishingReturns) continue;

    let maxExcessPenalty = 0;
    let worstObserved = 0;
    let worstHeadroom = 0;
    let worstKnee = bankInfo.recommendedCeilingDuty;

    for (let i = 0; i < stages.length; i++) {
      const stage = stages[i];
      const reading = result.readings[i];
      if (!stage || !reading) continue;
      if (!CLEAN_LOAD_CATEGORIES.has(stage.category ?? '')) continue;
      if (stage.faults || stage.dustBuildup || stage.ambientDeltaC) continue;

      const kneeDuty =
        stage.workload === 'combined' || stage.workload === 'cpu'
          ? bankInfo.combinedKneeDuty
          : bankInfo.gamingKneeDuty;
      if (kneeDuty >= 98) continue;

      const observedDuty = reading.bankDutyMean?.[bankInfo.bank];
      if (observedDuty === undefined) continue;
      const headroomC = stageFocusHeadroom(bankInfo.bank, reading, options?.thermalLimits);
      const headroomGate = clamp((headroomC - 3) / 3, 0, 1);
      const excess = Math.max(0, observedDuty - kneeDuty - 2);
      if (excess > 0 && headroomGate > 0) {
        const p = (excess / 25) * 0.8 * headroomGate;
        if (p > maxExcessPenalty) {
          maxExcessPenalty = p;
          worstObserved = observedDuty;
          worstHeadroom = headroomC;
          worstKnee = kneeDuty;
        }
      }
    }

    if (maxExcessPenalty > 0) {
      penalty += maxExcessPenalty;
      overKneeBanks.push({
        bank: bankInfo.bank,
        observedDuty: worstObserved,
        kneeDuty: worstKnee,
        headroomC: worstHeadroom,
      });
    }
  }

  return { penalty: clamp(penalty, 0, 2.0), overKneeBanks };
}

function peakThermalLimitOvershootC(
  result: BenchmarkResult,
  thermalLimits?: ThermalLimitsInput,
): { overshootC: number; minHeadroomC: number } {
  const limits = resolveThermalLimits(thermalLimits);
  const checks: Array<[number, number]> = [
    [result.peakTemps.cpu, limits.cpu],
    [result.peakTemps.hotspot, limits.hotspot],
    [result.peakTemps.edge, limits.edge],
    [result.peakTemps.vram, limits.vram],
    [result.peakTemps.ssd, limits.ssd],
    [result.peakTemps.dimm, Math.min(limits.dimm1, limits.dimm3)],
    [result.peakTemps.coolant, limits.coolant],
  ];
  let overshootC = 0;
  let minHeadroomC = Infinity;
  for (const [temp, limit] of checks) {
    if (!Number.isFinite(temp)) continue;
    const margin = limit - temp;
    if (margin < minHeadroomC) minHeadroomC = margin;
    if (temp > limit) overshootC += temp - limit;
  }
  return { overshootC, minHeadroomC: Number.isFinite(minHeadroomC) ? minHeadroomC : 0 };
}

export function scoreAutoTuneCandidate(
  candidate: ProfileDefinition,
  base: ProfileDefinition,
  result: BenchmarkResult,
  stages: readonly BenchmarkStage[],
  sweep: RpmSweepSummary,
  proximity: AutoTuneProximityId,
  targets: TunableTargets = extractTunableTargets(base),
  goal: AutoTuneGoalId = 'balanced',
  options?: AutoTunePolicyOptions,
): AutoTuneScoreBreakdown {
  const rawScore = result.averageScore;
  const hasCriticalFault = result.unsafeFallbackSec > 0 || result.fanStallSec > 5;
  const peakCheck = peakThermalLimitOvershootC(result, options?.thermalLimits);
  const effectiveMinHeadroomC = Math.min(result.minHeadroomC ?? Infinity, peakCheck.minHeadroomC);
  const isSevere = hasSevereThermalOverrun(result) || peakCheck.overshootC >= 3.0;
  const hardPenalty = hasCriticalFault ? 1000 : isSevere ? 500 : 0;

  const { penalty: diminishingReturnsPenalty, overKneeBanks } = evaluateDiminishingReturnsPenalty(
    result,
    stages,
    sweep,
    options,
  );

  const negPa = result.maxNegativePressurePa ?? 0;
  const peakLimitPenalty = peakCheck.overshootC > 0 ? clamp(2 + peakCheck.overshootC * 6, 0, 40) : 0;
  const softGuardPenalty =
    (result.overTargetSec > 0 ? clamp(0.5 + result.thermalViolationDegSec * 0.15, 0, 12) : 0) +
    peakLimitPenalty +
    (negPa > 0.01 ? clamp((negPa - 0.01) * 40, 0, 4) : 0) +
    (result.backflowCfmMean > 0.25 ? clamp((result.backflowCfmMean - 0.25) * 4, 0, 3) : 0) +
    ((result.seriesInterferenceSec ?? 0) > 0 ? 1.5 : 0);

  const distance = profileDistance(candidate, base, targets);
  const proximityPenalty = (options?.ignoreEfficiency ? 0.005 : AUTO_TUNE_PROXIMITIES[proximity].weight) * distance;

  let goalBonus = 0;
  const eff = clamp(result.efficiency ?? 0, 0, 80);
  const headroom = clamp(effectiveMinHeadroomC, options?.ignoreEfficiency ? -10 : -5, options?.ignoreEfficiency ? 25 : 20);
  if (options?.ignoreEfficiency) {
    goalBonus =
      (goal === 'cooling' ? 0.50 : 0.30) * (result.subScores.thermal - 75) +
      (goal === 'cooling' ? 0.18 : 0.10) * (result.subScores.heatSoak - 85) +
      (goal === 'cooling' ? 0.45 : 0.25) * (headroom - 8);
  } else if (goal === 'coolEfficient') {
    goalBonus =
      0.26 * (result.subScores.thermal - 75) +
      0.08 * (result.subScores.heatSoak - 85) -
      0.08 * (result.subScores.acousticPower - 65) +
      0.25 * (headroom - 8) +
      0.05 * (eff - 30) -
      2.0 * diminishingReturnsPenalty;
  } else if (goal === 'cooling') {
    goalBonus =
      0.42 * (result.subScores.thermal - 75) +
      0.14 * (result.subScores.heatSoak - 85) -
      0.18 * (result.subScores.acousticPower - 65) +
      0.40 * (headroom - 8) +
      0.75 * diminishingReturnsPenalty;
  } else if (goal === 'efficiency') {
    goalBonus =
      0.12 * (eff - 30) +
      0.18 * (result.subScores.acousticPower - 65) -
      2.0 * diminishingReturnsPenalty -
      0.40 * Math.max(0, 6 - headroom);
  } else if (goal === 'quiet') {
    goalBonus =
      0.14 * (result.subScores.acousticPower - 65) -
      0.65 * Math.max(0, result.noiseMeanDba - 26) -
      0.25 * Math.max(0, result.noisePeakDba - 34) -
      1.0 * diminishingReturnsPenalty;
  }

  const objective =
    rawScore - hardPenalty - diminishingReturnsPenalty - softGuardPenalty - proximityPenalty + goalBonus;

  return {
    objective,
    rawScore,
    hardPenalty,
    diminishingReturnsPenalty,
    softGuardPenalty,
    proximityPenalty,
    goalBonus,
    distance,
    overKneeBanks,
  };
}

export function hasAutoTuneFaultOrFlaw(r: BenchmarkResult, thermalLimits?: ThermalLimitsInput): boolean {
  return (
    r.unsafeFallbackSec > 0 ||
    r.fanStallSec > 5 ||
    r.overTargetSec > 0 ||
    peakThermalLimitOvershootC(r, thermalLimits).overshootC > 0 ||
    (r.maxNegativePressurePa ?? 0) > 0.02 ||
    r.backflowCfmMean > 0.35 ||
    (r.seriesInterferenceSec ?? 0) > 0
  );
}

function qualityOf(s: AutoTuneScoreBreakdown): number {
  return s.rawScore - s.hardPenalty - s.diminishingReturnsPenalty - s.softGuardPenalty + s.goalBonus;
}

export function selectFinalWinner(
  baseline: EvaluatedCandidate,
  candidates: readonly EvaluatedCandidate[],
  goal: AutoTuneGoalId = 'balanced',
  options?: AutoTunePolicyOptions,
): EvaluatedCandidate {
  const baselineFlawed = hasAutoTuneFaultOrFlaw(baseline.result, options?.thermalLimits);
  const baselineOvershoot = peakThermalLimitOvershootC(baseline.result, options?.thermalLimits).overshootC;
  const baselineQuality = qualityOf(baseline.score);

  const eligible = candidates.filter((c) => {
    if (c === baseline) return false;
    if (c.profile.id === baseline.profile.id && describeProfileDiff(baseline.profile, c.profile).length === 0) {
      return false;
    }
    if (c.score.hardPenalty > baseline.score.hardPenalty) return false;
    if (baselineFlawed && !hasAutoTuneFaultOrFlaw(c.result, options?.thermalLimits)) return true;
    if (
      baselineOvershoot > 0 &&
      peakThermalLimitOvershootC(c.result, options?.thermalLimits).overshootC < baselineOvershoot - 1e-4
    ) {
      return true;
    }

    if (options?.ignoreEfficiency) {
      return (
        !hasAutoTuneFaultOrFlaw(c.result, options?.thermalLimits) &&
        c.result.overTargetSec <= baseline.result.overTargetSec &&
        (baseline.result.overTargetSec > 0 || c.result.overTargetSec === 0) &&
        c.score.objective > baseline.score.objective + 1e-4
      );
    }

    if (goal === 'quiet' || goal === 'efficiency') {
      return (
        !hasAutoTuneFaultOrFlaw(c.result, options?.thermalLimits) &&
        c.result.overTargetSec <= baseline.result.overTargetSec &&
        (baseline.result.overTargetSec > 0 || c.result.overTargetSec === 0) &&
        (c.result.minHeadroomC ?? 20) >= Math.min(4, baseline.result.minHeadroomC ?? 4) &&
        c.score.objective > baseline.score.objective + 1e-4
      );
    }

    if (goal === 'coolEfficient' || goal === 'cooling') {
      return (
        !hasAutoTuneFaultOrFlaw(c.result, options?.thermalLimits) &&
        c.result.overTargetSec <= baseline.result.overTargetSec &&
        (baseline.result.overTargetSec > 0 || c.result.overTargetSec === 0) &&
        c.score.objective > baseline.score.objective + 1e-4
      );
    }

    const cQuality = qualityOf(c.score);
    if (c.result.averageScore >= baseline.result.averageScore - 1e-4 && cQuality > baselineQuality + 1e-4) {
      return true;
    }
    if (
      baseline.score.diminishingReturnsPenalty >= 0.25 &&
      c.score.diminishingReturnsPenalty < baseline.score.diminishingReturnsPenalty - 0.1 &&
      c.result.averageScore >= baseline.result.averageScore - 0.15 &&
      !hasAutoTuneFaultOrFlaw(c.result, options?.thermalLimits)
    ) {
      return true;
    }
    return false;
  });

  if (eligible.length === 0) return baseline;
  let best = eligible[0];
  for (let i = 1; i < eligible.length; i++) {
    if (eligible[i].score.objective > best.score.objective + 1e-6) {
      best = eligible[i];
    }
  }
  return best;
}

export function enforceCurveMonotonicity(
  points: CurvePoint[],
  basePoints: CurvePoint[],
  shelfEndIdx: number,
  minDuty: number,
  maxDuty: number,
  maxDutyDelta: number,
  maxTempDelta: number,
  emergencyLimitT?: number,
  sensor?: SensorKey,
  allFlatHigh = false,
  ignoreEfficiency = false,
): CurvePoint[] {
  const lastIdx = points.length - 1;
  const idleMinT = sensor ? IDLE_MIN_T[sensor] : 40;
  const effMaxDuty = ignoreEfficiency ? 100 : maxDuty;
  const out: CurvePoint[] = points.map(([t, d], idx) => {
    const [bt, bd] = basePoints[idx] ?? [t, d];
    let nextT = bt;
    if (idx > 0) {
      const minAllowT = ignoreEfficiency
        ? Math.max(25, bt - Math.max(maxTempDelta, 15))
        : idx <= shelfEndIdx
          ? Math.max(0, bt - maxTempDelta, Math.min(bt, idleMinT))
          : Math.max(0, bt - maxTempDelta);
      const maxAllowT = Math.min(115, bt + maxTempDelta);
      nextT = Math.abs(t - bt) < 1e-9 ? bt : clamp(round1(t), minAllowT, maxAllowT);
    }

    const roundedD = Math.abs(d - bd) < 1e-9 ? bd : round1(d);
    const upperD = ignoreEfficiency ? effMaxDuty : Math.min(effMaxDuty, bd + maxDutyDelta);
    let clampedD = clamp(roundedD, Math.max(minDuty, bd - maxDutyDelta), upperD);
    if (!ignoreEfficiency) {
      if (idx === 0) {
        clampedD = allFlatHigh ? Math.min(clampedD, bd) : bd;
      } else if (idx <= shelfEndIdx) {
        clampedD = Math.min(clampedD, bd);
      }
    }
    if (idx === lastIdx && emergencyLimitT !== undefined && bt >= emergencyLimitT && bd >= 90) {
      clampedD = Math.max(clampedD, bd);
      nextT = Math.min(nextT, bt + Math.min(2, maxTempDelta));
    }
    return [nextT, clampedD];
  });

  // Strictly ascending temperature (at least 0.1 C gap), capped at 115 C
  for (let i = 1; i < out.length; i++) {
    if (out[i][0] <= out[i - 1][0]) {
      out[i][0] = Math.min(115, round1(out[i - 1][0] + 0.1));
    }
  }
  for (let i = out.length - 2; i >= 1; i--) {
    if (out[i][0] >= out[i + 1][0]) {
      out[i][0] = Math.max(out[0][0] + 0.1 * i, round1(out[i + 1][0] - 0.1));
    }
  }

  const baseNonDec = basePoints.every((p, idx) => idx === 0 || p[1] >= basePoints[idx - 1][1] - 1e-6);
  if (baseNonDec) {
    for (let i = 1; i < out.length; i++) {
      if (out[i][1] < out[i - 1][1]) out[i][1] = out[i - 1][1];
    }
  }
  return out;
}

export function enforceSeriesIntakeLead(
  candidate: ProfileDefinition,
  baseProfile: ProfileDefinition,
  targets: TunableTargets,
  prox: { maxDutyDelta: number; maxTempDelta: number },
  ignoreEfficiency = false,
): void {
  if (candidate.caseLayout !== 'verticalAerodeck') return;
  if (!candidate.controls.aerodeck || !candidate.controls.bottom) return;

  const adGraphsBySensor = new Map<SensorKey, GraphSpec>();
  for (const g of targets.graphs) {
    if (!g.banks.includes('aerodeck')) continue;
    const c = candidate.curves.find((x) => x.name === g.curveName);
    if (c?.kind === 'graph') adGraphsBySensor.set(g.sensor, c);
  }
  if (adGraphsBySensor.size === 0) return;

  const baseByName = new Map(baseProfile.curves.map((c) => [c.name, c]));
  for (const g of targets.graphs) {
    if (!g.banks.includes('bottom')) continue;
    const adCurve = adGraphsBySensor.get(g.sensor);
    const botCurve = candidate.curves.find((x) => x.name === g.curveName);
    const baseCurve = baseByName.get(g.curveName);
    if (!adCurve || botCurve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;

    let changed = false;
    const adjusted: CurvePoint[] = botCurve.points.map(([t, d]) => {
      if (d >= 99) return [t, d];
      const adDuty = interpolateCurve(adCurve.points, t);
      if (adDuty >= 99) return [t, d];
      const adRpm = estimateBankRpm(candidate, 'aerodeck', adDuty);
      const botRpm = estimateBankRpm(candidate, 'bottom', d);
      if (adRpm > 0 && botRpm > adRpm - 75) {
        const safeDuty = dutyForTargetRpm(candidate, 'bottom', Math.max(0, adRpm - 85));
        if (safeDuty < d) {
          changed = true;
          return [t, Math.max(candidate.controls.bottom?.minPercent ?? 0, safeDuty)];
        }
      }
      return [t, d];
    });

    if (changed) {
      botCurve.points = enforceCurveMonotonicity(
        adjusted,
        baseCurve.points,
        g.shelfEndIdx,
        candidate.controls.bottom.minPercent,
        candidate.controls.bottom.maxPercent,
        prox.maxDutyDelta,
        prox.maxTempDelta,
        g.emergencyLimitT,
        g.sensor,
        g.allFlatHigh,
        ignoreEfficiency,
      );
    }
  }
}

export function analyzeActiveCurves(
  profile: ProfileDefinition,
  targets: TunableTargets,
  result: BenchmarkResult,
  stages: readonly BenchmarkStage[],
  inputs: Pick<SimulationInputs, 'ambientC' | 'uncertainties'>,
): ActiveCurveProfile {
  const byName = new Map(profile.curves.map((c) => [c.name, c]));
  const stats = new Map<
    string,
    { activeHits: number; totalLoadStages: number; minT: number; maxT: number }
  >();
  for (const g of targets.graphs) {
    stats.set(g.curveName, { activeHits: 0, totalLoadStages: 0, minT: Infinity, maxT: -Infinity });
  }

  const stageCount = Math.min(stages.length, result.readings.length);
  for (let i = 0; i < stageCount; i++) {
    const stage = stages[i];
    const r = result.readings[i];
    if (!stage || !r || stage.faults) continue;
    const isLoad = CLEAN_LOAD_CATEGORIES.has(stage.category ?? '') || stage.category === 'ambientStress' || stage.category === 'dustStress';
    if (!isLoad) continue;

    const env = benchmarkStageEnvironment(inputs, stage);
    const sensorPeak: Record<SensorKey, number> = {
      cpu: r.cpuPeakC,
      hotspot: r.hotspotPeakC,
      edge: r.edgePeakC,
      vram: r.vramPeakC,
      ssd: r.ssdPeakC,
      dimm1: r.dimmPeakC,
      dimm3: r.dimmPeakC,
    };
    const sensorMid: Record<SensorKey, number> = {
      cpu: (r.cpuStartC + r.cpuPeakC) * 0.5,
      hotspot: (r.hotspotStartC + r.hotspotPeakC) * 0.5,
      edge: Math.max(env.ambientC + 5, r.edgePeakC - 6),
      vram: Math.max(env.ambientC + 5, r.vramPeakC - 6),
      ssd: Math.max(env.ambientC + 5, r.ssdPeakC - 4),
      dimm1: Math.max(env.ambientC + 5, r.dimmPeakC - 3),
      dimm3: Math.max(env.ambientC + 5, r.dimmPeakC - 3),
    };

    for (const bank of CONTROL_KEYS) {
      const bankGraphs = targets.graphs.filter((g) => g.banks.includes(bank));
      if (bankGraphs.length === 0) continue;
      let bankMax = -Infinity;
      const outputs: Array<{ name: string; out: number; tPeak: number; tMid: number }> = [];
      for (const g of bankGraphs) {
        const curve = byName.get(g.curveName);
        if (curve?.kind !== 'graph') continue;
        const shift = getEnvironmentCurveShift(profile, g.curveName, env);
        const tPeak = sensorPeak[g.sensor] + shift;
        const tMid = sensorMid[g.sensor] + shift;
        const out = interpolateCurve(curve.points, tPeak);
        if (out > bankMax) bankMax = out;
        outputs.push({ name: g.curveName, out, tPeak, tMid });
      }
      for (const { name, out, tPeak, tMid } of outputs) {
        const st = stats.get(name)!;
        st.totalLoadStages++;
        if (out >= bankMax - 3) st.activeHits++;
        st.minT = Math.min(st.minT, tMid, tPeak);
        st.maxT = Math.max(st.maxT, tPeak);
      }
    }
  }

  const out: ActiveCurveProfile = {};
  for (const g of targets.graphs) {
    const curve = byName.get(g.curveName);
    const st = stats.get(g.curveName)!;
    const rawFrac = st.totalLoadStages > 0 ? st.activeHits / st.totalLoadStages : 0.2;
    const activityWeight = clamp(0.08 + 0.92 * rawFrac, 0.08, 1);
    const obsMin = Number.isFinite(st.minT) ? st.minT : 45;
    const obsMax = Number.isFinite(st.maxT) ? st.maxT : 85;
    const activePointIndices: number[] = [];
    if (curve?.kind === 'graph') {
      for (let idx = 1; idx < curve.points.length; idx++) {
        const ptT = curve.points[idx][0];
        if (ptT >= obsMin - 6 && ptT <= obsMax + 6) {
          activePointIndices.push(idx);
        }
      }
      if (activePointIndices.length === 0 && curve.points.length > 1) {
        activePointIndices.push(Math.min(curve.points.length - 1, Math.max(1, g.shelfEndIdx + 1)));
      }
    }
    out[g.curveName] = {
      activityWeight,
      observedMinT: obsMin,
      observedMaxT: obsMax,
      activePointIndices,
    };
  }
  return out;
}

export function diagnoseIncumbent(
  result: BenchmarkResult,
  score: AutoTuneScoreBreakdown,
  sweep: RpmSweepSummary,
  stages: readonly BenchmarkStage[],
  checkpointFeedback?: BenchmarkResult | null,
  options?: AutoTunePolicyOptions,
): IncumbentDiagnostics {
  const combined = checkpointFeedback ?? result;
  const limits = resolveThermalLimits(options?.thermalLimits);
  const hotSensors: SensorKey[] = [];
  if (combined.peakTemps.cpu >= limits.cpu - 6 || combined.peakTemps.coolant >= limits.coolant - 4) hotSensors.push('cpu');
  if (combined.peakTemps.hotspot >= limits.hotspot - 7) hotSensors.push('hotspot');
  if (combined.peakTemps.edge >= limits.edge - 6) hotSensors.push('edge');
  if (combined.peakTemps.vram >= limits.vram - 6) hotSensors.push('vram');
  if (combined.peakTemps.ssd >= limits.ssd - 6) hotSensors.push('ssd');
  if (combined.peakTemps.dimm >= Math.min(limits.dimm1, limits.dimm3) - 6) hotSensors.push('dimm1', 'dimm3');

  const needsThermal =
    combined.overTargetSec > 0 ||
    peakThermalLimitOvershootC(combined, options?.thermalLimits).overshootC > 0 ||
    (combined.minHeadroomC ?? 20) < 5 ||
    combined.subScores.thermal < 74 ||
    hotSensors.length > 0;

  const hotBanksSet = new Set<ControlKey>();
  for (const s of hotSensors) {
    for (const b of CONTROL_KEYS) {
      if (BANK_PRIMARY_SENSORS[b].includes(s)) hotBanksSet.add(b);
    }
  }
  if (needsThermal && hotBanksSet.size === 0) {
    hotBanksSet.add('radiator');
    hotBanksSet.add('pump');
  }

  const noisyBanks: ControlKey[] = [];
  if (!options?.ignoreEfficiency) {
    for (const b of sweep.banks) {
      if (b.profileExceedsKnee || b.sweetSpotDeltaDuty > 4) noisyBanks.push(b.bank);
    }
    for (const ok of score.overKneeBanks) {
      if (!noisyBanks.includes(ok.bank)) noisyBanks.push(ok.bank);
    }
  }
  const needsQuiet = !options?.ignoreEfficiency && (
    combined.noiseMeanDba > 34 ||
    combined.subScores.acousticPower < 72 ||
    noisyBanks.length > 0
  );

  const needsPressureBalance =
    (combined.maxNegativePressurePa ?? 0) > 0.015 ||
    combined.backflowCfmMean > 0.25 ||
    combined.badFindings.some((f) => f.id === 'dust-ingress' || f.id === 'fan-backflow');

  const needsSeriesFix =
    (combined.seriesInterferenceSec ?? 0) > 0 ||
    combined.badFindings.some((f) => f.id === 'series-fan-interference');

  const needsStabilityFix =
    combined.rpmReversals >= 3 ||
    combined.rpmJitterPerMin >= 1.2 ||
    (combined.maxBurstWasteRpm ?? 0) >= 200 ||
    combined.badFindings.some((f) => f.id === 'fan-hunting' || f.id === 'burst-overreaction');

  let needsCooldownFix = false;
  for (let i = 0; i < Math.min(stages.length, result.readings.length); i++) {
    if (stages[i].category === 'cooldown' && result.readings[i].subScores.stability < 90) {
      needsCooldownFix = true;
      break;
    }
  }

  const subs: Array<[keyof BenchmarkResult['subScores'], number]> = [
    ['thermal', combined.subScores.thermal],
    ['heatSoak', combined.subScores.heatSoak],
    ...(!options?.ignoreEfficiency ? [['acousticPower', combined.subScores.acousticPower] as [keyof BenchmarkResult['subScores'], number]] : []),
    ['airflowDust', combined.subScores.airflowDust],
    ['stability', combined.subScores.stability],
  ];
  subs.sort((a, b) => a[1] - b[1]);

  const dutyErrorByBank: Partial<Record<ControlKey, number>> = {};
  for (const b of sweep.banks) {
    dutyErrorByBank[b.bank] = b.sweetSpotDeltaDuty;
  }

  return {
    needsThermal,
    hotSensors,
    hotBanks: [...hotBanksSet],
    needsQuiet,
    noisyBanks,
    needsPressureBalance,
    needsSeriesFix,
    needsStabilityFix,
    needsCooldownFix,
    weakestSubScore: subs[0][0],
    dutyErrorByBank,
  };
}

function profileSignature(profile: ProfileDefinition, targets: TunableTargets): string {
  const byName = new Map(profile.curves.map((c) => [c.name, c]));
  const parts: string[] = [];
  for (const g of targets.graphs) {
    const c = byName.get(g.curveName);
    if (c?.kind === 'graph') {
      parts.push(
        `${g.curveName}:${c.points.map(([t, d]) => `${t},${d}`).join(';')}:${c.upDelay},${c.downDelay},${c.hystUp},${c.hystDown}`,
      );
    }
  }
  for (const t of targets.triggers) {
    const c = byName.get(t.curveName);
    if (c?.kind === 'trigger') {
      parts.push(`${t.curveName}:${c.idleTemp},${c.loadTemp},${c.idleSpeed},${c.loadSpeed},${c.upDelay},${c.downDelay}`);
    }
  }
  for (const f of targets.flats) {
    const c = byName.get(f.curveName);
    if (c?.kind === 'flat') parts.push(`${f.curveName}:${c.percent}`);
  }
  for (const ctrl of targets.controls) {
    const c = profile.controls[ctrl.bank];
    if (c) parts.push(`${ctrl.bank}:${c.minPercent},${c.maxPercent},${c.stepUp},${c.stepDown}`);
  }
  return parts.join('|');
}

const DORMANT_ACTIVITY_THRESHOLD = 0.15;

export function resolvePersistentBaseProfileId(profile: ProfileDefinition): string | undefined {
  if (profile.id !== DRAFT_PROFILE_ID && !profile.id.startsWith('autotune:')) {
    return profile.id;
  }
  return profile.baseProfileId;
}

function isDormantCurve(
  g: TunableGraphTarget,
  targets: TunableTargets,
  activeCurves?: ActiveCurveProfile,
): boolean {
  if (!activeCurves) return false;
  const info = activeCurves[g.curveName];
  if (!info || info.activityWeight >= DORMANT_ACTIVITY_THRESHOLD) return false;
  const bank = g.banks[0];
  const bankGraphs = targets.graphs.filter((x) => x.banks.includes(bank));
  return bankGraphs.length > 1;
}

function cloneForCandidate(
  baseProfile: ProfileDefinition,
  round: number,
  idx: number,
  source: ProfileDefinition,
  pass = 1,
  persistentBaseId?: string,
): ProfileDefinition {
  const next = structuredClone(source);
  next.id = pass > 1 ? `autotune:p${pass}:r${round}:c${idx}` : `autotune:r${round}:c${idx}`;
  next.label = `${baseProfile.label} (Auto-Tuned)`;
  next.baseProfileId = persistentBaseId ?? resolvePersistentBaseProfileId(baseProfile);
  return next;
}

function pickWeightedIndex(weights: number[], rng: () => number): number {
  const total = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (total <= 0) return Math.floor(rng() * weights.length);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= Math.max(0, weights[i]);
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

function applyBankDutyTargetPull(
  cand: ProfileDefinition,
  baseByName: Map<string, ProfileDefinition['curves'][number]>,
  targets: TunableTargets,
  prox: { maxDutyDelta: number; maxTempDelta: number },
  targetDutyByBank: Partial<Record<ControlKey, number>>,
  pull: number,
  mode: 'toward' | 'trim-only',
  activeCurves?: ActiveCurveProfile,
  ignoreEfficiency = false,
) {
  for (const g of targets.graphs) {
    if (isDormantCurve(g, targets, activeCurves)) continue;
    const curve = cand.curves.find((c) => c.name === g.curveName);
    const baseCurve = baseByName.get(g.curveName);
    if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
    const primaryBank = g.banks[0];
    const targetDuty = targetDutyByBank[primaryBank];
    if (targetDuty === undefined) continue;
    const limitT = g.emergencyLimitT;
    const minDuty = cand.controls[primaryBank]?.minPercent ?? 0;
    const maxDuty = ignoreEfficiency ? 100 : (cand.controls[primaryBank]?.maxPercent ?? 100);
    const weight = activeCurves ? clamp(0.4 + 0.6 * (activeCurves[g.curveName]?.activityWeight ?? 0.5), 0.3, 1) : 1;
    const effPull = pull * weight;

    const nextPts = curve.points.map(([t, d], idx): CurvePoint => {
      if (!ignoreEfficiency && (idx === 0 || (!g.allFlatHigh && idx <= g.shelfEndIdx) || t >= limitT)) return [t, d];
      if (mode === 'trim-only' && d <= targetDuty) return [t, d];
      const frac = ignoreEfficiency
        ? clamp((t - curve.points[0][0]) / Math.max(1, limitT - curve.points[0][0]), 0.45, 1)
        : clamp((t - curve.points[0][0]) / Math.max(1, limitT - curve.points[0][0]), 0.25, 1);
      const localTarget = mode === 'trim-only' ? targetDuty : d + (targetDuty - d) * frac;
      return [t, d + (localTarget - d) * effPull];
    });
    curve.points = enforceCurveMonotonicity(
      nextPts,
      baseCurve.points,
      g.shelfEndIdx,
      minDuty,
      maxDuty,
      prox.maxDutyDelta,
      prox.maxTempDelta,
      g.emergencyLimitT,
      g.sensor,
      g.allFlatHigh,
      ignoreEfficiency,
    );
  }

  const pumpTarget = targetDutyByBank.pump;
  if (pumpTarget !== undefined) {
    if (mode === 'toward' || cand.controls.pump.minPercent > pumpTarget) {
      const basePumpMin = cand.controls.pump.minPercent;
      const nextMin = Math.round(basePumpMin + (pumpTarget - basePumpMin) * pull);
      cand.controls.pump.minPercent = clamp(nextMin, 0, mode === 'trim-only' ? basePumpMin : 100);
    }
    for (const f of targets.flats) {
      if (!f.banks.includes('pump')) continue;
      const c = cand.curves.find((x) => x.name === f.curveName);
      const bc = baseByName.get(f.curveName);
      if (c?.kind === 'flat' && bc?.kind === 'flat') {
        if (mode === 'trim-only' && c.percent <= pumpTarget) continue;
        const nextPct = round1(c.percent + (pumpTarget - c.percent) * pull);
        const upper = ignoreEfficiency ? 100 : Math.min(100, bc.percent + prox.maxDutyDelta);
        c.percent = clamp(nextPct, Math.max(0, bc.percent - prox.maxDutyDelta), upper);
        cand.controls.pump.minPercent = Math.min(cand.controls.pump.minPercent, c.percent);
      }
    }
  }
}

export function generateCandidateBatch({
  round,
  batchSize,
  baseProfile,
  elites,
  sweep,
  targets,
  proximity,
  sigma,
  seed,
  seenSignatures = new Set<string>(),
  activeCurves,
  operatorStats,
  mode = 'explore',
  goal = 'balanced',
  stages = AUTO_TUNE_SCREENING_STAGES,
  checkpointFeedback = null,
  pass = 1,
  persistentBaseId,
  ignoreEfficiency = false,
  thermalLimits,
}: {
  round: number;
  batchSize: number;
  baseProfile: ProfileDefinition;
  elites: readonly EvaluatedCandidate[];
  sweep: RpmSweepSummary;
  targets: TunableTargets;
  proximity: AutoTuneProximityId;
  sigma: number;
  seed: number;
  seenSignatures?: Set<string>;
  activeCurves?: ActiveCurveProfile;
  operatorStats?: Record<string, { attempts: number; improvements: number }>;
  mode?: AutoTuneSearchMode;
  goal?: AutoTuneGoalId;
  stages?: readonly BenchmarkStage[];
  checkpointFeedback?: BenchmarkResult | null;
  pass?: number;
  persistentBaseId?: string;
  ignoreEfficiency?: boolean;
  thermalLimits?: ThermalLimitsInput;
}): CandidateProposal[] {
  const rng = mulberry32(seed + round * 1009);
  const prox = AUTO_TUNE_PROXIMITIES[proximity];
  const baseByName = new Map(baseProfile.curves.map((c) => [c.name, c]));
  const proposals: CandidateProposal[] = [];
  const incumbent = elites[0];
  const diag = incumbent
    ? diagnoseIncumbent(incumbent.result, incumbent.score, sweep, stages, checkpointFeedback, { ignoreEfficiency, thermalLimits })
    : null;

  const unlockAllRpmControls = (cand: ProfileDefinition) => {
    if (!ignoreEfficiency) return;
    for (const ctrlTarget of targets.controls) {
      const ctrl = cand.controls[ctrlTarget.bank];
      if (ctrl) ctrl.maxPercent = 100;
    }
  };

  const finalize = (cand: ProfileDefinition, changeSummary: string, operator: string): boolean => {
    unlockAllRpmControls(cand);
    enforceSeriesIntakeLead(cand, baseProfile, targets, prox, ignoreEfficiency);
    const sig = profileSignature(cand, targets);
    if (seenSignatures.has(sig)) return false;
    if (!passesStaticSafetyCheck(cand, baseProfile, { ignoreEfficiency })) return false;
    seenSignatures.add(sig);
    proposals.push({ profile: cand, changeSummary, operator });
    return true;
  };

  if (round === 1) {
    const sweetSpotMap: Partial<Record<ControlKey, number>> = {};
    const kneeMap: Partial<Record<ControlKey, number>> = {};
    for (const b of sweep.banks) {
      sweetSpotMap[b.bank] = b.recommendedTargetDuty;
      kneeMap[b.bank] = b.recommendedCeilingDuty;
    }

    // 1 & 2: Sweet-spot aligned seeds (100% and 55% pull)
    const seedSweetSpot = (pull: number) => {
      if (proposals.length >= batchSize) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      applyBankDutyTargetPull(cand, baseByName, targets, prox, sweetSpotMap, pull, 'toward', activeCurves, ignoreEfficiency);
      finalize(cand, `Sweet-spot aligned (${Math.round(pull * 100)}% pull)`, 'sweet-spot-seed');
    };

    // 2b & 2c: Surgical single-bank seeds (top 2 banks furthest from sweet spot / exceeding knee)
    const seedSurgicalBanks = () => {
      const rankedBanks = [...sweep.banks]
        .filter((b) => Math.abs(b.sweetSpotDeltaDuty) >= 3 || b.profileExceedsKnee)
        .sort(
          (a, b) =>
            Number(b.profileExceedsKnee) - Number(a.profileExceedsKnee) ||
            Math.abs(b.sweetSpotDeltaDuty) - Math.abs(a.sweetSpotDeltaDuty),
        );
      for (const bankInfo of rankedBanks.slice(0, 2)) {
        if (proposals.length >= batchSize) break;
        const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
        const coupled =
          cand.caseLayout === 'verticalAerodeck' && (bankInfo.bank === 'aerodeck' || bankInfo.bank === 'bottom');
        const bankSet = new Set<ControlKey>(coupled ? ['aerodeck', 'bottom'] : [bankInfo.bank]);
        const singleTargetMap: Partial<Record<ControlKey, number>> = {};
        for (const b of bankSet) {
          const info = sweep.banks.find((x) => x.bank === b);
          if (info) singleTargetMap[b] = info.recommendedTargetDuty;
        }
        const singleTargets: TunableTargets = {
          ...targets,
          graphs: targets.graphs.filter((g) => g.banks.some((b) => bankSet.has(b))),
          flats: targets.flats.filter((f) => f.banks.some((b) => bankSet.has(b))),
          controls: targets.controls.filter((c) => bankSet.has(c.bank)),
        };
        applyBankDutyTargetPull(cand, baseByName, singleTargets, prox, singleTargetMap, 0.85, 'toward', activeCurves, ignoreEfficiency);
        finalize(
          cand,
          `Surgical ${coupled ? 'aerodeck+bottom' : bankInfo.bank} → ${Math.round(bankInfo.recommendedTargetDuty)}%`,
          'surgical-bank-seed',
        );
      }
    };

    // 3: Knee-ceiling trim seed (75% pull on over-knee banks)
    const seedKneeTrim = () => {
      if (proposals.length >= batchSize) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      applyBankDutyTargetPull(cand, baseByName, targets, prox, kneeMap, 0.75, 'trim-only', activeCurves);
      finalize(cand, 'Knee-ceiling trim (75% pull)', 'knee-seed');
    };

    // 3b: Cool & Efficient knee seed (pulls toward knee and ramps mid/upper breakpoints earlier without exceeding knee)
    const seedCoolEfficientKnee = () => {
      if (proposals.length >= batchSize || targets.graphs.length === 0) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      applyBankDutyTargetPull(cand, baseByName, targets, prox, kneeMap, 0.85, 'toward', activeCurves);
      const shiftT = -Math.min(2.0, prox.maxTempDelta * 0.35);
      for (const g of targets.graphs) {
        if (isDormantCurve(g, targets, activeCurves)) continue;
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const bank = g.banks[0];
        const bankSweep = sweep.banks.find((b) => b.bank === bank);
        const kneeCap = bankSweep?.badDiminishingReturns && bankSweep.recommendedCeilingDuty < 98
          ? bankSweep.recommendedCeilingDuty
          : 100;
        const nextPts = curve.points.map(([t, d], idx): CurvePoint => {
          if (idx <= g.shelfEndIdx || t >= g.emergencyLimitT) return [t, d];
          return [t + shiftT, Math.min(d, Math.max(d, kneeCap))];
        });
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
      }
      finalize(cand, 'Cool & Efficient knee-capped ramp', 'cool-efficient-seed');
    };

    // 4: Acoustic mid-band bend seed (trims mid-curve duty on noisy/high-duty banks)
    const seedAcoustic = () => {
      if (proposals.length >= batchSize || targets.graphs.length === 0) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      const trimDelta = -Math.min(10, prox.maxDutyDelta * 0.45);
      for (const g of targets.graphs) {
        if (isDormantCurve(g, targets, activeCurves)) continue;
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const bank = g.banks[0];
        const lastIdx = curve.points.length - 1;
        const nextPts = curve.points.map(([t, d], idx): CurvePoint => {
          if (idx <= g.shelfEndIdx || idx >= lastIdx || t >= g.emergencyLimitT) return [t, d];
          const bell = Math.sin((Math.PI * (idx - g.shelfEndIdx)) / Math.max(1, lastIdx - g.shelfEndIdx));
          return [t, d + trimDelta * bell];
        });
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
      }
      finalize(cand, 'Acoustic mid-band bend', 'acoustic-seed');
    };

    // 5: Thermal headroom seed (boosts banks cooling tightest/hot sensors)
    const seedThermal = () => {
      if (proposals.length >= batchSize || targets.graphs.length === 0) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      const boostDelta = Math.min(14, prox.maxDutyDelta * 0.55);
      const targetBanks = new Set<ControlKey>(diag?.hotBanks.length ? diag.hotBanks : ['radiator', 'bottom', 'aerodeck']);
      for (const g of targets.graphs) {
        if (!g.banks.some((b) => targetBanks.has(b))) continue;
        if (isDormantCurve(g, targets, activeCurves) && !diag?.hotSensors.includes(g.sensor)) continue;
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const bank = g.banks[0];
        const nextPts = curve.points.map(([t, d], idx): CurvePoint => {
          if (idx <= g.shelfEndIdx) return [t, d];
          return [t - Math.min(2.5, prox.maxTempDelta * 0.4), d + boostDelta * 0.65];
        });
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
      }
      finalize(cand, 'Thermal headroom boost', 'thermal-seed');
    };

    // 6: Split-guard seed (quieter lower-mid band + steeper upper emergency guard)
    const seedSplitGuard = () => {
      if (proposals.length >= batchSize || targets.graphs.length === 0) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      for (const g of targets.graphs) {
        if (isDormantCurve(g, targets, activeCurves)) continue;
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph' || curve.points.length < 4) continue;
        const bank = g.banks[0];
        const lastIdx = curve.points.length - 1;
        const nextPts = curve.points.map(([t, d], idx): CurvePoint => {
          if (idx <= g.shelfEndIdx || idx === lastIdx) return [t, d];
          const pos = idx / lastIdx;
          const shift = pos < 0.65 ? -Math.min(7, prox.maxDutyDelta * 0.3) : Math.min(8, prox.maxDutyDelta * 0.35);
          return [t, d + shift];
        });
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
      }
      finalize(cand, 'Quiet mid-band + upper guard ramp', 'split-guard-seed');
    };

    // 7: Pump & dynamics seed
    const seedPump = () => {
      const pumpInfo = sweep.banks.find((b) => b.bank === 'pump');
      if (!pumpInfo || proposals.length >= batchSize) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      const targetPump = goal === 'cooling' ? Math.max(pumpInfo.recommendedTargetDuty, 80) : pumpInfo.recommendedTargetDuty;
      applyBankDutyTargetPull(cand, baseByName, targets, prox, { pump: targetPump }, 1.0, 'toward', activeCurves);
      if (diag?.needsStabilityFix) {
        for (const g of targets.graphs) {
          const c = cand.curves.find((x) => x.name === g.curveName);
          if (c?.kind === 'graph') {
            c.upDelay = clamp(Math.max(c.upDelay, 2), 0, 10);
            c.hystDown = clamp(Math.max(c.hystDown, 1.5), 0.2, 5);
          }
        }
      }
      finalize(cand, `Pump tuned toward ${Math.round(targetPump)}% sweet spot`, 'pump-seed');
    };

    // 8: Pressure / series aero balance seed if needed
    const seedAero = () => {
      if (!(diag?.needsPressureBalance || diag?.needsSeriesFix) || proposals.length >= batchSize) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      const topDelta = -Math.min(8, prox.maxDutyDelta * 0.4);
      const intakeDelta = Math.min(8, prox.maxDutyDelta * 0.4);
      for (const g of targets.graphs) {
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const isTop = g.banks.includes('top');
        const isIntake = g.banks.includes('radiator') || g.banks.includes('bottom') || g.banks.includes('aerodeck');
        if (!isTop && !isIntake) continue;
        const shift = isTop ? topDelta : intakeDelta;
        const bank = g.banks[0];
        const nextPts = curve.points.map(([t, d], idx): CurvePoint =>
          idx <= g.shelfEndIdx ? [t, d] : [t, d + shift],
        );
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
      }
      finalize(cand, 'Pressure & series intake balance', 'aero-seed');
    };

    const seedAllRpmRamp = () => {
      if (proposals.length >= batchSize) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      unlockAllRpmControls(cand);
      for (const g of targets.graphs) {
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const bank = g.banks[0];
        const nextPts = curve.points.map(([t, d], idx): CurvePoint => {
          if (idx === 0) return [t, Math.max(d, 45)];
          const frac = idx / Math.max(1, curve.points.length - 1);
          return [Math.max(25, t - 4), Math.max(d, 55 + frac * 45)];
        });
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
          true,
        );
      }
      for (const f of targets.flats) {
        if (!f.banks.includes('pump')) continue;
        const c = cand.curves.find((x) => x.name === f.curveName);
        if (c?.kind === 'flat') c.percent = 100;
      }
      if (cand.controls.pump) cand.controls.pump.minPercent = 100;
      for (const t of targets.triggers) {
        const c = cand.curves.find((x) => x.name === t.curveName);
        if (c?.kind === 'trigger') c.loadSpeed = 100;
      }
      finalize(cand, 'All-RPM aggressive ramp to 100%', 'all-rpm-ramp-seed');
    };

    const seedAllRpmMax = () => {
      if (proposals.length >= batchSize) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      unlockAllRpmControls(cand);
      for (const g of targets.graphs) {
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const bank = g.banks[0];
        const nextPts = curve.points.map(([t]): CurvePoint => [t, 100]);
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
          true,
        );
      }
      for (const f of targets.flats) {
        if (!f.banks.includes('pump')) continue;
        const c = cand.curves.find((x) => x.name === f.curveName);
        if (c?.kind === 'flat') c.percent = 100;
      }
      if (cand.controls.pump) cand.controls.pump.minPercent = 100;
      for (const t of targets.triggers) {
        const c = cand.curves.find((x) => x.name === t.curveName);
        if (c?.kind === 'trigger') {
          c.idleSpeed = 100;
          c.loadSpeed = 100;
        }
      }
      finalize(cand, 'All-RPM 100% every fan bank', 'all-rpm-max-seed');
    };

    const seedThermalLimitGuard = () => {
      if (proposals.length >= batchSize || (!hasCustomThermalLimits(thermalLimits) && !diag?.needsThermal)) return;
      const cand = cloneForCandidate(baseProfile, round, proposals.length, baseProfile, pass, persistentBaseId);
      unlockAllRpmControls(cand);
      const limits = resolveThermalLimits(thermalLimits);
      for (const g of targets.graphs) {
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const bank = g.banks[0];
        const guardT = Math.max(35, limits[g.sensor] - 5);
        const nextPts = curve.points.map(([t, d], idx): CurvePoint => {
          if (idx === 0) return [t, d];
          if (t >= guardT) return [Math.min(t, guardT), 100];
          return [Math.max(30, t - 3), Math.max(d, d + (ignoreEfficiency ? 25 : Math.min(12, prox.maxDutyDelta * 0.5)))];
        });
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          ignoreEfficiency ? 100 : (cand.controls[bank]?.maxPercent ?? 100),
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
          ignoreEfficiency,
        );
      }
      finalize(cand, 'Thermal-limit guard ramp', 'thermal-limit-guard-seed');
    };

    const seedOrder: Array<() => void> = ignoreEfficiency
      ? [seedAllRpmRamp, seedAllRpmMax, () => seedSweetSpot(1.0), seedThermalLimitGuard, seedThermal, seedPump, seedAero]
      : goal === 'coolEfficient'
        ? [() => seedSweetSpot(1.0), seedCoolEfficientKnee, seedThermalLimitGuard, () => seedSweetSpot(0.55), seedSurgicalBanks, seedPump, seedKneeTrim, seedAero, seedSplitGuard]
        : goal === 'cooling'
          ? [() => seedSweetSpot(1.0), seedThermalLimitGuard, seedThermal, () => seedSweetSpot(0.55), seedPump, seedSurgicalBanks, seedAero, seedSplitGuard]
          : goal === 'efficiency'
            ? [() => seedSweetSpot(1.0), seedKneeTrim, () => seedSweetSpot(0.55), seedSurgicalBanks, seedSplitGuard, seedAcoustic, seedPump, seedAero]
            : goal === 'quiet'
              ? [() => seedSweetSpot(1.0), seedAcoustic, seedSplitGuard, seedKneeTrim, seedSurgicalBanks, () => seedSweetSpot(0.55), seedPump, seedAero]
              : [() => seedSweetSpot(1.0), seedThermalLimitGuard, () => seedSweetSpot(0.55), seedSurgicalBanks, seedKneeTrim, seedAcoustic, seedThermal, seedSplitGuard, seedPump, seedAero];

    for (const runSeed of seedOrder) {
      if (proposals.length >= batchSize) break;
      runSeed();
    }
  }

  // Deterministic coordinate polish mode: paired +delta / -delta probes around top elite
  if (mode === 'polish' && elites.length > 0) {
    const parent = elites[0];
    const stepD = Math.max(1.5, prox.maxDutyDelta * 0.22 * sigma);
    const stepT = Math.max(0.5, prox.maxTempDelta * 0.2 * sigma);
    const activeBanks = targets.controls.map((c) => c.bank);
    const orderedGraphs = [...targets.graphs].sort(
      (a, b) => (activeCurves?.[b.curveName]?.activityWeight ?? 0.5) - (activeCurves?.[a.curveName]?.activityWeight ?? 0.5),
    );

    for (const bank of activeBanks) {
      if (proposals.length >= batchSize) break;
      for (const sign of [1, -1] as const) {
        if (proposals.length >= batchSize) break;
        const cand = cloneForCandidate(baseProfile, round, proposals.length, parent.profile, pass, persistentBaseId);
        const delta = sign * stepD;
        let touched = false;
        for (const g of targets.graphs) {
          if (!g.banks.includes(bank)) continue;
          const curve = cand.curves.find((c) => c.name === g.curveName);
          const baseCurve = baseByName.get(g.curveName);
          if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
          const nextPts = curve.points.map(([t, d], idx): CurvePoint =>
            idx <= g.shelfEndIdx && !g.allFlatHigh ? [t, d] : [t, d + delta],
          );
          curve.points = enforceCurveMonotonicity(
            nextPts,
            baseCurve.points,
            g.shelfEndIdx,
            cand.controls[bank]?.minPercent ?? 0,
            cand.controls[bank]?.maxPercent ?? 100,
            prox.maxDutyDelta,
            prox.maxTempDelta,
            g.emergencyLimitT,
            g.sensor,
            g.allFlatHigh,
          );
          touched = true;
        }
        if (bank === 'pump') {
          for (const f of targets.flats) {
            if (!f.banks.includes('pump')) continue;
            const c = cand.curves.find((x) => x.name === f.curveName);
            const bc = baseByName.get(f.curveName);
            if (c?.kind === 'flat' && bc?.kind === 'flat') {
              c.percent = clamp(round1(c.percent + delta), Math.max(0, bc.percent - prox.maxDutyDelta), Math.min(100, bc.percent + prox.maxDutyDelta));
              cand.controls.pump.minPercent = Math.min(cand.controls.pump.minPercent, c.percent);
              touched = true;
            }
          }
        }
        if (touched) {
          finalize(cand, `Polish ${bank} ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`, 'polish-bank');
        }
      }
    }

    for (const g of orderedGraphs.slice(0, 3)) {
      if (proposals.length >= batchSize) break;
      for (const sign of [-1, 1] as const) {
        if (proposals.length >= batchSize) break;
        const cand = cloneForCandidate(baseProfile, round, proposals.length, parent.profile, pass, persistentBaseId);
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const dt = sign * stepT;
        const bank = g.banks[0];
        const nextPts = curve.points.map(([t, d], idx): CurvePoint =>
          idx === 0 ? [t, d] : [t + dt, d],
        );
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
        finalize(cand, `Polish ${g.curveName} ${dt >= 0 ? '+' : ''}${dt.toFixed(1)} °C`, 'polish-temp');
      }
    }
  }

  // Adaptive multi-operator search loop
  const opNames = [
    'diagnostic-thermal',
    'diagnostic-quiet',
    'diagnostic-stability',
    'diagnostic-aero',
    'recombine-crossover',
    'mid-curve-bend',
    'bank-duty',
    'temp-shift',
    'point-polish',
    'trigger-tune',
  ] as const;

  const computeOpWeights = (): number[] => {
    const baseWeights: Record<(typeof opNames)[number], number> = {
      'diagnostic-thermal': ignoreEfficiency ? 2.2 : (diag?.needsThermal || goal === 'cooling' || goal === 'coolEfficient' ? 1.8 : 0.6),
      'diagnostic-quiet': ignoreEfficiency ? 0 : (diag?.needsQuiet || goal === 'quiet' || goal === 'efficiency' ? 1.8 : goal === 'coolEfficient' ? 1.1 : 0.7),
      'diagnostic-stability': diag?.needsStabilityFix || diag?.needsCooldownFix || diag?.needsPressureBalance ? 1.4 : 0.45,
      'diagnostic-aero': diag?.needsPressureBalance || diag?.needsSeriesFix ? 1.7 : 0.0,
      'recombine-crossover': elites.length >= 2 ? (mode === 'reheat' ? 1.8 : 1.1) : 0.0,
      'mid-curve-bend': targets.graphs.length > 0 ? 1.3 : 0.0,
      'bank-duty': 1.4,
      'temp-shift': targets.graphs.length > 0 ? 1.2 : 0.0,
      'point-polish': targets.graphs.length > 0 ? (mode === 'refine' || mode === 'polish' ? 1.4 : 0.8) : 0.0,
      'trigger-tune': targets.triggers.length > 0 ? 0.9 : 0.0,
    };
    return opNames.map((op) => {
      const w = baseWeights[op];
      if (w <= 0) return 0;
      const st = operatorStats?.[op];
      if (!st || st.attempts === 0) return w;
      const banditBoost = 1 + 2 * ((st.improvements + 0.25) / (st.attempts + 1));
      return w * banditBoost;
    });
  };

  const opWeights = computeOpWeights();
  const graphWeights = targets.graphs.map((g) => activeCurves?.[g.curveName]?.activityWeight ?? 0.5);

  let attempts = 0;
  const maxAttempts = batchSize * 16;
  while (proposals.length < batchSize && attempts < maxAttempts) {
    attempts++;
    const parentPoolSize = mode === 'reheat' ? elites.length : Math.min(2, elites.length);
    const parent = elites[Math.floor(rng() * Math.max(1, parentPoolSize))] ?? elites[0];
    if (!parent) break;
    const cand = cloneForCandidate(baseProfile, round, proposals.length, parent.profile, pass, persistentBaseId);
    const chosenOp = opNames[pickWeightedIndex(opWeights, rng)];
    let summary = 'Curve polish';

    if (chosenOp === 'diagnostic-thermal' && targets.graphs.length > 0) {
      const targetBanks = new Set<ControlKey>(diag?.hotBanks.length ? diag.hotBanks : ['radiator', 'bottom', 'aerodeck']);
      const bankPool = [...targetBanks].filter((b) => Boolean(cand.controls[b]));
      const bank = bankPool[Math.floor(rng() * Math.max(1, bankPool.length))] ?? 'radiator';
      const boostD = (0.35 + rng() * 0.65) * prox.maxDutyDelta * 0.55 * sigma;
      const shiftT = -(0.3 + rng() * 0.7) * prox.maxTempDelta * 0.4 * sigma;
      const bankSweep = goal === 'coolEfficient' ? sweep.banks.find((b) => b.bank === bank) : undefined;
      const kneeCap =
        bankSweep?.badDiminishingReturns && bankSweep.recommendedCeilingDuty < 98
          ? bankSweep.recommendedCeilingDuty
          : 100;
      for (const g of targets.graphs) {
        if (!g.banks.includes(bank)) continue;
        if (isDormantCurve(g, targets, activeCurves) && !diag?.hotSensors.includes(g.sensor)) continue;
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const nextPts = curve.points.map(([t, d], idx): CurvePoint => {
          if (idx <= g.shelfEndIdx && !g.allFlatHigh) return [t, d];
          const nextD = goal === 'coolEfficient' && t < g.emergencyLimitT
            ? Math.min(d + boostD, Math.max(d, kneeCap))
            : d + boostD;
          return [t + shiftT, nextD];
        });
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
      }
      summary = `Thermal boost on ${bank} (+${boostD.toFixed(1)}%)`;
    } else if (chosenOp === 'diagnostic-quiet' && targets.graphs.length > 0) {
      const bankPool = diag?.noisyBanks.length ? diag.noisyBanks : targets.controls.map((c) => c.bank);
      const bank = bankPool[Math.floor(rng() * bankPool.length)] ?? 'radiator';
      const trimD = -(0.3 + rng() * 0.7) * prox.maxDutyDelta * 0.5 * sigma;
      for (const g of targets.graphs) {
        if (!g.banks.includes(bank)) continue;
        if (isDormantCurve(g, targets, activeCurves)) continue;
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const lastIdx = curve.points.length - 1;
        const nextPts = curve.points.map(([t, d], idx): CurvePoint =>
          idx <= g.shelfEndIdx || (idx === lastIdx && t >= g.emergencyLimitT) ? [t, d] : [t, d + trimD],
        );
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
      }
      if (bank === 'pump') {
        for (const f of targets.flats) {
          if (!f.banks.includes('pump')) continue;
          const c = cand.curves.find((x) => x.name === f.curveName);
          const bc = baseByName.get(f.curveName);
          if (c?.kind === 'flat' && bc?.kind === 'flat') {
            c.percent = clamp(round1(c.percent + trimD), Math.max(0, bc.percent - prox.maxDutyDelta), bc.percent);
            cand.controls.pump.minPercent = Math.min(cand.controls.pump.minPercent, c.percent);
          }
        }
      }
      summary = `Quiet trim on ${bank} (${trimD.toFixed(1)}%)`;
    } else if (chosenOp === 'diagnostic-stability') {
      const g = targets.graphs[pickWeightedIndex(graphWeights, rng)];
      const curve = g ? cand.curves.find((c) => c.name === g.curveName) : undefined;
      if (curve?.kind === 'graph') {
        const upDelta = Math.round((rng() * 2 - 0.6) * 3 * sigma);
        const downDelta = Math.round((rng() * 2 - 0.8) * 4 * sigma);
        curve.upDelay = clamp(curve.upDelay + upDelta, 0, 10);
        curve.downDelay = clamp(curve.downDelay + downDelta, 0, 15);
        curve.hystUp = clamp(round1(curve.hystUp + (rng() - 0.4) * 1.0 * sigma), 0.2, 5);
        curve.hystDown = clamp(round1(curve.hystDown + (rng() - 0.4) * 1.2 * sigma), 0.2, 5);
        summary = `Dynamics ${curve.name} (delay ${curve.upDelay}/${curve.downDelay}s)`;
      } else {
        const bank = targets.controls[Math.floor(rng() * targets.controls.length)]?.bank ?? 'radiator';
        const ctrl = cand.controls[bank];
        if (ctrl) {
          ctrl.stepUp = clamp(Math.round(ctrl.stepUp + (rng() * 2 - 1) * 20 * sigma), 4, 100);
          ctrl.stepDown = clamp(Math.round(ctrl.stepDown + (rng() * 2 - 1) * 6 * sigma), 1, 30);
          summary = `Slew ${bank} (${ctrl.stepUp}/${ctrl.stepDown}%/s)`;
        }
      }
    } else if (chosenOp === 'diagnostic-aero' && targets.graphs.length > 0) {
      const topDelta = -Math.abs(0.3 + rng() * 0.7) * prox.maxDutyDelta * 0.45 * sigma;
      const intakeDelta = Math.abs(0.3 + rng() * 0.7) * prox.maxDutyDelta * 0.4 * sigma;
      for (const g of targets.graphs) {
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const isTop = g.banks.includes('top');
        const isIntake = g.banks.includes('radiator') || g.banks.includes('bottom') || g.banks.includes('aerodeck');
        if (!isTop && !isIntake) continue;
        const dShift = isTop ? topDelta : intakeDelta;
        const bank = g.banks[0];
        const nextPts = curve.points.map(([t, d], idx): CurvePoint =>
          idx <= g.shelfEndIdx && !g.allFlatHigh ? [t, d] : [t, d + dShift],
        );
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
      }
      summary = 'Coupled intake/exhaust pressure balance';
    } else if (chosenOp === 'recombine-crossover' && elites.length >= 2) {
      const other = elites[1 + Math.floor(rng() * (elites.length - 1))];
      const otherByName = new Map(other.profile.curves.map((c) => [c.name, c]));
      const useDE = rng() < 0.5;
      const fScale = 0.5 + rng() * 0.4;
      for (const g of targets.graphs) {
        if (!useDE && rng() < 0.5) continue;
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const oc = otherByName.get(g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || oc?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const bank = g.banks[0];
        const nextPts = useDE
          ? curve.points.map(([t, d], idx): CurvePoint => {
              const ot = oc.points[idx]?.[0] ?? t;
              const od = oc.points[idx]?.[1] ?? d;
              return [t + (t - ot) * fScale, d + (d - od) * fScale];
            })
          : oc.points.map(([t, d]): CurvePoint => [t, d]);
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
      }
      summary = useDE ? 'Differential elite extrapolation' : 'Elite bank crossover';
    } else if (chosenOp === 'mid-curve-bend' && targets.graphs.length > 0) {
      const g = targets.graphs[pickWeightedIndex(graphWeights, rng)];
      const bank = g.banks[0];
      const delta = (rng() * 2 - 1) * prox.maxDutyDelta * 0.65 * sigma;
      const coupled = bank === 'aerodeck' || bank === 'bottom';
      for (const targetG of targets.graphs) {
        if (coupled ? !(targetG.banks.includes('aerodeck') || targetG.banks.includes('bottom')) : !targetG.banks.includes(bank)) {
          continue;
        }
        const curve = cand.curves.find((c) => c.name === targetG.curveName);
        const baseCurve = baseByName.get(targetG.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const lastIdx = curve.points.length - 1;
        const nextPts = curve.points.map(([t, d], idx): CurvePoint => {
          if (idx <= targetG.shelfEndIdx || idx >= lastIdx) return [t, d];
          const bell = Math.sin((Math.PI * (idx - targetG.shelfEndIdx)) / Math.max(1, lastIdx - targetG.shelfEndIdx));
          return [t, d + delta * bell];
        });
        const bKey = targetG.banks[0];
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          targetG.shelfEndIdx,
          cand.controls[bKey]?.minPercent ?? 0,
          cand.controls[bKey]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          targetG.emergencyLimitT,
          targetG.sensor,
          targetG.allFlatHigh,
        );
      }
      summary = `${coupled ? 'aerodeck+bottom' : bank} mid-bend ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`;
    } else if (chosenOp === 'temp-shift' && targets.graphs.length > 0) {
      const g = targets.graphs[pickWeightedIndex(graphWeights, rng)];
      const curve = cand.curves.find((c) => c.name === g.curveName);
      const baseCurve = baseByName.get(g.curveName);
      if (curve?.kind === 'graph' && baseCurve?.kind === 'graph') {
        const dt = (rng() * 2 - 1) * prox.maxTempDelta * sigma;
        const bank = g.banks[0];
        const nextPts = curve.points.map(([t, d], idx): CurvePoint =>
          idx === 0 ? [t, d] : [t + dt, d],
        );
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
        summary = `${g.curveName} temp ${dt >= 0 ? '+' : ''}${dt.toFixed(1)} °C`;
      }
    } else if (chosenOp === 'point-polish' && targets.graphs.length > 0) {
      const g = targets.graphs[pickWeightedIndex(graphWeights, rng)];
      const curve = cand.curves.find((c) => c.name === g.curveName);
      const baseCurve = baseByName.get(g.curveName);
      if (curve?.kind === 'graph' && baseCurve?.kind === 'graph' && curve.points.length > 1) {
        const activeIdxs = activeCurves?.[g.curveName]?.activePointIndices;
        const poolIdxs = activeIdxs && activeIdxs.length > 0
          ? activeIdxs.filter((idx) => idx < curve.points.length)
          : Array.from({ length: curve.points.length - 1 }, (_, k) => k + 1);
        const ptIdx = poolIdxs[Math.floor(rng() * Math.max(1, poolIdxs.length))] ?? 1;
        const bank = g.banks[0];
        const dd = (rng() * 2 - 1) * Math.max(2.5, prox.maxDutyDelta * 0.45 * sigma);
        const nextPts = curve.points.map(([t, d], idx): CurvePoint =>
          idx === ptIdx ? [t, d + dd] : [t, d],
        );
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          cand.controls[bank]?.minPercent ?? 0,
          cand.controls[bank]?.maxPercent ?? 100,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
        summary = `${g.curveName} pt[${ptIdx}] ${dd >= 0 ? '+' : ''}${dd.toFixed(1)}%`;
      }
    } else if (chosenOp === 'trigger-tune' && targets.triggers.length > 0) {
      const t = targets.triggers[Math.floor(rng() * targets.triggers.length)];
      const curve = cand.curves.find((c) => c.name === t.curveName);
      const bc = baseByName.get(t.curveName);
      if (curve?.kind === 'trigger' && bc?.kind === 'trigger') {
        const dtLoad = (rng() * 2 - 1) * prox.maxTempDelta * 0.6 * sigma;
        const ddLoad = (rng() * 2 - 1) * prox.maxDutyDelta * 0.5 * sigma;
        curve.loadTemp = clamp(round1(curve.loadTemp + dtLoad), bc.loadTemp - prox.maxTempDelta, bc.loadTemp + prox.maxTempDelta);
        curve.idleTemp = clamp(round1(curve.idleTemp + dtLoad * 0.5), bc.idleTemp - prox.maxTempDelta, curve.loadTemp - 2);
        curve.loadSpeed = clamp(round1(curve.loadSpeed + ddLoad), Math.max(curve.idleSpeed, bc.loadSpeed - prox.maxDutyDelta), Math.min(100, bc.loadSpeed + prox.maxDutyDelta));
        summary = `Trigger ${t.curveName} (${curve.loadTemp}°C→${curve.loadSpeed}%)`;
      }
    } else {
      // bank-duty (default)
      const activeBanks = targets.controls.map((c) => c.bank);
      const bank = activeBanks[Math.floor(rng() * activeBanks.length)];
      const sweetErr = diag?.dutyErrorByBank[bank] ?? 0;
      const bias = clamp(-sweetErr * 0.02, -0.35, 0.35);
      const delta = (rng() * 2 - 1 + bias) * prox.maxDutyDelta * 0.75 * sigma;
      for (const g of targets.graphs) {
        if (!g.banks.includes(bank)) continue;
        const curve = cand.curves.find((c) => c.name === g.curveName);
        const baseCurve = baseByName.get(g.curveName);
        if (curve?.kind !== 'graph' || baseCurve?.kind !== 'graph') continue;
        const minDuty = cand.controls[bank]?.minPercent ?? 0;
        const maxDuty = cand.controls[bank]?.maxPercent ?? 100;
        const nextPts = curve.points.map(([t, d], idx): CurvePoint =>
          idx <= g.shelfEndIdx && !g.allFlatHigh ? [t, d] : [t, d + delta],
        );
        curve.points = enforceCurveMonotonicity(
          nextPts,
          baseCurve.points,
          g.shelfEndIdx,
          minDuty,
          maxDuty,
          prox.maxDutyDelta,
          prox.maxTempDelta,
          g.emergencyLimitT,
          g.sensor,
          g.allFlatHigh,
        );
      }
      if (bank === 'pump') {
        for (const f of targets.flats) {
          if (!f.banks.includes('pump')) continue;
          const c = cand.curves.find((x) => x.name === f.curveName);
          const bc = baseByName.get(f.curveName);
          if (c?.kind === 'flat' && bc?.kind === 'flat') {
            c.percent = clamp(round1(c.percent + delta), Math.max(0, bc.percent - prox.maxDutyDelta), Math.min(100, bc.percent + prox.maxDutyDelta));
            cand.controls.pump.minPercent = Math.min(cand.controls.pump.minPercent, c.percent);
          }
        }
      }
      summary = `${bank} duty ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`;
    }

    finalize(cand, summary, chosenOp);
  }

  return proposals;
}

export function describeProfileDiff(base: ProfileDefinition, tuned: ProfileDefinition): ProfileDiffEntry[] {
  const entries: ProfileDiffEntry[] = [];
  const baseByName = new Map(base.curves.map((c) => [c.name, c]));

  for (const c of tuned.curves) {
    const b = baseByName.get(c.name);
    if (!b) continue;
    if (c.kind === 'graph' && b.kind === 'graph') {
      const ptsChanged = c.points.some((p, i) => !b.points[i] || p[0] !== b.points[i][0] || p[1] !== b.points[i][1]);
      const dynDiffs: string[] = [];
      if (c.upDelay !== b.upDelay) dynDiffs.push(`upDelay ${b.upDelay}→${c.upDelay}s`);
      if (c.downDelay !== b.downDelay) dynDiffs.push(`downDelay ${b.downDelay}→${c.downDelay}s`);
      if (c.hystUp !== b.hystUp) dynDiffs.push(`hystUp ${b.hystUp}→${c.hystUp}°C`);
      if (c.hystDown !== b.hystDown) dynDiffs.push(`hystDown ${b.hystDown}→${c.hystDown}°C`);
      if (ptsChanged || dynDiffs.length > 0) {
        const ptStr = ptsChanged ? c.points.map(([t, d]) => `${t}°C→${d}%`).join(', ') : '';
        entries.push({
          kind: 'graph',
          target: c.name,
          summary: [ptStr, dynDiffs.join(', ')].filter(Boolean).join(' · '),
        });
      }
    } else if (c.kind === 'trigger' && b.kind === 'trigger') {
      const diffs: string[] = [];
      if (c.idleTemp !== b.idleTemp || c.idleSpeed !== b.idleSpeed) {
        diffs.push(`idle ${b.idleTemp}°C/${b.idleSpeed}%→${c.idleTemp}°C/${c.idleSpeed}%`);
      }
      if (c.loadTemp !== b.loadTemp || c.loadSpeed !== b.loadSpeed) {
        diffs.push(`load ${b.loadTemp}°C/${b.loadSpeed}%→${c.loadTemp}°C/${c.loadSpeed}%`);
      }
      if (c.upDelay !== b.upDelay || c.downDelay !== b.downDelay) {
        diffs.push(`delay ${b.upDelay}/${b.downDelay}→${c.upDelay}/${c.downDelay}s`);
      }
      if (diffs.length > 0) {
        entries.push({ kind: 'trigger', target: c.name, summary: diffs.join(', ') });
      }
    } else if (c.kind === 'flat' && b.kind === 'flat' && c.percent !== b.percent) {
      entries.push({ kind: 'flat', target: c.name, summary: `${b.percent}% → ${c.percent}%` });
    }
  }

  for (const bank of CONTROL_KEYS) {
    const bc = base.controls[bank];
    const tc = tuned.controls[bank];
    if (!bc || !tc) continue;
    const diffs: string[] = [];
    if (bc.minPercent !== tc.minPercent) diffs.push(`min ${bc.minPercent}%→${tc.minPercent}%`);
    if (bc.maxPercent !== tc.maxPercent) diffs.push(`max ${bc.maxPercent}%→${tc.maxPercent}%`);
    if (bc.stepUp !== tc.stepUp) diffs.push(`stepUp ${bc.stepUp}→${tc.stepUp}`);
    if (bc.stepDown !== tc.stepDown) diffs.push(`stepDown ${bc.stepDown}→${tc.stepDown}`);
    if (diffs.length > 0) {
      entries.push({ kind: 'control', target: bank, summary: diffs.join(', ') });
    }
  }
  return entries;
}

export function summarizeProfileDiff(entries: readonly ProfileDiffEntry[]): string {
  if (entries.length === 0) return 'No changes';
  return `${entries.length} ${entries.length === 1 ? 'change' : 'changes'}: ${entries.slice(0, 3).map((e) => e.target).join(', ')}${entries.length > 3 ? '…' : ''}`;
}

export function buildAutoTuneMarkdownReport(result: AutoTuneFinalResult, inputs: SimulationInputs): string {
  const b = result.baseline.result;
  const w = result.winner.result;
  const goalLabel = result.goal ? AUTO_TUNE_GOALS[result.goal].label : 'Balanced Score';
  const limits = result.thermalLimits;
  const customLimitsLine = limits && hasCustomThermalLimits(limits)
    ? `- **Thermal Limits:** CPU ${limits.cpu}°C · HS ${limits.hotspot}°C · Edge ${limits.edge}°C · VRAM ${limits.vram}°C · SSD ${limits.ssd}°C · DIMM ${limits.dimm1}°C · Coolant ${limits.coolant}°C`
    : null;
  const lines = [
    `# Auto-Tune Report · ${result.baseProfile.label}`,
    `- **Goal:** ${goalLabel}${result.ignoreEfficiency ? ' · All RPM (Ignore Efficiency)' : ''} · **Suite:** ${result.targetSuiteId} (${result.verifiedOnTargetSuite ? 'verified' : 'screening only'})`,
    ...(customLimitsLine ? [customLimitsLine] : []),
    `- **Conditions:** ${inputs.ambientC} °C · ${Math.round((inputs.uncertainties.dustBuildup ?? 0) * 100)}% dust · GPU Zero RPM ${inputs.gpuZeroRpm ? 'on' : 'off'}`,
    `- **Search:** ${result.roundsCompleted} rounds · ${result.candidatesEvaluated} candidates · ${(result.wallMs / 1000).toFixed(1)} s · Distance ${(result.winner.score.distance * 100).toFixed(1)}%`,
    '',
    '| Metric | Original | Auto-Tuned | Delta |',
    '| --- | ---: | ---: | ---: |',
    `| Benchmark Score | ${b.averageScore.toFixed(2)} [${b.grade}] | ${w.averageScore.toFixed(2)} [${w.grade}] | ${(w.averageScore - b.averageScore >= 0 ? '+' : '')}${(w.averageScore - b.averageScore).toFixed(2)} |`,
    `| Thermal / Heat Soak | ${b.subScores.thermal.toFixed(1)} / ${b.subScores.heatSoak.toFixed(1)} | ${w.subScores.thermal.toFixed(1)} / ${w.subScores.heatSoak.toFixed(1)} | ${(w.subScores.thermal - b.subScores.thermal >= 0 ? '+' : '')}${(w.subScores.thermal - b.subScores.thermal).toFixed(1)} / ${(w.subScores.heatSoak - b.subScores.heatSoak >= 0 ? '+' : '')}${(w.subScores.heatSoak - b.subScores.heatSoak).toFixed(1)} |`,
    `| Acoustic & Power / Airflow | ${b.subScores.acousticPower.toFixed(1)} / ${b.subScores.airflowDust.toFixed(1)} | ${w.subScores.acousticPower.toFixed(1)} / ${w.subScores.airflowDust.toFixed(1)} | ${(w.subScores.acousticPower - b.subScores.acousticPower >= 0 ? '+' : '')}${(w.subScores.acousticPower - b.subScores.acousticPower).toFixed(1)} / ${(w.subScores.airflowDust - b.subScores.airflowDust >= 0 ? '+' : '')}${(w.subScores.airflowDust - b.subScores.airflowDust).toFixed(1)} |`,
    `| Stability | ${b.subScores.stability.toFixed(1)} | ${w.subScores.stability.toFixed(1)} | ${(w.subScores.stability - b.subScores.stability >= 0 ? '+' : '')}${(w.subScores.stability - b.subScores.stability).toFixed(1)} |`,
    `| Noise Mean / Peak (dBA) | ${b.noiseMeanDba.toFixed(1)} / ${b.noisePeakDba.toFixed(1)} | ${w.noiseMeanDba.toFixed(1)} / ${w.noisePeakDba.toFixed(1)} | ${(w.noiseMeanDba - b.noiseMeanDba).toFixed(1)} / ${(w.noisePeakDba - b.noisePeakDba).toFixed(1)} |`,
    `| Cooling Efficiency (J/J) | ${b.efficiency != null ? b.efficiency.toFixed(1) : '—'} | ${w.efficiency != null ? w.efficiency.toFixed(1) : '—'} | ${b.efficiency != null && w.efficiency != null ? `${w.efficiency - b.efficiency >= 0 ? '+' : ''}${(w.efficiency - b.efficiency).toFixed(1)}` : '—'} |`,
    `| Peaks (CPU/Hotspot/Edge/VRAM/SSD/Coolant) | ${b.peakTemps.cpu.toFixed(1)}/${b.peakTemps.hotspot.toFixed(1)}/${b.peakTemps.edge.toFixed(1)}/${b.peakTemps.vram.toFixed(1)}/${b.peakTemps.ssd.toFixed(1)}/${b.peakTemps.coolant.toFixed(1)} °C | ${w.peakTemps.cpu.toFixed(1)}/${w.peakTemps.hotspot.toFixed(1)}/${w.peakTemps.edge.toFixed(1)}/${w.peakTemps.vram.toFixed(1)}/${w.peakTemps.ssd.toFixed(1)}/${w.peakTemps.coolant.toFixed(1)} °C | ${(w.peakTemps.cpu - b.peakTemps.cpu).toFixed(1)}/${(w.peakTemps.hotspot - b.peakTemps.hotspot).toFixed(1)} °C |`,
    `| Tightest Margin / Over Target | ${(b.minHeadroomC ?? 0).toFixed(1)} °C / ${b.overTargetSec.toFixed(1)} s | ${(w.minHeadroomC ?? 0).toFixed(1)} °C / ${w.overTargetSec.toFixed(1)} s | ${((w.minHeadroomC ?? 0) - (b.minHeadroomC ?? 0)).toFixed(1)} °C |`,
    `| Max Neg Pa / Backflow | ${(b.maxNegativePressurePa ?? 0).toFixed(3)} Pa / ${b.backflowCfmMean.toFixed(2)} CFM | ${(w.maxNegativePressurePa ?? 0).toFixed(3)} Pa / ${w.backflowCfmMean.toFixed(2)} CFM | ${((w.maxNegativePressurePa ?? 0) - (b.maxNegativePressurePa ?? 0)).toFixed(3)} Pa |`,
    '',
    '## RPM Sweet-Spot & Diminishing-Returns Analysis',
    ...result.sweepSummary.banks.map(
      (bank) => `- **${bank.label}** (${bank.status}, sweet spot ~${bank.recommendedTargetDuty}%, knee ${bank.recommendedCeilingDuty}%): ${bank.verdict}`,
    ),
    '',
    '## Findings',
    `- **Baseline:** ${b.badFindings.length ? b.badFindings.map((f) => f.label).join('; ') : 'None'}`,
    `- **Auto-Tuned:** ${w.badFindings.length ? w.badFindings.map((f) => f.label).join('; ') : 'None'}`,
    '',
    '## Changed Parameters',
    ...(result.diff.length > 0 ? result.diff.map((d) => `- **${d.target}**: ${d.summary}`) : ['- None (starting profile already optimal).']),
  ];
  if (result.passHistory.length > 1) {
    lines.push(
      '',
      '## Multi-Pass Progression',
      '| Pass | Score | Total Δ | Pass Δ | Noise | Margin | Changes | Status |',
      '| ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
      ...result.passHistory.map(
        (p) =>
          `| ${p.pass} | ${p.rawScore.toFixed(2)} | ${p.deltaFromOriginal >= 0 ? '+' : ''}${p.deltaFromOriginal.toFixed(2)} | ${p.deltaFromPrevPass >= 0 ? '+' : ''}${p.deltaFromPrevPass.toFixed(2)} | ${p.noiseMeanDba.toFixed(1)} dBA | ${(p.minHeadroomC ?? 0).toFixed(1)} °C | ${p.diffCount} | ${p.promoted ? 'Promoted' : 'Converged'} |`,
      ),
    );
  }
  return lines.join('\n');
}
