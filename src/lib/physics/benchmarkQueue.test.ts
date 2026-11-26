import { describe, expect, it, vi } from 'vitest';
import { benchmarkWorkerLimit, createBenchmarkRun, type BenchmarkRunProgress } from './benchmarkQueue';
import { BENCHMARK_SECONDS, type BenchmarkMessage, type BenchmarkProgress, type BenchmarkRequest, type BenchmarkResult } from './benchmark';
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

function setup({ createWorker, logicalProcessors = 3, profiles = request.profiles }: {
  createWorker?: () => ReturnType<typeof fakeWorker>;
  logicalProcessors?: number;
  profiles?: string[];
} = {}) {
  const workers: ReturnType<typeof fakeWorker>[] = [];
  const onProgress = vi.fn<(progress: BenchmarkRunProgress) => void>();
  const onComplete = vi.fn<(results: BenchmarkResult[]) => void>();
  const onFallback = vi.fn();
  const onError = vi.fn();
  const run = createBenchmarkRun({
    request: { ...request, profiles },
    logicalProcessors,
    createWorker: () => {
      const worker = createWorker ? createWorker() : fakeWorker();
      workers.push(worker);
      return worker;
    },
    onProgress,
    onComplete,
    onFallback,
    onError,
  });
  const assigned = (index: number) => workers[index].postMessage.mock.calls.map(([job]) => job.profiles[0]);
  const send = (index: number, data: BenchmarkMessage) => {
    workers[index].onmessage?.call(workers[index] as unknown as Worker, { data } as MessageEvent);
  };
  const report = (index: number, overrides: Partial<BenchmarkProgress> = {}) => {
    const profileId = assigned(index).at(-1)!;
    const data: BenchmarkMessage = {
      kind: 'progress', profileId, profileIndex: 0, profileCount: 1,
      stage: 0, stageCount: 14, stageElapsedSec: 9, elapsedSec: 9, totalSec: BENCHMARK_SECONDS,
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
  return { run, workers, onProgress, onComplete, onFallback, onError, assigned, report, finish };
}

describe('benchmark workers', () => {
  it('rounds the 75% thread budget down and allows at least one worker', () => {
    expect([16, 8, 7, 4, 3, 2, 1, 0, NaN].map(benchmarkWorkerLimit)).toEqual([12, 6, 5, 3, 2, 1, 1, 1, 1]);
  });

  it.each([[8, 8], [16, 12]])('starts only the needed workers for %i selected profiles on 16 threads', (count, expected) => {
    const profiles = Array.from({ length: count }, (_, index) => `profile-${index}`);
    const { run, workers } = setup({ logicalProcessors: 16, profiles });
    run.start();
    expect(workers).toHaveLength(expected);
    run.cancel();
  });

  it('reuses each worker as it becomes free and reports results in the original order', () => {
    const { run, workers, onComplete, onProgress, assigned, finish } = setup();
    run.start();
    expect(workers).toHaveLength(2);
    expect(assigned(0)).toEqual(['alpha4']);
    expect(assigned(1)).toEqual(['main']);
    finish(1);
    expect(assigned(1)).toEqual(['main', 'amateur']);
    expect(onProgress.mock.lastCall?.[0]).toMatchObject({ completedCount: 1, elapsedSec: BENCHMARK_SECONDS, totalSec: 4 * BENCHMARK_SECONDS });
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
    const { run, workers, onProgress, onComplete, onFallback, assigned, report, finish } = setup({ logicalProcessors: 4 });
    run.start();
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
    lateMessage?.call(workers[0] as unknown as Worker, { data: { kind: 'complete', results: [{ profileId: 'alpha4' }] } } as MessageEvent);
    expect(workers.every((worker) => worker.terminate.mock.calls.length === 1)).toBe(true);
    expect(onComplete).not.toHaveBeenCalled();
    expect(onProgress).toHaveBeenCalledOnce();
  });
});
