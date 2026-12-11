'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProfileDefinition, ProfileId } from '@/lib/fanProfiles';
import type { SimulationInputs } from '@/lib/physics/cfdSolver';
import { FAST_FORWARD_TICKS, TICK_SECONDS, SimulationRequest, SimulationResponse } from '@/lib/physics/simulationRun';

type FrameResponse = Extract<SimulationResponse, { kind: 'frame' }>;

interface PendingBatch {
  runId: number;
  expectB: boolean;
  a: FrameResponse | null;
  b: FrameResponse | null;
}

export function useCaseSimulation(
  inputs: SimulationInputs,
  profileB: ProfileId | null,
  paused: boolean,
  customProfiles?: ProfileDefinition[],
  profileVersion = 0,
  suspended = false,
  resetKey = inputs.profileId,
) {
  const settings = useRef({ inputs, profileB, paused, customProfiles, suspended });
  settings.current = { inputs, profileB, paused, customProfiles, suspended };
  const workerARef = useRef<Worker | null>(null);
  const workerBRef = useRef<Worker | null>(null);
  const busy = useRef(false);
  const pendingBatchRef = useRef<PendingBatch | null>(null);
  const restartPending = useRef(true);
  const lastProfilesSentRef = useRef<ProfileDefinition[] | undefined>(undefined);
  const stepsPending = useRef(0);
  const fastTicks = useRef(0);
  const runId = useRef(0);
  const failed = useRef(false);
  const [frame, setFrame] = useState<FrameResponse | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const reportError = useCallback((message: string) => {
    failed.current = true;
    fastTicks.current = 0;
    stepsPending.current = 0;
    busy.current = false;
    pendingBatchRef.current = null;
    setRemainingSec(0);
    setError(message);
  }, []);

  const dispatch = useCallback((automatic: boolean) => {
    const workerA = workerARef.current;
    const { inputs: current, profileB: second, paused: isPaused, customProfiles: profiles, suspended: isSuspended } = settings.current;
    const workerB = second ? workerBRef.current : null;
    if (!workerA || (second && !workerB) || busy.current || failed.current || isSuspended) return;

    let messageA: SimulationRequest;
    const profilesChanged = profiles !== lastProfilesSentRef.current;
    if (restartPending.current) {
      restartPending.current = false;
      lastProfilesSentRef.current = profiles;
      messageA = { kind: 'reset', runId: runId.current, inputs: current, profileB: null, customProfiles: profiles };
    } else if (fastTicks.current > 0) {
      lastProfilesSentRef.current = profiles;
      messageA = { kind: 'advance', runId: runId.current, inputs: current, ticks: Math.min(4, fastTicks.current), fast: true, ...(profilesChanged ? { customProfiles: profiles } : {}) };
    } else if (stepsPending.current > 0 || (automatic && !isPaused && !document.hidden)) {
      stepsPending.current = Math.max(0, stepsPending.current - 1);
      lastProfilesSentRef.current = profiles;
      messageA = { kind: 'advance', runId: runId.current, inputs: current, ticks: 1, fast: false, ...(profilesChanged ? { customProfiles: profiles } : {}) };
    } else {
      return;
    }

    busy.current = true;
    pendingBatchRef.current = { runId: messageA.runId, expectB: Boolean(second && workerB), a: null, b: null };
    workerA.postMessage(messageA);
    if (second && workerB) {
      workerB.postMessage({ ...messageA, inputs: { ...current, profileId: second, manualFans: undefined } });
    }
  }, []);

  const handleWorkerMessage = useCallback((slot: 'a' | 'b', data: SimulationResponse) => {
    if (data.runId !== runId.current) return;
    if (data.kind === 'error') {
      reportError(data.message);
      return;
    }
    const batch = pendingBatchRef.current;
    if (!batch || batch.runId !== data.runId) return;
    batch[slot] = data;
    if (!batch.a || (batch.expectB && !batch.b)) return;

    busy.current = false;
    pendingBatchRef.current = null;
    const combined: FrameResponse = {
      ...batch.a,
      b: batch.b ? batch.b.a : null,
    };
    setFrame(combined);
    if (combined.fastTicks > 0) {
      fastTicks.current = Math.max(0, fastTicks.current - combined.fastTicks);
      setRemainingSec(fastTicks.current * TICK_SECONDS);
    }
    dispatch(false);
  }, [dispatch, reportError]);

  useEffect(() => {
    let workerA: Worker;
    try {
      workerA = new Worker(new URL('../lib/physics/simulation.worker.ts', import.meta.url));
    } catch {
      setError('The simulation worker could not start.');
      return;
    }
    workerARef.current = workerA;
    busy.current = false;
    workerA.onmessage = ({ data }: MessageEvent<SimulationResponse>) => handleWorkerMessage('a', data);
    workerA.onerror = () => reportError('The simulation worker stopped unexpectedly.');
    workerA.onmessageerror = () => reportError('The simulation data could not be read.');
    const timer = window.setInterval(() => dispatch(true), TICK_SECONDS * 1000);
    return () => {
      window.clearInterval(timer);
      workerARef.current = null;
      workerA.terminate();
    };
  }, [dispatch, handleWorkerMessage, reportError]);

  useEffect(() => {
    if (!profileB) {
      workerBRef.current?.terminate();
      workerBRef.current = null;
      return;
    }
    let workerB: Worker;
    try {
      workerB = new Worker(new URL('../lib/physics/simulation.worker.ts', import.meta.url));
    } catch {
      reportError('The comparison simulation worker could not start.');
      return;
    }
    workerBRef.current = workerB;
    workerB.onmessage = ({ data }: MessageEvent<SimulationResponse>) => handleWorkerMessage('b', data);
    workerB.onerror = () => reportError('The comparison simulation worker stopped unexpectedly.');
    workerB.onmessageerror = () => reportError('The comparison simulation data could not be read.');
    return () => {
      workerBRef.current = null;
      workerB.terminate();
    };
  }, [profileB, handleWorkerMessage, reportError]);

  const reset = useCallback(() => {
    runId.current++;
    fastTicks.current = 0;
    stepsPending.current = 0;
    busy.current = false;
    pendingBatchRef.current = null;
    restartPending.current = true;
    if (workerARef.current) {
      failed.current = false;
      setError(null);
    }
    setFrame(null);
    setRemainingSec(0);
    dispatch(false);
  }, [dispatch]);

  useEffect(reset, [resetKey, profileB, profileVersion, reset]);
  useEffect(() => {
    if (!suspended) dispatch(false);
  }, [suspended, dispatch]);

  const singleStep = () => {
    if (failed.current || fastTicks.current) return;
    stepsPending.current++;
    dispatch(false);
  };

  const toggleFastForward = () => {
    if (failed.current) return;
    fastTicks.current = fastTicks.current > 0 ? 0 : FAST_FORWARD_TICKS;
    setRemainingSec(fastTicks.current * TICK_SECONDS);
    dispatch(false);
  };

  return { frame, error, remainingSec, reset, singleStep, toggleFastForward };
}
