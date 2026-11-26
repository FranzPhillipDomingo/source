/// <reference lib="webworker" />

import { registerProfiles } from '@/lib/fanProfiles';
import {
  BENCHMARK_PROGRESS_MS,
  BENCHMARK_SPEEDS,
  benchmarkSteps,
  type BenchmarkMessage,
  type BenchmarkProgress,
  type BenchmarkRequest,
  type BenchmarkSolverState,
} from './benchmark';

const SLICE_MS = 24;
const MIN_PAUSE_MS = 4;

const worker = self as unknown as DedicatedWorkerGlobalScope;
const workerState: BenchmarkSolverState = {};
let running = false;

function send(message: BenchmarkMessage) {
  worker.postMessage(message);
}

worker.onmessage = async ({ data }: MessageEvent<BenchmarkRequest>) => {
  if (running) return;
  running = true;
  try {
    if (data.customProfiles?.length) registerProfiles(data.customProfiles);
    const steps = benchmarkSteps(data, undefined, workerState);
    const duty = BENCHMARK_SPEEDS[data.speed ?? '4x'].workerDuty;
    let pending: BenchmarkProgress | undefined;
    let lastReport = -Infinity;

    while (true) {
      const started = performance.now();
      do {
        const step = steps.next();
        if (step.done) {
          if (pending) send({ kind: 'progress', ...pending });
          send({ kind: 'complete', results: step.value });
          return;
        }
        if (step.value) pending = step.value;
      } while (performance.now() - started < SLICE_MS);

      if (pending && performance.now() - lastReport >= BENCHMARK_PROGRESS_MS) {
        send({ kind: 'progress', ...pending });
        pending = undefined;
        lastReport = performance.now();
      }
      const activeMs = performance.now() - started;
      const pause = Math.max(MIN_PAUSE_MS, Math.ceil(activeMs * (1 / duty - 1)));
      await new Promise<void>((resume) => setTimeout(resume, pause));
    }
  } catch (error) {
    send({ kind: 'error', message: error instanceof Error ? error.message : 'Benchmark stopped.' });
  } finally {
    running = false;
  }
};
