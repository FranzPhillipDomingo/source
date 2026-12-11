/// <reference lib="webworker" />

import { registerProfiles } from '@/lib/fanProfiles';
import { SimulationRequest, SimulationResponse, SimulationRun } from './simulationRun';

const context = self as unknown as DedicatedWorkerGlobalScope;
let run: SimulationRun | null = null;
let currentRunId = -1;

context.onmessage = ({ data }: MessageEvent<SimulationRequest>) => {
  try {
    if (data.kind === 'reset') {
      if (data.customProfiles?.length) registerProfiles(data.customProfiles);
      currentRunId = data.runId;
      run = new SimulationRun(data.inputs, data.profileB);
    } else if (run && data.runId === currentRunId) {
      if (data.customProfiles?.length) registerProfiles(data.customProfiles);
      run.advance(data.inputs, data.ticks);
    } else {
      throw new Error('This simulation run has expired.');
    }

    const { a, b } = run.snapshot();
    const buffers: Transferable[] = [];
    for (const frame of [a, b]) {
      if (!frame) continue;
      const { cellType, u, v, w, p, temp, inlets, roomVents } = frame.field;
      buffers.push(cellType.buffer, u.buffer, v.buffer, w.buffer, p.buffer, temp.buffer, inlets.buffer, roomVents.buffer);
    }
    const response: SimulationResponse = {
      kind: 'frame', runId: data.runId, inputs: data.inputs, a, b,
      fastTicks: data.kind === 'advance' && data.fast ? data.ticks : 0,
    };
    context.postMessage(response, buffers);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The simulation stopped.';
    context.postMessage({ kind: 'error', runId: data.runId, message } satisfies SimulationResponse);
  }
};
