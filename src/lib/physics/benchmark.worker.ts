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
import { RemoteGpuThermalClient } from './gpuThermalHub';
import { createGpuThermalSolver } from './gpuThermalSolver';

const SLICE_MS = 14;
const MIN_PAUSE_MS = 4;

const worker = self as unknown as DedicatedWorkerGlobalScope;
const workerState: BenchmarkSolverState = {};
let running = false;
let gpuAttempted = false;
let usingSharedHub = false;
let reportedBackend: 'gpu' | 'cpu' | undefined;

type WorkerInboundMessage = BenchmarkRequest | { kind: 'gpuDisabled' };

function send(message: BenchmarkMessage) {
  worker.postMessage(message);
}

function reportBackend() {
  if (usingSharedHub) return;
  const backend = workerState.gpu?.available ? 'gpu' : 'cpu';
  if (reportedBackend === backend) return;
  reportedBackend = backend;
  send({ kind: 'backend', backend });
}

worker.onmessage = async ({ data }: MessageEvent<WorkerInboundMessage>) => {
  if ('kind' in data && data.kind === 'gpuDisabled') {
    workerState.gpu?.dispose();
    workerState.gpu = undefined;
    workerState.solver?.setGpuThermal(undefined);
    return;
  }
  if (running) return;
  running = true;
  try {
    const request = data as BenchmarkRequest;
    if (request.gpuPort) {
      workerState.gpu?.dispose();
      workerState.gpu = new RemoteGpuThermalClient(request.gpuPort);
      usingSharedHub = true;
      gpuAttempted = true;
    } else if (request.useGpu && !gpuAttempted && !usingSharedHub) {
      gpuAttempted = true;
      workerState.gpu = await createGpuThermalSolver();
      reportBackend();
    } else if (!request.useGpu && !usingSharedHub && workerState.gpu) {
      workerState.gpu.dispose();
      workerState.gpu = undefined;
    }

    const steps = benchmarkWork(request, undefined, workerState);
    const speed = request.speed ?? '4x';
    const duty = BENCHMARK_SPEEDS[speed].workerDuty;
    let pending: BenchmarkProgress | undefined;
    let sample: CFDMetrics | CFDMetrics[] | undefined;
    let lastReport = -Infinity;

    while (true) {
      const started = performance.now();
      const gpuWaitStart = workerState.gpu?.waitMs ?? 0;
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
      const wallMs = performance.now() - started;
      const gpuWaitMs = Math.max(0, (workerState.gpu?.waitMs ?? 0) - gpuWaitStart);
      const cpuMs = Math.max(0, wallMs - gpuWaitMs);
      const targetPauseMs = cpuMs * (1 / duty - 1);
      if (gpuWaitMs > 0) {
        const remainingPause = Math.ceil(targetPauseMs - gpuWaitMs);
        if (remainingPause > 0) {
          await new Promise<void>((resume) => setTimeout(resume, remainingPause));
        }
      } else {
        const pause = Math.max(MIN_PAUSE_MS, Math.ceil(targetPauseMs));
        await new Promise<void>((resume) => setTimeout(resume, pause));
      }
    }
  } catch (error) {
    send({ kind: 'error', message: error instanceof Error ? error.message : 'Benchmark stopped.' });
  } finally {
    running = false;
  }
};
