import type { ProfileDefinition, ProfileId } from '@/lib/fanProfiles';
import {
  BENCHMARK_PROGRESS_MS,
  BENCHMARK_SPEEDS,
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
import { monitorBenchmarkSafety, type SafetyPressureLevel } from './benchmarkSafety';
import { MAX_GPU_SLOTS } from './gpuThermalSolver';

const WORKER_START_INTERVAL_MS = 180;
const HIGH_CONCURRENCY_START_INTERVAL_MS = 350;
const GPU_DISPOSE_GRACE_MS = 150;
export const BENCHMARK_THREAD_SHARE = 0.5;
// Explicit picks may oversubscribe the CPU, so the ceiling is fixed; Auto still tracks the hardware.
export const BENCHMARK_MAX_WORKERS = 15;

export function effectiveWorkerDuty(
  speed: BenchmarkSpeed,
  workerCount: number,
  logicalProcessors: number,
): number {
  const baseDuty = BENCHMARK_SPEEDS[speed].workerDuty;
  const cores = Number.isFinite(logicalProcessors) && logicalProcessors >= 1 ? logicalProcessors : 1;
  const workers = Math.max(1, Math.floor(workerCount));
  const budget = cores <= 2 ? 1 : Math.max(1, Math.min(cores - 2, cores * 0.5));
  return Math.max(0.2, Math.min(baseDuty, budget / workers));
}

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

function disposeGpuWorker(hub: BenchmarkWorker, immediate: boolean) {
  hub.onerror = null;
  hub.onmessageerror = null;
  if (immediate) {
    hub.onmessage = null;
    hub.terminate();
    return;
  }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    hub.onmessage = null;
    hub.terminate();
  };
  const timer = setTimeout(finish, GPU_DISPOSE_GRACE_MS);
  hub.onmessage = ({ data }: MessageEvent<{ kind?: string }>) => {
    if (data?.kind === 'disposed') finish();
  };
  try {
    hub.postMessage({ kind: 'dispose' });
  } catch {
    finish();
  }
}

export interface SharedWorkerPool {
  acquire(useGpu: boolean): { worker: BenchmarkWorker; hasGpuSlot: boolean };
  takePendingPort(worker: BenchmarkWorker): MessagePort | undefined;
  release(worker: BenchmarkWorker, healthy: boolean): void;
  disableGpu(immediateHubTerminate?: boolean): void;
  broadcastThrottle(scale: number): void;
  drainAndReset(disableGpuAfter?: boolean): void;
  dispose(immediate?: boolean): void;
  getBackend(): 'starting' | 'gpu' | 'cpu';
  onBackendChange(listener: ((backend: 'gpu' | 'cpu') => void) | undefined): void;
}

export function createSharedWorkerPool({
  createWorker,
  createGpuWorker,
  maxGpuSlots = MAX_GPU_SLOTS,
}: {
  createWorker: () => BenchmarkWorker;
  createGpuWorker?: () => BenchmarkWorker;
  maxGpuSlots?: number;
}): SharedWorkerPool {
  const cappedMaxGpuSlots = Math.max(1, Math.min(MAX_GPU_SLOTS, Math.floor(maxGpuSlots)));
  const idle: BenchmarkWorker[] = [];
  const inUse = new Set<BenchmarkWorker>();
  const workerSlots = new Map<BenchmarkWorker, number>();
  const attachedWorkers = new WeakSet<BenchmarkWorker>();
  const pendingPorts = new Map<BenchmarkWorker, MessagePort>();
  const freeSlots: number[] = [];
  let nextSlotId = 0;
  let gpuHub: BenchmarkWorker | undefined;
  let gpuDisabled = !createGpuWorker;
  let backend: 'starting' | 'gpu' | 'cpu' = createGpuWorker ? 'starting' : 'cpu';
  let backendListener: ((backend: 'gpu' | 'cpu') => void) | undefined;
  let disposed = false;

  const closePendingPort = (worker: BenchmarkWorker) => {
    const port = pendingPorts.get(worker);
    if (!port) return;
    pendingPorts.delete(worker);
    try {
      port.close();
    } catch {
      // Ignore close errors.
    }
  };

  const releaseHub = (immediate: boolean) => {
    if (gpuHub) {
      disposeGpuWorker(gpuHub, immediate);
      gpuHub = undefined;
    }
    for (const worker of [...pendingPorts.keys()]) closePendingPort(worker);
    workerSlots.clear();
    freeSlots.length = 0;
    nextSlotId = 0;
  };

  const disableGpu = (immediateHubTerminate = false) => {
    const wasActive = !gpuDisabled || backend !== 'cpu' || Boolean(gpuHub);
    gpuDisabled = true;
    backend = 'cpu';
    releaseHub(immediateHubTerminate);
    for (const worker of [...inUse, ...idle]) {
      try {
        worker.postMessage({ kind: 'gpuDisabled' });
      } catch {
        // Ignore closed workers.
      }
    }
    if (wasActive) backendListener?.('cpu');
  };

  const ensureGpuHub = () => {
    if (disposed || gpuDisabled || !createGpuWorker || gpuHub) return;
    try {
      const hub = createGpuWorker();
      gpuHub = hub;
      hub.onmessage = ({ data }: MessageEvent<{ kind?: string; backend?: 'gpu' | 'cpu' }>) => {
        if (data?.kind !== 'backend') return;
        if (data.backend === 'gpu') {
          if (backend !== 'gpu') {
            backend = 'gpu';
            backendListener?.('gpu');
          }
        } else {
          disableGpu(false);
        }
      };
      hub.onerror = (event) => {
        event?.preventDefault?.();
        disableGpu(true);
      };
      hub.onmessageerror = () => disableGpu(true);
      hub.postMessage({ kind: 'init', maxSlots: cappedMaxGpuSlots });
    } catch {
      disableGpu(true);
    }
  };

  return {
    acquire(useGpu: boolean) {
      const worker = idle.pop() ?? createWorker();
      inUse.add(worker);
      if (useGpu && !gpuDisabled && createGpuWorker && typeof MessageChannel !== 'undefined') {
        ensureGpuHub();
        if (gpuHub && !attachedWorkers.has(worker) && (freeSlots.length > 0 || nextSlotId < cappedMaxGpuSlots)) {
          const slotId = freeSlots.pop() ?? nextSlotId++;
          try {
            const channel = new MessageChannel();
            workerSlots.set(worker, slotId);
            attachedWorkers.add(worker);
            pendingPorts.set(worker, channel.port2);
            gpuHub.postMessage({ kind: 'attach', slotId, port: channel.port1 }, [channel.port1]);
          } catch {
            disableGpu(true);
          }
        }
      }
      return { worker, hasGpuSlot: workerSlots.has(worker) };
    },
    takePendingPort(worker: BenchmarkWorker) {
      const port = pendingPorts.get(worker);
      if (port) pendingPorts.delete(worker);
      return port;
    },
    release(worker: BenchmarkWorker, healthy: boolean) {
      inUse.delete(worker);
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      if (healthy && !disposed) {
        idle.push(worker);
        return;
      }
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
      closePendingPort(worker);
      worker.terminate();
    },
    disableGpu,
    broadcastThrottle(scale: number) {
      for (const worker of inUse) {
        try {
          worker.postMessage({ kind: 'throttle', scale });
        } catch {
          // Ignore closed workers.
        }
      }
    },
    drainAndReset(disableGpuAfter = false) {
      for (const worker of [...inUse, ...idle]) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        closePendingPort(worker);
        worker.terminate();
      }
      inUse.clear();
      idle.length = 0;
      releaseHub(false);
      if (disableGpuAfter) {
        gpuDisabled = true;
        backend = 'cpu';
      }
    },
    dispose(immediate = false) {
      if (disposed) return;
      disposed = true;
      for (const worker of [...inUse, ...idle]) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        closePendingPort(worker);
        worker.terminate();
      }
      inUse.clear();
      idle.length = 0;
      releaseHub(immediate);
    },
    getBackend() {
      return backend;
    },
    onBackendChange(listener: ((backend: 'gpu' | 'cpu') => void) | undefined) {
      backendListener = listener;
    },
  };
}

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

export interface BenchmarkProgressCheckpoint {
  completedResults: BenchmarkResult[];
  partialReadings?: Partial<Record<ProfileId, (BenchmarkReading | null)[]>>;
}

export function createBenchmarkRun({ request, logicalProcessors, workerLimit, workerPool, createWorker, createGpuWorker, initialCheckpoint, onProgress, onCheckpoint, onComplete, onFallback, onError, onSafetyPause }: {
  request: BenchmarkRequest;
  logicalProcessors: number;
  workerLimit?: number;
  workerPool?: SharedWorkerPool;
  createWorker: () => BenchmarkWorker;
  createGpuWorker?: () => BenchmarkWorker;
  initialCheckpoint?: BenchmarkProgressCheckpoint;
  onProgress: (progress: BenchmarkRunProgress) => void;
  onCheckpoint?: (checkpoint: BenchmarkProgressCheckpoint) => void;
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
  const allJobs = buildBenchmarkJobs(profiles, stages, stageOffsets, scenarios);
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

  if (initialCheckpoint) {
    for (const res of initialCheckpoint.completedResults) {
      if (profiles.includes(res.profileId)) {
        results.set(res.profileId, res);
      }
    }
    if (splitByScenario && initialCheckpoint.partialReadings) {
      for (const profileId of profiles) {
        if (results.has(profileId)) continue;
        const savedReadings = initialCheckpoint.partialReadings[profileId];
        if (!Array.isArray(savedReadings)) continue;
        const target = profileReadings.get(profileId)!;
        for (let i = 0; i < Math.min(savedReadings.length, stages.length); i++) {
          if (savedReadings[i]) target[i] = savedReadings[i] ?? undefined;
        }
      }
    }
  }

  const waiting: BenchmarkJob[] = [];
  for (const job of allJobs) {
    let done = results.has(job.profileId);
    if (!done && job.isSlice && splitByScenario) {
      const readings = profileReadings.get(job.profileId);
      if (readings) {
        let allPresent = true;
        for (let i = job.stageStart; i < job.stageEnd; i++) {
          if (!readings[i]) {
            allPresent = false;
            break;
          }
        }
        if (allPresent) done = true;
      }
    }
    if (done) {
      completedWorkSec += job.durationSec;
    } else {
      waiting.push(job);
    }
  }
  const totalJobCount = waiting.length;

  if (initialCheckpoint && splitByScenario) {
    for (const profileId of profiles) {
      if (results.has(profileId)) {
        profileRemainingSlices.set(profileId, 0);
        continue;
      }
      const remainingCount = waiting.filter((j) => j.profileId === profileId).length;
      profileRemainingSlices.set(profileId, remainingCount);
      if (remainingCount === 0) {
        const readings = profileReadings.get(profileId);
        if (readings && readings.length === stages.length && readings.every((r) => r !== undefined)) {
          results.set(profileId, summarizeBenchmarkProfile(profileId, readings as BenchmarkReading[], stages, request.thermalLimits));
        }
      }
    }
  }
  let limit = benchmarkWorkerLimit(logicalProcessors, workerLimit);
  let gpuRequested = request.useGpu === true && benchmarkSupportsGpu(request.suiteId, request.speed);
  const ownsPool = !workerPool;
  const pool = workerPool ?? createSharedWorkerPool({
    createWorker,
    createGpuWorker,
    maxGpuSlots: Math.min(limit, MAX_GPU_SLOTS),
  });
  const workerBackends = new Map<BenchmarkWorker, 'gpu' | 'cpu'>();
  let backend: BenchmarkRunProgress['backend'] = gpuRequested
    ? (createGpuWorker ? (pool.getBackend() === 'cpu' ? 'cpu' : pool.getBackend()) : 'starting')
    : 'cpu';
  let launchTimer: ReturnType<typeof setTimeout> | undefined;
  let stopMonitor: (() => void) | undefined;
  let speed = request.speed ?? '4x';
  let checking = false;
  let paused = false;
  let started = false;
  let stopped = false;
  let lastReport = -Infinity;

  pool.onBackendChange(
    gpuRequested
      ? (next) => {
          if (stopped) return;
          if (next === 'cpu') {
            gpuRequested = false;
            backend = 'cpu';
          } else if (backend !== 'gpu') {
            backend = 'gpu';
          }
          publishProgress(true);
        }
      : undefined,
  );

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

  function disableGpu() {
    if (!gpuRequested && backend === 'cpu') return;
    gpuRequested = false;
    backend = 'cpu';
    pool.disableGpu(false);
    publishProgress(true);
  }

  function removeWorker(worker: BenchmarkWorker, healthy = false) {
    active.delete(worker);
    workerBackends.delete(worker);
    pool.release(worker, healthy);
  }

  function cancel() {
    stopped = true;
    clearTimeout(launchTimer);
    stopMonitor?.();
    pool.onBackendChange(undefined);
    for (const worker of [...active.keys()]) removeWorker(worker, false);
    if (ownsPool) pool.dispose(false);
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
    for (const worker of [...active.keys()]) active.delete(worker);
    workerBackends.clear();
    pool.drainAndReset(true);
    gpuRequested = false;
    backend = 'cpu';
    speed = '1x';
    publishProgress(true);
    onSafetyPause?.(message);
  }

  function startWithChecks() {
    if (onSafetyPause) {
      checking = true;
      stopMonitor = monitorBenchmarkSafety(
        () => {
          checking = false;
          fillWorkers();
          publishProgress(true);
        },
        pauseForSafety,
        (level: SafetyPressureLevel) => {
          if (stopped || paused || active.size === 0) return;
          const scale = level === 'high' ? 0.45 : level === 'elevated' ? 0.7 : 1;
          pool.broadcastThrottle(scale);
        },
      );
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

  function assignJob(worker: BenchmarkWorker, hasGpuSlot = false) {
    const job = waiting.shift();
    if (job === undefined) {
      removeWorker(worker, true);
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
    const gpuPort = pool.takePendingPort(worker);
    const effectiveConcurrency = Math.max(1, Math.min(limit, totalJobCount));
    const allowGpu = gpuRequested && backend !== 'cpu' && (!createGpuWorker || hasGpuSlot);
    const payload: BenchmarkRequest = {
      ...request,
      speed,
      workerDuty: effectiveWorkerDuty(speed, effectiveConcurrency, logicalProcessors),
      workerCount: effectiveConcurrency,
      profiles: [job.profileId],
      customProfiles: jobProfiles.length > 0 ? jobProfiles : undefined,
      useGpu: allowGpu,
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
      if (!createGpuWorker) {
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
        results.set(job.profileId, summarizeBenchmarkProfile(job.profileId, assembled as BenchmarkReading[], stages, request.thermalLimits));
      }
    } else {
      completedWorkSec += job.durationSec;
      results.set(result.profileId, result);
    }

    if (results.size === profiles.length) {
      if (!ownsPool) {
        for (const w of [...active.keys()]) removeWorker(w, true);
      }
      cancel();
      onComplete(profiles.map((profileId) => results.get(profileId)!));
      return;
    }

    if (onCheckpoint) {
      const partialReadings: Partial<Record<ProfileId, (BenchmarkReading | null)[]>> = {};
      if (splitByScenario) {
        for (const [pid, readings] of profileReadings.entries()) {
          if (results.has(pid)) continue;
          if (readings.some((r) => r !== undefined)) {
            partialReadings[pid] = readings.map((r) => r ?? null);
          }
        }
      }
      onCheckpoint({
        completedResults: profiles
          .map((pid) => results.get(pid))
          .filter((r): r is BenchmarkResult => r !== undefined),
        ...(Object.keys(partialReadings).length > 0 ? { partialReadings } : {}),
      });
    }
    assignJob(worker, workerBackends.get(worker) !== 'cpu');
    publishProgress(true);
  }

  function fillWorkers() {
    if (stopped || paused || checking || waiting.length === 0 || active.size >= limit || launchTimer !== undefined) return;
    let acquired: { worker: BenchmarkWorker; hasGpuSlot: boolean };
    try {
      acquired = pool.acquire(gpuRequested && backend !== 'cpu');
    } catch {
      reduceToOne('The benchmark worker could not start.');
      fillWorkers();
      return;
    }
    const { worker, hasGpuSlot } = acquired;
    worker.onmessage = ({ data }: MessageEvent<BenchmarkMessage>) => handleMessage(worker, data);
    worker.onerror = (event) => {
      event.preventDefault();
      workerFailed(worker, 'The benchmark worker stopped unexpectedly.');
    };
    worker.onmessageerror = () => workerFailed(worker, 'The benchmark results could not be read.');
    assignJob(worker, hasGpuSlot);
    if (!stopped && waiting.length > 0 && active.size < limit && launchTimer === undefined) {
      const staggerMs = active.size < 6 ? WORKER_START_INTERVAL_MS : HIGH_CONCURRENCY_START_INTERVAL_MS;
      launchTimer = setTimeout(() => {
        launchTimer = undefined;
        fillWorkers();
        publishProgress(true);
      }, staggerMs);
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
      if (results.size === profiles.length) {
        cancel();
        onComplete(profiles.map((profileId) => results.get(profileId)!));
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
