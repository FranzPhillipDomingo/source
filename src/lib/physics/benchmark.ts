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
  coolingPerformance,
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
  | 'dustStress';

export type BenchmarkSuiteId = 'full' | 'standard' | 'stress';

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
  { workload: 'combined', seconds: 30, category: 'dustStress', dustBuildup: 0.65, ambientDeltaC: 4, label: 'Dust buildup (65%) + warm room' },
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
  { workload: 'combined', seconds: 30, category: 'dustStress', dustBuildup: 0.65, ambientDeltaC: 4, label: 'Dust buildup (65%) + warm room' },
];

export const BENCHMARK_SUITES: Record<BenchmarkSuiteId, { label: string; description: string; stages: readonly BenchmarkStage[] }> = {
  full: {
    label: 'Full diagnostic suite',
    description: 'All 7 workloads, 3 s CPU micro-bursts, 3 fail-sensor tests, top fan stall, and 65% dust stress.',
    stages: BENCHMARK_STAGES,
  },
  standard: {
    label: 'Clean thermal workloads',
    description: '9-stage thermal, acoustic, and cooldown sweep under current room/filter settings.',
    stages: STANDARD_BENCHMARK_STAGES,
  },
  stress: {
    label: 'Fail sensors, dust & fault stress',
    description: 'Fast 6-stage torture test covering micro-bursts, sensor failures, fan stall, and heavy dust clogging.',
    stages: STRESS_BENCHMARK_STAGES,
  },
};

export function totalBenchmarkSeconds(stages: readonly BenchmarkStage[]): number {
  return stages.reduce((sum, stage) => sum + stage.seconds, 0);
}

export const BENCHMARK_SECONDS = totalBenchmarkSeconds(BENCHMARK_STAGES);
export const TRANSITION_SECONDS = 15;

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
  { label: string; shortLabel: string; note: string; dtSec: number }
> = {
  '1x': {
    label: '1× · Reference CFD',
    shortLabel: '1×',
    note: 'Full 0.25 s momentum + pressure solves on every tick (slowest, exact baseline).',
    dtSec: 0.25,
  },
  '2x': {
    label: '2× · Adaptive CFD',
    shortLabel: '2×',
    note: 'Full 0.25 s thermal ticks; skips redundant pressure solves when fan RPMs are steady.',
    dtSec: 0.25,
  },
  '4x': {
    label: '4× · Fast',
    shortLabel: '4×',
    note: '0.5 s thermal steps with 1 Hz controller fidelity and RPM-triggered CFD relaxation.',
    dtSec: 0.5,
  },
  '8x': {
    label: '8× · Turbo',
    shortLabel: '8×',
    note: '1.0 s Fan Control V286 cadence with RPM-triggered CFD and accelerated air enthalpy.',
    dtSec: 1.0,
  },
  instant: {
    label: 'Instant · Quasi-Steady',
    shortLabel: 'Instant',
    note: '1.0 s controller ticks, cached steady flow fields, and Gauss-Seidel air coupling (<0.4 °C variance).',
    dtSec: 1.0,
  },
};

export interface BenchmarkRequest {
  inputs: SimulationInputs;
  profiles: ProfileId[];
  customProfiles?: ProfileDefinition[];
  suiteId?: BenchmarkSuiteId;
  speed?: BenchmarkSpeed;
}

export interface BenchmarkLiveSample { profileId: ProfileId; metrics: CFDMetrics }

export interface BenchmarkProgress {
  elapsedSec: number;
  totalSec: number;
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

export function rankBenchmark(results: readonly BenchmarkResult[]) {
  const sorted = [...results].sort((a, b) => a.overTargetSec - b.overTargetSec || b.averageScore - a.averageScore);
  let leader = sorted[0];
  let rank = 1;
  return sorted.map((result, index) => {
    if (result.overTargetSec !== leader.overTargetSec || leader.averageScore - result.averageScore >= SCORE_TIE_POINTS) {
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
  if (!stage.burstPattern) return false;
  // Two 3-second micro-bursts at 3..6 s and 12..15 s within the stage
  return (stageTimeSec >= 3 && stageTimeSec < 6) || (stageTimeSec >= 12 && stageTimeSec < 15);
}

export function runBenchmark(
  { inputs, profiles, suiteId, speed = '1x' }: BenchmarkRequest,
  onProgress: (progress: BenchmarkProgress) => void,
  stages: readonly BenchmarkStage[] = suiteId ? BENCHMARK_SUITES[suiteId].stages : BENCHMARK_STAGES,
): BenchmarkResult[] {
  const dt = BENCHMARK_SPEEDS[speed].dtSec;
  const quasiSteadyAir = speed === '8x' || speed === 'instant';
  const rpmSolveThreshold = speed === '1x' ? -1 : speed === '2x' ? 8 : speed === '4x' ? 10 : speed === '8x' ? 14 : 18;
  const totalSec = totalBenchmarkSeconds(stages);
  const runs = profiles.map((profileId) => {
    const settings = { ...inputs, profileId, ...WORKLOAD_PRESETS[stages[0].workload] };
    const solver = new B4CFDSolver(settings);
    const initialRpms = solver.getMetrics().rpms;
    return {
      profileId,
      settings,
      solver,
      readings: [] as BenchmarkReading[],
      prevRpms: { ...initialRpms },
      lastFlowRpms: { radiator: -999, top: -999, bottom: -999, gpu: -999, pump: -999, psu: -999 },
      lastFlowStage: -1,
      lastFlowTime: -999,
    };
  });

  let elapsedSec = 0;
  for (let stageIndex = 0; stageIndex < stages.length; stageIndex++) {
    const stage = stages[stageIndex];
    const { cpuWatts, gpuWatts } = WORKLOAD_PRESETS[stage.workload];
    const tickCount = Math.max(1, Math.round(stage.seconds / dt));
    const tailTicks = Math.max(1, Math.round(10 / dt));
    const tailStart = Math.max(0, tickCount - tailTicks);
    const transitionTicks = Math.max(1, Math.round(TRANSITION_SECONDS / dt));
    const stageAmbientC = inputs.ambientC + (stage.ambientDeltaC ?? 0);
    const stageDust = Math.max(inputs.uncertainties.dustBuildup ?? 0, stage.dustBuildup ?? 0);
    const stageFaultsBase: SimulationFaults = { ...inputs.faults, ...stage.faults };

    const stageRuns = runs.map((run) => {
      const { settings, solver, readings, prevRpms } = run;
      const m0 = solver.getMetrics();
      const { cpu, hotspot, edge, vram, ssd, dimm1, dimm3 } = m0.physicalTemps;
      const reading: BenchmarkReading = {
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
        coolantPeakC: m0.coolantC,
        cpuTailC: 0,
        hotspotTailC: 0,
        coolantTailC: 0,
        issues: [],
      };
      readings.push(reading);

      const baseSettings: SimulationInputs = {
        ...settings,
        ambientC: stageAmbientC,
        cpuWatts,
        gpuWatts,
        uncertainties: { ...inputs.uncertainties, dustBuildup: stageDust },
        faults: stageFaultsBase,
      };
      return {
        run,
        solver,
        baseSettings,
        reading,
        prevRpms,
        prevDir: { radiator: 0, top: 0, bottom: 0, gpu: 0 } as Record<(typeof TRACKED_JITTER_BANKS)[number], number>,
        prevZero: {
          radiator: prevRpms.radiator <= 5,
          top: prevRpms.top <= 5,
          bottom: prevRpms.bottom <= 5,
        },
        baselineBurstRpm: TRACKED_CHASSIS_BANKS.reduce((s, b) => s + prevRpms[b], 0),
        peakBurstRpm: TRACKED_CHASSIS_BANKS.reduce((s, b) => s + prevRpms[b], 0),
        jitterNormSum: 0,
        rawStabilitySum: 0,
        issueMap: new Map<string, CoolingIssue>(),
      };
    });

    const reportProgress = (stageElapsedSec: number) => {
      onProgress({
        elapsedSec,
        totalSec,
        stage: stageIndex,
        stageCount: stages.length,
        stageElapsedSec,
        samples: runs.map(({ profileId, solver }) => ({ profileId, metrics: solver.getMetrics() })),
      });
    };
    reportProgress(0);

    for (let tick = 0; tick < tickCount; tick++) {
      const stageTimeSec = tick * dt;
      const pulseBurst = isBurstPulseActive(stage, stageTimeSec);

      for (const state of stageRuns) {
        const { run, solver, baseSettings, reading, prevRpms, prevDir, prevZero, issueMap } = state;
        const stepInputs = stage.burstPattern
          ? { ...baseSettings, faults: { ...baseSettings.faults, burstActive: baseSettings.faults.burstActive || pulseBurst } }
          : baseSettings;

        const currRpms = solver.getMetrics().rpms;
        const maxFlowShift = Math.max(
          Math.abs(currRpms.radiator - run.lastFlowRpms.radiator),
          Math.abs(currRpms.top - run.lastFlowRpms.top),
          Math.abs(currRpms.bottom - run.lastFlowRpms.bottom),
          Math.abs(currRpms.gpu - run.lastFlowRpms.gpu),
        );
        const stageChanged = run.lastFlowStage !== stageIndex;
        const refreshInterval = speed === '1x' ? 0 : speed === '2x' ? 1.0 : speed === '4x' ? 2.0 : speed === '8x' ? 3.0 : 5.0;
        const needFlow = speed === '1x' || stageChanged || tick < 2 || maxFlowShift > rpmSolveThreshold || (elapsedSec - run.lastFlowTime) >= refreshInterval;
        const fluidSubsteps = !needFlow ? 0 : speed === '1x' ? 4 : speed === '2x' ? (tick < 2 || maxFlowShift > 25 ? 4 : 2) : speed === 'instant' ? (stageChanged ? 2 : 1) : 2;

        const sample = solver.step(stepInputs, dt, {
          skipFlow: !needFlow,
          fluidSubsteps,
          quasiSteadyAir,
        });
        if (needFlow) {
          run.lastFlowRpms = { ...sample.rpms };
          run.lastFlowStage = stageIndex;
          run.lastFlowTime = elapsedSec;
        }

        const performance = coolingPerformance(sample, stageAmbientC);
        const diag = sample.diagnostics;
        const { cpu, hotspot, edge, vram, ssd, dimm1, dimm3 } = sample.physicalTemps;

        reading.subScores.thermal += performance.subScores.thermal / tickCount;
        reading.subScores.acousticPower += performance.subScores.acousticPower / tickCount;
        reading.subScores.airflowDust += performance.subScores.airflowDust / tickCount;
        state.rawStabilitySum += performance.subScores.stability / tickCount;

        reading.overTargetSec += performance.overTarget.length ? dt : 0;
        reading.thermalViolationDegSec += performance.overshootC * dt;
        if (performance.overTarget.length === 0 && performance.lowMarginSensors.length > 0) {
          reading.lowMarginSec += dt;
        }
        reading.heatJ += performance.rejectedW * dt;
        reading.coolingJ += performance.powerW * dt;

        reading.noiseMeanDba += performance.noiseDba / tickCount;
        reading.noisePeakDba = Math.max(reading.noisePeakDba, performance.noiseDba);
        reading.dustIngressMg += diag.dustIngressMgHr * (dt / 3600);
        reading.unfilteredIntakeCfmMean += diag.unfilteredIntakeCfm / tickCount;
        reading.maxNegativePressurePa = Math.max(reading.maxNegativePressurePa, diag.negativePressurePa);
        reading.stagnantHotPctMean += diag.stagnantHotPct / tickCount;
        reading.recirculationMeanC += Math.max(0, diag.gpuIntakeTempC - stageAmbientC) / tickCount;
        reading.backflowCfmMean += diag.backflowCfm / tickCount;
        reading.bypassPctMean += diag.bypassPct / tickCount;
        if (performance.penalties.sensorFault > 0) reading.unsafeFallbackSec += dt;

        // Track dynamic fan jitter, direction reversals, and unplanned zero-RPM stalls
        for (const bank of TRACKED_JITTER_BANKS) {
          const delta = sample.rpms[bank] - prevRpms[bank];
          state.jitterNormSum += Math.abs(delta) / BANK_REF_RPM[bank];
          if (Math.abs(delta) >= 25) {
            const dir = Math.sign(delta);
            if (prevDir[bank] !== 0 && dir !== prevDir[bank]) reading.rpmReversals++;
            prevDir[bank] = dir;
          }
          prevRpms[bank] = sample.rpms[bank];
        }
        prevRpms.pump = sample.rpms.pump;
        prevRpms.psu = sample.rpms.psu;

        for (const bank of TRACKED_CHASSIS_BANKS) {
          const isFaultStalled =
            (bank === 'top' && stepInputs.faults.stallTopFans) ||
            (bank === 'bottom' && stepInputs.faults.stallBottomFans) ||
            (bank === 'radiator' && stepInputs.faults.stallRadiatorFans);
          if (!isFaultStalled) {
            const isZero = sample.rpms[bank] <= 5;
            if (isZero) reading.fanStallSec += dt;
            if (isZero !== prevZero[bank]) reading.fanZeroCycles++;
            prevZero[bank] = isZero;
          }
        }
        if (stage.burstPattern) {
          const chassisSum = TRACKED_CHASSIS_BANKS.reduce((s, b) => s + sample.rpms[b], 0);
          state.peakBurstRpm = Math.max(state.peakBurstRpm, chassisSum);
        }

        for (const issue of performance.issues) {
          if (!issueMap.has(issue.id)) issueMap.set(issue.id, issue);
        }

        reading.cpuPeakC = Math.max(reading.cpuPeakC, cpu);
        reading.hotspotPeakC = Math.max(reading.hotspotPeakC, hotspot);
        reading.edgePeakC = Math.max(reading.edgePeakC, edge);
        reading.vramPeakC = Math.max(reading.vramPeakC, vram);
        reading.ssdPeakC = Math.max(reading.ssdPeakC, ssd);
        reading.dimmPeakC = Math.max(reading.dimmPeakC, dimm1, dimm3);
        reading.coolantPeakC = Math.max(reading.coolantPeakC, sample.coolantC);

        if (tick < transitionTicks) {
          reading.cpuSwitchPeakC = Math.max(reading.cpuSwitchPeakC, cpu);
          reading.hotspotSwitchPeakC = Math.max(reading.hotspotSwitchPeakC, hotspot);
          reading.cpuSwitchEndC = cpu;
          reading.hotspotSwitchEndC = hotspot;
        }
        if (tick >= tailStart) {
          const tailLen = tickCount - tailStart;
          reading.cpuTailC += cpu / tailLen;
          reading.hotspotTailC += hotspot / tailLen;
          reading.coolantTailC += sample.coolantC / tailLen;
        }
      }
      elapsedSec += dt;
      if (Math.abs(elapsedSec - Math.round(elapsedSec)) < 1e-9) reportProgress((tick + 1) * dt);
    }

    for (const state of stageRuns) {
      const { reading, jitterNormSum, rawStabilitySum, baselineBurstRpm, peakBurstRpm, issueMap } = state;
      const stageMinutes = Math.max(1 / 60, stage.seconds / 60);
      reading.rpmJitterPerMin = jitterNormSum / stageMinutes;
      reading.burstWasteRpm = stage.burstPattern ? Math.max(0, peakBurstRpm - baselineBurstRpm) : 0;

      const isFaultStage = stage.category === 'hardwareFault';
      const chatterPenalty = clamp(reading.rpmReversals * 2.2 + reading.rpmJitterPerMin * 2.8, 0, 32);
      const stallPenalty = !isFaultStage
        ? clamp(reading.fanZeroCycles * 8 + (reading.fanStallSec / Math.max(1, stage.seconds)) * 35, 0, 42)
        : 0;
      const burstPenalty = stage.burstPattern ? clamp((reading.burstWasteRpm / 2200) * 28, 0, 28) : 0;
      const cooldownPenalty = stage.category === 'cooldown'
        ? clamp(
            Math.max(0, reading.cpuTailC - stageAmbientC - 13) * 1.1 +
              Math.max(0, reading.hotspotTailC - stageAmbientC - 10) * 0.9,
            0,
            22,
          )
        : 0;

      const stability = clamp(rawStabilitySum - chatterPenalty - stallPenalty - burstPenalty - cooldownPenalty, 0, 100);
      reading.subScores.stability = stability;

      let stageScore = clamp(
        0.42 * reading.subScores.thermal +
          0.24 * reading.subScores.acousticPower +
          0.20 * reading.subScores.airflowDust +
          0.14 * stability,
        0,
        100,
      );
      if (reading.overTargetSec > 0) {
        stageScore = Math.min(stageScore, clamp(52 - reading.thermalViolationDegSec * 0.4, 0, 52));
      }
      reading.score = stageScore;

      if (reading.rpmReversals >= 4 || reading.rpmJitterPerMin >= 1.8) {
        issueMap.set('fan-hunting', {
          id: 'fan-hunting',
          severity: 'warn',
          category: 'stability',
          label: `Fan hunting / RPM chatter (${reading.rpmReversals} reversals)`,
          detail: `Low hysteresis or zero response delay caused ${reading.rpmJitterPerMin.toFixed(1)} normalized RPM/min oscillation.`,
        });
      }
      if (reading.burstWasteRpm >= 450) {
        issueMap.set('burst-overreaction', {
          id: 'burst-overreaction',
          severity: 'warn',
          category: 'stability',
          label: `Micro-burst overreaction (+${Math.round(reading.burstWasteRpm)} RPM)`,
          detail: `3 s CPU micro-bursts triggered immediate audible fan ramp instead of riding out transient heat.`,
        });
      }
      reading.issues = [...issueMap.values()];
    }
  }

  return runs.map(({ profileId, readings }) => {
    const heatJ = readings.reduce((sum, r) => sum + r.heatJ, 0);
    const coolingJ = readings.reduce((sum, r) => sum + r.coolingJ, 0);
    const count = Math.max(1, readings.length);
    const totalSecRun = Math.max(1, totalBenchmarkSeconds(stages));
    const overTargetSec = readings.reduce((sum, r) => sum + r.overTargetSec, 0);
    const thermalViolationDegSec = readings.reduce((sum, r) => sum + r.thermalViolationDegSec, 0);
    const lowMarginSec = readings.reduce((sum, r) => sum + r.lowMarginSec, 0);
    const averageScore = readings.reduce((sum, r) => sum + r.score, 0) / count;

    const faultReadings = readings.filter((_, i) => stages[i].category === 'sensorFault' || stages[i].category === 'hardwareFault');
    const dustReadings = readings.filter((_, i) => stages[i].category === 'dustStress');

    const subScores: BenchmarkSubScores = {
      thermal: readings.reduce((sum, r) => sum + r.subScores.thermal, 0) / count,
      acousticPower: readings.reduce((sum, r) => sum + r.subScores.acousticPower, 0) / count,
      airflowDust: readings.reduce((sum, r) => sum + r.subScores.airflowDust, 0) / count,
      stability: readings.reduce((sum, r) => sum + r.subScores.stability, 0) / count,
      faultResilience: faultReadings.length ? faultReadings.reduce((s, r) => s + r.score, 0) / faultReadings.length : null,
      dustResilience: dustReadings.length ? dustReadings.reduce((s, r) => s + r.score, 0) / dustReadings.length : null,
    };

    const noiseMeanDba = readings.reduce((sum, r, i) => sum + r.noiseMeanDba * stages[i].seconds, 0) / totalSecRun;
    const noisePeakDba = Math.max(...readings.map((r) => r.noisePeakDba));
    const dustIngressMg = readings.reduce((sum, r) => sum + r.dustIngressMg, 0);
    const unfilteredIntakeCfmMean = readings.reduce((sum, r, i) => sum + r.unfilteredIntakeCfmMean * stages[i].seconds, 0) / totalSecRun;
    const stagnantHotPctMean = readings.reduce((sum, r, i) => sum + r.stagnantHotPctMean * stages[i].seconds, 0) / totalSecRun;
    const recirculationMeanC = readings.reduce((sum, r, i) => sum + r.recirculationMeanC * stages[i].seconds, 0) / totalSecRun;
    const backflowCfmMean = readings.reduce((sum, r, i) => sum + r.backflowCfmMean * stages[i].seconds, 0) / totalSecRun;
    const rpmReversals = readings.reduce((sum, r) => sum + r.rpmReversals, 0);
    const rpmJitterPerMin = readings.reduce((sum, r, i) => sum + r.rpmJitterPerMin * stages[i].seconds, 0) / totalSecRun;
    const fanStallCycles = readings.reduce((sum, r) => sum + r.fanZeroCycles, 0);
    const fanStallSec = readings.reduce((sum, r) => sum + r.fanStallSec, 0);
    const unsafeFallbackSec = readings.reduce((sum, r) => sum + r.unsafeFallbackSec, 0);

    const findingMap = new Map<string, CoolingIssue>();
    for (const r of readings) {
      for (const issue of r.issues) {
        const existing = findingMap.get(issue.id);
        if (!existing || (issue.severity === 'critical' && existing.severity !== 'critical')) {
          findingMap.set(issue.id, issue);
        }
      }
    }
    const badFindings = [...findingMap.values()]
      .filter((issue) => issue.id !== 'sensor-lost-safe')
      .sort((a, b) => (a.severity === 'critical' ? 0 : a.severity === 'warn' ? 1 : 2) - (b.severity === 'critical' ? 0 : b.severity === 'warn' ? 1 : 2));

    const overTargetPenaltyFlag = overTargetSec > 0 ? (thermalViolationDegSec > 15 || overTargetSec > 10 ? 2 : 1) : 0;
    return {
      profileId,
      readings,
      averageScore,
      grade: scoreToGrade(averageScore, overTargetPenaltyFlag, unsafeFallbackSec > 0 ? 1 : 0),
      subScores,
      overTargetSec,
      thermalViolationDegSec,
      lowMarginSec,
      efficiency: coolingJ > 0 && heatJ >= 0 ? heatJ / coolingJ : null,
      noiseMeanDba,
      noisePeakDba,
      dustIngressMg,
      unfilteredIntakeCfmMean,
      stagnantHotPctMean,
      recirculationMeanC,
      backflowCfmMean,
      rpmReversals,
      rpmJitterPerMin,
      fanStallCycles,
      fanStallSec,
      unsafeFallbackSec,
      peakTemps: {
        cpu: Math.max(...readings.map((r) => r.cpuPeakC)),
        hotspot: Math.max(...readings.map((r) => r.hotspotPeakC)),
        edge: Math.max(...readings.map((r) => r.edgePeakC)),
        vram: Math.max(...readings.map((r) => r.vramPeakC)),
        ssd: Math.max(...readings.map((r) => r.ssdPeakC)),
        dimm: Math.max(...readings.map((r) => r.dimmPeakC)),
        coolant: Math.max(...readings.map((r) => r.coolantPeakC)),
      },
      badFindings,
    };
  });
}
