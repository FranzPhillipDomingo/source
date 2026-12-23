import { clamp } from '@/lib/caseGeometry';
import { ratedFanRpm } from '@/lib/fanHardware';
import { CONTROL_KEYS, getProfile, registerProfiles, type ControlKey, type ProfileDefinition, type ProfileId } from '@/lib/fanProfiles';
import {
  B4CFDSolver,
  WORKLOAD_PRESETS,
  type CFDMetrics,
  type SimulationFaults,
  type SimulationInputs,
  type WorkloadPresetId,
} from './cfdSolver';
import {
  COOLING_BANKS,
  COOLING_TARGETS,
  coolingPerformance,
  resolveThermalLimits,
  scoreCooling,
  SCORE_TIE_POINTS,
  scoreToGrade,
  type CoolingIssue,
  type CoolingScoringOptions,
  type ScoreGrade,
  type ScoreSubScores,
  type ThermalLimitsInput,
} from './coolingComparison';
import { TICK_SECONDS } from './simulationRun';
import type { GpuThermalBackend } from './gpuThermalSolver';
import { MAX_MULTI_TICKS } from './gpuThermalSolver';
import {
  appendSeriesSample,
  createSeriesCollector,
  finalizeSeries,
  type BenchmarkStageSeries,
} from './benchmarkSeries';

export type BenchmarkStageCategory =
  | 'baseline'
  | 'burst'
  | 'gaming'
  | 'torture'
  | 'cooldown'
  | 'compute'
  | 'sensorFault'
  | 'hardwareFault'
  | 'ambientStress'
  | 'dustStress';

export type BenchmarkSuiteId = 'full' | 'standard' | 'sustained' | 'gamingMarathon' | 'gamingMarathon1080p' | 'gaming1080p' | 'stress' | 'environment';

export interface BenchmarkStage {
  workload: WorkloadPresetId;
  seconds: number;
  simulatedSampleSeconds?: number;
  label?: string;
  category?: BenchmarkStageCategory;
  faults?: Partial<SimulationFaults>;
  dustBuildup?: number;
  ambientDeltaC?: number;
  burstPattern?: boolean;
  startsScenario?: boolean;
}

export const STANDARD_BENCHMARK_STAGES: readonly BenchmarkStage[] = [
  { workload: 'idle', seconds: 20, category: 'baseline' },
  { workload: 'light', seconds: 25, category: 'baseline' },
  { workload: 'gaming', seconds: 35, category: 'gaming' },
  { workload: 'gaming4k', seconds: 35, category: 'gaming' },
  { workload: 'combined', seconds: 40, category: 'torture', label: 'Combined full load' },
  { workload: 'idle', seconds: 30, category: 'cooldown', label: 'Cooldown after full load' },
  { workload: 'cpu', seconds: 35, category: 'compute' },
  { workload: 'gpu', seconds: 35, category: 'compute' },
  { workload: 'idle', seconds: 35, category: 'cooldown', label: 'Cooldown after GPU compute' },
];

export const DUST_STRESS_MIN_BUILDUP = 0.2;

export const STRESS_BENCHMARK_STAGES: readonly BenchmarkStage[] = [
  { workload: 'light', seconds: 20, category: 'burst', burstPattern: true, label: 'Light desktop + 3 s CPU bursts' },
  { workload: 'cpu', seconds: 25, category: 'sensorFault', faults: { loseCpuSensor: true }, label: 'Fail sensor · CPU lost (render)' },
  { workload: 'gaming', seconds: 25, category: 'sensorFault', faults: { loseGpuHotspotOnly: true }, label: 'Fail sensor · GPU hotspot lost' },
  { workload: 'gaming4k', seconds: 25, category: 'sensorFault', faults: { loseGpuSensor: true, loseSsdSensor: true }, label: 'Fail sensors · GPU + SSD lost' },
  { workload: 'gaming', seconds: 25, category: 'sensorFault', faults: { loseDimmSensor: true }, label: 'Fail sensor · DIMM lost' },
  { workload: 'gaming', seconds: 25, category: 'hardwareFault', faults: { stallTopFans: true }, label: 'Hardware fault · Top slim fans stalled' },
  { workload: 'gaming4k', seconds: 25, category: 'hardwareFault', faults: { stallBottomFans: true }, label: 'Hardware fault · Bottom intake stalled' },
  { workload: 'gaming', seconds: 25, category: 'hardwareFault', faults: { stallRadiatorFans: true }, label: 'Hardware fault · Radiator fans stalled' },
  { workload: 'light', seconds: 25, category: 'hardwareFault', faults: { stallPump: true }, label: 'Hardware fault · AIO pump stalled' },
  { workload: 'combined', seconds: 30, category: 'dustStress', dustBuildup: DUST_STRESS_MIN_BUILDUP, ambientDeltaC: 3, label: 'Dust buildup + warm room' },
  { workload: 'idle', seconds: 25, category: 'cooldown', dustBuildup: DUST_STRESS_MIN_BUILDUP, ambientDeltaC: 3, label: 'Cooldown & fallback release after stress' },
];

export const BENCHMARK_STAGES: readonly BenchmarkStage[] = [
  { workload: 'idle', seconds: 15, category: 'baseline', label: 'Warm idle' },
  { workload: 'light', seconds: 20, category: 'burst', burstPattern: true, label: 'Light desktop + 3 s CPU bursts' },
  { workload: 'gaming', seconds: 30, category: 'gaming' },
  { workload: 'gaming4k', seconds: 30, category: 'gaming' },
  { workload: 'combined', seconds: 35, category: 'torture', label: 'Combined full load' },
  { workload: 'idle', seconds: 25, category: 'cooldown', label: 'Cooldown after full load' },
  { workload: 'cpu', seconds: 30, category: 'compute' },
  { workload: 'gpu', seconds: 30, category: 'compute' },
  { workload: 'idle', seconds: 20, category: 'cooldown', label: 'Cooldown after GPU compute' },
  { workload: 'cpu', seconds: 25, category: 'sensorFault', faults: { loseCpuSensor: true }, label: 'Fail sensor · CPU lost (render)' },
  { workload: 'gaming', seconds: 25, category: 'sensorFault', faults: { loseGpuHotspotOnly: true }, label: 'Fail sensor · GPU hotspot lost' },
  { workload: 'gaming4k', seconds: 25, category: 'sensorFault', faults: { loseGpuSensor: true, loseSsdSensor: true }, label: 'Fail sensors · GPU + SSD lost' },
  { workload: 'gaming', seconds: 25, category: 'hardwareFault', faults: { stallTopFans: true }, label: 'Hardware fault · Top slim fans stalled' },
  { workload: 'combined', seconds: 30, category: 'dustStress', dustBuildup: DUST_STRESS_MIN_BUILDUP, ambientDeltaC: 3, label: 'Dust buildup + warm room' },
];

export const SUSTAINED_BENCHMARK_STAGES: readonly BenchmarkStage[] = [
  { workload: 'idle', seconds: 300, simulatedSampleSeconds: 60, category: 'baseline', label: 'Sustained idle' },
  { workload: 'cpu', seconds: 300, simulatedSampleSeconds: 60, category: 'compute', label: 'Sustained CPU load' },
  { workload: 'combined', seconds: 300, simulatedSampleSeconds: 60, category: 'torture', label: 'Sustained combined load' },
  { workload: 'idle', seconds: 300, simulatedSampleSeconds: 60, category: 'cooldown', label: 'Sustained idle after combined load' },
];

export const GAMING_MARATHON_STAGES: readonly BenchmarkStage[] = [
  { workload: 'idle', seconds: 15 * 60, simulatedSampleSeconds: 60, category: 'baseline', label: 'Idle before gaming' },
  { workload: 'gaming', seconds: 8 * 60 * 60, simulatedSampleSeconds: 120, category: 'gaming', label: 'Continuous 1440p gaming load' },
  { workload: 'idle', seconds: 30 * 60, simulatedSampleSeconds: 60, category: 'cooldown', label: 'Idle after gaming' },
];

export const GAMING_MARATHON_1080P_STAGES: readonly BenchmarkStage[] = [
  { workload: 'idle', seconds: 15 * 60, simulatedSampleSeconds: 60, category: 'baseline', label: 'Idle before gaming' },
  { workload: 'valorant', seconds: 2 * 60 * 60, simulatedSampleSeconds: 40, category: 'gaming' },
  { workload: 'dota2', seconds: 3 * 60 * 60, simulatedSampleSeconds: 40, category: 'gaming' },
  { workload: 'tarkov', seconds: 3 * 60 * 60, simulatedSampleSeconds: 40, category: 'gaming' },
  { workload: 'idle', seconds: 30 * 60, simulatedSampleSeconds: 60, category: 'cooldown', label: 'Idle after gaming' },
];

export const GAMING_1080P_STAGES: readonly BenchmarkStage[] = [
  { workload: 'idle', seconds: 20, category: 'baseline' },
  { workload: 'valorant', seconds: 35, category: 'gaming' },
  { workload: 'dota2', seconds: 35, category: 'gaming' },
  { workload: 'tarkov', seconds: 35, category: 'gaming' },
  { workload: 'idle', seconds: 30, category: 'cooldown', label: 'Cooldown after gaming' },
];

export const ENVIRONMENT_BENCHMARK_STAGES: readonly BenchmarkStage[] = [
  { workload: 'gaming4k', seconds: 35, category: 'gaming', label: '4K gaming at starting conditions' },
  { workload: 'gaming4k', seconds: 35, category: 'ambientStress', ambientDeltaC: 5, label: '4K gaming as room warms' },
  { workload: 'gaming4k', seconds: 35, category: 'dustStress', ambientDeltaC: 5, dustBuildup: DUST_STRESS_MIN_BUILDUP, label: '4K gaming with warm room and dust' },
  { workload: 'combined', seconds: 40, category: 'dustStress', ambientDeltaC: 5, dustBuildup: DUST_STRESS_MIN_BUILDUP, label: 'Combined load with warm room and dust' },
];

function asScenario(stages: readonly BenchmarkStage[]): BenchmarkStage[] {
  return stages.map((stage, index) => (index === 0 ? { ...stage, startsScenario: true } : { ...stage }));
}

export const FULL_BENCHMARK_STAGES: readonly BenchmarkStage[] = [
  ...asScenario(STANDARD_BENCHMARK_STAGES),
  ...asScenario(SUSTAINED_BENCHMARK_STAGES),
  ...asScenario(GAMING_1080P_STAGES),
  ...asScenario(GAMING_MARATHON_STAGES),
  ...asScenario(GAMING_MARATHON_1080P_STAGES),
  ...asScenario(ENVIRONMENT_BENCHMARK_STAGES),
  ...asScenario(STRESS_BENCHMARK_STAGES),
];

export const BENCHMARK_SUITES: Record<BenchmarkSuiteId, { label: string; description: string; stages: readonly BenchmarkStage[] }> = {
  full: {
    label: 'Full diagnostic suite',
    description: `All 7 scenarios (${FULL_BENCHMARK_STAGES.length} stages) with fresh baselines and equal 1/7 scenario weighting: clean sweep, sustained soak, 1080p, 8-hour marathons, warming/dust, and fault stress.`,
    stages: FULL_BENCHMARK_STAGES,
  },
  standard: {
    label: 'Clean thermal workloads',
    description: '9-stage thermal, acoustic, and cooldown sweep under current room/filter settings.',
    stages: STANDARD_BENCHMARK_STAGES,
  },
  sustained: {
    label: 'Sustained thermal loads',
    description: 'Simulate 5 minutes each at idle, under CPU-only load, under combined CPU and GPU load, and back at idle to measure cooldown.',
    stages: SUSTAINED_BENCHMARK_STAGES,
  },
  gamingMarathon: {
    label: '8-hour 1440p gaming estimate',
    description: 'Estimate 15 minutes at idle, 8 hours of 1440p gaming, and 30 minutes of cooldown.',
    stages: GAMING_MARATHON_STAGES,
  },
  gamingMarathon1080p: {
    label: '8-hour 1080p gaming estimate',
    description: 'Estimate 15 minutes at idle, 8 hours across Valorant, Dota 2, and Escape from Tarkov, and 30 minutes of cooldown.',
    stages: GAMING_MARATHON_1080P_STAGES,
  },
  gaming1080p: {
    label: '1080p games',
    description: 'Compare fan profiles across Dota 2, Valorant, and Escape from Tarkov using estimated CPU and GPU loads.',
    stages: GAMING_1080P_STAGES,
  },
  environment: {
    label: 'Room warming and dust',
    description: 'Run the same 4K load at the starting conditions, then at +5 °C, then with at least 20% dust. Finish with a combined load.',
    stages: ENVIRONMENT_BENCHMARK_STAGES,
  },
  stress: {
    label: 'Fail sensors, dust & fault stress',
    description: `${STRESS_BENCHMARK_STAGES.length}-stage torture test covering micro-bursts, sensor failures, fan/pump stalls, 20% dust buildup, and post-stress cooldown.`,
    stages: STRESS_BENCHMARK_STAGES,
  },
};

export function benchmarkStageEnvironment(
  inputs: Pick<SimulationInputs, 'ambientC' | 'uncertainties'>,
  stage: BenchmarkStage,
) {
  return {
    ambientC: inputs.ambientC + (stage.ambientDeltaC ?? 0),
    dustBuildup: Math.max(inputs.uncertainties.dustBuildup ?? 0, stage.dustBuildup ?? 0),
  };
}

export function totalBenchmarkSeconds(stages: readonly BenchmarkStage[]): number {
  return stages.reduce((sum, stage) => sum + stage.seconds, 0);
}

export function simulatedStageSeconds(stage: BenchmarkStage): number {
  return Math.min(stage.seconds, stage.simulatedSampleSeconds ?? stage.seconds);
}

export const BENCHMARK_SECONDS = totalBenchmarkSeconds(BENCHMARK_SUITES.full.stages);
export const TRANSITION_SECONDS = 15;
export const BENCHMARK_PROGRESS_MS = 250;

export interface BenchmarkReading {
  coolantStartC: number;
  caseAirStartC?: number;
  caseShellStartC: number;
  caseShellPeakC?: number;
  caseAirPeakC?: number;
  psuPeakC?: number;
  caseAirTailC?: number;
  caseShellTailC?: number;
  psuTailC?: number;
  caseAirRiseMeanC?: number;
  heatSoakClimbC?: number;
  score: number;
  subScores: ScoreSubScores;
  overTargetSec: number;
  thermalViolationDegSec: number;
  lowMarginSec: number;
  heatJ: number;
  coolingJ: number;
  noiseMeanDba: number;
  noisePeakDba: number;
  dustIngressMg: number;
  unfilteredIntakeCfmMean: number;
  maxNegativePressurePa: number;
  stagnantHotPctMean: number;
  recirculationMeanC: number;
  backflowCfmMean: number;
  bypassPctMean: number;
  rpmReversals: number;
  rpmJitterPerMin: number;
  fanStallSec: number;
  fanZeroCycles: number;
  unsafeFallbackSec: number;
  seriesInterferenceSec?: number;
  burstWasteRpm: number;
  cpuStartC: number;
  hotspotStartC: number;
  cpuSwitchPeakC: number;
  hotspotSwitchPeakC: number;
  cpuSwitchEndC: number;
  hotspotSwitchEndC: number;
  cpuPeakC: number;
  hotspotPeakC: number;
  edgePeakC: number;
  vramPeakC: number;
  ssdPeakC: number;
  dimmPeakC: number;
  coolantPeakC: number;
  cpuTailC: number;
  hotspotTailC: number;
  coolantTailC: number;
  bankDutyMean?: Partial<Record<ControlKey, number>>;
  /** Downsampled stage telemetry time series; absent in reports saved before this field existed. */
  series?: BenchmarkStageSeries;
  issues: CoolingIssue[];
}

export interface BenchmarkSubScores extends ScoreSubScores {
  faultResilience: number | null;
  dustResilience: number | null;
}

export interface BenchmarkResult {
  overTargetFrac?: number;
  meanExcessC?: number;
  profileId: ProfileId;
  readings: BenchmarkReading[];
  averageScore: number;
  grade: ScoreGrade;
  subScores: BenchmarkSubScores;
  overTargetSec: number;
  thermalViolationDegSec: number;
  lowMarginSec: number;
  efficiency: number | null;
  noiseMeanDba: number;
  noisePeakDba: number;
  dustIngressMg: number;
  unfilteredIntakeCfmMean: number;
  stagnantHotPctMean: number;
  recirculationMeanC: number;
  backflowCfmMean: number;
  rpmReversals: number;
  rpmJitterPerMin: number;
  fanStallCycles: number;
  fanStallSec: number;
  unsafeFallbackSec: number;
  maxNegativePressurePa?: number;
  bypassPctMean?: number;
  maxBurstWasteRpm?: number;
  seriesInterferenceSec?: number;
  minHeadroomC?: number;
  mostLimitedSensor?: string;
  overTargetSensors?: string[];
  peakTemps: {
    cpu: number;
    hotspot: number;
    edge: number;
    vram: number;
    ssd: number;
    dimm: number;
    coolant: number;
    caseAir?: number;
    caseShell?: number;
    psu?: number;
  };
  caseAirRiseMeanC?: number;
  heatSoakClimbC?: number;
  badFindings: CoolingIssue[];
}

export type BenchmarkSpeed = '1x' | '2x' | '4x' | '8x' | 'instant';

export const BENCHMARK_SPEEDS: Record<
  BenchmarkSpeed,
  { label: string; shortLabel: string; note: string; workerDuty: number }
> = {
  '1x': {
    label: '1× · Lowest CPU use',
    shortLabel: '1×',
    note: 'Longest pauses between compute slices.',
    workerDuty: 0.30,
  },
  '2x': {
    label: '2× · Low CPU use',
    shortLabel: '2×',
    note: 'Long pauses between compute slices.',
    workerDuty: 0.42,
  },
  '4x': {
    label: '4× · Balanced',
    shortLabel: '4×',
    note: 'Moderate pauses between compute slices.',
    workerDuty: 0.55,
  },
  '8x': {
    label: '8× · Fast',
    shortLabel: '8×',
    note: 'Short pauses between compute slices.',
    workerDuty: 0.67,
  },
  instant: {
    label: 'Instant · Fastest pace',
    shortLabel: 'Instant',
    note: 'Reuses the last matching report. Fresh runs use the shortest pauses.',
    workerDuty: 0.78,
  },
};

export interface BenchmarkRequest {
  inputs: SimulationInputs;
  profiles: ProfileId[];
  customProfiles?: ProfileDefinition[];
  suiteId?: BenchmarkSuiteId;
  speed?: BenchmarkSpeed;
  useGpu?: boolean;
  gpuPort?: MessagePort;
  stageRange?: readonly [start: number, end: number];
  stagesOverride?: readonly BenchmarkStage[];
  ignoreEfficiency?: boolean;
  thermalLimits?: ThermalLimitsInput;
  workerDuty?: number;
  workerCount?: number;
}

export interface BenchmarkSolverState {
  solver?: B4CFDSolver;
  gpu?: GpuThermalBackend;
}

export interface BenchmarkLiveSample { profileId: ProfileId; metrics: CFDMetrics }

export interface BenchmarkProgress {
  elapsedSec: number;
  totalSec: number;
  profileId: ProfileId;
  profileIndex: number;
  profileCount: number;
  stage: number;
  stageCount: number;
  stageElapsedSec: number;
  samples: BenchmarkLiveSample[];
}

export type BenchmarkMessage =
  | ({ kind: 'progress' } & BenchmarkProgress)
  | { kind: 'backend'; backend: 'gpu' | 'cpu' }
  | { kind: 'complete'; results: BenchmarkResult[] }
  | { kind: 'error'; message: string };

export function stageLabel(stage: BenchmarkStage) {
  return stage.label ?? WORKLOAD_PRESETS[stage.workload].label;
}

function hasCriticalFault(result: Pick<BenchmarkResult, 'unsafeFallbackSec' | 'fanStallSec'>) {
  return result.unsafeFallbackSec > 0 || result.fanStallSec > 5;
}

export function hasSevereThermalOverrun(
  result: Pick<BenchmarkResult, 'overTargetSec' | 'thermalViolationDegSec' | 'overTargetFrac' | 'meanExcessC'>,
): boolean {
  if (result.overTargetSec <= 0 && result.thermalViolationDegSec <= 0) return false;
  if (result.meanExcessC !== undefined || result.overTargetFrac !== undefined) {
    return (
      (result.meanExcessC ?? 0) >= 0.5 ||
      (result.overTargetFrac ?? 0) >= 0.30 ||
      ((result.meanExcessC === undefined || result.overTargetFrac === undefined) && result.thermalViolationDegSec >= 15)
    );
  }
  return result.thermalViolationDegSec >= 15;
}

export function rankBenchmark(results: readonly BenchmarkResult[]) {
  const sorted = [...results].sort((a, b) => {
    const faultDiff = Number(hasCriticalFault(a)) - Number(hasCriticalFault(b));
    if (faultDiff !== 0) return faultDiff;
    const severeDiff = Number(hasSevereThermalOverrun(a)) - Number(hasSevereThermalOverrun(b));
    if (severeDiff !== 0) return severeDiff;
    const scoreDiff = b.averageScore - a.averageScore;
    if (Math.abs(scoreDiff) >= SCORE_TIE_POINTS) return scoreDiff;
    return (
      a.thermalViolationDegSec - b.thermalViolationDegSec ||
      a.overTargetSec - b.overTargetSec ||
      scoreDiff
    );
  });
  let leader = sorted[0];
  let rank = 1;
  return sorted.map((result, index) => {
    if (
      hasCriticalFault(result) !== hasCriticalFault(leader) ||
      hasSevereThermalOverrun(result) !== hasSevereThermalOverrun(leader) ||
      leader.averageScore - result.averageScore >= SCORE_TIE_POINTS ||
      (Math.abs(leader.averageScore - result.averageScore) < SCORE_TIE_POINTS &&
        (result.thermalViolationDegSec !== leader.thermalViolationDegSec ||
          result.overTargetSec !== leader.overTargetSec))
    ) {
      leader = result;
      rank = index + 1;
    }
    return { ...result, rank };
  });
}

const TRACKED_CHASSIS_BANKS = ['radiator', 'top', 'bottom', 'aerodeck'] as const;
const TRACKED_JITTER_BANKS = ['radiator', 'top', 'bottom', 'aerodeck', 'gpu'] as const;
const BANK_REF_RPM: Record<(typeof TRACKED_JITTER_BANKS)[number], number> = {
  radiator: COOLING_BANKS[0][2],
  top: COOLING_BANKS[1][2],
  bottom: COOLING_BANKS[2][2],
  aerodeck: 3000,
  gpu: COOLING_BANKS[3][2],
};

function isBurstPulseActive(stage: BenchmarkStage, stageTimeSec: number): boolean {
  return Boolean(stage.burstPattern) &&
    ((stageTimeSec >= 3 && stageTimeSec < 6) || (stageTimeSec >= 12 && stageTimeSec < 15));
}

function measureThermalExposure(
  reading: BenchmarkReading,
  before: CFDMetrics['physicalTemps'],
  after: CFDMetrics['physicalTemps'],
  dt: number,
  beforeCoolantC?: number,
  afterCoolantC?: number,
  thermalLimits?: ThermalLimitsInput,
) {
  const limits = resolveThermalLimits(thermalLimits);
  let unsafeFromStart = 0;
  let unsafeFromEnd = 0;
  for (const [key] of COOLING_TARGETS) {
    const target = limits[key];
    const start = before[key] - target;
    const end = after[key] - target;
    if (Math.max(start, end) <= 0) continue;

    // Temperatures are linear between samples. Each sensor can be above target at either
    // end of the interval, so taking the union avoids counting simultaneous events twice.
    const fraction = Math.min(start, end) >= 0 ? 1 : Math.max(start, end) / Math.abs(end - start);
    if (start > 0) unsafeFromStart = Math.max(unsafeFromStart, fraction);
    else unsafeFromEnd = Math.max(unsafeFromEnd, fraction);
    reading.thermalViolationDegSec += (Math.max(0, start) + Math.max(0, end)) * 0.5 * (fraction * dt);
  }
  if (thermalLimits?.coolant !== undefined && beforeCoolantC !== undefined && afterCoolantC !== undefined) {
    const start = beforeCoolantC - limits.coolant;
    const end = afterCoolantC - limits.coolant;
    if (Math.max(start, end) > 0) {
      const fraction = Math.min(start, end) >= 0 ? 1 : Math.max(start, end) / Math.abs(end - start);
      if (start > 0) unsafeFromStart = Math.max(unsafeFromStart, fraction);
      else unsafeFromEnd = Math.max(unsafeFromEnd, fraction);
      reading.thermalViolationDegSec += (Math.max(0, start) + Math.max(0, end)) * 0.5 * (fraction * dt);
    }
  }
  reading.overTargetSec += Math.min(1, unsafeFromStart + unsafeFromEnd) * dt;
}

const SEVERITY_ORDER = { info: 0, warn: 1, critical: 2 } as const;

function recordFinding(findings: Map<string, CoolingIssue>, issue: CoolingIssue) {
  const existing = findings.get(issue.id);
  if (!existing || SEVERITY_ORDER[issue.severity] > SEVERITY_ORDER[existing.severity]) {
    findings.set(issue.id, issue);
  }
}

/** Summarizes a profile's per-stage readings across the provided stage list. */
export function summarizeBenchmarkProfile(
  profileId: ProfileId,
  readings: BenchmarkReading[],
  stages: readonly BenchmarkStage[],
  thermalLimits?: ThermalLimitsInput,
): BenchmarkResult {
  const scoreWeights = computeBenchmarkScoreWeights(stages);
  const sum = (metric: (r: BenchmarkReading) => number) => readings.reduce((value, r) => value + metric(r), 0);
  const peak = (metric: (r: BenchmarkReading) => number) => Math.max(...readings.map(metric));
  const scoreAverage = (metric: (r: BenchmarkReading, index: number) => number) =>
    readings.reduce((value, r, i) => value + metric(r, i) * scoreWeights[i], 0);
  const resilienceScore = (categories: readonly BenchmarkStageCategory[]) => {
    let weightedScore = 0;
    let totalWeight = 0;
    stages.forEach(({ category }, index) => {
      if (!category || !categories.includes(category)) return;
      weightedScore += readings[index].score * scoreWeights[index];
      totalWeight += scoreWeights[index];
    });
    return totalWeight > 0 ? weightedScore / totalWeight : null;
  };

  const averageScore = scoreAverage((r) => r.score);
  const overTargetSec = sum((r) => r.overTargetSec);
  const thermalViolationDegSec = sum((r) => r.thermalViolationDegSec);
  const overTargetFrac = scoreAverage((r, i) => r.overTargetSec / Math.max(1e-6, stages[i].seconds));
  const meanExcessC = scoreAverage((r, i) => r.thermalViolationDegSec / Math.max(1e-6, stages[i].seconds));
  const unsafeFallbackSec = sum((r) => r.unsafeFallbackSec);
  const fanStallSec = sum((r) => r.fanStallSec);
  const coolingJ = sum((r) => r.coolingJ);
  const heatJ = sum((r) => r.heatJ);
  const findingMap = new Map<string, CoolingIssue>();
  for (const reading of readings) {
    for (const issue of reading.issues) recordFinding(findingMap, issue);
  }

  const severeOverrun = hasSevereThermalOverrun({ overTargetSec, thermalViolationDegSec, overTargetFrac, meanExcessC });
  const overTargetPenalty = severeOverrun
    ? 2
    : overTargetSec > 0 && (meanExcessC >= 0.08 || overTargetFrac >= 0.05)
      ? 1
      : 0;
  const peakTemps = {
    cpu: peak((r) => r.cpuPeakC),
    hotspot: peak((r) => r.hotspotPeakC),
    edge: peak((r) => r.edgePeakC),
    vram: peak((r) => r.vramPeakC),
    ssd: peak((r) => r.ssdPeakC),
    dimm: peak((r) => r.dimmPeakC),
    coolant: peak((r) => r.coolantPeakC),
    caseAir: peak((r) => r.caseAirPeakC ?? 0),
    caseShell: peak((r) => r.caseShellPeakC ?? 0),
    psu: peak((r) => r.psuPeakC ?? 0),
  };
  const limits = resolveThermalLimits(thermalLimits);
  let minHeadroomC = Infinity;
  let mostLimitedSensor: string = COOLING_TARGETS[0][1];
  const overTargetSensors: string[] = [];
  for (const [key, label] of COOLING_TARGETS) {
    const target = limits[key];
    const peakTemp = peakTemps[key === 'dimm1' || key === 'dimm3' ? 'dimm' : key];
    const margin = target - peakTemp;
    if (margin < minHeadroomC) {
      minHeadroomC = margin;
      mostLimitedSensor = label;
    }
    if (peakTemp >= target) overTargetSensors.push(label);
  }
  if (thermalLimits?.coolant !== undefined || peakTemps.coolant >= limits.coolant) {
    const coolantMargin = limits.coolant - peakTemps.coolant;
    if (coolantMargin < minHeadroomC) {
      minHeadroomC = coolantMargin;
      mostLimitedSensor = 'AIO coolant';
    }
    if (peakTemps.coolant >= limits.coolant) overTargetSensors.push('AIO coolant');
  }
  return {
    profileId,
    readings,
    averageScore,
    grade: scoreToGrade(averageScore, overTargetPenalty, hasCriticalFault({ unsafeFallbackSec, fanStallSec }) ? 1 : 0),
    subScores: {
      thermal: scoreAverage((r) => r.subScores.thermal),
      acousticPower: scoreAverage((r) => r.subScores.acousticPower),
      airflowDust: scoreAverage((r) => r.subScores.airflowDust),
      stability: scoreAverage((r) => r.subScores.stability),
      heatSoak: scoreAverage((r) => r.subScores.heatSoak),
      faultResilience: resilienceScore(['sensorFault', 'hardwareFault']),
      dustResilience: resilienceScore(['dustStress']),
    },
    overTargetSec,
    thermalViolationDegSec,
    overTargetFrac,
    meanExcessC,
    lowMarginSec: sum((r) => r.lowMarginSec),
    efficiency: coolingJ > 0 && heatJ >= 0 ? heatJ / coolingJ : null,
    noiseMeanDba: 10 * Math.log10(Math.max(1e-12, scoreAverage((r) => 10 ** (r.noiseMeanDba / 10)))),
    noisePeakDba: peak((r) => r.noisePeakDba),
    dustIngressMg: sum((r) => r.dustIngressMg),
    unfilteredIntakeCfmMean: scoreAverage((r) => r.unfilteredIntakeCfmMean),
    stagnantHotPctMean: scoreAverage((r) => r.stagnantHotPctMean),
    recirculationMeanC: scoreAverage((r) => r.recirculationMeanC),
    caseAirRiseMeanC: scoreAverage((r) => r.caseAirRiseMeanC ?? 0),
    heatSoakClimbC: scoreAverage((r) => r.heatSoakClimbC ?? 0),
    backflowCfmMean: scoreAverage((r) => r.backflowCfmMean),
    maxNegativePressurePa: peak((r) => r.maxNegativePressurePa),
    bypassPctMean: scoreAverage((r) => r.bypassPctMean),
    maxBurstWasteRpm: peak((r) => r.burstWasteRpm),
    rpmReversals: sum((r) => r.rpmReversals),
    rpmJitterPerMin: scoreAverage((r) => r.rpmJitterPerMin),
    fanStallCycles: sum((r) => r.fanZeroCycles),
    fanStallSec,
    unsafeFallbackSec,
    seriesInterferenceSec: sum((r) => r.seriesInterferenceSec ?? 0),
    minHeadroomC,
    mostLimitedSensor,
    overTargetSensors,
    peakTemps,
    badFindings: [...findingMap.values()]
      .filter((issue) => issue.id !== 'sensor-lost-safe' && issue.id !== 'dust-buildup')
      .sort((a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity]),
  };
}

function newReading(metrics: CFDMetrics): BenchmarkReading {
  const { cpu, hotspot, edge, vram, ssd, dimm1, dimm3 } = metrics.physicalTemps;
  return {
    score: 0,
    subScores: { thermal: 0, acousticPower: 0, airflowDust: 0, stability: 0, heatSoak: 0 },
    coolantStartC: metrics.coolantC,
    caseAirStartC: metrics.diagnostics.meanAirTempC,
    caseShellStartC: metrics.diagnostics.caseShellTempC,
    caseShellPeakC: metrics.diagnostics.caseShellTempC,
    caseAirPeakC: metrics.diagnostics.meanAirTempC,
    psuPeakC: metrics.diagnostics.psuC,
    caseAirTailC: 0,
    caseShellTailC: 0,
    psuTailC: 0,
    caseAirRiseMeanC: 0,
    heatSoakClimbC: 0,
    overTargetSec: 0,
    thermalViolationDegSec: 0,
    lowMarginSec: 0,
    heatJ: 0,
    coolingJ: 0,
    noiseMeanDba: 0,
    noisePeakDba: 0,
    dustIngressMg: 0,
    unfilteredIntakeCfmMean: 0,
    maxNegativePressurePa: 0,
    stagnantHotPctMean: 0,
    recirculationMeanC: 0,
    backflowCfmMean: 0,
    bypassPctMean: 0,
    rpmReversals: 0,
    rpmJitterPerMin: 0,
    fanStallSec: 0,
    fanZeroCycles: 0,
    unsafeFallbackSec: 0,
    seriesInterferenceSec: 0,
    burstWasteRpm: 0,
    cpuStartC: cpu,
    hotspotStartC: hotspot,
    cpuSwitchPeakC: cpu,
    hotspotSwitchPeakC: hotspot,
    cpuSwitchEndC: cpu,
    hotspotSwitchEndC: hotspot,
    cpuPeakC: cpu,
    hotspotPeakC: hotspot,
    edgePeakC: edge,
    vramPeakC: vram,
    ssdPeakC: ssd,
    dimmPeakC: Math.max(dimm1, dimm3),
    coolantPeakC: metrics.coolantC,
    cpuTailC: 0,
    hotspotTailC: 0,
    coolantTailC: 0,
    bankDutyMean: {},
    issues: [],
  };
}

// Yield between ticks so the worker can pace CPU usage independently of the physics.
export function* benchmarkSteps(
  request: BenchmarkRequest,
  stages: readonly BenchmarkStage[] = request.stagesOverride ?? (request.suiteId ? BENCHMARK_SUITES[request.suiteId].stages : BENCHMARK_SUITES.full.stages),
  workerState?: BenchmarkSolverState,
): Generator<BenchmarkProgress | undefined, BenchmarkResult[]> {
  return yield* runBenchmarkGenerator(request, stages, workerState, false) as Generator<
    BenchmarkProgress | undefined,
    BenchmarkResult[]
  >;
}

function* runBenchmarkGenerator(
  { inputs, profiles, customProfiles, suiteId, stageRange, stagesOverride, ignoreEfficiency = false, thermalLimits }: BenchmarkRequest,
  stages: readonly BenchmarkStage[] = stagesOverride ?? (suiteId ? BENCHMARK_SUITES[suiteId].stages : BENCHMARK_SUITES.full.stages),
  workerState?: BenchmarkSolverState,
  yieldTicks = false,
): Generator<BenchmarkProgress | BenchmarkTickWork | undefined, BenchmarkResult[], CFDMetrics | CFDMetrics[] | undefined> {
  const scoringOptions: CoolingScoringOptions | undefined =
    ignoreEfficiency || thermalLimits ? { ignoreEfficiency, thermalLimits } : undefined;
  if (customProfiles?.length) registerProfiles(customProfiles);
  if (!profiles.length || !stages.length) return [];
  if (stages.some(({ seconds }) => !Number.isFinite(seconds) || seconds <= 0)) {
    throw new Error('Each benchmark stage must have a positive, finite duration.');
  }
  const startStage = stageRange ? stageRange[0] : 0;
  const endStage = stageRange ? stageRange[1] : stages.length;
  if (
    !Number.isInteger(startStage) ||
    !Number.isInteger(endStage) ||
    startStage < 0 ||
    endStage > stages.length ||
    startStage >= endStage
  ) {
    throw new Error('Benchmark stageRange must be a valid non-empty stage slice.');
  }
  const activeStages = stageRange ? stages.slice(startStage, endStage) : stages;

  const stageResetSettings = (profileId: ProfileId, stage: BenchmarkStage): SimulationInputs => {
    const env = benchmarkStageEnvironment(inputs, stage);
    return {
      ...inputs,
      ...WORKLOAD_PRESETS[stage.workload],
      profileId,
      ambientC: env.ambientC,
      uncertainties: { ...inputs.uncertainties, dustBuildup: env.dustBuildup },
    };
  };
  const initialSettings = stageResetSettings(profiles[0], activeStages[0]);
  const previousSolver = workerState?.solver;
  const solver = previousSolver ?? new B4CFDSolver(initialSettings, workerState?.gpu);
  if (previousSolver) {
    solver.setGpuThermal(workerState?.gpu);
    solver.reset(initialSettings.ambientC, initialSettings);
  }
  if (workerState) workerState.solver = solver;
  const totalSec = totalBenchmarkSeconds(activeStages) * profiles.length;
  const results: BenchmarkResult[] = [];
  let elapsedBeforeStage = 0;

  for (const [profileIndex, profileId] of profiles.entries()) {
    if (profileIndex > 0) {
      const startSettings = stageResetSettings(profileId, activeStages[0]);
      solver.reset(startSettings.ambientC, startSettings);
    }
    const fanHw = getProfile(profileId).fanHardware;
    const bankRefRpm: Record<(typeof TRACKED_JITTER_BANKS)[number], number> = {
      radiator: fanHw?.radiator ? ratedFanRpm(fanHw.radiator) : BANK_REF_RPM.radiator,
      top: fanHw?.top ? ratedFanRpm(fanHw.top) : BANK_REF_RPM.top,
      bottom: fanHw?.bottom ? ratedFanRpm(fanHw.bottom) : BANK_REF_RPM.bottom,
      aerodeck: fanHw?.aerodeck ? ratedFanRpm(fanHw.aerodeck) : BANK_REF_RPM.aerodeck,
      gpu: BANK_REF_RPM.gpu,
    };
    const readings: BenchmarkReading[] = [];
    let previousStall = false;
    let previousFaults = inputs.faults;

    for (let offset = 0; offset < activeStages.length; offset++) {
      const stageIndex = startStage + offset;
      const stage = activeStages[offset];
      if (stage.startsScenario && offset > 0) {
        const scenarioStart = stageResetSettings(profileId, stage);
        solver.reset(scenarioStart.ambientC, scenarioStart);
        previousStall = false;
        previousFaults = inputs.faults;
      }
      const { cpuWatts, gpuWatts } = WORKLOAD_PRESETS[stage.workload];
      const { ambientC: stageAmbientC, dustBuildup: stageDust } = benchmarkStageEnvironment(inputs, stage);
      const baseSettings: SimulationInputs = {
        ...inputs,
        profileId,
        ambientC: stageAmbientC,
        cpuWatts,
        gpuWatts,
        uncertainties: { ...inputs.uncertainties, dustBuildup: stageDust },
        faults: { ...inputs.faults, ...stage.faults },
      };
      const hasPulses = stage.burstPattern && !baseSettings.faults.burstActive;
      const pulseSettings = hasPulses
        ? { ...baseSettings, faults: { ...baseSettings.faults, burstActive: true } }
        : baseSettings;
      const injectedStalls = {
        radiator: baseSettings.faults.stallRadiatorFans,
        top: baseSettings.faults.stallTopFans,
        bottom: baseSettings.faults.stallBottomFans,
        aerodeck: baseSettings.faults.stallAerodeckFans,
        gpu: false,
      };
      const lastStageStalls = {
        radiator: previousFaults.stallRadiatorFans,
        top: previousFaults.stallTopFans,
        bottom: previousFaults.stallBottomFans,
        aerodeck: previousFaults.stallAerodeckFans,
        gpu: false,
      };
      previousFaults = baseSettings.faults;

      let previous = solver.getMetrics();
      const reading = newReading(previous);
      const rawSeries = createSeriesCollector();
      const issueMap = new Map<string, CoolingIssue>();
      const previousDirection = { radiator: 0, top: 0, bottom: 0, aerodeck: 0, gpu: 0 };
      const rpmTravel = { ...previousDirection };
      const rpmNet = { ...previousDirection };
      let burstBaselineRpm = 0;
      let soundEnergy = 0;
      let directDeductions = 0;

      const sampleEnd = simulatedStageSeconds(stage);
      const macroRemaining = Math.max(0, stage.seconds - sampleEnd);
      const runMacro = sampleEnd >= 10 && macroRemaining >= 30;
      const effectiveDuration = runMacro ? stage.seconds : sampleEnd;

      const transitionEnd = Math.min(TRANSITION_SECONDS, sampleEnd);
      const tailStart = Math.max(0, sampleEnd - 10);
      const tickCount = Math.ceil(sampleEnd / TICK_SECONDS);

      const makeProgress = (stageElapsedSec: number, sample?: CFDMetrics): BenchmarkProgress => ({
        elapsedSec: elapsedBeforeStage + stageElapsedSec,
        totalSec,
        profileId,
        profileIndex,
        profileCount: profiles.length,
        stage: stageIndex,
        stageCount: stages.length,
        stageElapsedSec,
        samples: sample ? [{ profileId, metrics: sample }] : [],
      });
      yield makeProgress(0);

      const recordSampleMetrics = (sample: CFDMetrics, dt: number, weight: number, t: number) => {
        const performance = coolingPerformance(sample, stageAmbientC, baseSettings.faults, scoringOptions);
        const diag = sample.diagnostics;
        const { cpu, hotspot, edge, vram, ssd, dimm1, dimm3 } = sample.physicalTemps;

        appendSeriesSample(rawSeries, sample, performance, t);

        reading.subScores.thermal += performance.subScores.thermal * weight;
        reading.subScores.heatSoak += performance.subScores.heatSoak * weight;
        reading.subScores.acousticPower += performance.subScores.acousticPower * weight;
        reading.subScores.airflowDust += performance.subScores.airflowDust * weight;
        reading.subScores.stability += performance.subScores.stability * weight;
        directDeductions += performance.penalties.directDeductions * weight;

        measureThermalExposure(reading, previous.physicalTemps, sample.physicalTemps, dt, previous.coolantC, sample.coolantC, thermalLimits);
        if (performance.overTarget.length === 0 && performance.lowMarginSensors.length > 0) reading.lowMarginSec += dt;
        reading.heatJ += performance.rejectedW * dt;
        reading.coolingJ += performance.powerW * dt;

        soundEnergy += 10 ** (performance.noiseDba / 10) * weight;
        reading.noisePeakDba = Math.max(reading.noisePeakDba, performance.noiseDba);
        reading.dustIngressMg += diag.dustIngressMgHr * (dt / 3600);
        reading.unfilteredIntakeCfmMean += diag.unfilteredIntakeCfm * weight;
        reading.maxNegativePressurePa = Math.max(reading.maxNegativePressurePa, diag.negativePressurePa);
        reading.stagnantHotPctMean += diag.stagnantHotPct * weight;
        reading.recirculationMeanC += Math.max(0, diag.gpuIntakeTempC - stageAmbientC) * weight;
        reading.caseAirRiseMeanC = (reading.caseAirRiseMeanC ?? 0) + diag.caseAirRiseC * weight;
        reading.backflowCfmMean += diag.backflowCfm * weight;
        reading.bypassPctMean += diag.bypassPct * weight;
        if (performance.penalties.sensorFault > 0) reading.unsafeFallbackSec += dt;
        if (performance.issues.some((issue) => issue.id === 'series-fan-interference')) {
          reading.seriesInterferenceSec = (reading.seriesInterferenceSec ?? 0) + dt;
        }

        const stalled = performance.stalledBanks.length > 0;
        if (stalled) {
          reading.fanStallSec += dt;
          if (!previousStall) reading.fanZeroCycles++;
        }
        previousStall = stalled;

        for (const issue of performance.issues) recordFinding(issueMap, issue);
        reading.cpuPeakC = Math.max(reading.cpuPeakC, cpu);
        reading.hotspotPeakC = Math.max(reading.hotspotPeakC, hotspot);
        reading.edgePeakC = Math.max(reading.edgePeakC, edge);
        reading.vramPeakC = Math.max(reading.vramPeakC, vram);
        reading.ssdPeakC = Math.max(reading.ssdPeakC, ssd);
        reading.dimmPeakC = Math.max(reading.dimmPeakC, dimm1, dimm3);
        reading.coolantPeakC = Math.max(reading.coolantPeakC, sample.coolantC);
        reading.caseShellPeakC = Math.max(reading.caseShellPeakC ?? diag.caseShellTempC, diag.caseShellTempC);
        reading.caseAirPeakC = Math.max(reading.caseAirPeakC ?? diag.meanAirTempC, diag.meanAirTempC);
        reading.psuPeakC = Math.max(reading.psuPeakC ?? diag.psuC, diag.psuC);
        if (!reading.bankDutyMean) reading.bankDutyMean = {};
        for (const bank of CONTROL_KEYS) {
          const duty = sample.duties[bank];
          if (duty !== undefined) reading.bankDutyMean[bank] = (reading.bankDutyMean[bank] ?? 0) + duty * weight;
        }
      };

      for (let tick = 0; tick < tickCount; ) {
        const startSec = tick * TICK_SECONDS;
        const endSec = Math.min(sampleEnd, startSec + TICK_SECONDS);
        const dt = endSec - startSec;
        const stepInputs = isBurstPulseActive(stage, startSec) ? pulseSettings : baseSettings;

        let batchCount = 1;
        if (yieldTicks) {
          const batchDts: number[] = [dt];
          while (batchCount < MAX_MULTI_TICKS && tick + batchCount < tickCount) {
            const nextStart = (tick + batchCount) * TICK_SECONDS;
            const nextEnd = Math.min(sampleEnd, nextStart + TICK_SECONDS);
            const nextDt = nextEnd - nextStart;
            const nextInputs = isBurstPulseActive(stage, nextStart) ? pulseSettings : baseSettings;
            if (Math.abs(nextDt - dt) > 1e-9 || nextInputs !== stepInputs) break;
            // Keep integer-second progress boundaries intact.
            if (Number.isInteger(endSec) || Math.floor(nextEnd) > Math.floor(endSec)) break;
            batchDts.push(nextDt);
            batchCount++;
          }
          const yielded = yield {
            kind: 'tick',
            tickCount: batchCount,
            solve: () => solver.step(stepInputs, dt, { fluidSubsteps: 4 }),
            solveAsync: () => solver.stepAsync(stepInputs, dt, { fluidSubsteps: 4 }),
            solveBatchAsync: () => solver.stepBatchAsync(stepInputs, batchDts, { fluidSubsteps: 4 }),
          };
          const samples = Array.isArray(yielded) ? yielded : [yielded!];
          batchCount = samples.length;
          for (let b = 0; b < samples.length; b++) {
            const bStartSec = (tick + b) * TICK_SECONDS;
            const bEndSec = Math.min(sampleEnd, bStartSec + TICK_SECONDS);
            const bDt = bEndSec - bStartSec;
            const sample = samples[b];
            const weight = bDt / effectiveDuration;

            recordSampleMetrics(sample, bDt, weight, bEndSec);

            for (const bank of TRACKED_JITTER_BANKS) {
              if (injectedStalls[bank] || (tick + b === 0 && lastStageStalls[bank])) continue;
              const delta = (sample.rpms[bank] ?? 0) - (previous.rpms[bank] ?? 0);
              rpmTravel[bank] += Math.abs(delta);
              rpmNet[bank] += delta;
              if (Math.abs(delta) >= 25) {
                const direction = Math.sign(delta);
                if (previousDirection[bank] && direction !== previousDirection[bank]) reading.rpmReversals++;
                previousDirection[bank] = direction;
              }
            }

            if (hasPulses) {
              const pulseStart = bStartSec < 12 ? 3 : 12;
              if (bStartSec === pulseStart) {
                burstBaselineRpm = TRACKED_CHASSIS_BANKS.reduce((sum, bank) => sum + (previous.rpms[bank] ?? 0), 0);
              }
              if (bStartSec >= pulseStart && bStartSec < pulseStart + 5) {
                const chassisRpm = TRACKED_CHASSIS_BANKS.reduce((sum, bank) => sum + (sample.rpms[bank] ?? 0), 0);
                reading.burstWasteRpm = Math.max(reading.burstWasteRpm, chassisRpm - burstBaselineRpm);
              }
            }

            if (bEndSec <= transitionEnd) {
              reading.cpuSwitchPeakC = Math.max(reading.cpuSwitchPeakC, sample.physicalTemps.cpu);
              reading.hotspotSwitchPeakC = Math.max(reading.hotspotSwitchPeakC, sample.physicalTemps.hotspot);
              reading.cpuSwitchEndC = sample.physicalTemps.cpu;
              reading.hotspotSwitchEndC = sample.physicalTemps.hotspot;
            }
            if (!runMacro) {
              const tailWeight = Math.max(0, bEndSec - Math.max(bStartSec, tailStart)) / Math.max(1e-6, sampleEnd - tailStart);
              reading.cpuTailC += sample.physicalTemps.cpu * tailWeight;
              reading.hotspotTailC += sample.physicalTemps.hotspot * tailWeight;
              reading.coolantTailC += sample.coolantC * tailWeight;
              reading.caseAirTailC = (reading.caseAirTailC ?? 0) + sample.diagnostics.meanAirTempC * tailWeight;
              reading.caseShellTailC = (reading.caseShellTailC ?? 0) + sample.diagnostics.caseShellTempC * tailWeight;
              reading.psuTailC = (reading.psuTailC ?? 0) + sample.diagnostics.psuC * tailWeight;
            }
            previous = sample;

            if (bEndSec < sampleEnd && Number.isInteger(bEndSec)) {
              yield makeProgress(bEndSec, sample);
            } else if (bEndSec === sampleEnd && !runMacro) {
              yield makeProgress(stage.seconds, sample);
            }
          }
        } else {
          const sample = solver.step(stepInputs, dt, { fluidSubsteps: 4 });
          const weight = dt / effectiveDuration;

          recordSampleMetrics(sample, dt, weight, endSec);

          for (const bank of TRACKED_JITTER_BANKS) {
            if (injectedStalls[bank] || (tick === 0 && lastStageStalls[bank])) continue;
            const delta = (sample.rpms[bank] ?? 0) - (previous.rpms[bank] ?? 0);
            rpmTravel[bank] += Math.abs(delta);
            rpmNet[bank] += delta;
            if (Math.abs(delta) >= 25) {
              const direction = Math.sign(delta);
              if (previousDirection[bank] && direction !== previousDirection[bank]) reading.rpmReversals++;
              previousDirection[bank] = direction;
            }
          }

          if (hasPulses) {
            const pulseStart = startSec < 12 ? 3 : 12;
            if (startSec === pulseStart) {
              burstBaselineRpm = TRACKED_CHASSIS_BANKS.reduce((sum, bank) => sum + (previous.rpms[bank] ?? 0), 0);
            }
            if (startSec >= pulseStart && startSec < pulseStart + 5) {
              const chassisRpm = TRACKED_CHASSIS_BANKS.reduce((sum, bank) => sum + (sample.rpms[bank] ?? 0), 0);
              reading.burstWasteRpm = Math.max(reading.burstWasteRpm, chassisRpm - burstBaselineRpm);
            }
          }

          if (endSec <= transitionEnd) {
            reading.cpuSwitchPeakC = Math.max(reading.cpuSwitchPeakC, sample.physicalTemps.cpu);
            reading.hotspotSwitchPeakC = Math.max(reading.hotspotSwitchPeakC, sample.physicalTemps.hotspot);
            reading.cpuSwitchEndC = sample.physicalTemps.cpu;
            reading.hotspotSwitchEndC = sample.physicalTemps.hotspot;
          }
          if (!runMacro) {
            const tailWeight = Math.max(0, endSec - Math.max(startSec, tailStart)) / Math.max(1e-6, sampleEnd - tailStart);
            reading.cpuTailC += sample.physicalTemps.cpu * tailWeight;
            reading.hotspotTailC += sample.physicalTemps.hotspot * tailWeight;
            reading.coolantTailC += sample.coolantC * tailWeight;
            reading.caseAirTailC = (reading.caseAirTailC ?? 0) + sample.diagnostics.meanAirTempC * tailWeight;
            reading.caseShellTailC = (reading.caseShellTailC ?? 0) + sample.diagnostics.caseShellTempC * tailWeight;
            reading.psuTailC = (reading.psuTailC ?? 0) + sample.diagnostics.psuC * tailWeight;
          }
          previous = sample;

          if (endSec < sampleEnd && Number.isInteger(endSec)) {
            yield makeProgress(endSec, sample);
          } else if (endSec === sampleEnd && !runMacro) {
            yield makeProgress(stage.seconds, sample);
          }
        }
        tick += batchCount;
      }

      if (runMacro) {
        const chunkCount = Math.max(8, Math.min(48, Math.ceil(macroRemaining / 120)));
        const chunkDt = macroRemaining / chunkCount;
        for (let c = 0; c < chunkCount; c++) {
          const macroYielded = yieldTicks
            ? yield {
                kind: 'tick',
                solve: () => solver.stepThermalMacro(baseSettings, chunkDt, 2),
                solveAsync: () => solver.stepThermalMacroAsync(baseSettings, chunkDt, 2),
              }
            : solver.stepThermalMacro(baseSettings, chunkDt, 2);
          const sample = (Array.isArray(macroYielded) ? macroYielded[0] : macroYielded)!;
          recordSampleMetrics(sample, chunkDt, chunkDt / effectiveDuration, sampleEnd + (c + 1) * chunkDt);
          previous = sample;
        }
        reading.cpuTailC = previous.physicalTemps.cpu;
        reading.hotspotTailC = previous.physicalTemps.hotspot;
        reading.coolantTailC = previous.coolantC;
        reading.caseAirTailC = previous.diagnostics.meanAirTempC;
        reading.caseShellTailC = previous.diagnostics.caseShellTempC;
        reading.psuTailC = previous.diagnostics.psuC;
        yield makeProgress(stage.seconds, previous);
      } else if (macroRemaining > 0) {
        const scale = stage.seconds / Math.max(1e-6, sampleEnd);
        reading.overTargetSec *= scale;
        reading.thermalViolationDegSec *= scale;
        reading.lowMarginSec *= scale;
        reading.heatJ *= scale;
        reading.coolingJ *= scale;
        reading.dustIngressMg *= scale;
        reading.fanStallSec *= scale;
        reading.unsafeFallbackSec *= scale;
        if (reading.seriesInterferenceSec) reading.seriesInterferenceSec *= scale;
      }

      reading.heatSoakClimbC = Math.max(
        0,
        reading.coolantPeakC - reading.coolantStartC,
        (reading.caseShellPeakC ?? reading.caseShellStartC) - reading.caseShellStartC,
        (reading.caseAirPeakC ?? (reading.caseAirStartC ?? 0)) - (reading.caseAirStartC ?? 0),
      );
      reading.noiseMeanDba = 10 * Math.log10(Math.max(1e-12, soundEnergy));
      const jitter = TRACKED_JITTER_BANKS.reduce((sum, bank) => {
        // Net movement is a workload ramp. Only the additional travel measures oscillation.
        const oscillation = rpmTravel[bank] - Math.abs(rpmNet[bank]);
        return sum + Math.max(0, oscillation) / bankRefRpm[bank];
      }, 0);
      reading.rpmJitterPerMin = jitter * 60 / Math.max(1e-6, sampleEnd);

      const chatterPenalty = clamp(reading.rpmReversals * 2.2 + Math.max(0, reading.rpmJitterPerMin - 0.8) * 2.8, 0, 32);
      const burstPenalty = ignoreEfficiency ? 0 : clamp((reading.burstWasteRpm / 1600) * 30, 0, 30);
      const cooldownPenalty = stage.category === 'cooldown'
        ? clamp(
            Math.max(0, reading.cpuTailC - stageAmbientC - 31) * 1.1 +
            Math.max(0, reading.coolantTailC - stageAmbientC - 5.5) * 1.4 +
            Math.max(0, reading.hotspotTailC - stageAmbientC - 10) * 0.9,
            0,
            22,
          )
        : 0;
      reading.subScores.stability = clamp(reading.subScores.stability - chatterPenalty - burstPenalty - cooldownPenalty, 0, 100);

      const overFrac = reading.overTargetSec / Math.max(1e-6, stage.seconds);
      const meanExcessC = reading.thermalViolationDegSec / Math.max(1e-6, stage.seconds);
      const severityGate = clamp(meanExcessC / 0.35, 0, 1);
      const stageThermalDed = reading.overTargetSec > 0
        ? clamp(overFrac * 18 * severityGate + meanExcessC * 12, 0, 60)
        : 0;
      const faultCeiling = reading.unsafeFallbackSec > 0 || reading.fanStallSec > 5 ? 35 : 100;
      reading.score = Math.min(faultCeiling, scoreCooling(reading.subScores, directDeductions + stageThermalDed, ignoreEfficiency));

      if (reading.rpmReversals >= 4 || reading.rpmJitterPerMin >= 1.8) {
        issueMap.set('fan-hunting', {
          id: 'fan-hunting',
          severity: 'warn',
          category: 'stability',
          label: `Fan hunting / RPM chatter (${reading.rpmReversals} reversals)`,
          detail: `Fans accumulated ${reading.rpmJitterPerMin.toFixed(1)} normalized RPM/min of movement beyond the net speed change.`,
        });
      }
      if (!ignoreEfficiency && reading.burstWasteRpm >= 450) {
        issueMap.set('burst-overreaction', {
          id: 'burst-overreaction',
          severity: 'warn',
          category: 'stability',
          label: `Micro-burst fan ramp (+${Math.round(reading.burstWasteRpm)} RPM)`,
          detail: 'Chassis fans ramped during or shortly after a 3 s CPU burst.',
        });
      }
      const series = finalizeSeries(rawSeries);
      if (series) reading.series = series;
      reading.issues = [...issueMap.values()];
      readings.push(reading);
      elapsedBeforeStage += stage.seconds;
    }

    results.push(summarizeBenchmarkProfile(profileId, readings, activeStages, thermalLimits));
  }
  return results;
}

/** Estimates tick and macro work for a stage slice so heavy scenarios schedule first. */
export function estimateStageSliceWork(stages: readonly BenchmarkStage[]): number {
  return stages.reduce((sum, stage) => {
    const sampledSec = simulatedStageSeconds(stage);
    const macroRemaining = Math.max(0, stage.seconds - sampledSec);
    const hasMacro = sampledSec >= 10 && macroRemaining >= 30;
    const macroCalls = hasMacro ? Math.max(8, Math.min(48, Math.ceil(macroRemaining / 120))) : 0;
    return sum + sampledSec / TICK_SECONDS + macroCalls * 2;
  }, 0);
}

export function runBenchmark(
  request: BenchmarkRequest,
  onProgress: (progress: BenchmarkProgress) => void,
  stages?: readonly BenchmarkStage[],
): BenchmarkResult[] {
  const steps = benchmarkSteps(request, stages);
  let step = steps.next();
  while (!step.done) {
    if (step.value) onProgress(step.value);
    step = steps.next();
  }
  return step.value;
}

export interface BenchmarkTickWork {
  kind: 'tick';
  tickCount?: number;
  solve: () => CFDMetrics;
  solveAsync: () => Promise<CFDMetrics>;
  solveBatchAsync?: () => Promise<CFDMetrics[]>;
}

export function* benchmarkWork(
  request: BenchmarkRequest,
  stages: readonly BenchmarkStage[] = request.stagesOverride ?? (request.suiteId ? BENCHMARK_SUITES[request.suiteId].stages : BENCHMARK_SUITES.full.stages),
  workerState?: BenchmarkSolverState,
): Generator<BenchmarkProgress | BenchmarkTickWork | undefined, BenchmarkResult[], CFDMetrics | CFDMetrics[] | undefined> {
  return yield* runBenchmarkGenerator(request, stages, workerState, true);
}

export function computeBenchmarkScoreWeights(stages: readonly BenchmarkStage[]): number[] {
  if (!stages.length) return [];
  const rawWeights = stages.map((stage) => Math.max(1e-6, simulatedStageSeconds(stage)));
  const groups: number[][] = [];
  for (let i = 0; i < stages.length; i++) {
    if (i === 0 || stages[i].startsScenario) groups.push([]);
    groups[groups.length - 1].push(i);
  }
  const weights = new Array<number>(stages.length).fill(0);
  if (groups.length >= 2) {
    const scenarioShare = 1 / groups.length;
    for (const indices of groups) {
      const groupTotal = indices.reduce((sum, idx) => sum + rawWeights[idx], 0);
      for (const idx of indices) weights[idx] = (rawWeights[idx] / groupTotal) * scenarioShare;
    }
    return weights;
  }
  const total = rawWeights.reduce((sum, w) => sum + w, 0);
  return rawWeights.map((w) => w / total);
}

export interface BenchmarkScenarioGroup {
  id: string;
  label: string;
  indices: number[];
}

const SCENARIO_LABELS = [
  { id: 'standard', label: 'Clean Sweep' },
  { id: 'sustained', label: 'Sustained Soak' },
  { id: 'gaming1080p', label: '1080p Games' },
  { id: 'gamingMarathon', label: '8h 1440p Marathon' },
  { id: 'gamingMarathon1080p', label: '8h 1080p Marathon' },
  { id: 'environment', label: 'Room & Dust' },
  { id: 'stress', label: 'Fault Stress' },
] as const;

export function partitionBenchmarkScenarios(stages: readonly BenchmarkStage[]): BenchmarkScenarioGroup[] {
  const groups: number[][] = [];
  for (let i = 0; i < stages.length; i++) {
    if (i === 0 || stages[i].startsScenario) groups.push([]);
    groups[groups.length - 1].push(i);
  }
  return groups.map((indices, idx) => ({
    id: SCENARIO_LABELS[idx]?.id ?? `scenario-${idx + 1}`,
    label: groups.length === 7 ? SCENARIO_LABELS[idx].label : `Scenario ${idx + 1}`,
    indices,
  }));
}

export function summarizeScenarioScore(
  readings: readonly BenchmarkReading[],
  stages: readonly BenchmarkStage[],
  indices: readonly number[],
) {
  const subStages = indices.map((i) => stages[i]);
  const subWeights = computeBenchmarkScoreWeights(subStages);
  let score = 0;
  let overTargetSec = 0;
  let thermalViolationDegSec = 0;
  let unsafeFallbackSec = 0;
  let fanStallSec = 0;
  let totalSec = 0;
  for (let k = 0; k < indices.length; k++) {
    const r = readings[indices[k]];
    const s = stages[indices[k]];
    score += r.score * subWeights[k];
    overTargetSec += r.overTargetSec;
    thermalViolationDegSec += r.thermalViolationDegSec;
    unsafeFallbackSec += r.unsafeFallbackSec;
    fanStallSec += r.fanStallSec;
    totalSec += s.seconds;
  }
  const overTargetFrac = indices.reduce((sum, idx, k) => sum + (readings[idx].overTargetSec / Math.max(1e-6, stages[idx].seconds)) * subWeights[k], 0);
  const meanExcessC = indices.reduce((sum, idx, k) => sum + (readings[idx].thermalViolationDegSec / Math.max(1e-6, stages[idx].seconds)) * subWeights[k], 0);
  const severe = hasSevereThermalOverrun({ overTargetSec, thermalViolationDegSec, overTargetFrac, meanExcessC });
  const overPenalty = severe ? 2 : overTargetSec > 0 && (meanExcessC >= 0.08 || overTargetFrac >= 0.05) ? 1 : 0;
  const criticalFaults = unsafeFallbackSec > 0 || fanStallSec > 5 ? 1 : 0;
  return {
    score,
    grade: scoreToGrade(score, overPenalty, criticalFaults),
    overTargetSec,
    thermalViolationDegSec,
    totalSec,
    hasCriticalFault: criticalFaults > 0,
    isSevere: severe,
  };
}

export function solveBenchmarkTick(work: BenchmarkTickWork, useGpu: true): Promise<CFDMetrics | CFDMetrics[]>;
export function solveBenchmarkTick(work: BenchmarkTickWork, useGpu?: false): CFDMetrics;
export function solveBenchmarkTick(work: BenchmarkTickWork, useGpu?: boolean): CFDMetrics | Promise<CFDMetrics | CFDMetrics[]>;
export function solveBenchmarkTick(work: BenchmarkTickWork, useGpu?: boolean): CFDMetrics | Promise<CFDMetrics | CFDMetrics[]> {
  if (!useGpu) return work.solve();
  return work.solveBatchAsync ? work.solveBatchAsync() : work.solveAsync();
}
