import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { benchmarkMaxWorkers, benchmarkWorkerLimit, benchmarkWorkerOptions, createBenchmarkRun, type BenchmarkRunProgress } from './benchmarkQueue';
import { STANDARD_BENCHMARK_STAGES, totalBenchmarkSeconds, type BenchmarkMessage, type BenchmarkProgress, type BenchmarkRequest, type BenchmarkResult } from './benchmark';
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

function setup({ createWorker, logicalProcessors = 4, profiles = request.profiles, suiteId = 'standard', speed = request.speed, workerLimit, useGpu, onSafetyPause }: {
  createWorker?: () => ReturnType<typeof fakeWorker>;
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
  const report = (index: number, overrides: Partial<BenchmarkProgress> = {}) => {
    const profileId = assigned(index).at(-1)!;
    const data: BenchmarkMessage = {
      kind: 'progress', profileId, profileIndex: 0, profileCount: 1,
      stage: 0, stageCount: STANDARD_BENCHMARK_STAGES.length, stageElapsedSec: 9, elapsedSec: 9, totalSec: standardSeconds,
      samples: [{ profileId, metrics: {} as CFDMetrics }],
      ...overrides,
    };
    send(index, data);
    return data;
  };
  const finish = (index: number) => {
    const result = { profileId: assigned(index).at(-1) } as BenchmarkResult;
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
    ['gamingMarathon1080p', '4x', 8, 6],
    ['gamingMarathon', '4x', 16, 12],
    ['full', '4x', 16, 12],
    ['standard', 'instant', 16, 12],
  ] as const)('defaults %s (%s) on %i threads to 75%% (%i workers)', (suiteId, speed, logicalProcessors, expected) => {
    const profiles = Array.from({ length: 16 }, (_, index) => `profile-${index}`);
    const { run, workers } = setup({ suiteId, speed, logicalProcessors, profiles });
    run.start();
    expect(workers).toHaveLength(1);
    vi.advanceTimersByTime(2_000);
    expect(workers).toHaveLength(expected);
    run.cancel();
    expect(workers.every((worker) => worker.terminate.mock.calls.length === 1)).toBe(true);
  });

  it('rounds the 75% auto budget down with at least one worker and caps explicit limits', () => {
    expect([16, 8, 7, 4, 3, 2, 1, 0, NaN].map((threads) => benchmarkWorkerLimit(threads))).toEqual([12, 6, 5, 3, 2, 1, 1, 1, 1]);
    expect([16, 8, 7, 4, 3, 2, 1, 0, NaN].map(benchmarkMaxWorkers)).toEqual([15, 7, 6, 3, 2, 1, 1, 1, 1]);
    expect(benchmarkWorkerLimit(16, 999)).toBe(15);
    expect(benchmarkWorkerLimit(16, 2.8)).toBe(2);
    expect(benchmarkWorkerLimit(16, NaN)).toBe(12);
  });

  it('builds power-of-two worker options up to the reserved max cap', () => {
    expect(benchmarkWorkerOptions(1)).toEqual(['auto', 1]);
    expect(benchmarkWorkerOptions(2)).toEqual(['auto', 1]);
    expect(benchmarkWorkerOptions(3)).toEqual(['auto', 1, 2]);
    expect(benchmarkWorkerOptions(4)).toEqual(['auto', 1, 2, 3]);
    expect(benchmarkWorkerOptions(8)).toEqual(['auto', 1, 2, 4, 7]);
    expect(benchmarkWorkerOptions(9)).toEqual(['auto', 1, 2, 4, 8]);
    expect(benchmarkWorkerOptions(16)).toEqual(['auto', 1, 2, 4, 8, 15]);
    expect(benchmarkWorkerOptions(17)).toEqual(['auto', 1, 2, 4, 8, 16]);
    expect(benchmarkWorkerOptions(24)).toEqual(['auto', 1, 2, 4, 8, 16, 23]);
    expect(benchmarkWorkerOptions(32)).toEqual(['auto', 1, 2, 4, 8, 16, 31]);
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

  it('starts Instant Sustained profiles on the same CPU backend even with GPU enabled', () => {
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
    expect(workers.map((worker) => worker.postMessage.mock.lastCall?.[0].useGpu)).toEqual([false, false]);
    expect(onProgress.mock.lastCall?.[0].backend).toBe('cpu');
    run.cancel();
  });

  it('offloads at most one worker and reports when the GPU backend falls back', () => {
    const { run, workers, onProgress, send } = setup({ useGpu: true });
    run.start();
    vi.advanceTimersByTime(200);
    expect(workers.map((worker) => worker.postMessage.mock.lastCall?.[0].useGpu)).toEqual([true, false]);
    send(0, { kind: 'backend', backend: 'gpu' });
    expect(onProgress.mock.lastCall?.[0].backend).toBe('gpu');
    send(0, { kind: 'backend', backend: 'cpu' });
    expect(onProgress.mock.lastCall?.[0].backend).toBe('cpu');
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
});
