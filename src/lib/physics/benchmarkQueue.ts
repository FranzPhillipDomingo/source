import type { ProfileId } from '@/lib/fanProfiles';
import {
  BENCHMARK_PROGRESS_MS,
  BENCHMARK_SUITES,
  totalBenchmarkSeconds,
  type BenchmarkMessage,
  type BenchmarkProgress,
  type BenchmarkRequest,
  type BenchmarkResult,
} from './benchmark';

export const BENCHMARK_THREAD_SHARE = 0.75;

export function benchmarkWorkerLimit(logicalProcessors: number): number {
  return Number.isFinite(logicalProcessors) ? Math.max(1, Math.floor(logicalProcessors * BENCHMARK_THREAD_SHARE)) : 1;
}

export interface BenchmarkProfileTelemetry {
  profileId: ProfileId;
  status: 'queued' | 'running' | 'complete';
  snapshot: BenchmarkProgress | undefined;
}

export interface BenchmarkRunProgress {
  elapsedSec: number;
  totalSec: number;
  profileCount: number;
  completedCount: number;
  active: BenchmarkProgress[];
  telemetry: BenchmarkProfileTelemetry[];
}

type BenchmarkWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>;

export function createBenchmarkRun({ request, logicalProcessors, createWorker, onProgress, onComplete, onFallback, onError }: {
  request: BenchmarkRequest;
  logicalProcessors: number;
  createWorker: () => BenchmarkWorker;
  onProgress: (progress: BenchmarkRunProgress) => void;
  onComplete: (results: BenchmarkResult[]) => void;
  onFallback: () => void;
  onError: (message: string) => void;
}) {
  const profiles = [...new Set(request.profiles)];
  const definitions = new Map(request.customProfiles?.map((profile) => [profile.id, profile]));
  const waiting = [...profiles];
  const active = new Map<BenchmarkWorker, BenchmarkProgress>();
  const latest = new Map<ProfileId, BenchmarkProgress>();
  const results = new Map<ProfileId, BenchmarkResult>();
  const stages = BENCHMARK_SUITES[request.suiteId ?? 'full'].stages;
  const secondsPerProfile = totalBenchmarkSeconds(stages);
  let limit = benchmarkWorkerLimit(logicalProcessors);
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
      elapsedSec: results.size * secondsPerProfile + running.reduce((sum, progress) => sum + progress.elapsedSec, 0),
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
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    worker.terminate();
  }

  function cancel() {
    stopped = true;
    for (const worker of active.keys()) removeWorker(worker);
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
    removeWorker(worker);
    latest.delete(job.profileId);
    waiting.unshift(job.profileId);
    reduceToOne(message);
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
        profiles: [profileId],
        customProfiles: definition ? [definition] : undefined,
      } satisfies BenchmarkRequest);
    } catch {
      workerFailed(worker, 'The benchmark worker could not start a profile.');
    }
  }

  function handleMessage(worker: BenchmarkWorker, data: BenchmarkMessage) {
    const job = active.get(worker);
    if (!job) return;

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
    while (!stopped && waiting.length > 0 && active.size < limit) {
      let worker: BenchmarkWorker;
      try {
        worker = createWorker();
      } catch {
        reduceToOne('The benchmark worker could not start.');
        continue;
      }

      worker.onmessage = ({ data }: MessageEvent<BenchmarkMessage>) => handleMessage(worker, data);
      worker.onerror = (event) => {
        event.preventDefault();
        workerFailed(worker, 'The benchmark worker stopped unexpectedly.');
      };
      worker.onmessageerror = () => workerFailed(worker, 'The benchmark results could not be read.');
      assignProfile(worker);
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
      fillWorkers();
      publishProgress(true);
    },
    cancel,
  };
}
