'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProfileDefinition, ProfileId } from '@/lib/fanProfiles';
import type { SimulationInputs } from '@/lib/physics/cfdSolver';
import { FAST_FORWARD_TICKS, TICK_SECONDS, SimulationRequest, SimulationResponse } from '@/lib/physics/simulationRun';

type FrameResponse = Extract<SimulationResponse, { kind: 'frame' }>;

export function useCaseSimulation(
  inputs: SimulationInputs,
  profileB: ProfileId | null,
  paused: boolean,
  customProfiles?: ProfileDefinition[],
  profileVersion = 0,
  suspended = false,
) {
  const settings = useRef({ inputs, profileB, paused, customProfiles, suspended });
  settings.current = { inputs, profileB, paused, customProfiles, suspended };
  const workerRef = useRef<Worker | null>(null);
  const busy = useRef(false);
  const restartPending = useRef(true);
  const stepsPending = useRef(0);
  const fastTicks = useRef(0);
  const runId = useRef(0);
  const failed = useRef(false);
  const [frame, setFrame] = useState<FrameResponse | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const dispatch = useCallback((automatic: boolean) => {
    const worker = workerRef.current;
    if (!worker || busy.current || failed.current || settings.current.suspended) return;
    const { inputs: current, profileB: second, paused: isPaused, customProfiles: profiles } = settings.current;
    let message: SimulationRequest;
    if (restartPending.current) {
      restartPending.current = false;
      message = { kind: 'reset', runId: runId.current, inputs: current, profileB: second, customProfiles: profiles };
    } else if (fastTicks.current > 0) {
      message = { kind: 'advance', runId: runId.current, inputs: current, ticks: Math.min(4, fastTicks.current), fast: true };
    } else if (stepsPending.current > 0 || (automatic && !isPaused && !document.hidden)) {
      stepsPending.current = Math.max(0, stepsPending.current - 1);
      message = { kind: 'advance', runId: runId.current, inputs: current, ticks: 1, fast: false };
    } else {
      return;
    }
    busy.current = true;
    worker.postMessage(message);
  }, []);

  useEffect(() => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('../lib/physics/simulation.worker.ts', import.meta.url));
    } catch {
      setError('The simulation worker could not start.');
      return;
    }
    workerRef.current = worker;
    busy.current = false;
    const reportError = (message: string) => {
      failed.current = true;
      fastTicks.current = 0;
      stepsPending.current = 0;
      busy.current = false;
      setRemainingSec(0);
      setError(message);
    };
    worker.onmessage = ({ data }: MessageEvent<SimulationResponse>) => {
      busy.current = false;
      if (data.runId === runId.current) {
        if (data.kind === 'error') {
          reportError(data.message);
          return;
        }
        setFrame(data);
        if (data.fastTicks > 0) {
          fastTicks.current = Math.max(0, fastTicks.current - data.fastTicks);
          setRemainingSec(fastTicks.current * TICK_SECONDS);
        }
      }
      dispatch(false);
    };
    worker.onerror = () => reportError('The simulation worker stopped unexpectedly.');
    worker.onmessageerror = () => reportError('The simulation data could not be read.');
    const timer = window.setInterval(() => dispatch(true), TICK_SECONDS * 1000);
    return () => {
      window.clearInterval(timer);
      workerRef.current = null;
      worker.terminate();
    };
  }, [dispatch]);

  const reset = useCallback(() => {
    runId.current++;
    fastTicks.current = 0;
    stepsPending.current = 0;
    restartPending.current = true;
    if (workerRef.current) {
      failed.current = false;
      setError(null);
    }
    setFrame(null);
    setRemainingSec(0);
    dispatch(false);
  }, [dispatch]);

  useEffect(reset, [inputs.profileId, profileB, profileVersion, reset]);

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
