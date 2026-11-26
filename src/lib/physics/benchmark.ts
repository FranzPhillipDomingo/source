import { clamp } from '@/lib/caseGeometry';
import type { ProfileDefinition, ProfileId } from '@/lib/fanProfiles';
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
  scoreCooling,
  SCORE_TIE_POINTS,
  scoreToGrade,
  type CoolingIssue,
  type ScoreGrade,
  type ScoreSubScores,
} from './coolingComparison';
import { TICK_SECONDS } from './simulationRun';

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

export type BenchmarkSuiteId = 'full' | 'standard' | 'gaming1080p' | 'stress' | 'environment';

export interface BenchmarkStage {
  workload: WorkloadPresetId;
  seconds: number;
  label?: string;
  category?: BenchmarkStageCategory;
  faults?: Partial<SimulationFaults>;
  dustBuildup?: number;
  ambientDeltaC?: number;
  burstPattern?: boolean;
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

export const STRESS_BENCHMARK_STAGES: readonly BenchmarkStage[] = [
  { workload: 'light', seconds: 20, category: 'burst', burstPattern: true, label: 'Light desktop + 3 s CPU bursts' },
  { workload: 'cpu', seconds: 25, category: 'sensorFault', faults: { loseCpuSensor: true }, label: 'Fail sensor · CPU lost (render)' },
  { workload: 'gaming', seconds: 25, category: 'sensorFault', faults: { loseGpuHotspotOnly: true }, label: 'Fail sensor · GPU hotspot lost' },
  { workload: 'gaming4k', seconds: 25, category: 'sensorFault', faults: { loseGpuSensor: true, loseSsdSensor: true }, label: 'Fail sensors · GPU + SSD lost' },
  { workload: 'gaming', seconds: 25, category: 'hardwareFault', faults: { stallTopFans: true }, label: 'Hardware fault · Top slim fans stalled' },
  { workload: 'combined', seconds: 30, category: 'dustStress', dustBuildup: 0.55, ambientDeltaC: 3, label: 'Dust buildup + warm room' },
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
  { workload: 'combined', seconds: 30, category: 'dustStress', dustBuildup: 0.55, ambientDeltaC: 3, label: 'Dust buildup + warm room' },
];

export const ENVIRONMENT_BENCHMARK_STAGES: readonly BenchmarkStage[] = [
  { workload: 'gaming4k', seconds: 35, category: 'gaming', label: '4K gaming at starting conditions' },
  { workload: 'gaming4k', seconds: 35, category: 'ambientStress', ambientDeltaC: 5, label: '4K gaming as room warms' },
  { workload: 'gaming4k', seconds: 35, category: 'dustStress', ambientDeltaC: 5, dustBuildup: 0.55, label: '4K gaming with warm room and fouling' },
  { workload: 'combined', seconds: 40, category: 'dustStress', ambientDeltaC: 5, dustBuildup: 0.55, label: 'Combined load with warm room and fouling' },
];

export const BENCHMARK_SUITES: Record<BenchmarkSuiteId, { label: string; description: string; stages: readonly BenchmarkStage[] }> = {
  full: {
    label: 'Full diagnostic suite',
    description: 'General thermal workloads, 3 s CPU micro-bursts, 3 fail-sensor tests, top fan stall, and 55% dust stress.',
    stages: BENCHMARK_STAGES,
  },
  standard: {
    label: 'Clean thermal workloads',
    description: '9-stage thermal, acoustic, and cooldown sweep under current room/filter settings.',
    stages: STANDARD_BENCHMARK_STAGES,
  },
  gaming1080p: {
    label: '1080p games',
    description: 'Compare fan profiles across Dota 2, Valorant, and Escape from Tarkov using estimated CPU and GPU loads.',
    stages: [
      { workload: 'idle', seconds: 20, category: 'baseline' },
      { workload: 'valorant', seconds: 35, category: 'gaming' },
      { workload: 'dota2', seconds: 35, category: 'gaming' },
      { workload: 'tarkov', seconds: 35, category: 'gaming' },
      { workload: 'idle', seconds: 30, category: 'cooldown', label: 'Cooldown after gaming' },
    ],
  },
  environment: {
    label: 'Room warming and dust',
    description: 'Run the same 4K load at the starting conditions, then at +5 °C, then with at least 55% dust. Finish with a combined load.',
    stages: ENVIRONMENT_BENCHMARK_STAGES,
  },
  stress: {
    label: 'Fail sensors, dust & fault stress',
    description: 'Fast 6-stage torture test covering micro-bursts, sensor failures, fan stall, and heavy dust clogging.',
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

export const BENCHMARK_SECONDS = totalBenchmarkSeconds(BENCHMARK_STAGES);
export const TRANSITION_SECONDS = 15;
export const BENCHMARK_PROGRESS_MS = 250;

export interface BenchmarkReading {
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
  issues: CoolingIssue[];
}

export interface BenchmarkSubScores extends ScoreSubScores {
  faultResilience: number | null;
  dustResilience: number | null;
}

export interface BenchmarkResult {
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
  peakTemps: {
    cpu: number;
    hotspot: number;
    edge: number;
    vram: number;
    ssd: number;
    dimm: number;
    coolant: number;
  };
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
}

export interface BenchmarkSolverState {
  solver?: B4CFDSolver;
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
  | { kind: 'complete'; results: BenchmarkResult[] }
  | { kind: 'error'; message: string };

export function stageLabel(stage: BenchmarkStage) {
  return stage.label ?? WORKLOAD_PRESETS[stage.workload].label;
}

function hasCriticalFault(result: Pick<BenchmarkResult, 'unsafeFallbackSec' | 'fanStallSec'>) {
  return result.unsafeFallbackSec > 0 || result.fanStallSec > 5;
}

export function rankBenchmark(results: readonly BenchmarkResult[]) {
  const sorted = [...results].sort(
    (a, b) =>
      Number(hasCriticalFault(a)) - Number(hasCriticalFault(b)) ||
      a.overTargetSec - b.overTargetSec ||
      a.thermalViolationDegSec - b.thermalViolationDegSec ||
      b.averageScore - a.averageScore,
  );
  let leader = sorted[0];
  let rank = 1;
  return sorted.map((result, index) => {
    if (
      hasCriticalFault(result) !== hasCriticalFault(leader) ||
      result.overTargetSec !== leader.overTargetSec ||
      result.thermalViolationDegSec !== leader.thermalViolationDegSec ||
      leader.averageScore - result.averageScore >= SCORE_TIE_POINTS
    ) {
      leader = result;
      rank = index + 1;
    }
    return { ...result, rank };
  });
}

const TRACKED_CHASSIS_BANKS = ['radiator', 'top', 'bottom'] as const;
const TRACKED_JITTER_BANKS = ['radiator', 'top', 'bottom', 'gpu'] as const;
const BANK_REF_RPM: Record<(typeof TRACKED_JITTER_BANKS)[number], number> = {
  radiator: COOLING_BANKS[0][2],
  top: COOLING_BANKS[1][2],
  bottom: COOLING_BANKS[2][2],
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
) {
  let unsafeFromStart = 0;
  let unsafeFromEnd = 0;
  for (const [key, , target] of COOLING_TARGETS) {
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
  reading.overTargetSec += Math.min(1, unsafeFromStart + unsafeFromEnd) * dt;
}

const SEVERITY_ORDER = { info: 0, warn: 1, critical: 2 } as const;

function recordFinding(findings: Map<string, CoolingIssue>, issue: CoolingIssue) {
  const existing = findings.get(issue.id);
  if (!existing || SEVERITY_ORDER[issue.severity] > SEVERITY_ORDER[existing.severity]) {
    findings.set(issue.id, issue);
  }
}

function summarizeProfile(profileId: ProfileId, readings: BenchmarkReading[], stages: readonly BenchmarkStage[]): BenchmarkResult {
  const totalSec = totalBenchmarkSeconds(stages);
  const sum = (metric: (r: BenchmarkReading) => number) => readings.reduce((value, r) => value + metric(r), 0);
  const peak = (metric: (r: BenchmarkReading) => number) => Math.max(...readings.map(metric));
  const timeAverage = (metric: (r: BenchmarkReading) => number) =>
    readings.reduce((value, r, i) => value + metric(r) * stages[i].seconds, 0) / totalSec;
  const resilienceScore = (categories: readonly BenchmarkStageCategory[]) => {
    let weightedScore = 0;
    let seconds = 0;
    stages.forEach(({ category, seconds: duration }, index) => {
      if (!category || !categories.includes(category)) return;
      weightedScore += readings[index].score * duration;
      seconds += duration;
    });
    return seconds > 0 ? weightedScore / seconds : null;
  };

  const averageScore = timeAverage((r) => r.score);
  const overTargetSec = sum((r) => r.overTargetSec);
  const thermalViolationDegSec = sum((r) => r.thermalViolationDegSec);
  const unsafeFallbackSec = sum((r) => r.unsafeFallbackSec);
  const fanStallSec = sum((r) => r.fanStallSec);
  const coolingJ = sum((r) => r.coolingJ);
  const heatJ = sum((r) => r.heatJ);
  const findingMap = new Map<string, CoolingIssue>();
  for (const reading of readings) {
    for (const issue of reading.issues) recordFinding(findingMap, issue);
  }

  const overTargetPenalty = overTargetSec > 0 ? (thermalViolationDegSec > 15 || overTargetSec > 10 ? 2 : 1) : 0;
  return {
    profileId,
    readings,
    averageScore,
    grade: scoreToGrade(averageScore, overTargetPenalty, hasCriticalFault({ unsafeFallbackSec, fanStallSec }) ? 1 : 0),
    subScores: {
      thermal: timeAverage((r) => r.subScores.thermal),
      acousticPower: timeAverage((r) => r.subScores.acousticPower),
      airflowDust: timeAverage((r) => r.subScores.airflowDust),
      stability: timeAverage((r) => r.subScores.stability),
      faultResilience: resilienceScore(['sensorFault', 'hardwareFault']),
      dustResilience: resilienceScore(['dustStress']),
    },
    overTargetSec,
    thermalViolationDegSec,
    lowMarginSec: sum((r) => r.lowMarginSec),
    efficiency: coolingJ > 0 && heatJ >= 0 ? heatJ / coolingJ : null,
    noiseMeanDba: 10 * Math.log10(timeAverage((r) => 10 ** (r.noiseMeanDba / 10))),
    noisePeakDba: peak((r) => r.noisePeakDba),
    dustIngressMg: sum((r) => r.dustIngressMg),
    unfilteredIntakeCfmMean: timeAverage((r) => r.unfilteredIntakeCfmMean),
    stagnantHotPctMean: timeAverage((r) => r.stagnantHotPctMean),
    recirculationMeanC: timeAverage((r) => r.recirculationMeanC),
    backflowCfmMean: timeAverage((r) => r.backflowCfmMean),
    rpmReversals: sum((r) => r.rpmReversals),
    rpmJitterPerMin: timeAverage((r) => r.rpmJitterPerMin),
    fanStallCycles: sum((r) => r.fanZeroCycles),
    fanStallSec,
    unsafeFallbackSec,
    peakTemps: {
      cpu: peak((r) => r.cpuPeakC),
      hotspot: peak((r) => r.hotspotPeakC),
      edge: peak((r) => r.edgePeakC),
      vram: peak((r) => r.vramPeakC),
      ssd: peak((r) => r.ssdPeakC),
      dimm: peak((r) => r.dimmPeakC),
      coolant: peak((r) => r.coolantPeakC),
    },
    badFindings: [...findingMap.values()]
      .filter((issue) => issue.id !== 'sensor-lost-safe' && issue.id !== 'dust-buildup')
      .sort((a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity]),
  };
}

function newReading(metrics: CFDMetrics): BenchmarkReading {
  const { cpu, hotspot, edge, vram, ssd, dimm1, dimm3 } = metrics.physicalTemps;
  return {
    score: 0,
    subScores: { thermal: 0, acousticPower: 0, airflowDust: 0, stability: 0 },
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
    issues: [],
  };
}

// Yield between ticks so the worker can pace CPU usage independently of the physics.
export function* benchmarkSteps(
  { inputs, profiles, suiteId }: BenchmarkRequest,
  stages: readonly BenchmarkStage[] = suiteId ? BENCHMARK_SUITES[suiteId].stages : BENCHMARK_STAGES,
  workerState?: BenchmarkSolverState,
): Generator<BenchmarkProgress | undefined, BenchmarkResult[]> {
  if (!profiles.length || !stages.length) return [];
  if (stages.some(({ seconds }) => !Number.isFinite(seconds) || seconds <= 0)) {
    throw new Error('Each benchmark stage must have a positive, finite duration.');
  }

  const initialSettings = { ...inputs, ...WORKLOAD_PRESETS[stages[0].workload], profileId: profiles[0] };
  const previousSolver = workerState?.solver;
  const solver = previousSolver ?? new B4CFDSolver(initialSettings);
  if (previousSolver) solver.reset(initialSettings.ambientC, initialSettings);
  if (workerState) workerState.solver = solver;
  const totalSec = totalBenchmarkSeconds(stages) * profiles.length;
  const results: BenchmarkResult[] = [];
  let elapsedBeforeStage = 0;

  for (const [profileIndex, profileId] of profiles.entries()) {
    if (profileIndex > 0) solver.reset(initialSettings.ambientC, { ...initialSettings, profileId });
    const readings: BenchmarkReading[] = [];
    let previousStall = false;
    let previousFaults = initialSettings.faults;

    for (const [stageIndex, stage] of stages.entries()) {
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
        gpu: false,
      };
      const lastStageStalls = {
        radiator: previousFaults.stallRadiatorFans,
        top: previousFaults.stallTopFans,
        bottom: previousFaults.stallBottomFans,
        gpu: false,
      };
      previousFaults = baseSettings.faults;

      let previous = solver.getMetrics();
      const reading = newReading(previous);
      const issueMap = new Map<string, CoolingIssue>();
      const previousDirection = { radiator: 0, top: 0, bottom: 0, gpu: 0 };
      const rpmTravel = { ...previousDirection };
      const rpmNet = { ...previousDirection };
      let burstBaselineRpm = 0;
      let soundEnergy = 0;
      let directDeductions = 0;
      const transitionEnd = Math.min(TRANSITION_SECONDS, stage.seconds);
      const tailStart = Math.max(0, stage.seconds - 10);
      const tickCount = Math.ceil(stage.seconds / TICK_SECONDS);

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

      for (let tick = 0; tick < tickCount; tick++) {
        const startSec = tick * TICK_SECONDS;
        const endSec = Math.min(stage.seconds, startSec + TICK_SECONDS);
        const dt = endSec - startSec;
        const stepInputs = isBurstPulseActive(stage, startSec) ? pulseSettings : baseSettings;
        const sample = solver.step(stepInputs, dt, { fluidSubsteps: 4 });
        const performance = coolingPerformance(sample, stageAmbientC, stepInputs.faults);
        const diag = sample.diagnostics;
        const { cpu, hotspot, edge, vram, ssd, dimm1, dimm3 } = sample.physicalTemps;
        const weight = dt / stage.seconds;

        reading.subScores.thermal += performance.subScores.thermal * weight;
        reading.subScores.acousticPower += performance.subScores.acousticPower * weight;
        reading.subScores.airflowDust += performance.subScores.airflowDust * weight;
        reading.subScores.stability += performance.subScores.stability * weight;
        directDeductions += performance.penalties.directDeductions * weight;

        measureThermalExposure(reading, previous.physicalTemps, sample.physicalTemps, dt);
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
        reading.backflowCfmMean += diag.backflowCfm * weight;
        reading.bypassPctMean += diag.bypassPct * weight;
        if (performance.penalties.sensorFault > 0) reading.unsafeFallbackSec += dt;

        for (const bank of TRACKED_JITTER_BANKS) {
          if (injectedStalls[bank] || (tick === 0 && lastStageStalls[bank])) continue;
          const delta = sample.rpms[bank] - previous.rpms[bank];
          rpmTravel[bank] += Math.abs(delta);
          rpmNet[bank] += delta;
          if (Math.abs(delta) >= 25) {
            const direction = Math.sign(delta);
            if (previousDirection[bank] && direction !== previousDirection[bank]) reading.rpmReversals++;
            previousDirection[bank] = direction;
          }
        }

        const stalled = performance.stalledBanks.length > 0;
        if (stalled) {
          reading.fanStallSec += dt;
          if (!previousStall) reading.fanZeroCycles++;
        }
        previousStall = stalled;

        if (hasPulses) {
          const pulseStart = startSec < 12 ? 3 : 12;
          if (startSec === pulseStart) {
            burstBaselineRpm = TRACKED_CHASSIS_BANKS.reduce((sum, bank) => sum + previous.rpms[bank], 0);
          }
          if (startSec >= pulseStart && startSec < pulseStart + 5) {
            const chassisRpm = TRACKED_CHASSIS_BANKS.reduce((sum, bank) => sum + sample.rpms[bank], 0);
            reading.burstWasteRpm = Math.max(reading.burstWasteRpm, chassisRpm - burstBaselineRpm);
          }
        }

        for (const issue of performance.issues) recordFinding(issueMap, issue);
        reading.cpuPeakC = Math.max(reading.cpuPeakC, cpu);
        reading.hotspotPeakC = Math.max(reading.hotspotPeakC, hotspot);
        reading.edgePeakC = Math.max(reading.edgePeakC, edge);
        reading.vramPeakC = Math.max(reading.vramPeakC, vram);
        reading.ssdPeakC = Math.max(reading.ssdPeakC, ssd);
        reading.dimmPeakC = Math.max(reading.dimmPeakC, dimm1, dimm3);
        reading.coolantPeakC = Math.max(reading.coolantPeakC, sample.coolantC);

        if (endSec <= transitionEnd) {
          reading.cpuSwitchPeakC = Math.max(reading.cpuSwitchPeakC, cpu);
          reading.hotspotSwitchPeakC = Math.max(reading.hotspotSwitchPeakC, hotspot);
          reading.cpuSwitchEndC = cpu;
          reading.hotspotSwitchEndC = hotspot;
        }
        const tailWeight = Math.max(0, endSec - Math.max(startSec, tailStart)) / (stage.seconds - tailStart);
        reading.cpuTailC += cpu * tailWeight;
        reading.hotspotTailC += hotspot * tailWeight;
        reading.coolantTailC += sample.coolantC * tailWeight;
        previous = sample;

        yield endSec === stage.seconds || Number.isInteger(endSec) ? makeProgress(endSec, sample) : undefined;
      }

      reading.noiseMeanDba = 10 * Math.log10(soundEnergy);
      const jitter = TRACKED_JITTER_BANKS.reduce((sum, bank) => {
        // Net movement is a workload ramp. Only the additional travel measures oscillation.
        const oscillation = rpmTravel[bank] - Math.abs(rpmNet[bank]);
        return sum + Math.max(0, oscillation) / BANK_REF_RPM[bank];
      }, 0);
      reading.rpmJitterPerMin = jitter * 60 / stage.seconds;

      const chatterPenalty = clamp(reading.rpmReversals * 2.2 + Math.max(0, reading.rpmJitterPerMin - 0.8) * 2.8, 0, 32);
      const burstPenalty = clamp((reading.burstWasteRpm / 1600) * 30, 0, 30);
      const cooldownPenalty = stage.category === 'cooldown'
        ? clamp(Math.max(0, reading.cpuTailC - stageAmbientC - 13) * 1.1 +
                Math.max(0, reading.hotspotTailC - stageAmbientC - 10) * 0.9, 0, 22)
        : 0;
      reading.subScores.stability = clamp(reading.subScores.stability - chatterPenalty - burstPenalty - cooldownPenalty, 0, 100);

      const thermalCeiling = clamp(100 - (reading.overTargetSec * 4 + reading.thermalViolationDegSec * 3), 0, 100);
      reading.score = Math.min(thermalCeiling, scoreCooling(reading.subScores, directDeductions));

      if (reading.rpmReversals >= 4 || reading.rpmJitterPerMin >= 1.8) {
        issueMap.set('fan-hunting', {
          id: 'fan-hunting',
          severity: 'warn',
          category: 'stability',
          label: `Fan hunting / RPM chatter (${reading.rpmReversals} reversals)`,
          detail: `Fans accumulated ${reading.rpmJitterPerMin.toFixed(1)} normalized RPM/min of movement beyond the net speed change.`,
        });
      }
      if (reading.burstWasteRpm >= 450) {
        issueMap.set('burst-overreaction', {
          id: 'burst-overreaction',
          severity: 'warn',
          category: 'stability',
          label: `Micro-burst fan ramp (+${Math.round(reading.burstWasteRpm)} RPM)`,
          detail: 'Chassis fans ramped during or shortly after a 3 s CPU burst.',
        });
      }
      reading.issues = [...issueMap.values()];
      readings.push(reading);
      elapsedBeforeStage += stage.seconds;
    }

    results.push(summarizeProfile(profileId, readings, stages));
  }
  return results;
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
