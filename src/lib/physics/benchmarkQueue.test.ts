import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { benchmarkMaxWorkers, benchmarkWorkerLimit, benchmarkWorkerOptions, createBenchmarkRun, effectiveWorkerDuty, type BenchmarkRunProgress } from './benchmarkQueue';
import { MAX_GPU_SLOTS } from './gpuThermalSolver';
import { BENCHMARK_SUITES, partitionBenchmarkScenarios, STANDARD_BENCHMARK_STAGES, totalBenchmarkSeconds, type BenchmarkMessage, type BenchmarkProgress, type BenchmarkReading, type BenchmarkRequest, type BenchmarkResult } from './benchmark';
import { DEFAULT_UNCERTAINTIES, type CFDMetrics } from './cfdSolver';

const request: BenchmarkRequest = {
  inputs: {
    profileId: 'alpha4',
    ambientC: 25,
    cpuWatts: 22,
    gpuWatts: 18,
    gpuZeroRpm: true,
    uncertainties: DEFAULT_UNCERTAINTIES,
    faults: { loseCpuSensor: false, loseGpuSensor: false, stallTopFans: false, stallBottomFans: false, burstActive: false },
  },
  profiles: ['alpha4', 'main', 'amateur', 'basic'],
  speed: '4x',
};

function fakeWorker() {
  return {
    postMessage: vi.fn<(message: BenchmarkRequest) => void>(),
    terminate: vi.fn(),
    onmessage: null as Worker['onmessage'],
    onerror: null as Worker['onerror'],
    onmessageerror: null as Worker['onmessageerror'],
  };
}

const standardSeconds = totalBenchmarkSeconds(STANDARD_BENCHMARK_STAGES);

function setup({ createWorker, createGpuWorker, logicalProcessors = 4, profiles = request.profiles, suiteId = 'standard', speed = request.speed, workerLimit, useGpu, onSafetyPause }: {
  createWorker?: () => ReturnType<typeof fakeWorker>;
  createGpuWorker?: () => ReturnType<typeof fakeWorker>;
  logicalProcessors?: number;
  profiles?: string[];
  suiteId?: BenchmarkRequest['suiteId'];
  speed?: BenchmarkRequest['speed'];
  workerLimit?: number;
  useGpu?: boolean;
  onSafetyPause?: (message: string) => void;
} = {}) {
  const workers: ReturnType<typeof fakeWorker>[] = [];
  const onProgress = vi.fn<(progress: BenchmarkRunProgress) => void>();
  const onComplete = vi.fn<(results: BenchmarkResult[]) => void>();
  const onFallback = vi.fn();
  const onError = vi.fn();
  const run = createBenchmarkRun({
    request: { ...request, profiles, suiteId, speed, useGpu },
    logicalProcessors,
    workerLimit,
    createWorker: () => {
      const worker = createWorker ? createWorker() : fakeWorker();
      workers.push(worker);
      return worker;
    },
    createGpuWorker,
    onProgress,
    onComplete,
    onFallback,
    onError,
    onSafetyPause,
  });
  const assigned = (index: number) => workers[index].postMessage.mock.calls.map(([job]) => job.profiles[0]);
  const send = (index: number, data: BenchmarkMessage) => {
    workers[index].onmessage?.call(workers[index] as unknown as Worker, { data } as MessageEvent);
  };
  const stageCount = BENCHMARK_SUITES[suiteId ?? 'standard'].stages.length;
  const report = (index: number, overrides: Partial<BenchmarkProgress> = {}) => {
    const job = workers[index].postMessage.mock.lastCall![0];
    const profileId = job.profiles[0];
    const data: BenchmarkMessage = {
      kind: 'progress', profileId, profileIndex: 0, profileCount: 1,
      stage: job.stageRange?.[0] ?? 0, stageCount, stageElapsedSec: 9, elapsedSec: 9, totalSec: standardSeconds,
      samples: [{ profileId, metrics: {} as CFDMetrics }],
      ...overrides,
    };
    send(index, data);
    return data;
  };
  const stubReading = (score = 75): BenchmarkReading => ({
    coolantStartC: 28, caseAirStartC: 26, caseShellStartC: 26,
    caseShellPeakC: 30, caseAirPeakC: 32, psuPeakC: 34,
    caseAirTailC: 28, caseShellTailC: 27, psuTailC: 30,
    caseAirRiseMeanC: 2, heatSoakClimbC: 3,
    score, subScores: { thermal: score, acousticPower: score, airflowDust: score, stability: score, heatSoak: score },
    overTargetSec: 0, thermalViolationDegSec: 0, lowMarginSec: 0,
    heatJ: 1000, coolingJ: 100, noiseMeanDba: 30, noisePeakDba: 35,
    dustIngressMg: 0.01, unfilteredIntakeCfmMean: 0.1, maxNegativePressurePa: 0.2,
    stagnantHotPctMean: 1, recirculationMeanC: 0.5, backflowCfmMean: 0, bypassPctMean: 2,
    rpmReversals: 0, rpmJitterPerMin: 0.1, fanStallSec: 0, fanZeroCycles: 0,
    unsafeFallbackSec: 0, seriesInterferenceSec: 0, burstWasteRpm: 0,
    cpuStartC: 54, hotspotStartC: 40, cpuSwitchPeakC: 60, hotspotSwitchPeakC: 55,
    cpuSwitchEndC: 58, hotspotSwitchEndC: 52, cpuPeakC: 70, hotspotPeakC: 68,
    edgePeakC: 60, vramPeakC: 64, ssdPeakC: 45, dimmPeakC: 42, coolantPeakC: 32,
    cpuTailC: 55, hotspotTailC: 42, coolantTailC: 29, issues: [],
  });
  const finish = (index: number, readingScore = 75) => {
    const job = workers[index].postMessage.mock.lastCall![0];
    const profileId = job.profiles[0];
    const readings = job.stageRange
      ? Array.from({ length: job.stageRange[1] - job.stageRange[0] }, () => stubReading(readingScore))
      : undefined;
    const result = { profileId, ...(readings ? { readings } : {}) } as BenchmarkResult;
    send(index, { kind: 'complete', results: [result] });
  };
  return { run, workers, onProgress, onComplete, onFallback, onError, assigned, send, report, finish };
}

describe('benchmark workers', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    ['gamingMarathon', '4x', 2, 1],
    ['gamingMarathon1080p', '4x', 8, 4],
    ['gamingMarathon', '4x', 16, 8],
    ['full', '4x', 16, 8],
    ['standard', 'instant', 16, 8],
  ] as const)('defaults %s (%s) on %i threads to 50%% (%i workers)', (suiteId, speed, logicalProcessors, expected) => {
    const profiles = Array.from({ length: 16 }, (_, index) => `profile-${index}`);
    const { run, workers } = setup({ suiteId, speed, logicalProcessors, profiles });
    run.start();
    expect(workers).toHaveLength(1);
    vi.advanceTimersByTime(2_000);
    expect(workers).toHaveLength(expected);
    run.cancel();
    expect(workers.every((worker) => worker.terminate.mock.calls.length === 1)).toBe(true);
  });

  it('rounds the 50% auto budget down with at least one worker and caps explicit limits', () => {
    expect([16, 8, 7, 4, 3, 2, 1, 0, NaN].map((threads) => benchmarkWorkerLimit(threads))).toEqual([8, 4, 3, 2, 1, 1, 1, 1, 1]);
    expect([16, 8, 7, 4, 3, 2, 1, 0, NaN].map(benchmarkMaxWorkers)).toEqual([15, 15, 15, 15, 15, 15, 15, 1, 1]);
    expect(benchmarkWorkerLimit(16, 999)).toBe(15);
    expect(benchmarkWorkerLimit(16, 2.8)).toBe(2);
    expect(benchmarkWorkerLimit(16, NaN)).toBe(8);
    expect(benchmarkWorkerLimit(8, 15)).toBe(15);
  });

  it('builds power-of-two worker options up to the 15-thread ceiling', () => {
    expect(benchmarkWorkerOptions(1)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(2)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(3)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(4)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(8)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(9)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(16)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(17)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(24)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(32)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(NaN)).toEqual(['auto', 1]);
  });

  it.each([[3, 3], [16, 6]])('honors the explicit cap of 6 for %i selected profiles', (count, expected) => {
    const profiles = Array.from({ length: count }, (_, index) => `profile-${index}`);
    const { run, workers } = setup({ logicalProcessors: 16, profiles, workerLimit: 6 });
    run.start();
    vi.advanceTimersByTime(2_000);
    expect(workers).toHaveLength(expected);
    run.cancel();
  });

  it('reuses each worker as it becomes free and reports results in the original order', () => {
    const { run, workers, onComplete, onProgress, assigned, finish } = setup();
    run.start();
    vi.advanceTimersByTime(200);
    expect(workers).toHaveLength(2);
    expect(assigned(0)).toEqual(['alpha4']);
    expect(assigned(1)).toEqual(['main']);
    finish(1);
    expect(assigned(1)).toEqual(['main', 'amateur']);
    expect(onProgress.mock.lastCall?.[0]).toMatchObject({ completedCount: 1, elapsedSec: standardSeconds, totalSec: 4 * standardSeconds });
    finish(0);
    expect(assigned(0)).toEqual(['alpha4', 'basic']);
    finish(0);
    finish(1);
    expect(workers).toHaveLength(2);
    expect(workers.every((worker) => worker.terminate.mock.calls.length === 1)).toBe(true);
    expect(onComplete.mock.lastCall?.[0].map((r) => r.profileId)).toEqual(request.profiles);
  });

  it('retains each profile’s latest telemetry through stage changes and completion', () => {
    const { run, onProgress, report, finish } = setup();
    run.start();
    vi.advanceTimersByTime(300);
    expect(onProgress.mock.lastCall?.[0].telemetry.map(({ status }) => status)).toEqual(['running', 'running', 'queued', 'queued']);

    const first = report(0);
    const second = report(1, { stage: 1, elapsedSec: 20, stageElapsedSec: 5 });
    report(1, { stage: 2, elapsedSec: 35, stageElapsedSec: 0, samples: [] });
    finish(0);

    expect(onProgress.mock.lastCall?.[0].telemetry).toEqual([
      { profileId: 'alpha4', status: 'complete', snapshot: first },
      { profileId: 'main', status: 'running', snapshot: second },
      { profileId: 'amateur', status: 'running', snapshot: undefined },
      { profileId: 'basic', status: 'queued', snapshot: undefined },
    ]);
    run.cancel();
  });

  it('keeps the furthest-along worker and retries the other profiles after a pool failure', () => {
    const { run, workers, onProgress, onComplete, onFallback, assigned, report, finish } = setup({ logicalProcessors: 4, workerLimit: 3 });
    run.start();
    vi.advanceTimersByTime(400);
    finish(1);
    report(0, { elapsedSec: 2 });
    const survivor = report(2);
    const second = workers[1];
    second.onerror?.call(second as unknown as Worker, { preventDefault() {} } as ErrorEvent);
    expect(onFallback).toHaveBeenCalledOnce();
    expect(second.terminate).toHaveBeenCalledOnce();
    expect(workers[0].terminate).toHaveBeenCalledOnce();
    expect(onProgress.mock.lastCall?.[0]).toMatchObject({ completedCount: 1, active: [{ profileId: 'amateur' }] });
    expect(onProgress.mock.lastCall?.[0].telemetry[0]).toMatchObject({ status: 'queued', snapshot: undefined });
    expect(onProgress.mock.lastCall?.[0].telemetry[2]).toMatchObject({ status: 'running', snapshot: survivor });
    finish(2);
    finish(2);
    finish(2);
    expect(assigned(2)).toEqual(['amateur', 'alpha4', 'basic']);
    expect(workers).toHaveLength(3);
    expect(onComplete.mock.lastCall?.[0].map((r) => r.profileId)).toEqual(request.profiles);
  });

  it('stops after a worker also fails to start in single-worker mode', () => {
    const createWorker = vi.fn(() => { throw new Error('Worker unavailable'); });
    const { run, onProgress, onError, onFallback } = setup({ createWorker });
    run.start();
    expect(createWorker).toHaveBeenCalledTimes(2);
    expect(onFallback).toHaveBeenCalledOnce();
    expect(onError).toHaveBeenCalledOnce();
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('terminates all workers on cancel and ignores queued messages', () => {
    const { run, workers, onComplete, onProgress } = setup();
    run.start();
    const lateMessage = workers[0].onmessage;
    run.cancel();
    vi.advanceTimersByTime(2_000);
    lateMessage?.call(workers[0] as unknown as Worker, { data: { kind: 'complete', results: [{ profileId: 'alpha4' }] } } as MessageEvent);
    expect(workers.every((worker) => worker.terminate.mock.calls.length === 1)).toBe(true);
    expect(onComplete).not.toHaveBeenCalled();
    expect(onProgress).toHaveBeenCalledOnce();
    expect(workers).toHaveLength(1);
  });

  it('enables GPU assist across all workers even for Instant Sustained profiles', () => {
    const { run, workers, assigned, onProgress } = setup({
      suiteId: 'sustained',
      speed: 'instant',
      workerLimit: 2,
      useGpu: true,
    });
    run.start();
    vi.advanceTimersByTime(180);
    expect(assigned(0)).toEqual(['alpha4']);
    expect(assigned(1)).toEqual(['main']);
    expect(workers.map((worker) => worker.postMessage.mock.lastCall?.[0].useGpu)).toEqual([true, true]);
    expect(onProgress.mock.lastCall?.[0].backend).toBe('starting');
    run.cancel();
  });

  it('offloads all workers and reports when the GPU backend falls back across active workers', () => {
    const { run, workers, onProgress, send } = setup({ useGpu: true });
    run.start();
    vi.advanceTimersByTime(200);
    expect(workers.map((worker) => worker.postMessage.mock.lastCall?.[0].useGpu)).toEqual([true, true]);
    send(0, { kind: 'backend', backend: 'gpu' });
    send(1, { kind: 'backend', backend: 'gpu' });
    expect(onProgress.mock.lastCall?.[0].backend).toBe('gpu');
    send(0, { kind: 'backend', backend: 'cpu' });
    expect(onProgress.mock.lastCall?.[0].backend).toBe('gpu');
    send(1, { kind: 'backend', backend: 'cpu' });
    expect(onProgress.mock.lastCall?.[0].backend).toBe('cpu');
    run.cancel();
  });

  it('spawns one shared GPU hub, attaches unique slots to every worker, and notifies workers on hub failure', () => {
    const gpuHubs: ReturnType<typeof fakeWorker>[] = [];
    const { run, workers, onProgress, finish } = setup({
      logicalProcessors: 8,
      workerLimit: 3,
      useGpu: true,
      createGpuWorker: () => {
        const hub = fakeWorker();
        gpuHubs.push(hub);
        return hub;
      },
    });
    run.start();
    vi.advanceTimersByTime(500);

    expect(gpuHubs).toHaveLength(1);
    expect(workers).toHaveLength(3);
    const hub = gpuHubs[0];
    const hubCalls = hub.postMessage.mock.calls.map(([msg]) => msg as unknown as { kind: string; maxSlots?: number; slotId?: number; port?: MessagePort });
    expect(hubCalls[0]).toEqual({ kind: 'init', maxSlots: 3 });
    const attachCalls = hubCalls.filter((c) => c.kind === 'attach');
    expect(attachCalls).toHaveLength(3);
    expect(new Set(attachCalls.map((c) => c.slotId)).size).toBe(3);

    // Every worker receives a gpuPort on its first job.
    for (const w of workers) {
      expect(w.postMessage.mock.calls[0][0].gpuPort).toBeDefined();
    }

    // Hub reports GPU active.
    hub.onmessage?.call(hub as unknown as Worker, { data: { kind: 'backend', backend: 'gpu' } } as MessageEvent);
    expect(onProgress.mock.lastCall?.[0].backend).toBe('gpu');

    // Reusing a worker for a second job does not re-attach a new gpuPort.
    finish(0);
    expect(workers[0].postMessage.mock.calls[1][0].gpuPort).toBeUndefined();

    // Hub failure notifies all active workers and falls back to CPU.
    hub.onerror?.call(hub as unknown as Worker, { preventDefault() {} } as ErrorEvent);
    expect(onProgress.mock.lastCall?.[0].backend).toBe('cpu');
    expect(hub.terminate).toHaveBeenCalledOnce();
    for (const w of workers) {
      expect(w.postMessage.mock.lastCall?.[0]).toEqual({ kind: 'gpuDisabled' });
    }
    run.cancel();
  });

  it('retries an interrupted GPU worker on the CPU once', () => {
    const { run, workers, onFallback, onError, assigned } = setup({ suiteId: 'full', useGpu: true });
    run.start();
    workers[0].onmessageerror?.call(workers[0] as unknown as Worker, {} as MessageEvent);
    expect(onFallback).toHaveBeenCalledOnce();
    expect(assigned(1)).toEqual(['alpha4']);
    expect(workers[1].postMessage.mock.lastCall?.[0].useGpu).toBe(false);
    workers[1].onmessageerror?.call(workers[1] as unknown as Worker, {} as MessageEvent);
    expect(onError).toHaveBeenCalledOnce();
    expect(workers).toHaveLength(2);
  });

  it('pauses before launching at high CPU pressure and preserves completed work on a later pause', () => {
    type PressureCallback = (records: { source: 'cpu'; state: 'serious' | 'critical' }[]) => void;
    let pressure: PressureCallback;
    const disconnect = vi.fn();
    vi.stubGlobal('PressureObserver', class {
      constructor(callback: PressureCallback) { pressure = callback; }
      observe = async () => {};
      disconnect = disconnect;
    });
    const onSafetyPause = vi.fn();
    const { run, workers, onProgress, onComplete, finish, assigned } = setup({ useGpu: true, onSafetyPause });
    run.start();
    expect(onProgress.mock.lastCall?.[0].checking).toBe(true);
    pressure!([{ source: 'cpu', state: 'serious' }]);
    vi.advanceTimersByTime(2_000);
    expect(workers).toHaveLength(0);
    expect(onSafetyPause).toHaveBeenCalledOnce();
    run.resume();
    vi.advanceTimersByTime(2_000);
    expect(workers).toHaveLength(1);
    expect(workers[0].postMessage.mock.lastCall?.[0]).toMatchObject({ speed: '1x', useGpu: false });
    finish(0);
    pressure!([{ source: 'cpu', state: 'critical' }]);
    expect(workers[0].terminate).toHaveBeenCalledOnce();
    expect(onProgress.mock.lastCall?.[0]).toMatchObject({ completedCount: 1, active: [] });
    run.resume(2);
    vi.advanceTimersByTime(2_000);
    expect(assigned(1)).toEqual(['main']);
    expect(assigned(2)).toEqual(['amateur']);
    expect(workers[2].postMessage.mock.lastCall?.[0]).toMatchObject({ speed: '1x', useGpu: false });
    finish(1);
    finish(2);
    finish(1);
    expect(onComplete.mock.lastCall?.[0].map(({ profileId }) => profileId)).toEqual(request.profiles);
    expect(disconnect).toHaveBeenCalledTimes(3);
  });

  it('keeps running through background timer delays and detects stalls again on return', () => {
    const page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', page);
    vi.stubGlobal('PressureObserver', undefined);
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    const onSafetyPause = vi.fn();
    const { run, workers } = setup({ speed: 'instant', onSafetyPause });
    run.start();
    now.mockReturnValue(200);
    vi.advanceTimersByTime(200);
    expect(workers).toHaveLength(1);

    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    now.mockReturnValue(5_000);
    vi.advanceTimersByTime(200);
    expect(onSafetyPause).not.toHaveBeenCalled();
    expect(workers[0].terminate).not.toHaveBeenCalled();

    now.mockReturnValue(10_000);
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    now.mockReturnValue(10_200);
    vi.advanceTimersByTime(200);
    expect(onSafetyPause).not.toHaveBeenCalled();

    now.mockReturnValue(11_100);
    vi.advanceTimersByTime(200);
    expect(onSafetyPause).toHaveBeenCalledWith('The browser stopped responding promptly.');
    expect(workers[0].terminate).toHaveBeenCalledOnce();
    run.cancel();
  });

  it('holds worker startup if the browser stalls during preflight without pressure readings', () => {
    vi.stubGlobal('PressureObserver', undefined);
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const onSafetyPause = vi.fn();
    const { run, workers } = setup({ onSafetyPause });
    run.start();
    vi.mocked(performance.now).mockReturnValue(800);
    vi.advanceTimersByTime(200);
    expect(onSafetyPause).toHaveBeenCalledWith('The browser stopped responding promptly.');
    expect(workers).toHaveLength(0);
    run.cancel();
  });

  it('splits full-suite profiles across up to 7 workers each, scheduling heaviest scenarios first', () => {
    const { run, workers, onProgress, onComplete, report, finish } = setup({
      suiteId: 'full',
      profiles: ['alpha4', 'main'],
      logicalProcessors: 16,
      workerLimit: 6,
    });
    run.start();
    vi.advanceTimersByTime(2_000);
    // 2 profiles × 7 scenarios = 14 independent jobs, saturating all 6 allowed workers.
    expect(workers).toHaveLength(6);

    const fullScenarios = partitionBenchmarkScenarios(BENCHMARK_SUITES.full.stages);
    const heaviest = fullScenarios.find((s) => s.id === 'gamingMarathon1080p')!;
    const heaviestRange: [number, number] = [heaviest.indices[0], heaviest.indices.at(-1)! + 1];
    // The first two workers must pick up the heaviest scenario for each profile.
    expect(workers[0].postMessage.mock.calls[0][0]).toMatchObject({ profiles: ['alpha4'], stageRange: heaviestRange });
    expect(workers[1].postMessage.mock.calls[0][0]).toMatchObject({ profiles: ['main'], stageRange: heaviestRange });

    const totalFullSec = 2 * totalBenchmarkSeconds(BENCHMARK_SUITES.full.stages);
    let lastElapsed = 0;
    let safetyCounter = 0;
    while (onComplete.mock.calls.length === 0 && safetyCounter++ < 30) {
      for (let i = 0; i < workers.length; i++) {
        if (workers[i].terminate.mock.calls.length > 0) continue;
        const job = workers[i].postMessage.mock.lastCall![0];
        const profileId = job.profiles[0];
        const [start] = job.stageRange!;
        const stage = BENCHMARK_SUITES.full.stages[start];
        const stageSec = Math.min(stage.seconds, stage.simulatedSampleSeconds ?? stage.seconds);
        report(i, { stageElapsedSec: stageSec / 2, elapsedSec: stageSec / 2 });
        const latestProgress = onProgress.mock.lastCall?.[0];
        if (latestProgress) {
          expect(latestProgress.elapsedSec).toBeGreaterThanOrEqual(lastElapsed);
          expect(latestProgress.elapsedSec).toBeLessThanOrEqual(totalFullSec);
          lastElapsed = latestProgress.elapsedSec;
        }
        finish(i, profileId === 'alpha4' ? 82 : 71);
        if (onComplete.mock.calls.length > 0) break;
      }
    }

    expect(onComplete).toHaveBeenCalledOnce();
    const [alphaResult, mainResult] = onComplete.mock.lastCall![0];
    expect(alphaResult.profileId).toBe('alpha4');
    expect(mainResult.profileId).toBe('main');
    expect(alphaResult.readings).toHaveLength(BENCHMARK_SUITES.full.stages.length);
    expect(mainResult.readings).toHaveLength(BENCHMARK_SUITES.full.stages.length);
    expect(alphaResult.averageScore).toBeCloseTo(82, 5);
    expect(mainResult.averageScore).toBeCloseTo(71, 5);
  });

  it('allows multiple workers to run a single full-suite profile simultaneously', () => {
    const { run, workers } = setup({
      suiteId: 'full',
      profiles: ['alpha4'],
      logicalProcessors: 8,
      workerLimit: 4,
    });
    run.start();
    vi.advanceTimersByTime(2_000);
    expect(workers).toHaveLength(4);
    const ranges = workers.map((w) => w.postMessage.mock.calls[0][0].stageRange);
    expect(new Set(ranges.map((r) => JSON.stringify(r))).size).toBe(4);
    run.cancel();
  });

  it('recovers and finishes all full-suite scenario slices after worker pool failure and safety pause', () => {
    type PressureCallback = (records: { source: 'cpu'; state: 'serious' | 'critical' }[]) => void;
    let pressure: PressureCallback;
    vi.stubGlobal('PressureObserver', class {
      constructor(callback: PressureCallback) { pressure = callback; }
      observe = async () => {};
      disconnect = vi.fn();
    });
    const onSafetyPause = vi.fn();
    const { run, workers, onFallback, onComplete, report, finish } = setup({
      suiteId: 'full',
      profiles: ['alpha4'],
      logicalProcessors: 8,
      workerLimit: 3,
      onSafetyPause,
    });
    run.start();
    vi.advanceTimersByTime(2_000);
    expect(workers).toHaveLength(3);
    report(0, { elapsedSec: 120 });
    report(2, { elapsedSec: 10 });
    // Worker 1 crashes -> pool falls back to 1 worker keeping worker 0 (furthest along).
    workers[1].onerror?.call(workers[1] as unknown as Worker, { preventDefault() {} } as ErrorEvent);
    expect(onFallback).toHaveBeenCalledOnce();
    expect(workers[2].terminate).toHaveBeenCalledOnce();
    expect(workers[0].terminate).not.toHaveBeenCalled();

    // Finish 2 scenarios on worker 0, then trigger safety pause.
    finish(0);
    finish(0);
    pressure!([{ source: 'cpu', state: 'critical' }]);
    expect(onSafetyPause).toHaveBeenCalledOnce();

    // Resume with 2 workers and finish remaining 5 scenarios (after 1.4 s safety preflight + worker stagger).
    run.resume(2);
    vi.advanceTimersByTime(2_000);
    let guard = 0;
    while (onComplete.mock.calls.length === 0 && guard++ < 20) {
      for (let i = 0; i < workers.length; i++) {
        if (workers[i].terminate.mock.calls.length > 0) continue;
        finish(i);
        if (onComplete.mock.calls.length > 0) break;
      }
    }
    expect(onComplete).toHaveBeenCalledOnce();
    expect(onComplete.mock.lastCall![0][0].readings).toHaveLength(BENCHMARK_SUITES.full.stages.length);
  });

  it('keeps profile live telemetry anchored to a single active scenario instead of alternating across workers', () => {
    const { run, onProgress, report, finish } = setup({
      suiteId: 'full',
      profiles: ['alpha4'],
      logicalProcessors: 8,
      workerLimit: 3,
    });
    run.start();
    vi.advanceTimersByTime(1_000);
    // Worker 0 starts sustained (stage 9), worker 1 starts gamingMarathon1080p (stage 21).
    const firstSnap = report(0, { stageElapsedSec: 10 });
    report(1, { stageElapsedSec: 12 });
    expect(onProgress.mock.lastCall?.[0].telemetry[0].snapshot).toEqual(firstSnap);

    // Once worker 0 finishes its scenario, telemetry transitions to an active remaining scenario.
    finish(0);
    vi.advanceTimersByTime(300);
    const nextSnap = report(1, { stageElapsedSec: 20 });
    expect(onProgress.mock.lastCall?.[0].telemetry[0].snapshot).toEqual(nextSnap);
    run.cancel();
  });

  it('scales effectiveWorkerDuty down for 12+ workers and oversubscribed systems', () => {
    expect(effectiveWorkerDuty('instant', 1, 16)).toBe(0.78);
    expect(effectiveWorkerDuty('instant', 8, 16)).toBe(0.78);
    expect(effectiveWorkerDuty('instant', 12, 16)).toBeCloseTo(8 / 12, 5);
    expect(effectiveWorkerDuty('instant', 15, 16)).toBeCloseTo(8 / 15, 5);
    expect(effectiveWorkerDuty('instant', 12, 8)).toBeCloseTo(4 / 12, 5);
    expect(effectiveWorkerDuty('instant', 15, 4)).toBe(0.2);
  });

  it('caps WebGPU slots at MAX_GPU_SLOTS and keeps overflow workers on CPU', () => {
    const gpuHubs: ReturnType<typeof fakeWorker>[] = [];
    const profiles = Array.from({ length: 12 }, (_, i) => `profile-${i}`);
    const { run, workers } = setup({
      logicalProcessors: 16,
      workerLimit: 12,
      profiles,
      speed: 'instant',
      useGpu: true,
      createGpuWorker: () => {
        const hub = fakeWorker();
        gpuHubs.push(hub);
        return hub;
      },
    });
    run.start();
    vi.advanceTimersByTime(4_000);

    expect(gpuHubs).toHaveLength(1);
    expect(workers).toHaveLength(12);
    const hubCalls = gpuHubs[0].postMessage.mock.calls.map(([m]) => m as unknown as { kind: string; maxSlots?: number });
    expect(hubCalls[0]).toEqual({ kind: 'init', maxSlots: MAX_GPU_SLOTS });
    expect(hubCalls.filter((c) => c.kind === 'attach')).toHaveLength(MAX_GPU_SLOTS);

    const gpuWorkers = workers.filter((w) => w.postMessage.mock.calls[0][0].useGpu === true);
    const cpuWorkers = workers.filter((w) => w.postMessage.mock.calls[0][0].useGpu === false);
    expect(gpuWorkers).toHaveLength(MAX_GPU_SLOTS);
    expect(cpuWorkers).toHaveLength(12 - MAX_GPU_SLOTS);
    for (const w of gpuWorkers) expect(w.postMessage.mock.calls[0][0].gpuPort).toBeDefined();
    for (const w of cpuWorkers) expect(w.postMessage.mock.calls[0][0].gpuPort).toBeUndefined();
    run.cancel();
  });

  it('disposes the GPU hub gracefully on cancel and terminates after ack or timeout', () => {
    const gpuHubs: ReturnType<typeof fakeWorker>[] = [];
    const { run } = setup({
      logicalProcessors: 8,
      workerLimit: 2,
      useGpu: true,
      createGpuWorker: () => {
        const hub = fakeWorker();
        gpuHubs.push(hub);
        return hub;
      },
    });
    run.start();
    run.cancel();
    expect(gpuHubs[0].postMessage).toHaveBeenCalledWith({ kind: 'dispose' });
    expect(gpuHubs[0].terminate).not.toHaveBeenCalled();
    gpuHubs[0].onmessage?.call(gpuHubs[0] as unknown as Worker, { data: { kind: 'disposed' } } as MessageEvent);
    expect(gpuHubs[0].terminate).toHaveBeenCalledOnce();
  });

  it('broadcasts adaptive throttle messages on fair and serious pressure without pausing', () => {
    type PressureCallback = (records: { source: 'cpu'; state: 'nominal' | 'fair' | 'serious' | 'critical' }[]) => void;
    let pressure: PressureCallback;
    vi.stubGlobal('PressureObserver', class {
      constructor(callback: PressureCallback) { pressure = callback; }
      observe = async () => {};
      disconnect = vi.fn();
    });
    const onSafetyPause = vi.fn();
    const { run, workers } = setup({ speed: 'instant', onSafetyPause });
    run.start();
    vi.advanceTimersByTime(1_600);
    expect(workers.length).toBeGreaterThanOrEqual(1);

    pressure!([{ source: 'cpu', state: 'fair' }]);
    expect(onSafetyPause).not.toHaveBeenCalled();
    expect(workers[0].postMessage.mock.lastCall?.[0]).toEqual({ kind: 'throttle', scale: 0.7 });

    pressure!([{ source: 'cpu', state: 'serious' }]);
    expect(onSafetyPause).not.toHaveBeenCalled();
    expect(workers[0].postMessage.mock.lastCall?.[0]).toEqual({ kind: 'throttle', scale: 0.45 });
    run.cancel();
  });

  it('emits checkpoints and resumes without re-running completed profiles', () => {
    const checkpoints: Parameters<NonNullable<Parameters<typeof createBenchmarkRun>[0]['onCheckpoint']>>[0][] = [];
    const workers2: ReturnType<typeof fakeWorker>[] = [];
    const onComplete2 = vi.fn();
    const request = {
      inputs: {
        profileId: 'main' as const,
        ambientC: 25,
        cpuWatts: 76,
        gpuWatts: 235,
        gpuZeroRpm: true,
        uncertainties: DEFAULT_UNCERTAINTIES,
        faults: {
          loseCpuSensor: false,
          loseGpuSensor: false,
          stallTopFans: false,
          stallBottomFans: false,
          burstActive: false,
        },
      },
      profiles: ['main', 'alpha4'] as ('main' | 'alpha4')[],
      suiteId: 'sustained' as const,
      speed: 'instant' as const,
    };
    const makeStubResult = (profileId: 'main' | 'alpha4') => ({
      profileId,
      readings: [],
      averageScore: 80,
      peakCpuC: 70,
      peakGpuC: 70,
      peakCoolantC: 40,
      averageNoiseDba: 35,
      efficiencyScore: 80,
      thermalSafety: 'safe' as const,
      warnings: [],
    });
    const run2 = createBenchmarkRun({
      request,
      logicalProcessors: 8,
      workerLimit: 1,
      createWorker: (() => {
        const w = fakeWorker();
        workers2.push(w);
        return w;
      }) as unknown as () => Worker,
      onProgress: vi.fn(),
      onCheckpoint: (cp) => {
        checkpoints.push(cp);
      },
      onComplete: onComplete2,
      onFallback: vi.fn(),
      onError: vi.fn(),
    });

    run2.start();
    vi.advanceTimersByTime(100);
    expect(workers2).toHaveLength(1);
    const firstProfile = workers2[0].postMessage.mock.calls[0][0].profiles[0] as 'main' | 'alpha4';
    workers2[0].onmessage?.call(workers2[0] as unknown as Worker, {
      data: { kind: 'result', results: [makeStubResult(firstProfile)] },
    } as MessageEvent);

    expect(checkpoints).toHaveLength(1);
    expect(checkpoints[0].completedResults.map((r) => r.profileId)).toEqual([firstProfile]);
    run2.cancel();
    expect(onComplete2).not.toHaveBeenCalled();

    // Resume from checkpoint
    const workers3: ReturnType<typeof fakeWorker>[] = [];
    const onComplete3 = vi.fn();
    const run3 = createBenchmarkRun({
      request,
      logicalProcessors: 8,
      workerLimit: 1,
      createWorker: (() => {
        const w = fakeWorker();
        workers3.push(w);
        return w;
      }) as unknown as () => Worker,
      initialCheckpoint: checkpoints[0],
      onProgress: vi.fn(),
      onComplete: onComplete3,
      onFallback: vi.fn(),
      onError: vi.fn(),
    });

    run3.start();
    vi.advanceTimersByTime(100);
    expect(workers3).toHaveLength(1);
    const remainingProfile = workers3[0].postMessage.mock.calls[0][0].profiles[0] as 'main' | 'alpha4';
    expect(remainingProfile).not.toBe(firstProfile);
    workers3[0].onmessage?.call(workers3[0] as unknown as Worker, {
      data: { kind: 'result', results: [makeStubResult(remainingProfile)] },
    } as MessageEvent);

    expect(onComplete3).toHaveBeenCalledTimes(1);
    expect(onComplete3.mock.calls[0][0].map((r: { profileId: string }) => r.profileId)).toEqual(['main', 'alpha4']);
  });

  it('resumes partial scenario slices on full suite without re-running completed slices', () => {
    const checkpoints: Parameters<NonNullable<Parameters<typeof createBenchmarkRun>[0]['onCheckpoint']>>[0][] = [];
    const workers1: ReturnType<typeof fakeWorker>[] = [];
    const request = {
      inputs: {
        profileId: 'main' as const,
        ambientC: 25,
        cpuWatts: 76,
        gpuWatts: 235,
        gpuZeroRpm: true,
        uncertainties: DEFAULT_UNCERTAINTIES,
        faults: {
          loseCpuSensor: false,
          loseGpuSensor: false,
          stallTopFans: false,
          stallBottomFans: false,
          burstActive: false,
        },
      },
      profiles: ['main'] as ['main'],
      suiteId: 'full' as const,
      speed: '4x' as const,
    };

    const run1 = createBenchmarkRun({
      request,
      logicalProcessors: 8,
      workerLimit: 1,
      createWorker: (() => {
        const w = fakeWorker();
        workers1.push(w);
        return w;
      }) as unknown as () => Worker,
      onProgress: vi.fn(),
      onCheckpoint: (cp) => checkpoints.push(cp),
      onComplete: vi.fn(),
      onFallback: vi.fn(),
      onError: vi.fn(),
    });

    run1.start();
    vi.advanceTimersByTime(100);
    const firstJob = workers1[0].postMessage.mock.calls[0][0];
    const [startIdx, endIdx] = firstJob.stageRange!;
    const sliceReadings = Array.from({ length: endIdx - startIdx }, (_, i) => ({
      stageIndex: startIdx + i,
      stageLabel: `Stage ${startIdx + i}`,
      workload: 'gaming' as const,
      ambientC: 25,
      cpuPeakC: 70,
      gpuPeakC: 70,
      coolantPeakC: 40,
      noiseMeanDba: 35,
      cpuScore: 80,
      gpuScore: 80,
      efficiencyScore: 80,
      overTargetSec: 0,
      thermalSafety: 'safe' as const,
    }));

    workers1[0].onmessage?.call(workers1[0] as unknown as Worker, {
      data: {
        kind: 'result',
        results: [{
          profileId: 'main',
          readings: sliceReadings,
          averageScore: 80,
          peakCpuC: 70,
          peakGpuC: 70,
          peakCoolantC: 40,
          averageNoiseDba: 35,
          efficiencyScore: 80,
          thermalSafety: 'safe',
          warnings: [],
        }],
      },
    } as MessageEvent);
    run1.cancel();

    expect(checkpoints).toHaveLength(1);
    expect(checkpoints[0].completedResults).toHaveLength(0);
    expect(checkpoints[0].partialReadings?.main).toBeDefined();

    const workers2: ReturnType<typeof fakeWorker>[] = [];
    const onComplete2 = vi.fn();
    const run2 = createBenchmarkRun({
      request,
      logicalProcessors: 8,
      workerLimit: 1,
      createWorker: (() => {
        const w = fakeWorker();
        workers2.push(w);
        return w;
      }) as unknown as () => Worker,
      initialCheckpoint: checkpoints[0],
      onProgress: vi.fn(),
      onComplete: onComplete2,
      onFallback: vi.fn(),
      onError: vi.fn(),
    });

    run2.start();
    vi.advanceTimersByTime(100);
    const resumedJob = workers2[0].postMessage.mock.calls[0][0];
    expect(resumedJob.stageRange).not.toEqual([startIdx, endIdx]);
    run2.cancel();
  });
});
