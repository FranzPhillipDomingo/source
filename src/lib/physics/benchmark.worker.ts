/// <reference lib="webworker" />

import {
  runRpmSweepPoint,
  type RpmSweepPoint,
  type RpmSweepRequest,
  type RpmSweepWorkerMessage,
} from './autoTuneSweep';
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
import { B4CFDSolver, type CFDMetrics } from './cfdSolver';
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

type WorkerInboundMessage = BenchmarkRequest | RpmSweepRequest | { kind: 'gpuDisabled' };

function send(message: BenchmarkMessage | RpmSweepWorkerMessage) {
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
    const request = data as BenchmarkRequest | RpmSweepRequest;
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

    if ('kind' in request && request.kind === 'rpmSweep') {
      const sweepReq = request;
      const solver = workerState.solver ?? new B4CFDSolver(sweepReq.inputs, workerState.gpu);
      if (workerState.solver) solver.setGpuThermal(workerState.gpu);
      workerState.solver = solver;
      const duty = BENCHMARK_SPEEDS[sweepReq.speed ?? '4x'].workerDuty;
      const duties = sweepReq.bank === null ? [0] : sweepReq.duties;
      const points: RpmSweepPoint[] = [];
      for (let i = 0; i < duties.length; i++) {
        const started = performance.now();
        const gpuWaitStart = workerState.gpu?.waitMs ?? 0;
        const point = await runRpmSweepPoint(
          solver,
          sweepReq.profile,
          sweepReq.inputs,
          sweepReq.workload,
          sweepReq.bank,
          duties[i],
          sweepReq.baseDuties,
          Boolean(workerState.gpu?.available),
        );
        if (gpuAttempted) reportBackend();
        points.push(point);
        send({
          kind: 'rpmSweepProgress',
          jobId: sweepReq.jobId,
          completed: i + 1,
          total: duties.length,
          point,
          nextDuty: duties[i + 1],
        });
        const wallMs = performance.now() - started;
        const gpuWaitMs = Math.max(0, (workerState.gpu?.waitMs ?? 0) - gpuWaitStart);
        const cpuMs = Math.max(0, wallMs - gpuWaitMs);
        const targetPauseMs = cpuMs * (1 / duty - 1);
        const pause = gpuWaitMs > 0 ? Math.ceil(targetPauseMs - gpuWaitMs) : Math.max(MIN_PAUSE_MS, Math.ceil(targetPauseMs));
        if (pause > 0 && i < duties.length - 1) {
          await new Promise<void>((resume) => setTimeout(resume, pause));
        }
      }
      send({ kind: 'rpmSweepResult', jobId: sweepReq.jobId, bank: sweepReq.bank, workload: sweepReq.workload, points });
      return;
    }

    const benchReq = request as BenchmarkRequest;
    const steps = benchmarkWork(benchReq, undefined, workerState);
    const speed = benchReq.speed ?? '4x';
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
