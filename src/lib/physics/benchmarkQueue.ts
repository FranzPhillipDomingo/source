import type { ProfileId } from '@/lib/fanProfiles';
import {
  BENCHMARK_PROGRESS_MS,
  BENCHMARK_SUITES,
  simulatedStageSeconds,
  type BenchmarkMessage,
  type BenchmarkProgress,
  type BenchmarkRequest,
  type BenchmarkResult,
  type BenchmarkSpeed,
  type BenchmarkSuiteId,
} from './benchmark';
import { monitorBenchmarkSafety } from './benchmarkSafety';

const WORKER_START_INTERVAL_MS = 180;
export const BENCHMARK_THREAD_SHARE = 0.75;

export function benchmarkMaxWorkers(logicalProcessors: number): number {
  return Number.isFinite(logicalProcessors) ? Math.max(1, Math.floor(logicalProcessors) - 1) : 1;
}

export function benchmarkWorkerLimit(logicalProcessors: number, workerLimit?: number): number {
  if (workerLimit !== undefined && Number.isFinite(workerLimit) && workerLimit >= 1) {
    return Math.min(Math.floor(workerLimit), benchmarkMaxWorkers(logicalProcessors));
  }
  return Number.isFinite(logicalProcessors)
    ? Math.max(1, Math.floor(logicalProcessors * BENCHMARK_THREAD_SHARE))
    : 1;
}

export function benchmarkWorkerOptions(logicalProcessors: number): ('auto' | number)[] {
  const max = benchmarkMaxWorkers(logicalProcessors);
  const counts: number[] = [];
  for (let n = 1; n <= max; n *= 2) counts.push(n);
  if (counts.at(-1) !== max) counts.push(max);
  return ['auto', ...counts];
}

export function benchmarkSupportsGpu(suiteId?: BenchmarkSuiteId, speed?: BenchmarkSpeed): boolean {
  // Sustained stages repeat short ticks, each requiring a GPU readback.
  return suiteId !== 'sustained' || speed !== 'instant';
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

export function createBenchmarkRun({ request, logicalProcessors, workerLimit, createWorker, onProgress, onComplete, onFallback, onError, onSafetyPause }: {
  request: BenchmarkRequest;
  logicalProcessors: number;
  workerLimit?: number;
  createWorker: () => BenchmarkWorker;
  onProgress: (progress: BenchmarkRunProgress) => void;
  onComplete: (results: BenchmarkResult[]) => void;
  onFallback: () => void;
  onError: (message: string) => void;
  onSafetyPause?: (message: string) => void;
}) {
  const profiles = [...new Set(request.profiles)];
  const definitions = new Map(request.customProfiles?.map((profile) => [profile.id, profile]));
  const waiting = [...profiles];
  const active = new Map<BenchmarkWorker, BenchmarkProgress>();
  const latest = new Map<ProfileId, BenchmarkProgress>();
  const results = new Map<ProfileId, BenchmarkResult>();
  const stages = BENCHMARK_SUITES[request.suiteId ?? 'full'].stages;
  const stageDurations = stages.map(simulatedStageSeconds);
  const stageOffsets = [0];
  for (const duration of stageDurations) stageOffsets.push(stageOffsets.at(-1)! + duration);
  const secondsPerProfile = stageOffsets[stages.length];
  let limit = benchmarkWorkerLimit(logicalProcessors, workerLimit);
  let gpuRequested = request.useGpu === true && benchmarkSupportsGpu(request.suiteId, request.speed);
  let gpuWorker: BenchmarkWorker | undefined;
  let backend: BenchmarkRunProgress['backend'] = gpuRequested ? 'starting' : 'cpu';
  let launchTimer: ReturnType<typeof setTimeout> | undefined;
  let stopMonitor: (() => void) | undefined;
  let speed = request.speed;
  let checking = false;
  let paused = false;
  let started = false;
  let stopped = false;
  let lastReport = -Infinity;

  function publishProgress(force = false) {
    const now = performance.now();
    if (stopped || (!force && now - lastReport < BENCHMARK_PROGRESS_MS)) return;
    lastReport = now;
    const running = [...active.values()];
    const activeProfiles = new Set(running.map((profile) => profile.profileId));
    onProgress({
      backend,
      checking,
      elapsedSec: results.size * secondsPerProfile + running.reduce((sum, progress) =>
        sum + stageOffsets[progress.stage] + Math.min(progress.stageElapsedSec, stageDurations[progress.stage]), 0),
      totalSec: profiles.length * secondsPerProfile,
      profileCount: profiles.length,
      completedCount: results.size,
      active: running,
      telemetry: profiles.map((profileId) => ({
        profileId,
        status: results.has(profileId) ? 'complete' : activeProfiles.has(profileId) ? 'running' : 'queued',
        snapshot: latest.get(profileId),
      })),
    });
  }

  function removeWorker(worker: BenchmarkWorker) {
    active.delete(worker);
    if (worker === gpuWorker) {
      gpuWorker = undefined;
      backend = 'cpu';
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
  }

  function pauseForSafety(message: string) {
    paused = true;
    checking = false;
    clearTimeout(launchTimer);
    launchTimer = undefined;
    const interrupted = [...active.values()].map(({ profileId }) => profileId);
    waiting.unshift(...interrupted);
    for (const profileId of interrupted) latest.delete(profileId);
    for (const worker of active.keys()) removeWorker(worker);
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
    // Keep the profile with the most completed simulation time and requeue the other jobs.
    const [, ...interrupted] = [...active].sort(([, a], [, b]) => b.elapsedSec - a.elapsedSec);
    for (const [worker, job] of interrupted) {
      removeWorker(worker);
      latest.delete(job.profileId);
    }
    waiting.unshift(...interrupted.map(([, job]) => job.profileId));
    onFallback();
  }

  function workerFailed(worker: BenchmarkWorker, message: string) {
    const job = active.get(worker);
    if (!job) return;
    const retryOnCpu = worker === gpuWorker && backend !== 'cpu';
    removeWorker(worker);
    latest.delete(job.profileId);
    waiting.unshift(job.profileId);
    if (retryOnCpu && limit === 1) onFallback();
    else reduceToOne(message);
    fillWorkers();
    publishProgress(true);
  }

  function assignProfile(worker: BenchmarkWorker) {
    const profileId = waiting.shift();
    if (profileId === undefined) {
      removeWorker(worker);
      return;
    }

    active.set(worker, {
      profileId,
      profileIndex: 0,
      profileCount: 1,
      elapsedSec: 0,
      totalSec: secondsPerProfile,
      stage: 0,
      stageCount: stages.length,
      stageElapsedSec: 0,
      samples: [],
    });

    const definition = definitions.get(profileId);
    try {
      worker.postMessage({
        ...request,
        speed,
        profiles: [profileId],
        customProfiles: definition ? [definition] : undefined,
        useGpu: worker === gpuWorker && backend !== 'cpu',
      } satisfies BenchmarkRequest);
    } catch {
      workerFailed(worker, 'The benchmark worker could not start a profile.');
    }
  }

  function handleMessage(worker: BenchmarkWorker, data: BenchmarkMessage) {
    const job = active.get(worker);
    if (!job) return;

    if (data.kind === 'backend') {
      if (worker === gpuWorker && backend !== data.backend) {
        backend = data.backend;
        publishProgress(true);
      }
      return;
    }
    if (data.kind === 'progress') {
      if (data.profileId !== job.profileId) return;
      active.set(worker, data);
      if (data.samples.length > 0) latest.set(data.profileId, data);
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

    results.set(result.profileId, result);
    if (results.size === profiles.length) {
      cancel();
      onComplete(profiles.map((profileId) => results.get(profileId)!));
      return;
    }
    assignProfile(worker);
    publishProgress(true);
  }

  function fillWorkers() {
    if (stopped || paused || checking || waiting.length === 0 || active.size >= limit || launchTimer !== undefined) return;
    let worker: BenchmarkWorker;
    try {
      worker = createWorker();
    } catch {
      reduceToOne('The benchmark worker could not start.');
      fillWorkers();
      return;
    }

    if (gpuRequested) {
      gpuRequested = false;
      gpuWorker = worker;
    }
    worker.onmessage = ({ data }: MessageEvent<BenchmarkMessage>) => handleMessage(worker, data);
    worker.onerror = (event) => {
      event.preventDefault();
      workerFailed(worker, 'The benchmark worker stopped unexpectedly.');
    };
    worker.onmessageerror = () => workerFailed(worker, 'The benchmark results could not be read.');
    assignProfile(worker);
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
