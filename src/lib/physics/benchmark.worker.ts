/// <reference lib="webworker" />

import {
  BENCHMARK_PROGRESS_MS,
  BENCHMARK_SPEEDS,
  benchmarkWork,
  solveBenchmarkTick,
  type BenchmarkMessage,
  type BenchmarkProgress,
  type BenchmarkRequest,
  type BenchmarkSolverState,
} from './benchmark';
import type { CFDMetrics } from './cfdSolver';
import { createGpuThermalSolver } from './gpuThermalSolver';

const SLICE_MS = 14;
const MIN_PAUSE_MS = 4;

const worker = self as unknown as DedicatedWorkerGlobalScope;
const workerState: BenchmarkSolverState = {};
let running = false;
let gpuAttempted = false;
let reportedBackend: 'gpu' | 'cpu' | undefined;

function send(message: BenchmarkMessage) {
  worker.postMessage(message);
}

function reportBackend() {
  const backend = workerState.gpu?.available ? 'gpu' : 'cpu';
  if (reportedBackend === backend) return;
  reportedBackend = backend;
  send({ kind: 'backend', backend });
}

worker.onmessage = async ({ data }: MessageEvent<BenchmarkRequest>) => {
  if (running) return;
  running = true;
  try {
    if (data.useGpu && !gpuAttempted) {
      gpuAttempted = true;
      workerState.gpu = await createGpuThermalSolver();
      reportBackend();
    }
    const steps = benchmarkWork(data, undefined, workerState);
    const speed = data.speed ?? '4x';
    const duty = BENCHMARK_SPEEDS[speed].workerDuty;
    let pending: BenchmarkProgress | undefined;
    let sample: CFDMetrics | undefined;
    let lastReport = -Infinity;

    while (true) {
      const started = performance.now();
      do {
        const step = steps.next(sample);
        sample = undefined;
        if (step.done) {
          if (pending) send({ kind: 'progress', ...pending });
          send({ kind: 'complete', results: step.value });
          return;
        }
        const value = step.value;
        if (value && 'kind' in value) {
          if (workerState.gpu?.available) {
            sample = await solveBenchmarkTick(value, true);
          } else {
            sample = solveBenchmarkTick(value);
          }
          if (gpuAttempted) reportBackend();
        } else if (value) {
          pending = value;
        }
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
