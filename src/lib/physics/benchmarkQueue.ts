import type { ProfileDefinition, ProfileId } from '@/lib/fanProfiles';
import {
  BENCHMARK_PROGRESS_MS,
  BENCHMARK_SUITES,
  estimateStageSliceWork,
  partitionBenchmarkScenarios,
  simulatedStageSeconds,
  summarizeBenchmarkProfile,
  type BenchmarkMessage,
  type BenchmarkProgress,
  type BenchmarkReading,
  type BenchmarkRequest,
  type BenchmarkResult,
  type BenchmarkSpeed,
  type BenchmarkStage,
  type BenchmarkSuiteId,
} from './benchmark';
import { monitorBenchmarkSafety } from './benchmarkSafety';

const WORKER_START_INTERVAL_MS = 180;
export const BENCHMARK_THREAD_SHARE = 0.75;
// Explicit picks may oversubscribe the CPU, so the ceiling is fixed; Auto still tracks the hardware.
export const BENCHMARK_MAX_WORKERS = 15;

export function benchmarkMaxWorkers(logicalProcessors: number): number {
  return Number.isFinite(logicalProcessors) && logicalProcessors >= 1 ? BENCHMARK_MAX_WORKERS : 1;
}

export function benchmarkWorkerLimit(logicalProcessors: number, workerLimit?: number): number {
  if (workerLimit !== undefined && Number.isFinite(workerLimit) && workerLimit >= 1) {
    return Math.min(Math.floor(workerLimit), benchmarkMaxWorkers(logicalProcessors));
  }
  return Number.isFinite(logicalProcessors)
    ? Math.min(BENCHMARK_MAX_WORKERS, Math.max(1, Math.floor(logicalProcessors * BENCHMARK_THREAD_SHARE)))
    : 1;
}

export function benchmarkWorkerOptions(logicalProcessors: number): ('auto' | number)[] {
  const max = benchmarkMaxWorkers(logicalProcessors);
  const counts: number[] = [];
  for (let n = 1; n <= max; n *= 2) counts.push(n);
  if (counts.at(-1) !== max) counts.push(max);
  return ['auto', ...counts];
}

export function benchmarkSupportsGpu(_suiteId?: BenchmarkSuiteId, _speed?: BenchmarkSpeed): boolean {
  return true;
}

export interface BenchmarkProfileTelemetry {
  profileId: ProfileId;
  status: 'queued' | 'running' | 'complete';
  snapshot: BenchmarkProgress | undefined;
}

export interface BenchmarkRunProgress {
  backend: 'starting' | 'gpu' | 'cpu';
  checking: boolean;
  elapsedSec: number;
  totalSec: number;
  profileCount: number;
  completedCount: number;
  active: BenchmarkProgress[];
  telemetry: BenchmarkProfileTelemetry[];
}

type BenchmarkWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>;

interface BenchmarkJob {
  id: string;
  profileId: ProfileId;
  profileOrder: number;
  stageStart: number;
  stageEnd: number;
  durationSec: number;
  workCost: number;
  isSlice: boolean;
}

interface ActiveWorkerJob {
  job: BenchmarkJob;
  progress: BenchmarkProgress;
}

function buildBenchmarkJobs(
  profiles: readonly ProfileId[],
  stages: readonly BenchmarkStage[],
  stageOffsets: readonly number[],
  scenarios: ReturnType<typeof partitionBenchmarkScenarios>,
): BenchmarkJob[] {
  if (scenarios.length < 2) {
    const secondsPerProfile = stageOffsets[stages.length];
    return profiles.map((profileId, profileOrder) => ({
      id: profileId,
      profileId,
      profileOrder,
      stageStart: 0,
      stageEnd: stages.length,
      durationSec: secondsPerProfile,
      workCost: 0,
      isSlice: false,
    }));
  }
  return profiles
    .flatMap((profileId, profileOrder) =>
      scenarios.map((scenario, scenarioIndex) => {
        const stageStart = scenario.indices[0];
        const stageEnd = scenario.indices.at(-1)! + 1;
        return {
          id: `${profileId}:${scenarioIndex}`,
          profileId,
          profileOrder,
          stageStart,
          stageEnd,
          durationSec: stageOffsets[stageEnd] - stageOffsets[stageStart],
          workCost: estimateStageSliceWork(stages.slice(stageStart, stageEnd)),
          isSlice: true,
        };
      }),
    )
    .sort((a, b) => b.workCost - a.workCost || a.profileOrder - b.profileOrder || a.stageStart - b.stageStart);
}

export function createBenchmarkRun({ request, logicalProcessors, workerLimit, createWorker, createGpuWorker, onProgress, onComplete, onFallback, onError, onSafetyPause }: {
  request: BenchmarkRequest;
  logicalProcessors: number;
  workerLimit?: number;
  createWorker: () => BenchmarkWorker;
  createGpuWorker?: () => BenchmarkWorker;
  onProgress: (progress: BenchmarkRunProgress) => void;
  onComplete: (results: BenchmarkResult[]) => void;
  onFallback: () => void;
  onError: (message: string) => void;
  onSafetyPause?: (message: string) => void;
}) {
  const profiles = [...new Set(request.profiles)];
  const definitions = new Map(request.customProfiles?.map((profile) => [profile.id, profile]));
  const stages = request.stagesOverride ?? BENCHMARK_SUITES[request.suiteId ?? 'full'].stages;
  const stageDurations = stages.map(simulatedStageSeconds);
  const stageOffsets = [0];
  for (const duration of stageDurations) stageOffsets.push(stageOffsets.at(-1)! + duration);
  const secondsPerProfile = stageOffsets[stages.length];
  const scenarios = partitionBenchmarkScenarios(stages);
  const splitByScenario = scenarios.length >= 2;
  const waiting = buildBenchmarkJobs(profiles, stages, stageOffsets, scenarios);
  const active = new Map<BenchmarkWorker, ActiveWorkerJob>();
  const latest = new Map<ProfileId, { jobId: string; progress: BenchmarkProgress }>();
  const profileReadings = new Map<ProfileId, (BenchmarkReading | undefined)[]>();
  const profileRemainingSlices = new Map<ProfileId, number>();
  if (splitByScenario) {
    for (const profileId of profiles) {
      profileReadings.set(profileId, new Array<BenchmarkReading | undefined>(stages.length));
      profileRemainingSlices.set(profileId, scenarios.length);
    }
  }
  const results = new Map<ProfileId, BenchmarkResult>();
  let completedWorkSec = 0;
  let limit = benchmarkWorkerLimit(logicalProcessors, workerLimit);
  let gpuRequested = request.useGpu === true && benchmarkSupportsGpu(request.suiteId, request.speed);
  let gpuHub: BenchmarkWorker | undefined;
  let nextSlotId = 0;
  const freeSlots: number[] = [];
  const workerSlots = new Map<BenchmarkWorker, number>();
  const pendingPorts = new Map<BenchmarkWorker, MessagePort>();
  const workerBackends = new Map<BenchmarkWorker, 'gpu' | 'cpu'>();
  let backend: BenchmarkRunProgress['backend'] = gpuRequested ? 'starting' : 'cpu';
  let launchTimer: ReturnType<typeof setTimeout> | undefined;
  let stopMonitor: (() => void) | undefined;
  let speed = request.speed;
  let checking = false;
  let paused = false;
  let started = false;
  let stopped = false;
  let lastReport = -Infinity;

  function hasActiveJobId(jobId: string): boolean {
    for (const entry of active.values()) {
      if (entry.job.id === jobId) return true;
    }
    return false;
  }

  function publishProgress(force = false) {
    const now = performance.now();
    if (stopped || (!force && now - lastReport < BENCHMARK_PROGRESS_MS)) return;
    lastReport = now;
    const running = [...active.values()];
    const activeProfiles = new Set(running.map(({ job }) => job.profileId));
    const activeElapsed = running.reduce((sum, { job, progress }) => {
      const stageIndex = Math.max(job.stageStart, Math.min(job.stageEnd - 1, progress.stage));
      const sliceOffset = stageOffsets[stageIndex] - stageOffsets[job.stageStart];
      return sum + sliceOffset + Math.min(progress.stageElapsedSec, stageDurations[stageIndex]);
    }, 0);
    onProgress({
      backend,
      checking,
      elapsedSec: completedWorkSec + activeElapsed,
      totalSec: profiles.length * secondsPerProfile,
      profileCount: profiles.length,
      completedCount: results.size,
      active: running.map(({ progress }) => progress),
      telemetry: profiles.map((profileId) => ({
        profileId,
        status: results.has(profileId) ? 'complete' : activeProfiles.has(profileId) ? 'running' : 'queued',
        snapshot: latest.get(profileId)?.progress,
      })),
    });
  }

  function releaseGpuHub() {
    if (gpuHub) {
      gpuHub.onmessage = null;
      gpuHub.onerror = null;
      gpuHub.onmessageerror = null;
      try {
        gpuHub.postMessage({ kind: 'dispose' });
      } catch {
        // Ignore postMessage errors on shutdown.
      }
      gpuHub.terminate();
      gpuHub = undefined;
    }
    for (const port of pendingPorts.values()) {
      try {
        port.close();
      } catch {
        // Ignore close errors.
      }
    }
    pendingPorts.clear();
    workerSlots.clear();
    freeSlots.length = 0;
    nextSlotId = 0;
  }

  function disableGpu() {
    if (!gpuRequested && backend === 'cpu' && !gpuHub) return;
    gpuRequested = false;
    backend = 'cpu';
    releaseGpuHub();
    for (const worker of active.keys()) {
      try {
        worker.postMessage({ kind: 'gpuDisabled' });
      } catch {
        // Ignore closed workers.
      }
    }
    publishProgress(true);
  }

  function removeWorker(worker: BenchmarkWorker) {
    active.delete(worker);
    workerBackends.delete(worker);
    const slotId = workerSlots.get(worker);
    if (slotId !== undefined) {
      workerSlots.delete(worker);
      freeSlots.push(slotId);
      if (gpuHub) {
        try {
          gpuHub.postMessage({ kind: 'detach', slotId });
        } catch {
          // Ignore postMessage errors on shutdown.
        }
      }
    }
    const pendingPort = pendingPorts.get(worker);
    if (pendingPort) {
      pendingPorts.delete(worker);
      try {
        pendingPort.close();
      } catch {
        // Ignore close errors.
      }
    }
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
  }

  function cancel() {
    stopped = true;
    clearTimeout(launchTimer);
    stopMonitor?.();
    for (const worker of active.keys()) removeWorker(worker);
    releaseGpuHub();
  }

  function clearJobTelemetry(job: BenchmarkJob) {
    if (latest.get(job.profileId)?.jobId === job.id) latest.delete(job.profileId);
  }

  function pauseForSafety(message: string) {
    paused = true;
    checking = false;
    clearTimeout(launchTimer);
    launchTimer = undefined;
    const interrupted = [...active.values()].map(({ job }) => job);
    waiting.unshift(...interrupted);
    for (const job of interrupted) clearJobTelemetry(job);
    for (const worker of active.keys()) removeWorker(worker);
    releaseGpuHub();
    gpuRequested = false;
    backend = 'cpu';
    speed = '1x';
    publishProgress(true);
    onSafetyPause?.(message);
  }

  function startWithChecks() {
    if (onSafetyPause) {
      checking = true;
      stopMonitor = monitorBenchmarkSafety(() => {
        checking = false;
        fillWorkers();
        publishProgress(true);
      }, pauseForSafety);
    } else {
      fillWorkers();
    }
    publishProgress(true);
  }

  function fail(message: string) {
    cancel();
    onError(message);
  }

  function reduceToOne(message: string) {
    if (limit === 1) {
      fail(message);
      return;
    }
    limit = 1;
    clearTimeout(launchTimer);
    launchTimer = undefined;
    // Keep the job with the most completed simulation time and requeue the other jobs.
    const [, ...interrupted] = [...active].sort(([, a], [, b]) => b.progress.elapsedSec - a.progress.elapsedSec);
    for (const [worker, entry] of interrupted) {
      removeWorker(worker);
      clearJobTelemetry(entry.job);
    }
    waiting.unshift(...interrupted.map(([, entry]) => entry.job));
    onFallback();
  }

  function workerFailed(worker: BenchmarkWorker, message: string) {
    const entry = active.get(worker);
    if (!entry) return;
    const retryOnCpu = backend !== 'cpu';
    if (retryOnCpu) disableGpu();
    removeWorker(worker);
    clearJobTelemetry(entry.job);
    waiting.unshift(entry.job);
    if (retryOnCpu && limit === 1) onFallback();
    else reduceToOne(message);
    fillWorkers();
    publishProgress(true);
  }

  function assignJob(worker: BenchmarkWorker) {
    const job = waiting.shift();
    if (job === undefined) {
      removeWorker(worker);
      return;
    }

    active.set(worker, {
      job,
      progress: {
        profileId: job.profileId,
        profileIndex: 0,
        profileCount: 1,
        elapsedSec: 0,
        totalSec: job.durationSec,
        stage: job.stageStart,
        stageCount: stages.length,
        stageElapsedSec: 0,
        samples: [],
      },
    });

    const definition = definitions.get(job.profileId);
    const jobProfiles: ProfileDefinition[] = [];
    if (definition) {
      const seenIds = new Set<string>();
      let curr: ProfileDefinition | undefined = definition;
      for (let hop = 0; hop < 5 && curr && !seenIds.has(curr.id); hop++) {
        seenIds.add(curr.id);
        jobProfiles.push(curr);
        curr = curr.baseProfileId ? definitions.get(curr.baseProfileId) : undefined;
      }
    }
    const gpuPort = pendingPorts.get(worker);
    if (gpuPort) pendingPorts.delete(worker);
    const payload: BenchmarkRequest = {
      ...request,
      speed,
      profiles: [job.profileId],
      customProfiles: jobProfiles.length > 0 ? jobProfiles : undefined,
      useGpu: gpuRequested && backend !== 'cpu',
      ...(gpuPort ? { gpuPort } : {}),
      ...(job.isSlice ? { stageRange: [job.stageStart, job.stageEnd] as const } : {}),
    };
    try {
      if (gpuPort) {
        worker.postMessage(payload, [gpuPort]);
      } else {
        worker.postMessage(payload);
      }
    } catch {
      if (gpuPort) {
        try {
          gpuPort.close();
        } catch {
          // Ignore close errors.
        }
      }
      workerFailed(worker, 'The benchmark worker could not start a profile.');
    }
  }

  function handleMessage(worker: BenchmarkWorker, data: BenchmarkMessage) {
    const entry = active.get(worker);
    if (!entry) return;
    const { job } = entry;

    if (data.kind === 'backend') {
      if (!gpuHub) {
        workerBackends.set(worker, data.backend);
        const states = [...workerBackends.values()];
        const nextBackend: BenchmarkRunProgress['backend'] = states.includes('gpu')
          ? 'gpu'
          : states.length > 0 && states.every((s) => s === 'cpu')
            ? 'cpu'
            : backend;
        if (nextBackend === 'cpu') gpuRequested = false;
        if (backend !== nextBackend) {
          backend = nextBackend;
          publishProgress(true);
        }
      }
      return;
    }
    if (data.kind === 'progress') {
      if (data.profileId !== job.profileId || data.stage < job.stageStart || data.stage >= job.stageEnd) return;
      entry.progress = data;
      if (data.samples.length > 0) {
        const current = latest.get(data.profileId);
        if (!current || current.jobId === job.id || !hasActiveJobId(current.jobId)) {
          latest.set(data.profileId, { jobId: job.id, progress: data });
        }
      }
      publishProgress();
      return;
    }
    if (data.kind === 'error') {
      fail(data.message);
      return;
    }

    const [result] = data.results;
    if (data.results.length !== 1 || result.profileId !== job.profileId) {
      workerFailed(worker, 'The benchmark worker returned an unexpected result.');
      return;
    }

    if (job.isSlice) {
      const expectedCount = job.stageEnd - job.stageStart;
      if (!Array.isArray(result.readings) || result.readings.length !== expectedCount) {
        workerFailed(worker, 'The benchmark worker returned an incomplete scenario result.');
        return;
      }
      const assembled = profileReadings.get(job.profileId)!;
      for (let i = 0; i < expectedCount; i++) assembled[job.stageStart + i] = result.readings[i];
      const remaining = profileRemainingSlices.get(job.profileId)! - 1;
      profileRemainingSlices.set(job.profileId, remaining);
      completedWorkSec += job.durationSec;
      if (remaining === 0) {
        results.set(job.profileId, summarizeBenchmarkProfile(job.profileId, assembled as BenchmarkReading[], stages));
      }
    } else {
      completedWorkSec += job.durationSec;
      results.set(result.profileId, result);
    }

    if (results.size === profiles.length) {
      cancel();
      onComplete(profiles.map((profileId) => results.get(profileId)!));
      return;
    }
    assignJob(worker);
    publishProgress(true);
  }

  function ensureGpuHub() {
    if (!gpuRequested || !createGpuWorker || gpuHub) return;
    try {
      const hub = createGpuWorker();
      gpuHub = hub;
      hub.onmessage = ({ data }: MessageEvent<{ kind: 'backend'; backend: 'gpu' | 'cpu' }>) => {
        if (data?.kind !== 'backend') return;
        if (data.backend === 'gpu') {
          if (backend !== 'gpu') {
            backend = 'gpu';
            publishProgress(true);
          }
        } else {
          disableGpu();
        }
      };
      hub.onerror = (event) => {
        event.preventDefault();
        disableGpu();
      };
      hub.onmessageerror = () => disableGpu();
      hub.postMessage({ kind: 'init', maxSlots: limit });
    } catch {
      disableGpu();
    }
  }

  function fillWorkers() {
    if (stopped || paused || checking || waiting.length === 0 || active.size >= limit || launchTimer !== undefined) return;
    ensureGpuHub();
    let worker: BenchmarkWorker;
    try {
      worker = createWorker();
    } catch {
      reduceToOne('The benchmark worker could not start.');
      fillWorkers();
      return;
    }

    if (gpuRequested && gpuHub && typeof MessageChannel !== 'undefined') {
      const slotId = freeSlots.pop() ?? nextSlotId++;
      try {
        const channel = new MessageChannel();
        workerSlots.set(worker, slotId);
        pendingPorts.set(worker, channel.port2);
        gpuHub.postMessage({ kind: 'attach', slotId, port: channel.port1 }, [channel.port1]);
      } catch {
        disableGpu();
      }
    }
    worker.onmessage = ({ data }: MessageEvent<BenchmarkMessage>) => handleMessage(worker, data);
    worker.onerror = (event) => {
      event.preventDefault();
      workerFailed(worker, 'The benchmark worker stopped unexpectedly.');
    };
    worker.onmessageerror = () => workerFailed(worker, 'The benchmark results could not be read.');
    assignJob(worker);
    if (!stopped && waiting.length > 0 && active.size < limit && launchTimer === undefined) {
      launchTimer = setTimeout(() => {
        launchTimer = undefined;
        fillWorkers();
        publishProgress(true);
      }, WORKER_START_INTERVAL_MS);
    }
  }

  return {
    start() {
      if (started || stopped) return;
      started = true;
      if (profiles.length === 0) {
        cancel();
        onComplete([]);
        return;
      }
      startWithChecks();
    },
    resume(workerLimit = 1) {
      if (stopped || !paused) return;
      limit = benchmarkWorkerLimit(logicalProcessors, workerLimit);
      paused = false;
      startWithChecks();
    },
    cancel,
  };
}
