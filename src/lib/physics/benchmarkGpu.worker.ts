/// <reference lib="webworker" />

import { GpuComputeHub, type GpuHubControlMessage } from './gpuThermalHub';
import { createBatchedGpuThermalSolver } from './gpuThermalSolver';

const worker = self as unknown as DedicatedWorkerGlobalScope;

const hub = new GpuComputeHub({
  createSolver: (maxSlots, onLost) => createBatchedGpuThermalSolver(maxSlots, onLost),
  onBackend: (backend) => worker.postMessage({ kind: 'backend', backend }),
});

worker.onmessage = ({ data }: MessageEvent<GpuHubControlMessage>) => {
  hub.handleControl(data);
  if (data?.kind === 'dispose') {
    worker.postMessage({ kind: 'disposed' });
  }
};
