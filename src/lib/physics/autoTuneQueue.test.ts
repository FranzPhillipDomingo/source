import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROFILES } from '@/lib/fanProfiles';
import { createAutoTuneRun, createAutoTuneVerifyRun, type AutoTuneProgress } from './autoTuneQueue';
import type { RpmSweepPoint, RpmSweepRequest, RpmSweepWorkerMessage } from './autoTuneSweep';
import type { BenchmarkMessage, BenchmarkReading, BenchmarkRequest, BenchmarkResult } from './benchmark';
import { DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES } from './cfdSolver';

function stubReading(score = 80): BenchmarkReading {
  return {
    coolantStartC: 28, caseShellStartC: 26, caseAirStartC: 26,
    caseShellPeakC: 30, caseAirPeakC: 32, psuPeakC: 34,
    caseAirTailC: 28, caseShellTailC: 27, psuTailC: 30,
    caseAirRiseMeanC: 2, heatSoakClimbC: 3,
    score, subScores: { thermal: score, acousticPower: score, airflowDust: score, stability: score, heatSoak: score },
    overTargetSec: 0, thermalViolationDegSec: 0, lowMarginSec: 0,
    heatJ: 1000, coolingJ: 100, noiseMeanDba: 30, noisePeakDba: 34,
    dustIngressMg: 0.01, unfilteredIntakeCfmMean: 0.1, maxNegativePressurePa: 0,
    stagnantHotPctMean: 0.5, recirculationMeanC: 0.5, backflowCfmMean: 0, bypassPctMean: 2,
    rpmReversals: 0, rpmJitterPerMin: 0.1, fanStallSec: 0, fanZeroCycles: 0,
    unsafeFallbackSec: 0, seriesInterferenceSec: 0, burstWasteRpm: 0,
    cpuStartC: 54, hotspotStartC: 40, cpuSwitchPeakC: 60, hotspotSwitchPeakC: 55,
    cpuSwitchEndC: 58, hotspotSwitchEndC: 52, cpuPeakC: 72, hotspotPeakC: 74,
    edgePeakC: 62, vramPeakC: 64, ssdPeakC: 48, dimmPeakC: 42, coolantPeakC: 35,
    cpuTailC: 68, hotspotTailC: 70, coolantTailC: 34,
    bankDutyMean: { radiator: 50, top: 25, bottom: 30, pump: 75 },
    issues: [],
  };
}

function makeFakeWorker(scoreFn?: (msg: BenchmarkRequest) => number) {
  const w = {
    postMessage: vi.fn((msg: BenchmarkRequest | RpmSweepRequest) => {
      setTimeout(() => {
        if ('kind' in msg && msg.kind === 'rpmSweep') {
          const pts: RpmSweepPoint[] = (msg.bank === null ? [0] : msg.duties).map((d) => ({
            duty: d,
            rpm: 600 + d * 15,
            duties: { radiator: 50, top: 25, bottom: 30, pump: 75 },
            rpms: { radiator: 1000, top: 800, bottom: 1200, pump: 2700, gpu: 1500 },
            temps: { cpu: 72 - d * 0.05, hotspot: 74, edge: 62, vram: 64, ssd: 48, dimm1: 42, dimm3: 42, coolant: 35, caseAir: 31, caseShell: 28 },
            noiseDba: 25 + d * 0.15,
            powerW: 3 + d * 0.1,
            negativePressurePa: 0,
            backflowCfm: 0,
            unfilteredIntakeCfm: 0.5,
            stagnantHotPct: 0.5,
            minHeadroomC: 18,
            score: 82 - Math.max(0, d - 60) * 0.1,
            subScores: { thermal: 84, heatSoak: 84, acousticPower: 80, airflowDust: 88, stability: 95 },
            seriesInterference: false,
          }));
          const reply: RpmSweepWorkerMessage = {
            kind: 'rpmSweepResult',
            jobId: msg.jobId,
            bank: msg.bank,
            workload: msg.workload,
            points: pts,
          };
          w.onmessage?.call(w as unknown as Worker, { data: reply } as MessageEvent);
        } else {
          const bMsg = msg as BenchmarkRequest;
          const profileId = bMsg.profiles[0];
          const count = bMsg.stageRange ? bMsg.stageRange[1] - bMsg.stageRange[0] : 1;
          const score = scoreFn ? scoreFn(bMsg) : profileId === PROFILES.main.id ? 80 : 83;
          const readings = Array.from({ length: count }, () => stubReading(score));
          const reply: BenchmarkMessage = {
            kind: 'complete',
            results: [{
              profileId,
              readings,
              averageScore: score,
              grade: 'A',
              subScores: { thermal: score, heatSoak: score, acousticPower: score, airflowDust: score, stability: score, faultResilience: 95, dustResilience: 85 },
              overTargetSec: 0,
              thermalViolationDegSec: 0,
              lowMarginSec: 0,
              efficiency: 10,
              noiseMeanDba: 30,
              noisePeakDba: 34,
              dustIngressMg: 0.01,
              unfilteredIntakeCfmMean: 0.1,
              stagnantHotPctMean: 0.5,
              recirculationMeanC: 0.5,
              backflowCfmMean: 0,
              rpmReversals: 0,
              rpmJitterPerMin: 0.1,
              fanStallCycles: 0,
              fanStallSec: 0,
              unsafeFallbackSec: 0,
              maxNegativePressurePa: 0,
              peakTemps: { cpu: 72, hotspot: 74, edge: 62, vram: 64, ssd: 48, dimm: 42, coolant: 35 },
              badFindings: [],
            } as BenchmarkResult],
          };
          w.onmessage?.call(w as unknown as Worker, { data: reply } as MessageEvent);
        }
      }, 0);
    }),
    terminate: vi.fn(),
    onmessage: null as Worker['onmessage'],
    onerror: null as Worker['onerror'],
    onmessageerror: null as Worker['onmessageerror'],
  };
  return w as unknown as Worker;
}

describe('autoTuneQueue', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs full lifecycle: sweep -> baseline -> search -> verify', async () => {
    const onProgress = vi.fn<(p: AutoTuneProgress) => void>();
    const onComplete = vi.fn();
    const onError = vi.fn();

    const run = createAutoTuneRun({
      request: {
        baseProfile: PROFILES.stable230Extreme,
        inputs: {
          profileId: 'stable230Extreme',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        depth: 'quick',
        proximity: 'balanced',
        targetSuiteId: 'standard',
        speed: '4x',
        useGpu: false,
      },
      logicalProcessors: 8,
      workerLimit: 4,
      createWorker: (() =>
        makeFakeWorker((bMsg) => (bMsg.profiles[0] === PROFILES.stable230Extreme.id ? 80 : 83))) as unknown as () => Worker,
      onProgress,
      onComplete,
      onFallback: vi.fn(),
      onError,
    });

    run.start();
    await vi.runAllTimersAsync();

    expect(onError).not.toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.stoppedEarly).toBe(false);
    expect(result.verifiedOnTargetSuite).toBe(true);
    expect(result.sweepSummary.banks.length).toBeGreaterThan(0);
    expect(result.winner.result.averageScore).toBeGreaterThanOrEqual(80);
    expect(result.roundLog.length).toBeGreaterThan(0);

    // Live observability telemetry assertions
    expect(onProgress.mock.calls.some((c) => c[0].liveSweepBanks.length > 0)).toBe(true);
    expect(onProgress.mock.calls.some((c) => c[0].roundCandidates.length > 0)).toBe(true);
    expect(onProgress.mock.calls.some((c) => c[0].activityLog.length > 0)).toBe(true);
    expect(onProgress.mock.calls.some((c) => c[0].operatorStats.length > 0)).toBe(true);
    expect(onProgress.mock.calls.some((c) => c[0].currentBestDiff.length > 0)).toBe(true);
    expect(onProgress.mock.calls.some((c) => c[0].evaluatedHistory.length > 1)).toBe(true);
    expect(result.evaluatedHistory.length).toBeGreaterThan(1);
  });

  it('supports stopAndKeepBest() mid-search and verify run preserves roundLog', async () => {
    const onComplete = vi.fn();
    let stopped = false;

    const run = createAutoTuneRun({
      request: {
        baseProfile: PROFILES.stable230Extreme,
        inputs: {
          profileId: 'stable230Extreme',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        depth: 'deep',
        proximity: 'balanced',
        targetSuiteId: 'full',
        speed: '4x',
        useGpu: false,
      },
      logicalProcessors: 8,
      workerLimit: 4,
      createWorker: (() => makeFakeWorker()) as unknown as () => Worker,
      onProgress: (p) => {
        if (!stopped && p.phase === 'search' && p.round >= 1 && p.bestSoFar) {
          stopped = true;
          run.stopAndKeepBest();
        }
      },
      onComplete,
      onFallback: vi.fn(),
      onError: vi.fn(),
    });

    run.start();
    await vi.runAllTimersAsync();

    expect(stopped).toBe(true);
    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.stoppedEarly).toBe(true);
    expect(result.verifiedOnTargetSuite).toBe(false);

    const onVerifyComplete = vi.fn();
    const verifyRun = createAutoTuneVerifyRun({
      baseProfile: result.baseProfile,
      candidateProfile: result.tunedProfile,
      inputs: {
        profileId: 'stable230Extreme',
        ambientC: 25,
        cpuWatts: 76,
        gpuWatts: 235,
        gpuZeroRpm: true,
        uncertainties: DEFAULT_UNCERTAINTIES,
        faults: DEFAULT_FAULTS,
      },
      targetSuiteId: 'standard',
      speed: '4x',
      useGpu: false,
      sweepSummary: result.sweepSummary,
      proximity: 'balanced',
      priorRoundLog: result.roundLog,
      priorRoundsCompleted: result.roundsCompleted,
      priorCandidatesEvaluated: result.candidatesEvaluated,
      logicalProcessors: 8,
      workerLimit: 4,
      createWorker: (() => makeFakeWorker()) as unknown as () => Worker,
      onProgress: vi.fn(),
      onComplete: onVerifyComplete,
      onFallback: vi.fn(),
      onError: vi.fn(),
    });
    verifyRun.start();
    await vi.runAllTimersAsync();

    expect(onVerifyComplete).toHaveBeenCalledTimes(1);
    const verified = onVerifyComplete.mock.calls[0][0];
    expect(verified.verifiedOnTargetSuite).toBe(true);
    expect(verified.roundLog.length).toBe(result.roundLog.length);
  });

  it('verifies multiple elites on full suite and selects runner-up if it scores higher on full', async () => {
    const onComplete = vi.fn();
    const run = createAutoTuneRun({
      request: {
        baseProfile: PROFILES.main,
        inputs: {
          profileId: 'main',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        depth: 'quick',
        proximity: 'balanced',
        targetSuiteId: 'full',
        speed: '4x',
        useGpu: false,
      },
      logicalProcessors: 8,
      workerLimit: 4,
      createWorker: (() =>
        makeFakeWorker((bMsg) => {
          const id = bMsg.profiles[0];
          const isFull = !bMsg.stagesOverride;
          if (id === PROFILES.main.id) return 80;
          if (id === 'autotune:r1:c0') return isFull ? 82 : 85;
          if (id === 'autotune:r1:c1') return isFull ? 86 : 84;
          return 81;
        })) as unknown as () => Worker,
      onProgress: vi.fn(),
      onComplete,
      onFallback: vi.fn(),
      onError: vi.fn(),
    });

    run.start();
    await vi.runAllTimersAsync();

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.tunedProfile.id).toBe('autotune:r1:c1');
    expect(result.winner.result.averageScore).toBeCloseTo(86, 5);
  });

  it('chains passes (tune -> load new tuned -> re-tune) until converged', async () => {
    const onPassComplete = vi.fn();
    const onComplete = vi.fn();
    const onError = vi.fn();

    const run = createAutoTuneRun({
      request: {
        baseProfile: PROFILES.main,
        inputs: {
          profileId: 'main',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        depth: 'quick',
        proximity: 'balanced',
        targetSuiteId: 'standard',
        speed: '4x',
        useGpu: false,
        iterateUntilBest: true,
        maxPasses: 5,
      },
      logicalProcessors: 8,
      workerLimit: 4,
      createWorker: (() =>
        makeFakeWorker((bMsg) => {
          const id = bMsg.profiles[0];
          if (id === PROFILES.main.id) return 80;
          if (id.startsWith('autotune:r1:')) return 82;
          if (id.startsWith('autotune:p2:r1:')) return 85;
          if (id.startsWith('autotune:p3:r1:')) return 84.5;
          return 80;
        })) as unknown as () => Worker,
      onProgress: vi.fn(),
      onPassComplete,
      onComplete,
      onFallback: vi.fn(),
      onError,
    });

    run.start();
    await vi.runAllTimersAsync();

    expect(onError).not.toHaveBeenCalled();
    expect(onPassComplete).toHaveBeenCalledTimes(2);
    expect(onPassComplete.mock.calls[0][0].pass).toBe(1);
    expect(onPassComplete.mock.calls[0][0].promoted).toBe(true);
    expect(onPassComplete.mock.calls[1][0].pass).toBe(2);
    expect(onPassComplete.mock.calls[1][0].promoted).toBe(true);

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.converged).toBe(true);
    expect(result.passesCompleted).toBe(3);
    expect(result.passHistory.length).toBe(3);
    expect(result.winner.result.averageScore).toBeCloseTo(85, 5);
    expect(result.tunedProfile.baseProfileId).toBe(PROFILES.main.id);
  });

  it('requeues sweep jobs on Phase 1 safety pause and completes on resume', async () => {
    const onComplete = vi.fn();
    const onError = vi.fn();
    let safetyCalls = 0;

    const run = createAutoTuneRun({
      request: {
        baseProfile: PROFILES.main,
        inputs: {
          profileId: 'main',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        depth: 'quick',
        proximity: 'balanced',
        targetSuiteId: 'standard',
        speed: '4x',
        useGpu: false,
      },
      logicalProcessors: 8,
      workerLimit: 2,
      createWorker: (() => makeFakeWorker()) as unknown as () => Worker,
      onProgress: vi.fn(),
      onComplete,
      onFallback: vi.fn(),
      onError,
      onSafetyPause: () => {
        safetyCalls++;
        if (safetyCalls === 1) {
          setTimeout(() => run.resume(1), 50);
        }
      },
    });

    run.start();
    await vi.runAllTimersAsync();

    expect(onError).not.toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0].sweepSummary.banks.length).toBeGreaterThan(0);
  });

  it('runs unlimited passes until converged when maxPasses is unlimited', async () => {
    const onProgress = vi.fn<(p: AutoTuneProgress) => void>();
    const onComplete = vi.fn();
    const onError = vi.fn();

    const run = createAutoTuneRun({
      request: {
        baseProfile: PROFILES.main,
        inputs: {
          profileId: 'main',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        depth: 'quick',
        proximity: 'balanced',
        targetSuiteId: 'standard',
        speed: '4x',
        useGpu: false,
        iterateUntilBest: true,
        maxPasses: 'unlimited',
      },
      logicalProcessors: 8,
      workerLimit: 4,
      createWorker: (() =>
        makeFakeWorker((bMsg) => {
          const id = bMsg.profiles[0];
          if (id === PROFILES.main.id) return 80;
          if (id.startsWith('autotune:r1:')) return 81.5;
          if (id.startsWith('autotune:p2:r1:')) return 83.0;
          if (id.startsWith('autotune:p3:r1:')) return 84.2;
          if (id.startsWith('autotune:p4:r1:')) return 84.1;
          return 80;
        })) as unknown as () => Worker,
      onProgress,
      onComplete,
      onFallback: vi.fn(),
      onError,
    });

    run.start();
    await vi.runAllTimersAsync();

    expect(onError).not.toHaveBeenCalled();
    expect(onProgress.mock.calls.some((c) => c[0].maxPasses === null)).toBe(true);
    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.converged).toBe(true);
    expect(result.passesCompleted).toBe(4);
    expect(result.winner.result.averageScore).toBeCloseTo(84.2, 5);
  });

  it('reuses a single SharedWorkerPool across sweep, baseline, search rounds, and passes', async () => {
    const createdWorkers: ReturnType<typeof makeFakeWorker>[] = [];
    const onComplete = vi.fn();
    const onError = vi.fn();

    const run = createAutoTuneRun({
      request: {
        baseProfile: PROFILES.main,
        inputs: {
          profileId: 'main',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        depth: 'quick',
        proximity: 'balanced',
        targetSuiteId: 'standard',
        speed: 'instant',
        useGpu: false,
        iterateUntilBest: true,
        maxPasses: 3,
      },
      logicalProcessors: 16,
      workerLimit: 4,
      createWorker: (() => {
        const w = makeFakeWorker((bMsg) => {
          const id = bMsg.profiles[0];
          if (id === PROFILES.main.id) return 80;
          if (id.startsWith('autotune:r1:')) return 82;
          return 80;
        }) as unknown as ReturnType<typeof makeFakeWorker>;
        createdWorkers.push(w);
        return w as unknown as Worker;
      }) as unknown as () => Worker,
      onProgress: vi.fn(),
      onComplete,
      onFallback: vi.fn(),
      onError,
    });

    run.start();
    await vi.runAllTimersAsync();

    expect(onError).not.toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(createdWorkers.length).toBeLessThanOrEqual(4);
    expect(createdWorkers.every((w) => (w as unknown as { terminate: ReturnType<typeof vi.fn> }).terminate.mock.calls.length === 1)).toBe(true);
  });

  it('downgrades subsequent Auto-Tune phases to 1x and CPU after a safety pause', async () => {
    type PressureCallback = (records: { source: 'cpu'; state: 'serious' | 'critical' }[]) => void;
    let pressure!: PressureCallback;
    vi.stubGlobal('PressureObserver', class {
      constructor(callback: PressureCallback) { pressure = callback; }
      observe = async () => {};
      disconnect = vi.fn();
    });
    const onComplete = vi.fn();
    const onError = vi.fn();
    const seenRequests: BenchmarkRequest[] = [];
    let safetyCalls = 0;

    const run = createAutoTuneRun({
      request: {
        baseProfile: PROFILES.main,
        inputs: {
          profileId: 'main',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        depth: 'quick',
        proximity: 'balanced',
        targetSuiteId: 'standard',
        speed: 'instant',
        useGpu: true,
      },
      logicalProcessors: 16,
      workerLimit: 4,
      createWorker: (() => {
        const w = makeFakeWorker();
        const origPost = w.postMessage;
        w.postMessage = vi.fn((msg: BenchmarkRequest | RpmSweepRequest) => {
          if (!('kind' in msg && msg.kind === 'rpmSweep')) {
            seenRequests.push(msg as BenchmarkRequest);
          }
          origPost(msg);
        }) as unknown as typeof w.postMessage;
        return w;
      }) as unknown as () => Worker,
      onProgress: vi.fn(),
      onComplete,
      onFallback: vi.fn(),
      onError,
      onSafetyPause: () => {
        safetyCalls++;
        if (safetyCalls === 1) {
          setTimeout(() => run.resume(1), 50);
        }
      },
    });

    run.start();
    pressure([{ source: 'cpu', state: 'serious' }]);
    await vi.runAllTimersAsync();
    vi.unstubAllGlobals();

    expect(onError).not.toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(seenRequests.length).toBeGreaterThan(0);
    expect(seenRequests.every((r) => r.speed === '1x' && r.useGpu === false)).toBe(true);
  });

  it('emits checkpoints and resumes from a saved checkpoint', async () => {
    const checkpoints: Parameters<NonNullable<Parameters<typeof createAutoTuneRun>[0]['onCheckpoint']>>[0][] = [];
    const onComplete1 = vi.fn();
    const run1 = createAutoTuneRun({
      request: {
        baseProfile: PROFILES.main,
        inputs: {
          profileId: 'main',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        depth: 'quick',
        proximity: 'balanced',
        goal: 'balanced',
        targetSuiteId: 'standard',
        speed: '4x',
        useGpu: false,
      },
      logicalProcessors: 8,
      workerLimit: 4,
      createWorker: (() => makeFakeWorker()) as unknown as () => Worker,
      onProgress: vi.fn(),
      onCheckpoint: (cp) => checkpoints.push(cp),
      onComplete: onComplete1,
      onFallback: vi.fn(),
      onError: vi.fn(),
    });

    run1.start();
    await vi.runAllTimersAsync();
    expect(onComplete1).toHaveBeenCalledTimes(1);
    expect(checkpoints.length).toBeGreaterThan(0);

    const saved = checkpoints[0];
    const onComplete2 = vi.fn();
    const run2 = createAutoTuneRun({
      request: saved.request,
      logicalProcessors: 8,
      workerLimit: 4,
      createWorker: (() => makeFakeWorker()) as unknown as () => Worker,
      initialCheckpoint: saved,
      onProgress: vi.fn(),
      onComplete: onComplete2,
      onFallback: vi.fn(),
      onError: vi.fn(),
    });

    run2.start();
    await vi.runAllTimersAsync();
    expect(onComplete2).toHaveBeenCalledTimes(1);
  });

  it('resumes a full-suite auto-tune from a verify checkpoint cleanly', async () => {
    const checkpoints: Parameters<NonNullable<Parameters<typeof createAutoTuneRun>[0]['onCheckpoint']>>[0][] = [];
    const onComplete1 = vi.fn();
    const run1 = createAutoTuneRun({
      request: {
        baseProfile: PROFILES.main,
        inputs: {
          profileId: 'main',
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        depth: 'quick',
        proximity: 'balanced',
        goal: 'balanced',
        targetSuiteId: 'full',
        speed: '4x',
        useGpu: false,
      },
      logicalProcessors: 8,
      workerLimit: 4,
      createWorker: (() => makeFakeWorker()) as unknown as () => Worker,
      onProgress: vi.fn(),
      onCheckpoint: (cp) => checkpoints.push(cp),
      onComplete: onComplete1,
      onFallback: vi.fn(),
      onError: vi.fn(),
    });

    run1.start();
    await vi.runAllTimersAsync();
    expect(onComplete1).toHaveBeenCalledTimes(1);

    const verifyCp = checkpoints.find((c) => c.nextStep.kind === 'verify');
    expect(verifyCp).toBeDefined();

    const onComplete2 = vi.fn();
    const run2 = createAutoTuneRun({
      request: verifyCp!.request,
      logicalProcessors: 8,
      workerLimit: 4,
      createWorker: (() => makeFakeWorker()) as unknown as () => Worker,
      initialCheckpoint: verifyCp!,
      onProgress: vi.fn(),
      onComplete: onComplete2,
      onFallback: vi.fn(),
      onError: vi.fn(),
    });

    run2.start();
    await vi.runAllTimersAsync();
    expect(onComplete2).toHaveBeenCalledTimes(1);
    expect(onComplete2.mock.calls[0][0].verifiedOnTargetSuite).toBe(true);
  });
});
