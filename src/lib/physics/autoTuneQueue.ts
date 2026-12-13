import { CONTROL_KEYS, type ControlKey, type ProfileDefinition } from '@/lib/fanProfiles';
import {
  AUTO_TUNE_DEPTHS,
  AUTO_TUNE_SCREENING_STAGES,
  analyzeActiveCurves,
  describeProfileDiff,
  extractTunableTargets,
  generateCandidateBatch,
  hasAutoTuneFaultOrFlaw,
  profileDistance,
  resolvePersistentBaseProfileId,
  scoreAutoTuneCandidate,
  selectFinalWinner,
  type ActiveCurveProfile,
  type AutoTuneCandidatePoint,
  type AutoTuneDepthId,
  type AutoTuneFinalResult,
  type AutoTuneGoalId,
  type AutoTunePassRecord,
  type AutoTuneProximityId,
  type AutoTuneRoundLogSummary,
  type AutoTuneSearchMode,
  type EvaluatedCandidate,
  type ProfileDiffEntry,
} from './autoTune';
import {
  AUTO_TUNE_SWEEP_WORKLOADS,
  analyzeBankWorkloadSweep,
  analyzeRpmSweep,
  buildBankSweepDuties,
  type BankWorkloadSweep,
  type RpmSweepPoint,
  type RpmSweepRequest,
  type RpmSweepSummary,
  type RpmSweepWorkerMessage,
} from './autoTuneSweep';
import {
  BENCHMARK_SUITES,
  benchmarkStageEnvironment,
  partitionBenchmarkScenarios,
  stageLabel,
  type BenchmarkProgress,
  type BenchmarkResult,
  type BenchmarkSpeed,
  type BenchmarkStage,
  type BenchmarkSuiteId,
} from './benchmark';
import { benchmarkWorkerLimit, createBenchmarkRun } from './benchmarkQueue';
import { monitorBenchmarkSafety } from './benchmarkSafety';
import { WORKLOAD_PRESETS, type SimulationInputs, type WorkloadPresetId } from './cfdSolver';
import { coolingPerformance } from './coolingComparison';

export type AutoTunePhase = 'sweep' | 'baseline' | 'search' | 'checkpoint' | 'verify';

export interface AutoTuneRequest {
  baseProfile: ProfileDefinition;
  inputs: SimulationInputs;
  depth: AutoTuneDepthId;
  proximity: AutoTuneProximityId;
  goal?: AutoTuneGoalId;
  targetSuiteId: BenchmarkSuiteId;
  speed: BenchmarkSpeed;
  useGpu: boolean;
  seed?: number;
  iterateUntilBest?: boolean;
  maxPasses?: number | 'unlimited';
}

export type AutoTuneRoundLogEntry = AutoTuneRoundLogSummary;

export interface AutoTuneWorkerActivity {
  id: string;
  kind: 'sweep' | 'benchmark';
  title: string;
  subtitle: string;
  operator?: string;
  progressPct: number;
  metrics?: {
    cpuC: number;
    hotspotC: number;
    ssdC: number;
    coolantC: number;
    noiseDba: number;
    powerW?: number;
    score?: number;
    rpmSummary?: string;
  };
}

export interface AutoTuneCandidateStatus {
  id: string;
  label: string;
  operator: string;
  changeSummary: string;
  status: 'queued' | 'running' | 'done';
  progressPct: number;
  currentStage?: string;
  rawScore?: number;
  deltaRawScore?: number;
  objective?: number;
  noiseMeanDba?: number;
  minHeadroomC?: number;
  distance?: number;
  verdict?: 'new-best' | 'elite' | 'tested' | 'baseline';
}

export interface AutoTuneActivityEvent {
  id: number;
  elapsedMs: number;
  kind: 'info' | 'sweep' | 'round' | 'best' | 'pass' | 'warn';
  title: string;
  detail?: string;
}

export interface AutoTuneVerifyProgress {
  pct: number;
  activeWorkersInfo: AutoTuneWorkerActivity[];
  elapsedWallMs: number;
}

export interface AutoTuneProgress {
  phase: AutoTunePhase;
  phaseLabel: string;
  mode?: AutoTuneSearchMode;
  backend: 'starting' | 'gpu' | 'cpu';
  checking: boolean;
  pass: number;
  maxPasses: number | null;
  passHistory: AutoTunePassRecord[];
  round: number;
  totalRounds: number;
  elapsedWork: number;
  totalWork: number;
  elapsedWallMs: number;
  activeWorkers: number;
  candidatesEvaluated: number;
  sigma: number;
  stallCount: number;
  reheatCount: number;
  sweepSummary: RpmSweepSummary | null;
  originalBaseline: EvaluatedCandidate | null;
  baseline: EvaluatedCandidate | null;
  bestSoFar: EvaluatedCandidate | null;
  roundLog: AutoTuneRoundLogEntry[];
  evaluatedHistory: AutoTuneCandidatePoint[];
  activeWorkersInfo: AutoTuneWorkerActivity[];
  roundCandidates: AutoTuneCandidateStatus[];
  liveSweepBanks: BankWorkloadSweep[];
  activityLog: AutoTuneActivityEvent[];
  currentBestDiff: ProfileDiffEntry[];
  operatorStats: Array<{ operator: string; attempts: number; improvements: number }>;
}

export interface AutoTuneHandle {
  start(): void;
  stopAndKeepBest(): void;
  resume(workerLimit?: number): void;
  cancel(): void;
}

type WorkerLike = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>;

interface SweepJob {
  jobId: string;
  workload: WorkloadPresetId;
  bank: ControlKey | null;
  duties: number[];
  baseDuties?: Partial<Record<ControlKey, number>>;
}

const BANK_SHORT_LABELS: Record<ControlKey, string> = {
  radiator: 'Radiator',
  top: 'Top Exhaust',
  bottom: 'Bottom Intake',
  aerodeck: 'AeroDeck',
  pump: 'AIO Pump',
};

function dedupProfiles(profiles: readonly ProfileDefinition[]): ProfileDefinition[] {
  const map = new Map<string, ProfileDefinition>();
  for (const p of profiles) {
    if (!map.has(p.id)) map.set(p.id, p);
  }
  return [...map.values()];
}

function formatRpmSummary(rpms: {
  radiator?: number;
  top?: number;
  bottom?: number;
  aerodeck?: number;
  pump?: number;
}): string {
  const parts: string[] = [];
  if (rpms.radiator !== undefined) parts.push(`R ${Math.round(rpms.radiator)}`);
  if (rpms.top !== undefined) parts.push(`T ${Math.round(rpms.top)}`);
  if (rpms.bottom !== undefined) parts.push(`B ${Math.round(rpms.bottom)}`);
  if (rpms.aerodeck !== undefined) parts.push(`AD ${Math.round(rpms.aerodeck)}`);
  if (rpms.pump !== undefined) parts.push(`P ${Math.round(rpms.pump)}`);
  return parts.join(' · ');
}

function buildBenchmarkWorkerActivities(
  active: readonly BenchmarkProgress[],
  stages: readonly BenchmarkStage[],
  inputs: SimulationInputs,
  metaMap: ReadonlyMap<string, { title: string; operator?: string }>,
): AutoTuneWorkerActivity[] {
  const scenarios = partitionBenchmarkScenarios(stages);
  return active.map((node, idx) => {
    const stage = stages[node.stage];
    const scenario = scenarios.length > 1 ? scenarios.find((sc) => sc.indices.includes(node.stage)) : undefined;
    const meta = metaMap.get(node.profileId);
    const pct = Math.min(100, Math.round((node.elapsedSec / Math.max(1, node.totalSec)) * 100));
    const stageText = stage
      ? `${scenario ? `${scenario.label} · ` : ''}${stageLabel(stage)} · ${node.stageElapsedSec.toFixed(0)}/${stage.seconds} s`
      : `Stage ${node.stage + 1}/${node.stageCount}`;
    const sample = node.samples[0]?.metrics;
    let metrics: AutoTuneWorkerActivity['metrics'];
    if (sample && stage) {
      const env = benchmarkStageEnvironment(inputs, stage);
      const perf = coolingPerformance(sample, env.ambientC, { ...inputs.faults, ...stage.faults });
      metrics = {
        cpuC: sample.physicalTemps.cpu,
        hotspotC: sample.physicalTemps.hotspot,
        ssdC: sample.physicalTemps.ssd,
        coolantC: sample.coolantC,
        noiseDba: perf.noiseDba,
        powerW: perf.powerW,
        score: perf.score,
        rpmSummary: formatRpmSummary(sample.rpms),
      };
    }
    return {
      id: `${node.profileId}:${node.stage}:${idx}`,
      kind: 'benchmark',
      title: meta?.title ?? node.profileId,
      subtitle: stageText,
      operator: meta?.operator,
      progressPct: pct,
      metrics,
    };
  });
}

export function createAutoTuneRun({
  request,
  logicalProcessors,
  workerLimit: initialWorkerLimit,
  createWorker,
  createGpuWorker,
  onProgress,
  onPassComplete,
  onComplete,
  onFallback,
  onError,
  onSafetyPause,
}: {
  request: AutoTuneRequest;
  logicalProcessors: number;
  workerLimit?: number;
  createWorker: () => WorkerLike;
  createGpuWorker?: () => WorkerLike;
  onProgress: (progress: AutoTuneProgress) => void;
  onPassComplete?: (record: AutoTunePassRecord) => void;
  onComplete: (result: AutoTuneFinalResult) => void;
  onFallback: () => void;
  onError: (message: string) => void;
  onSafetyPause?: (message: string) => void;
}): AutoTuneHandle {
  const depthCfg = AUTO_TUNE_DEPTHS[request.depth];
  const goal: AutoTuneGoalId = request.goal ?? 'balanced';
  const originalProfile = request.baseProfile;
  const persistentBaseId = resolvePersistentBaseProfileId(originalProfile);
  const maxPassesLimit: number | null = !request.iterateUntilBest
    ? 1
    : request.maxPasses === 'unlimited' || request.maxPasses === 0 || request.maxPasses === Infinity
      ? null
      : Math.max(1, Math.floor(request.maxPasses ?? 6));
  const screenStages =
    request.targetSuiteId === 'full'
      ? AUTO_TUNE_SCREENING_STAGES
      : BENCHMARK_SUITES[request.targetSuiteId].stages;
  const startedAt = performance.now();

  let workerLimit = initialWorkerLimit;
  let pass = 1;
  let currentBaseProfile: ProfileDefinition = originalProfile;
  let currentTargets = extractTunableTargets(currentBaseProfile);
  let originalScreenBaseline: EvaluatedCandidate | null = null;
  let originalTargetBaseline: EvaluatedCandidate | null = null;
  let bestVerifiedOnTarget: EvaluatedCandidate | null = null;
  const passHistory: AutoTunePassRecord[] = [];
  const visitedPassDiffKeys = new Set<string>();
  let totalRoundsCompleted = 0;
  let totalCandidatesEvaluated = 0;
  let passCandidatesEvaluated = 0;

  let phase: AutoTunePhase = 'sweep';
  let mode: AutoTuneSearchMode | undefined;
  let backend: AutoTuneProgress['backend'] = request.useGpu ? 'starting' : 'cpu';
  let checking = false;
  let round = 0;
  let activeWorkers = 0;
  let sweepSummary: RpmSweepSummary | null = null;
  let baseline: EvaluatedCandidate | null = null;
  let bestSoFar: EvaluatedCandidate | null = null;
  let elites: EvaluatedCandidate[] = [];
  let activeCurves: ActiveCurveProfile | undefined;
  const operatorStats: Record<string, { attempts: number; improvements: number }> = {};
  let fullBaseline: EvaluatedCandidate | null = null;
  const fullVerifiedById = new Map<string, EvaluatedCandidate>();
  let fullVerifiedBest: EvaluatedCandidate | null = null;
  let checkpointFeedback: BenchmarkResult | null = null;
  let lastCheckpointProfileId = '';
  const roundLog: AutoTuneRoundLogEntry[] = [];
  const seenSignatures = new Set<string>();
  let sigma = 1.0;
  let stallCount = 0;
  let reheatCount = 0;
  let stopped = false;
  let paused = false;

  // Live observability state
  let nextEventId = 1;
  const activityLog: AutoTuneActivityEvent[] = [];
  const evaluatedHistory: AutoTuneCandidatePoint[] = [];
  let activeWorkersInfo: AutoTuneWorkerActivity[] = [];
  let roundCandidates: AutoTuneCandidateStatus[] = [];
  let liveSweepBanks: BankWorkloadSweep[] = [];
  let currentBestDiff: ProfileDiffEntry[] = [];

  let activeSweepCancel: (() => void) | null = null;
  let activeSweepResume: ((limit: number) => void) | null = null;
  let activeBenchRun: ReturnType<typeof createBenchmarkRun> | null = null;

  const totalRounds = depthCfg.rounds;
  const totalWork = 1 + totalRounds + (request.targetSuiteId === 'full' ? 1 : 0);

  const passPrefix = () =>
    maxPassesLimit === null ? `Pass ${pass} · ` : maxPassesLimit > 1 ? `Pass ${pass}/${maxPassesLimit} · ` : '';

  function pushActivity(kind: AutoTuneActivityEvent['kind'], title: string, detail?: string) {
    activityLog.unshift({
      id: nextEventId++,
      elapsedMs: performance.now() - startedAt,
      kind,
      title,
      detail,
    });
    if (activityLog.length > 80) activityLog.length = 80;
  }

  function formattedOperatorStats() {
    return Object.entries(operatorStats)
      .map(([operator, st]) => ({ operator, attempts: st.attempts, improvements: st.improvements }))
      .sort((a, b) => b.improvements - a.improvements || b.attempts - a.attempts);
  }

  function publish(phaseLabel: string, elapsedWork: number) {
    if (stopped) return;
    onProgress({
      phase,
      phaseLabel: `${passPrefix()}${phaseLabel}`,
      mode,
      backend,
      checking,
      pass,
      maxPasses: maxPassesLimit,
      passHistory: [...passHistory],
      round,
      totalRounds,
      elapsedWork,
      totalWork,
      elapsedWallMs: performance.now() - startedAt,
      activeWorkers,
      candidatesEvaluated: totalCandidatesEvaluated,
      sigma,
      stallCount,
      reheatCount,
      sweepSummary,
      originalBaseline: originalTargetBaseline ?? originalScreenBaseline ?? baseline,
      baseline,
      bestSoFar,
      roundLog: [...roundLog],
      evaluatedHistory: [...evaluatedHistory],
      activeWorkersInfo: [...activeWorkersInfo],
      roundCandidates: roundCandidates.map((c) => ({ ...c })),
      liveSweepBanks: [...liveSweepBanks],
      activityLog: [...activityLog],
      currentBestDiff: [...currentBestDiff],
      operatorStats: formattedOperatorStats(),
    });
  }

  function finishWithResult(
    finalBase: EvaluatedCandidate,
    finalWinner: EvaluatedCandidate,
    stoppedEarly: boolean,
    verifiedOnTargetSuite: boolean,
    converged: boolean,
  ) {
    stopped = true;
    const diff = describeProfileDiff(originalProfile, finalWinner.profile);
    onComplete({
      baseProfile: originalProfile,
      tunedProfile: finalWinner.profile,
      baseline: finalBase,
      winner: finalWinner,
      improved: finalWinner.profile.id !== originalProfile.id && diff.length > 0,
      stoppedEarly,
      verifiedOnTargetSuite,
      targetSuiteId: request.targetSuiteId,
      goal,
      sweepSummary: sweepSummary ?? { workloads: [...AUTO_TUNE_SWEEP_WORKLOADS], baseDutiesByWorkload: {}, banks: [] },
      diff,
      roundLog: [...roundLog],
      roundsCompleted: totalRoundsCompleted,
      candidatesEvaluated: totalCandidatesEvaluated,
      passesCompleted: pass,
      converged,
      passHistory: [...passHistory],
      evaluatedHistory: [...evaluatedHistory],
      wallMs: performance.now() - startedAt,
    });
  }

  function startPass(nextPass: number) {
    if (stopped) return;
    pass = nextPass;
    currentTargets = extractTunableTargets(currentBaseProfile);
    round = 0;
    passCandidatesEvaluated = 0;
    sigma = pass === 1 ? 1.0 : 0.75;
    stallCount = 0;
    reheatCount = 0;
    seenSignatures.clear();
    elites = [];
    baseline = null;
    bestSoFar = bestVerifiedOnTarget ?? null;
    activeCurves = undefined;
    fullBaseline = bestVerifiedOnTarget
      ? { ...bestVerifiedOnTarget, changeSummary: 'Pass baseline', round: 0 }
      : null;
    fullVerifiedById.clear();
    fullVerifiedBest = null;
    checkpointFeedback = null;
    lastCheckpointProfileId = '';
    liveSweepBanks = [];
    roundCandidates = [];
    activeWorkersInfo = [];
    pushActivity(
      'info',
      maxPassesLimit === null || maxPassesLimit > 1 ? `Starting Pass ${pass}` : 'Starting Auto-Tune',
      `${currentBaseProfile.label} · ${currentTargets.graphs.length} graphs, ${currentTargets.controls.length} banks`,
    );
    runSweepPhase();
  }

  function updateDiverseElites(evaluated: readonly EvaluatedCandidate[]) {
    const pool = [...elites, ...evaluated];
    pool.sort((a, b) => b.score.objective - a.score.objective);
    const nextElites: EvaluatedCandidate[] = [];
    for (const cand of pool) {
      if (nextElites.length >= 3) break;
      if (nextElites.length === 0) {
        nextElites.push(cand);
        continue;
      }
      const minDist = Math.min(...nextElites.map((e) => profileDistance(cand.profile, e.profile, currentTargets)));
      if (minDist >= 0.012) {
        nextElites.push(cand);
      }
    }
    const bestRaw = pool
      .filter((c) => c.score.hardPenalty === 0)
      .sort((a, b) => b.result.averageScore - a.result.averageScore)[0];
    if (bestRaw && !nextElites.some((e) => e.profile.id === bestRaw.profile.id)) {
      if (nextElites.length < 3) nextElites.push(bestRaw);
      else nextElites[2] = bestRaw;
    }
    elites = nextElites;
  }

  function runSweepPhase() {
    phase = 'sweep';
    mode = undefined;
    liveSweepBanks = [];
    roundCandidates = [];
    publish('Phase 1/3 · Settling baseline & sweeping RPM knees…', 0.05);

    const enabledBanks = CONTROL_KEYS.filter((k) => Boolean(currentBaseProfile.controls[k]));
    const baseDutiesByWorkload: RpmSweepSummary['baseDutiesByWorkload'] = {};
    const workloadSweeps: BankWorkloadSweep[] = [];

    const wave1Jobs: SweepJob[] = AUTO_TUNE_SWEEP_WORKLOADS.map((workload, idx) => ({
      jobId: `settle-${pass}-${idx}`,
      workload,
      bank: null,
      duties: [0],
    }));

    runSweepJobBatch(wave1Jobs, baseDutiesByWorkload, workloadSweeps, (settleResults) => {
      for (const res of settleResults) {
        if (res.points[0]) {
          baseDutiesByWorkload[res.workload] = res.points[0].duties;
          pushActivity(
            'sweep',
            `Settled ${WORKLOAD_PRESETS[res.workload].label}`,
            `${formatRpmSummary(res.points[0].rpms)} · ${res.points[0].noiseDba.toFixed(1)} dBA`,
          );
        }
      }
      if (stopped) return;

      const wave2Jobs: SweepJob[] = [];
      for (const workload of AUTO_TUNE_SWEEP_WORKLOADS) {
        const baseDuties = baseDutiesByWorkload[workload] ?? {};
        for (const bank of enabledBanks) {
          const duties = buildBankSweepDuties(currentBaseProfile, bank, baseDuties[bank]);
          if (duties.length >= 2) {
            wave2Jobs.push({
              jobId: `sweep-${pass}-${workload}-${bank}`,
              workload,
              bank,
              duties,
              baseDuties,
            });
          }
        }
      }

      runSweepJobBatch(wave2Jobs, baseDutiesByWorkload, workloadSweeps, () => {
        sweepSummary = analyzeRpmSweep(currentBaseProfile, workloadSweeps, baseDutiesByWorkload);
        if (!stopped) runBaselinePhase();
      });
    });
  }

  function runSweepJobBatch(
    jobs: SweepJob[],
    baseDutiesByWorkload: RpmSweepSummary['baseDutiesByWorkload'],
    workloadSweeps: BankWorkloadSweep[],
    onBatchDone: (results: Array<{ bank: ControlKey | null; workload: WorkloadPresetId; points: RpmSweepPoint[] }>) => void,
  ) {
    if (jobs.length === 0) {
      onBatchDone([]);
      return;
    }

    const waiting = [...jobs];
    const active = new Map<WorkerLike, SweepJob>();
    const activeSweepInfo = new Map<string, AutoTuneWorkerActivity>();
    const jobFractions = new Map<string, number>();
    const results: Array<{ bank: ControlKey | null; workload: WorkloadPresetId; points: RpmSweepPoint[] }> = [];
    let limit = benchmarkWorkerLimit(logicalProcessors, workerLimit);
    let stopSafety: (() => void) | undefined;
    let launchTimer: ReturnType<typeof setTimeout> | undefined;
    let localStopped = false;

    const syncWorkersInfo = () => {
      activeWorkersInfo = [...activeSweepInfo.values()];
    };

    const totalCompletedFraction = () => {
      let sum = results.length;
      for (const frac of jobFractions.values()) sum += frac;
      return Math.min(jobs.length, sum) / Math.max(1, jobs.length);
    };

    const terminateWorkers = () => {
      clearTimeout(launchTimer);
      launchTimer = undefined;
      for (const w of active.keys()) {
        w.onmessage = null;
        w.onerror = null;
        w.onmessageerror = null;
        w.terminate();
      }
      active.clear();
      activeSweepInfo.clear();
      activeWorkers = 0;
      activeWorkersInfo = [];
    };

    const cleanup = () => {
      localStopped = true;
      stopSafety?.();
      stopSafety = undefined;
      terminateWorkers();
    };

    const pauseSweepForSafety = (msg: string) => {
      if (localStopped) return;
      paused = true;
      checking = false;
      stopSafety?.();
      stopSafety = undefined;
      const interrupted = [...active.values()];
      for (const job of interrupted) jobFractions.delete(job.jobId);
      waiting.unshift(...interrupted);
      terminateWorkers();
      pushActivity('warn', 'Safety pause triggered', msg);
      publish('Phase 1/3 · Paused safely (waiting to resume)…', 0.1 + totalCompletedFraction() * 0.85);
      onSafetyPause?.(msg);
    };

    activeSweepCancel = cleanup;

    const jobTitle = (job: SweepJob) =>
      job.bank === null
        ? `Settle · ${WORKLOAD_PRESETS[job.workload].label}`
        : `${BANK_SHORT_LABELS[job.bank]} · ${WORKLOAD_PRESETS[job.workload].label}`;

    const assign = (w: WorkerLike) => {
      const job = waiting.shift();
      if (!job) {
        w.onmessage = null;
        w.onerror = null;
        w.onmessageerror = null;
        w.terminate();
        active.delete(w);
        activeWorkers = active.size;
        syncWorkersInfo();
        return;
      }
      active.set(w, job);
      jobFractions.set(job.jobId, 0);
      activeWorkers = active.size;
      activeSweepInfo.set(job.jobId, {
        id: job.jobId,
        kind: 'sweep',
        title: jobTitle(job),
        subtitle: job.bank === null ? 'Settling steady-state thermal baseline…' : `Starting at ${job.duties[0]}% (0/${job.duties.length} steps)`,
        progressPct: 0,
      });
      syncWorkersInfo();
      const msg: RpmSweepRequest = {
        kind: 'rpmSweep',
        jobId: job.jobId,
        inputs: request.inputs,
        profile: currentBaseProfile,
        workload: job.workload,
        bank: job.bank,
        duties: job.duties,
        baseDuties: job.baseDuties,
        speed: request.speed,
        useGpu: false,
      };
      w.postMessage(msg);
    };

    const handleWorkerFailure = (w: WorkerLike) => {
      if (localStopped || paused) return;
      const job = active.get(w);
      active.delete(w);
      w.onmessage = null;
      w.onerror = null;
      w.onmessageerror = null;
      w.terminate();
      if (job) {
        activeSweepInfo.delete(job.jobId);
        jobFractions.delete(job.jobId);
        waiting.unshift(job);
      }
      if (limit > 1) {
        limit = 1;
        clearTimeout(launchTimer);
        launchTimer = undefined;
        const extraWorkers = [...active.entries()].slice(1);
        for (const [ew, ejob] of extraWorkers) {
          active.delete(ew);
          activeSweepInfo.delete(ejob.jobId);
          jobFractions.delete(ejob.jobId);
          waiting.unshift(ejob);
          ew.onmessage = null;
          ew.onerror = null;
          ew.onmessageerror = null;
          ew.terminate();
        }
        activeWorkers = active.size;
        syncWorkersInfo();
        pushActivity('warn', 'Worker fallback', 'Reduced sweep concurrency to 1 worker.');
        onFallback();
        fill();
      } else {
        cleanup();
        onError('Sweep worker stopped unexpectedly.');
      }
    };

    const fill = () => {
      if (localStopped || paused || checking || waiting.length === 0 || active.size >= limit || launchTimer) return;
      const w = createWorker();
      w.onmessage = ({ data }: MessageEvent<RpmSweepWorkerMessage>) => {
        if (localStopped || paused) return;
        if (data.kind === 'error') {
          cleanup();
          onError(data.message);
          return;
        }
        if (data.kind === 'rpmSweepProgress') {
          const frac = data.completed / Math.max(1, data.total);
          jobFractions.set(data.jobId, frac);
          const job = active.get(w);
          if (job) {
            const pt = data.point;
            const nextTxt = data.nextDuty !== undefined ? ` → next ${data.nextDuty}%` : '';
            activeSweepInfo.set(data.jobId, {
              id: data.jobId,
              kind: 'sweep',
              title: jobTitle(job),
              subtitle: pt
                ? `Done ${pt.duty}% (${Math.round(pt.rpm)} RPM)${nextTxt} · ${data.completed}/${data.total}`
                : `${data.completed}/${data.total} steps`,
              progressPct: Math.round(frac * 100),
              metrics: pt
                ? {
                    cpuC: pt.temps.cpu,
                    hotspotC: pt.temps.hotspot,
                    ssdC: pt.temps.ssd,
                    coolantC: pt.temps.coolant,
                    noiseDba: pt.noiseDba,
                    powerW: pt.powerW,
                    score: pt.score,
                    rpmSummary: formatRpmSummary(pt.rpms),
                  }
                : undefined,
            });
            syncWorkersInfo();
          }
          publish(
            `Phase 1/3 · Sweeping RPM knees (${results.length}/${jobs.length} jobs)…`,
            0.15 + totalCompletedFraction() * 0.8,
          );
          return;
        }
        if (data.kind === 'rpmSweepResult') {
          jobFractions.delete(data.jobId);
          activeSweepInfo.delete(data.jobId);
          results.push({ bank: data.bank, workload: data.workload, points: data.points });
          if (data.bank !== null) {
            const baseDuty = baseDutiesByWorkload[data.workload]?.[data.bank] ?? 0;
            const analyzed = analyzeBankWorkloadSweep(data.bank, data.workload, data.points, baseDuty);
            workloadSweeps.push(analyzed);
            liveSweepBanks = [...workloadSweeps];
            pushActivity(
              'sweep',
              `${BANK_SHORT_LABELS[data.bank]} · ${WORKLOAD_PRESETS[data.workload].label}`,
              analyzed.summary,
            );
          }
          if (results.length === jobs.length) {
            cleanup();
            onBatchDone(results);
            return;
          }
          assign(w);
          publish(
            `Phase 1/3 · Sweeping RPM knees (${results.length}/${jobs.length} jobs)…`,
            0.15 + totalCompletedFraction() * 0.8,
          );
        }
      };
      w.onerror = () => handleWorkerFailure(w);
      w.onmessageerror = () => handleWorkerFailure(w);
      assign(w);
      if (!localStopped && !paused && waiting.length > 0 && active.size < limit) {
        launchTimer = setTimeout(() => {
          launchTimer = undefined;
          fill();
        }, 180);
      }
    };

    const startSafetyOrFill = () => {
      if (onSafetyPause) {
        checking = true;
        publish('Phase 1/3 · Running browser responsiveness preflight…', 0.05);
        stopSafety = monitorBenchmarkSafety(
          () => {
            checking = false;
            fill();
          },
          pauseSweepForSafety,
        );
      } else {
        fill();
      }
    };

    activeSweepResume = (nextLimit: number) => {
      if (localStopped) return;
      paused = false;
      limit = benchmarkWorkerLimit(logicalProcessors, nextLimit);
      startSafetyOrFill();
    };

    startSafetyOrFill();
  }

  function seedBaselineFromResult(res: BenchmarkResult) {
    const score = scoreAutoTuneCandidate(
      currentBaseProfile,
      currentBaseProfile,
      res,
      screenStages,
      sweepSummary!,
      request.proximity,
      currentTargets,
      goal,
    );
    baseline = {
      profile: currentBaseProfile,
      result: res,
      score,
      changeSummary: pass === 1 ? 'Original baseline' : `Pass ${pass} baseline`,
      round: 0,
    };
    if (pass === 1) {
      originalScreenBaseline = baseline;
      if (request.targetSuiteId !== 'full') originalTargetBaseline = baseline;
      evaluatedHistory.push({
        id: currentBaseProfile.id,
        pass: 1,
        round: 0,
        operator: 'baseline',
        changeSummary: 'Original baseline',
        rawScore: res.averageScore,
        objective: score.objective,
        noiseMeanDba: res.noiseMeanDba,
        minHeadroomC: res.minHeadroomC ?? 0,
        distance: 0,
        isBaseline: true,
      });
    }
    bestSoFar = baseline;
    elites = [baseline];
    activeCurves = analyzeActiveCurves(currentBaseProfile, currentTargets, res, screenStages, request.inputs);
    currentBestDiff = describeProfileDiff(originalProfile, bestSoFar.profile);
    pushActivity(
      'info',
      `Pass ${pass} baseline: ${res.averageScore.toFixed(2)} [${res.grade}]`,
      `Noise ${res.noiseMeanDba.toFixed(1)} dBA · Margin ${(res.minHeadroomC ?? 0).toFixed(1)} °C`,
    );
    if (pass === 1) {
      roundLog.push({
        pass: 1,
        round: 0,
        bestRawScore: res.averageScore,
        bestObjective: score.objective,
        deltaRawScore: 0,
        sigma,
        candidatesInRound: 1,
        note: 'Baseline',
        noiseMeanDba: res.noiseMeanDba,
        minHeadroomC: res.minHeadroomC,
      });
    }
  }

  function runBaselinePhase() {
    phase = 'baseline';
    mode = undefined;

    if (pass > 1 && request.targetSuiteId !== 'full' && bestVerifiedOnTarget) {
      seedBaselineFromResult(bestVerifiedOnTarget.result);
      runSearchRound(1);
      return;
    }

    roundCandidates = [
      {
        id: currentBaseProfile.id,
        label: currentBaseProfile.label,
        operator: 'baseline',
        changeSummary: pass === 1 ? 'Starting profile baseline' : `Pass ${pass} starting baseline`,
        status: 'running',
        progressPct: 0,
        verdict: 'baseline',
      },
    ];
    activeWorkersInfo = [];
    publish('Phase 2/3 · Benchmarking pass baseline…', 1);

    const metaMap = new Map<string, { title: string; operator?: string }>([
      [currentBaseProfile.id, { title: currentBaseProfile.label, operator: 'baseline' }],
    ]);

    const run = createBenchmarkRun({
      request: {
        inputs: request.inputs,
        profiles: [currentBaseProfile.id],
        customProfiles: dedupProfiles([originalProfile, currentBaseProfile]),
        suiteId: request.targetSuiteId,
        ...(request.targetSuiteId === 'full' ? { stagesOverride: screenStages } : {}),
        speed: request.speed,
        useGpu: request.useGpu,
      },
      logicalProcessors,
      workerLimit,
      createWorker,
      createGpuWorker,
      onProgress: (p) => {
        backend = p.backend;
        checking = p.checking;
        activeWorkers = p.active.length;
        activeWorkersInfo = buildBenchmarkWorkerActivities(p.active, screenStages, request.inputs, metaMap);
        const pct = Math.min(100, Math.round((p.elapsedSec / Math.max(1, p.totalSec)) * 100));
        roundCandidates = roundCandidates.map((c) => ({
          ...c,
          progressPct: pct,
          currentStage: activeWorkersInfo[0]?.subtitle,
        }));
        publish('Phase 2/3 · Benchmarking pass baseline…', 1 + (p.elapsedSec / Math.max(1, p.totalSec)) * 0.5);
      },
      onComplete: ([res]) => {
        activeBenchRun = null;
        activeWorkersInfo = [];
        if (stopped || !res) return;
        seedBaselineFromResult(res);
        runSearchRound(1);
      },
      onFallback: () => {
        pushActivity('warn', 'Worker fallback', 'Reduced benchmark concurrency to 1 worker.');
        onFallback();
      },
      onError: (msg) => {
        activeBenchRun = null;
        if (!stopped) onError(msg);
      },
      onSafetyPause: (msg) => {
        paused = true;
        pushActivity('warn', 'Safety pause triggered', msg);
        onSafetyPause?.(msg);
      },
    });
    if (stopped) return;
    activeBenchRun = run;
    run.start();
  }

  function runSearchRound(nextRound: number) {
    if (stopped) return;
    if (nextRound > depthCfg.rounds) {
      runVerifyPhase();
      return;
    }

    let nextMode: AutoTuneSearchMode = 'explore';
    if (nextRound === 1) {
      nextMode = 'explore';
    } else if (stallCount >= 4 && sigma <= 0.18) {
      const maxReheats = request.depth === 'thorough' ? 3 : request.depth === 'deep' ? 1 : 0;
      if (reheatCount < maxReheats && nextRound <= depthCfg.rounds - 2) {
        reheatCount++;
        sigma = 0.65;
        stallCount = 0;
        nextMode = 'reheat';
        pushActivity('info', `Pass ${pass} · Reheating search radius`, `Expanded radius to 65% (reheat #${reheatCount})`);
      } else {
        runVerifyPhase();
        return;
      }
    } else if (stallCount >= 2 || nextRound >= depthCfg.rounds - 1 || sigma <= 0.28) {
      nextMode = 'polish';
    } else {
      nextMode = sigma >= 0.55 ? 'explore' : 'refine';
    }

    round = nextRound;
    phase = 'search';
    mode = nextMode;
    const proposals = generateCandidateBatch({
      round,
      batchSize: depthCfg.batchSize,
      baseProfile: currentBaseProfile,
      elites,
      sweep: sweepSummary!,
      targets: currentTargets,
      proximity: request.proximity,
      sigma,
      seed: (request.seed ?? 1337) + (pass - 1) * 7919,
      seenSignatures,
      activeCurves,
      operatorStats,
      mode: nextMode,
      goal,
      stages: screenStages,
      checkpointFeedback,
      pass,
      persistentBaseId,
    });

    if (proposals.length === 0) {
      sigma = Math.max(0.12, sigma * 0.5);
      stallCount++;
      pushActivity('info', `Round ${round}/${depthCfg.rounds} skipped`, 'No unseen safe mutations; tightening search radius.');
      runSearchRound(round + 1);
      return;
    }

    const proposalById = new Map(proposals.map((p) => [p.profile.id, p]));
    const metaMap = new Map<string, { title: string; operator?: string }>(
      proposals.map((p, idx) => [p.profile.id, { title: `#${idx + 1} ${p.changeSummary}`, operator: p.operator }]),
    );
    roundCandidates = proposals.map((p, idx) => ({
      id: p.profile.id,
      label: `Cand #${idx + 1}`,
      operator: p.operator,
      changeSummary: p.changeSummary,
      status: 'queued',
      progressPct: 0,
    }));
    activeWorkersInfo = [];
    pushActivity(
      'round',
      `${passPrefix()}Round ${round}/${depthCfg.rounds} (${nextMode})`,
      `Evaluating ${proposals.length} candidates · radius ${Math.round(sigma * 100)}%`,
    );
    publish(`Phase 2/3 · Round ${round}/${depthCfg.rounds} (${proposals.length} candidates)…`, 1 + round - 0.5);

    const run = createBenchmarkRun({
      request: {
        inputs: request.inputs,
        profiles: proposals.map((p) => p.profile.id),
        customProfiles: dedupProfiles([originalProfile, currentBaseProfile, ...proposals.map((p) => p.profile)]),
        suiteId: request.targetSuiteId,
        ...(request.targetSuiteId === 'full' ? { stagesOverride: screenStages } : {}),
        speed: request.speed,
        useGpu: request.useGpu,
      },
      logicalProcessors,
      workerLimit,
      createWorker,
      createGpuWorker,
      onProgress: (p) => {
        backend = p.backend;
        checking = p.checking;
        activeWorkers = p.active.length;
        activeWorkersInfo = buildBenchmarkWorkerActivities(p.active, screenStages, request.inputs, metaMap);

        const activeByProfile = new Map<string, BenchmarkProgress[]>();
        for (const a of p.active) {
          const list = activeByProfile.get(a.profileId);
          if (list) list.push(a);
          else activeByProfile.set(a.profileId, [a]);
        }
        const telById = new Map(p.telemetry.map((t) => [t.profileId, t]));
        roundCandidates = roundCandidates.map((c) => {
          const tel = telById.get(c.id);
          const activeNodes = activeByProfile.get(c.id);
          if (tel?.status === 'complete') {
            return { ...c, status: 'done', progressPct: 100, currentStage: 'Complete' };
          }
          if (activeNodes && activeNodes.length > 0) {
            const pct = Math.min(
              99,
              Math.round(
                activeNodes.reduce((s, n) => s + (n.elapsedSec / Math.max(1, n.totalSec)) * 100, 0) /
                  activeNodes.length,
              ),
            );
            const st = screenStages[activeNodes[0].stage];
            return {
              ...c,
              status: 'running',
              progressPct: pct,
              currentStage: st ? stageLabel(st) : undefined,
            };
          }
          return c;
        });

        publish(
          `Phase 2/3 · Round ${round}/${depthCfg.rounds} (${p.completedCount}/${p.profileCount})…`,
          1 + (round - 1) + p.elapsedSec / Math.max(1, p.totalSec),
        );
      },
      onComplete: (results) => {
        activeBenchRun = null;
        activeWorkersInfo = [];
        if (stopped) return;
        totalRoundsCompleted++;
        totalCandidatesEvaluated += results.length;
        passCandidatesEvaluated += results.length;

        const prevEliteObj = elites[0]?.score.objective ?? -Infinity;
        const evaluated: EvaluatedCandidate[] = results.map((res) => {
          const prop = proposalById.get(res.profileId)!;
          const sc = scoreAutoTuneCandidate(
            prop.profile,
            currentBaseProfile,
            res,
            screenStages,
            sweepSummary!,
            request.proximity,
            currentTargets,
            goal,
          );
          const st = (operatorStats[prop.operator] ??= { attempts: 0, improvements: 0 });
          st.attempts++;
          if (sc.objective > prevEliteObj + 1e-4) st.improvements++;
          if (evaluatedHistory.length < 260) {
            evaluatedHistory.push({
              id: prop.profile.id,
              pass,
              round: totalRoundsCompleted + 1,
              operator: prop.operator,
              changeSummary: prop.changeSummary,
              rawScore: res.averageScore,
              objective: sc.objective,
              noiseMeanDba: res.noiseMeanDba,
              minHeadroomC: res.minHeadroomC ?? 0,
              distance: sc.distance,
            });
          } else {
            evaluatedHistory.splice(1, 1);
            evaluatedHistory.push({
              id: prop.profile.id,
              pass,
              round: totalRoundsCompleted + 1,
              operator: prop.operator,
              changeSummary: prop.changeSummary,
              rawScore: res.averageScore,
              objective: sc.objective,
              noiseMeanDba: res.noiseMeanDba,
              minHeadroomC: res.minHeadroomC ?? 0,
              distance: sc.distance,
            });
          }
          return {
            profile: prop.profile,
            result: res,
            score: sc,
            changeSummary: prop.changeSummary,
            round,
            operator: prop.operator,
          };
        });

        updateDiverseElites(evaluated);

        const prevBestId = bestSoFar!.profile.id;
        const nextBest = selectFinalWinner(baseline!, [bestSoFar!, ...evaluated], goal);
        const improvedThisRound = nextBest.profile.id !== prevBestId;
        bestSoFar = nextBest;

        const refScore = originalScreenBaseline?.result.averageScore ?? baseline!.result.averageScore;
        const evalById = new Map(evaluated.map((e) => [e.profile.id, e]));
        const eliteIds = new Set(elites.map((e) => e.profile.id));
        roundCandidates = roundCandidates.map((c) => {
          const ev = evalById.get(c.id);
          if (!ev) return c;
          return {
            ...c,
            status: 'done',
            progressPct: 100,
            currentStage: 'Scored',
            rawScore: ev.result.averageScore,
            deltaRawScore: ev.result.averageScore - refScore,
            objective: ev.score.objective,
            noiseMeanDba: ev.result.noiseMeanDba,
            minHeadroomC: ev.result.minHeadroomC,
            distance: ev.score.distance,
            verdict:
              ev.profile.id === bestSoFar!.profile.id
                ? 'new-best'
                : eliteIds.has(ev.profile.id)
                  ? 'elite'
                  : 'tested',
          };
        });

        if (improvedThisRound) {
          stallCount = 0;
          sigma = Math.min(1.0, sigma * 1.05);
          activeCurves = analyzeActiveCurves(bestSoFar.profile, currentTargets, bestSoFar.result, screenStages, request.inputs);
          currentBestDiff = describeProfileDiff(originalProfile, bestSoFar.profile);
          pushActivity(
            'best',
            `${passPrefix()}New best: ${bestSoFar.result.averageScore.toFixed(2)} (${bestSoFar.result.averageScore - refScore >= 0 ? '+' : ''}${(bestSoFar.result.averageScore - refScore).toFixed(2)})`,
            `${bestSoFar.changeSummary} · ${bestSoFar.result.noiseMeanDba.toFixed(1)} dBA · ${(bestSoFar.result.minHeadroomC ?? 0).toFixed(1)} °C margin`,
          );
        } else {
          stallCount++;
          sigma = Math.max(0.12, sigma * 0.65);
          pushActivity(
            'round',
            `${passPrefix()}Round ${round} finished (no new best)`,
            `Best remains ${bestSoFar.result.averageScore.toFixed(2)} · tightening radius to ${Math.round(sigma * 100)}%`,
          );
        }

        roundLog.push({
          pass,
          round: totalRoundsCompleted,
          bestRawScore: bestSoFar.result.averageScore,
          bestObjective: bestSoFar.score.objective,
          deltaRawScore: bestSoFar.result.averageScore - refScore,
          sigma,
          candidatesInRound: evaluated.length,
          note: improvedThisRound
            ? `${maxPassesLimit === null || maxPassesLimit > 1 ? `P${pass} ` : ''}New best: ${bestSoFar.changeSummary}`
            : nextMode === 'reheat'
              ? `${maxPassesLimit === null || maxPassesLimit > 1 ? `P${pass} ` : ''}Reheated search radius`
              : `${maxPassesLimit === null || maxPassesLimit > 1 ? `P${pass} ` : ''}No improvement (tightening radius)`,
          noiseMeanDba: bestSoFar.result.noiseMeanDba,
          minHeadroomC: bestSoFar.result.minHeadroomC,
          mode: nextMode,
        });

        if (
          depthCfg.checkpointEvery > 0 &&
          request.targetSuiteId === 'full' &&
          round % depthCfg.checkpointEvery === 0 &&
          bestSoFar.profile.id !== currentBaseProfile.id &&
          bestSoFar.profile.id !== lastCheckpointProfileId
        ) {
          runCheckpointPhase(round + 1);
        } else {
          runSearchRound(round + 1);
        }
      },
      onFallback: () => {
        pushActivity('warn', 'Worker fallback', 'Reduced benchmark concurrency to 1 worker.');
        onFallback();
      },
      onError: (msg) => {
        activeBenchRun = null;
        if (!stopped) onError(msg);
      },
      onSafetyPause: (msg) => {
        paused = true;
        pushActivity('warn', 'Safety pause triggered', msg);
        onSafetyPause?.(msg);
      },
    });
    if (stopped) return;
    activeBenchRun = run;
    run.start();
  }

  function runCheckpointPhase(nextRound: number) {
    phase = 'checkpoint';
    mode = undefined;
    const candidate = bestSoFar!;
    lastCheckpointProfileId = candidate.profile.id;
    const toRun = fullBaseline ? [candidate.profile] : [currentBaseProfile, candidate.profile];
    const fullStages = BENCHMARK_SUITES.full.stages;
    const metaMap = new Map<string, { title: string; operator?: string }>(
      toRun.map((p) => [
        p.id,
        { title: p.id === currentBaseProfile.id ? 'Pass Baseline (41-Stage)' : `Checkpoint: ${candidate.changeSummary}`, operator: candidate.operator },
      ]),
    );
    roundCandidates = toRun.map((p) => ({
      id: p.id,
      label: p.id === currentBaseProfile.id ? 'Baseline' : 'Leader',
      operator: p.id === currentBaseProfile.id ? 'baseline' : (candidate.operator ?? 'checkpoint'),
      changeSummary: p.id === currentBaseProfile.id ? 'Full 41-stage check' : candidate.changeSummary,
      status: 'running',
      progressPct: 0,
    }));
    pushActivity('info', `Round ${round} Full-Suite Checkpoint`, 'Verifying leader across all 41 stages.');
    publish(`Phase 2/3 · Round ${round} Full-Suite Checkpoint…`, 1 + round);

    const run = createBenchmarkRun({
      request: {
        inputs: request.inputs,
        profiles: toRun.map((p) => p.id),
        customProfiles: dedupProfiles([originalProfile, currentBaseProfile, ...toRun]),
        suiteId: 'full',
        speed: request.speed,
        useGpu: request.useGpu,
      },
      logicalProcessors,
      workerLimit,
      createWorker,
      createGpuWorker,
      onProgress: (p) => {
        backend = p.backend;
        checking = p.checking;
        activeWorkers = p.active.length;
        activeWorkersInfo = buildBenchmarkWorkerActivities(p.active, fullStages, request.inputs, metaMap);
        publish(`Phase 2/3 · Round ${round} Full-Suite Checkpoint…`, 1 + round);
      },
      onComplete: (results) => {
        activeBenchRun = null;
        activeWorkersInfo = [];
        if (stopped) return;
        for (const res of results) {
          if (res.profileId === currentBaseProfile.id) {
            fullBaseline = {
              profile: currentBaseProfile,
              result: res,
              score: scoreAutoTuneCandidate(currentBaseProfile, currentBaseProfile, res, fullStages, sweepSummary!, request.proximity, currentTargets, goal),
              changeSummary: pass === 1 ? 'Original baseline' : `Pass ${pass} baseline`,
              round: 0,
            };
            if (pass === 1 && !originalTargetBaseline) originalTargetBaseline = fullBaseline;
          } else {
            const verifiedCand: EvaluatedCandidate = {
              profile: candidate.profile,
              result: res,
              score: scoreAutoTuneCandidate(candidate.profile, currentBaseProfile, res, fullStages, sweepSummary!, request.proximity, currentTargets, goal),
              changeSummary: candidate.changeSummary,
              round: candidate.round,
              operator: candidate.operator,
            };
            fullVerifiedBest = verifiedCand;
            fullVerifiedById.set(candidate.profile.id, verifiedCand);
            if (res.overTargetSec > 0 || res.badFindings.length > 0 || (fullBaseline && res.averageScore < fullBaseline.result.averageScore)) {
              checkpointFeedback = res;
            }
            pushActivity('info', `Checkpoint verified: ${res.averageScore.toFixed(2)} [${res.grade}]`, candidate.changeSummary);
          }
        }
        runSearchRound(nextRound);
      },
      onFallback: () => {
        pushActivity('warn', 'Worker fallback', 'Reduced checkpoint concurrency to 1 worker.');
        onFallback();
      },
      onError: (msg) => {
        activeBenchRun = null;
        if (!stopped) onError(msg);
      },
      onSafetyPause: (msg) => {
        paused = true;
        pushActivity('warn', 'Safety pause triggered', msg);
        onSafetyPause?.(msg);
      },
    });
    if (stopped) return;
    activeBenchRun = run;
    run.start();
  }

  function handlePassVerified(passBase: EvaluatedCandidate, passWinner: EvaluatedCandidate) {
    if (pass === 1 && !originalTargetBaseline) {
      originalTargetBaseline = passBase;
    }
    const origBase = originalTargetBaseline ?? passBase;
    const diffFromPassBase = describeProfileDiff(passBase.profile, passWinner.profile);
    const isDistinct = passWinner.profile.id !== passBase.profile.id && diffFromPassBase.length > 0;

    if (maxPassesLimit === 1) {
      finishWithResult(origBase, isDistinct ? passWinner : origBase, false, true, false);
      return;
    }

    const diffFromOrig = describeProfileDiff(originalProfile, passWinner.profile);
    const diffKey = diffFromOrig.map((d) => `${d.kind}:${d.target}:${d.summary}`).join('|');
    const alreadyVisited = diffKey.length > 0 && visitedPassDiffKeys.has(diffKey);

    const MIN_PASS_SCORE_GAIN = 0.015;
    const fixedFlaw = hasAutoTuneFaultOrFlaw(passBase.result) && !hasAutoTuneFaultOrFlaw(passWinner.result);
    const improvedEnough =
      isDistinct &&
      !alreadyVisited &&
      (fixedFlaw ||
        (goal === 'balanced'
          ? passWinner.result.averageScore >= passBase.result.averageScore + MIN_PASS_SCORE_GAIN ||
            (passWinner.result.averageScore >= passBase.result.averageScore - 1e-4 &&
              passBase.score.diminishingReturnsPenalty - passWinner.score.diminishingReturnsPenalty >= 0.15)
          : passWinner.score.objective >= passBase.score.objective + 0.03));

    const record: AutoTunePassRecord = {
      pass,
      profile: passWinner.profile,
      rawScore: passWinner.result.averageScore,
      objective: passWinner.score.objective,
      deltaFromOriginal: passWinner.result.averageScore - origBase.result.averageScore,
      deltaFromPrevPass: passWinner.result.averageScore - passBase.result.averageScore,
      noiseMeanDba: passWinner.result.noiseMeanDba,
      minHeadroomC: passWinner.result.minHeadroomC,
      diffCount: diffFromOrig.length,
      roundsRun: round,
      candidatesEvaluated: passCandidatesEvaluated,
      promoted: improvedEnough || (pass === 1 && isDistinct && !bestVerifiedOnTarget),
      note: improvedEnough
        ? passWinner.changeSummary
        : pass === 1 && isDistinct
          ? `Marginal gain (${passWinner.changeSummary}) — converged`
          : 'Converged (no further gain)',
    };
    passHistory.push(record);

    if (improvedEnough) {
      if (diffKey) visitedPassDiffKeys.add(diffKey);
      bestVerifiedOnTarget = passWinner;
      currentBaseProfile = passWinner.profile;
      currentBestDiff = diffFromOrig;
      pushActivity(
        'pass',
        `Pass ${pass} promoted (${record.deltaFromOriginal >= 0 ? '+' : ''}${record.deltaFromOriginal.toFixed(2)})`,
        `Auto-loaded into Draft · ${passWinner.changeSummary}`,
      );
      onPassComplete?.(record);
      if (maxPassesLimit === null || pass < maxPassesLimit) {
        startPass(pass + 1);
      } else {
        finishWithResult(origBase, bestVerifiedOnTarget, false, true, false);
      }
    } else {
      if (pass === 1 && isDistinct && !bestVerifiedOnTarget) {
        if (diffKey) visitedPassDiffKeys.add(diffKey);
        bestVerifiedOnTarget = passWinner;
        currentBestDiff = diffFromOrig;
        pushActivity('pass', `Pass 1 promoted (${record.deltaFromOriginal >= 0 ? '+' : ''}${record.deltaFromOriginal.toFixed(2)})`, passWinner.changeSummary);
        onPassComplete?.(record);
      } else {
        pushActivity('info', `Pass ${pass} converged`, 'No further verified gain found.');
      }
      finishWithResult(origBase, bestVerifiedOnTarget ?? origBase, false, true, true);
    }
  }

  function runVerifyPhase() {
    if (request.targetSuiteId !== 'full') {
      const winner = selectFinalWinner(baseline!, [bestSoFar!, ...elites], goal);
      handlePassVerified(baseline!, winner);
      return;
    }

    phase = 'verify';
    mode = undefined;

    const candidateQueue: EvaluatedCandidate[] = [];
    const addCandidate = (c: EvaluatedCandidate | null | undefined) => {
      if (!c || c.profile.id === currentBaseProfile.id) return;
      if (candidateQueue.some((x) => x.profile.id === c.profile.id)) return;
      if (candidateQueue.length < 3) candidateQueue.push(c);
    };

    addCandidate(bestSoFar);
    const bestRawElite = [...elites]
      .filter((e) => e.score.hardPenalty === 0)
      .sort((a, b) => b.result.averageScore - a.result.averageScore)[0];
    addCandidate(bestRawElite);
    for (const e of elites) addCandidate(e);

    const candidateById = new Map(candidateQueue.map((c) => [c.profile.id, c]));
    const alreadyVerified: EvaluatedCandidate[] = [];
    const toVerify: ProfileDefinition[] = [];
    if (!fullBaseline) toVerify.push(currentBaseProfile);

    for (const c of candidateQueue) {
      const cached = fullVerifiedById.get(c.profile.id);
      if (cached) alreadyVerified.push(cached);
      else toVerify.push(c.profile);
    }

    if (toVerify.length === 0) {
      const finalBase = fullBaseline ?? baseline!;
      const finalWinner = alreadyVerified.length > 0
        ? selectFinalWinner(finalBase, alreadyVerified, goal)
        : finalBase;
      handlePassVerified(finalBase, finalWinner);
      return;
    }

    const fullStages = BENCHMARK_SUITES.full.stages;
    const metaMap = new Map<string, { title: string; operator?: string }>(
      toVerify.map((p) => {
        const orig = candidateById.get(p.id);
        return [
          p.id,
          {
            title: p.id === currentBaseProfile.id ? 'Pass Baseline (41-Stage)' : `Verify: ${orig?.changeSummary ?? p.id}`,
            operator: orig?.operator ?? (p.id === currentBaseProfile.id ? 'baseline' : 'verify'),
          },
        ];
      }),
    );
    roundCandidates = toVerify.map((p) => {
      const orig = candidateById.get(p.id);
      return {
        id: p.id,
        label: p.id === currentBaseProfile.id ? 'Baseline' : `Elite (${orig?.round ?? '?'})`,
        operator: orig?.operator ?? 'baseline',
        changeSummary: orig?.changeSummary ?? 'Pass baseline (41-stage)',
        status: 'queued',
        progressPct: 0,
      };
    });
    pushActivity('info', `${passPrefix()}Phase 3 Full-Suite Verification`, `Verifying ${toVerify.length} profile(s) across 41 stages.`);
    publish('Phase 3/3 · Verifying top candidates on Full 41-Stage Suite…', totalWork - 0.5);

    const run = createBenchmarkRun({
      request: {
        inputs: request.inputs,
        profiles: toVerify.map((p) => p.id),
        customProfiles: dedupProfiles([originalProfile, currentBaseProfile, ...toVerify]),
        suiteId: 'full',
        speed: request.speed,
        useGpu: request.useGpu,
      },
      logicalProcessors,
      workerLimit,
      createWorker,
      createGpuWorker,
      onProgress: (p) => {
        backend = p.backend;
        checking = p.checking;
        activeWorkers = p.active.length;
        activeWorkersInfo = buildBenchmarkWorkerActivities(p.active, fullStages, request.inputs, metaMap);
        const telById = new Map(p.telemetry.map((t) => [t.profileId, t]));
        roundCandidates = roundCandidates.map((c) => {
          const tel = telById.get(c.id);
          if (tel?.status === 'complete') return { ...c, status: 'done', progressPct: 100 };
          if (tel?.status === 'running') {
            const pct = tel.snapshot ? Math.min(99, Math.round((tel.snapshot.elapsedSec / Math.max(1, tel.snapshot.totalSec)) * 100)) : c.progressPct;
            return { ...c, status: 'running', progressPct: pct };
          }
          return c;
        });
        publish('Phase 3/3 · Verifying top candidates on Full 41-Stage Suite…', totalWork - 1 + p.elapsedSec / Math.max(1, p.totalSec));
      },
      onComplete: (results) => {
        activeBenchRun = null;
        activeWorkersInfo = [];
        if (stopped) return;
        const verifiedCandidates: EvaluatedCandidate[] = [...alreadyVerified];
        for (const res of results) {
          if (res.profileId === currentBaseProfile.id) {
            fullBaseline = {
              profile: currentBaseProfile,
              result: res,
              score: scoreAutoTuneCandidate(currentBaseProfile, currentBaseProfile, res, fullStages, sweepSummary!, request.proximity, currentTargets, goal),
              changeSummary: pass === 1 ? 'Original baseline' : `Pass ${pass} baseline`,
              round: 0,
            };
            if (pass === 1 && !originalTargetBaseline) originalTargetBaseline = fullBaseline;
          } else {
            const orig = candidateById.get(res.profileId);
            if (!orig) continue;
            verifiedCandidates.push({
              profile: orig.profile,
              result: res,
              score: scoreAutoTuneCandidate(orig.profile, currentBaseProfile, res, fullStages, sweepSummary!, request.proximity, currentTargets, goal),
              changeSummary: orig.changeSummary,
              round: orig.round,
              operator: orig.operator,
            });
          }
        }
        if (fullVerifiedBest && !verifiedCandidates.some((v) => v.profile.id === fullVerifiedBest!.profile.id)) {
          verifiedCandidates.push(fullVerifiedBest);
        }
        const finalBase = fullBaseline ?? baseline!;
        const finalWinner = selectFinalWinner(finalBase, verifiedCandidates, goal);
        handlePassVerified(finalBase, finalWinner);
      },
      onFallback: () => {
        pushActivity('warn', 'Worker fallback', 'Reduced verification concurrency to 1 worker.');
        onFallback();
      },
      onError: (msg) => {
        activeBenchRun = null;
        if (!stopped) onError(msg);
      },
      onSafetyPause: (msg) => {
        paused = true;
        pushActivity('warn', 'Safety pause triggered', msg);
        onSafetyPause?.(msg);
      },
    });
    if (stopped) return;
    activeBenchRun = run;
    run.start();
  }

  return {
    start() {
      if (stopped) return;
      startPass(1);
    },
    stopAndKeepBest() {
      if (stopped) return;
      activeSweepCancel?.();
      activeSweepCancel = null;
      activeBenchRun?.cancel();
      activeBenchRun = null;
      if (bestVerifiedOnTarget && originalTargetBaseline) {
        if (
          request.targetSuiteId === 'full' &&
          originalScreenBaseline &&
          baseline &&
          bestSoFar &&
          bestSoFar.profile.id !== baseline.profile.id &&
          bestSoFar.score.objective > baseline.score.objective
        ) {
          finishWithResult(originalScreenBaseline, bestSoFar, true, false, false);
        } else {
          finishWithResult(originalTargetBaseline, bestVerifiedOnTarget, true, true, false);
        }
      } else if (baseline && bestSoFar) {
        if (fullBaseline && fullVerifiedBest && fullVerifiedBest.profile.id === bestSoFar.profile.id) {
          finishWithResult(fullBaseline, selectFinalWinner(fullBaseline, [fullVerifiedBest], goal), true, true, false);
        } else {
          finishWithResult(baseline, selectFinalWinner(baseline, [bestSoFar, ...elites], goal), true, request.targetSuiteId !== 'full', false);
        }
      } else {
        stopped = true;
        onError('Auto-Tune stopped before baseline evaluation completed.');
      }
    },
    resume(nextLimit = 1) {
      if (stopped || !paused) return;
      paused = false;
      workerLimit = nextLimit;
      pushActivity('info', 'Resumed Auto-Tune', `Continuing with ${nextLimit} worker(s).`);
      if (activeBenchRun) activeBenchRun.resume(nextLimit);
      else activeSweepResume?.(nextLimit);
    },
    cancel() {
      stopped = true;
      activeSweepCancel?.();
      activeSweepCancel = null;
      activeBenchRun?.cancel();
      activeBenchRun = null;
    },
  };
}

export function createAutoTuneVerifyRun({
  baseProfile,
  candidateProfile,
  inputs,
  targetSuiteId,
  speed,
  useGpu,
  sweepSummary,
  proximity,
  goal = 'balanced',
  priorRoundLog = [],
  priorRoundsCompleted = 0,
  priorCandidatesEvaluated = 1,
  priorPassHistory = [],
  priorPassesCompleted = 1,
  priorEvaluatedHistory = [],
  logicalProcessors,
  workerLimit,
  createWorker,
  createGpuWorker,
  onProgress,
  onComplete,
  onFallback,
  onError,
  onSafetyPause,
}: {
  baseProfile: ProfileDefinition;
  candidateProfile: ProfileDefinition;
  inputs: SimulationInputs;
  targetSuiteId: BenchmarkSuiteId;
  speed: BenchmarkSpeed;
  useGpu: boolean;
  sweepSummary: RpmSweepSummary;
  proximity: AutoTuneProximityId;
  goal?: AutoTuneGoalId;
  priorRoundLog?: AutoTuneRoundLogEntry[];
  priorRoundsCompleted?: number;
  priorCandidatesEvaluated?: number;
  priorPassHistory?: AutoTunePassRecord[];
  priorPassesCompleted?: number;
  priorEvaluatedHistory?: AutoTuneCandidatePoint[];
  logicalProcessors: number;
  workerLimit?: number;
  createWorker: () => WorkerLike;
  createGpuWorker?: () => WorkerLike;
  onProgress: (pct: number, detail?: AutoTuneVerifyProgress) => void;
  onComplete: (result: AutoTuneFinalResult) => void;
  onFallback: () => void;
  onError: (message: string) => void;
  onSafetyPause?: (message: string) => void;
}) {
  const startedAt = performance.now();
  const targets = extractTunableTargets(baseProfile);
  const stages = BENCHMARK_SUITES[targetSuiteId].stages;
  const metaMap = new Map<string, { title: string; operator?: string }>([
    [baseProfile.id, { title: `Baseline · ${baseProfile.label}`, operator: 'baseline' }],
    [candidateProfile.id, { title: `Auto-Tuned · ${candidateProfile.label}`, operator: 'verify' }],
  ]);

  const run = createBenchmarkRun({
    request: {
      inputs,
      profiles: [baseProfile.id, candidateProfile.id],
      customProfiles: dedupProfiles([baseProfile, candidateProfile]),
      suiteId: targetSuiteId,
      speed,
      useGpu,
    },
    logicalProcessors,
    workerLimit,
    createWorker,
    createGpuWorker,
    onProgress: (p) => {
      const pct = Math.min(100, Math.floor((p.elapsedSec / Math.max(1, p.totalSec)) * 100));
      onProgress(pct, {
        pct,
        activeWorkersInfo: buildBenchmarkWorkerActivities(p.active, stages, inputs, metaMap),
        elapsedWallMs: performance.now() - startedAt,
      });
    },
    onComplete: (results) => {
      const baseRes = results.find((r) => r.profileId === baseProfile.id) ?? results[0];
      const candRes = results.find((r) => r.profileId === candidateProfile.id) ?? results[1] ?? baseRes;
      const baseline: EvaluatedCandidate = {
        profile: baseProfile,
        result: baseRes,
        score: scoreAutoTuneCandidate(baseProfile, baseProfile, baseRes, stages, sweepSummary, proximity, targets, goal),
        changeSummary: 'Original baseline',
        round: 0,
      };
      const cand: EvaluatedCandidate = {
        profile: candidateProfile,
        result: candRes,
        score: scoreAutoTuneCandidate(candidateProfile, baseProfile, candRes, stages, sweepSummary, proximity, targets, goal),
        changeSummary: 'Verified tuned profile',
        round: priorRoundsCompleted,
      };
      const winner = selectFinalWinner(baseline, [cand], goal);
      const diff = describeProfileDiff(baseProfile, winner.profile);
      onComplete({
        baseProfile,
        tunedProfile: winner.profile,
        baseline,
        winner,
        improved: winner.profile.id !== baseProfile.id && diff.length > 0,
        stoppedEarly: false,
        verifiedOnTargetSuite: true,
        targetSuiteId,
        goal,
        sweepSummary,
        diff,
        roundLog: [...priorRoundLog],
        roundsCompleted: priorRoundsCompleted,
        candidatesEvaluated: priorCandidatesEvaluated,
        passesCompleted: priorPassesCompleted,
        converged: false,
        passHistory: [...priorPassHistory],
        evaluatedHistory: [...priorEvaluatedHistory],
        wallMs: performance.now() - startedAt,
      });
    },
    onFallback,
    onError,
    onSafetyPause,
  });

  return {
    start: () => run.start(),
    resume: (limit = 1) => run.resume(limit),
    cancel: () => run.cancel(),
  };
}
