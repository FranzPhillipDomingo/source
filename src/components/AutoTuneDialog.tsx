'use client';

import {
  clearRunCheckpoint,
  formatCheckpointAge,
  loadRunCheckpoint,
  saveRunCheckpoint,
  type AutoTuneSavedCheckpoint,
} from '@/lib/runCheckpoints';

import { useEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getAllProfiles, type ProfileDefinition, type ProfileId } from '@/lib/fanProfiles';
import {
  AUTO_TUNE_DEPTHS,
  AUTO_TUNE_GOALS,
  AUTO_TUNE_PROXIMITIES,
  buildAutoTuneMarkdownReport,
  type AutoTuneDepthId,
  type AutoTuneFinalResult,
  type AutoTuneGoalId,
  type AutoTunePassRecord,
  type AutoTuneProximityId,
  type AutoTuneSearchMode,
} from '@/lib/physics/autoTune';
import type { BankWorkloadSweep } from '@/lib/physics/autoTuneSweep';
import {
  createAutoTuneRun,
  createAutoTuneVerifyRun,
  type AutoTuneActivityEvent,
  type AutoTuneHandle,
  type AutoTuneProgress,
  type AutoTuneVerifyProgress,
  type AutoTuneWorkerActivity,
} from '@/lib/physics/autoTuneQueue';
import {
  BENCHMARK_SPEEDS,
  BENCHMARK_SUITES,
  type BenchmarkSpeed,
  type BenchmarkSuiteId,
} from '@/lib/physics/benchmark';
import {
  BENCHMARK_THREAD_SHARE,
  benchmarkMaxWorkers,
  benchmarkSupportsGpu,
  benchmarkWorkerLimit,
  benchmarkWorkerOptions,
} from '@/lib/physics/benchmarkQueue';
import { MAX_GPU_SLOTS } from '@/lib/physics/gpuThermalSolver';
import type { SimulationInputs } from '@/lib/physics/cfdSolver';
import {
  DEFAULT_THERMAL_LIMITS,
  hasCustomThermalLimits,
  resolveThermalLimits,
  type ThermalLimits,
} from '@/lib/physics/coolingComparison';
import { BenchmarkConditions } from './BenchmarkConditions';
import {
  CandidateParetoChart,
  ConvergenceTrajectoryChart,
  PeakTempHeadroomChart,
  RpmSweepCurveChart,
  SubScoreRadarChart,
} from './AutoTuneCharts';
import { ProfileDiffInspector, type SelectableProfileOption } from './ProfileDiffInspector';
import {
  ActivityIcon,
  AlertTriangleIcon,
  CompareIcon,
  CopyIcon,
  GaugeIcon,
  ShieldCheckIcon,
  SlidersIcon,
  VolumeIcon,
  WindIcon,
} from './Icons';
import { DEFAULT_BENCHMARK_CONDITIONS } from './simulationControls';

const subscribeHardwareThreads = () => () => {};
const getHardwareThreads = () =>
  typeof navigator !== 'undefined' && Number.isFinite(navigator.hardwareConcurrency) && navigator.hardwareConcurrency >= 1
    ? navigator.hardwareConcurrency
    : 1;
const getServerHardwareThreads = () => 9;

const MODE_LABELS: Record<AutoTuneSearchMode, string> = {
  explore: 'Exploring',
  refine: 'Refining',
  polish: 'Coordinate Polish',
  reheat: 'Reheating',
};

type LiveTabId = 'activity' | 'curve' | 'sweep' | 'thermals' | 'diff';
type ResultTabId = 'overview' | 'graphs' | 'sweep' | 'diffs';

function formatElapsedClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function WorkerActivityCards({ workers }: { workers: readonly AutoTuneWorkerActivity[] }) {
  if (workers.length === 0) {
    return (
      <div className="wb-autotune-empty-card">
        <ActivityIcon size={15} />
        <span>Preparing next worker batch…</span>
      </div>
    );
  }
  return (
    <div className="wb-autotune-workers-grid">
      {workers.map((w) => (
        <div key={w.id} className="wb-autotune-worker-card">
          <div className="wb-autotune-worker-head">
            <div className="wb-autotune-worker-title">
              <span className={`wb-autotune-kind-pill ${w.kind}`}>
                {w.kind === 'sweep' ? 'SWEEP' : 'CFD'}
              </span>
              <strong>{w.title}</strong>
              {w.operator && <span className="wb-autotune-op-pill">{w.operator}</span>}
            </div>
            <span className="wb-autotune-worker-pct">{w.progressPct}%</span>
          </div>
          <div className="wb-autotune-worker-sub">{w.subtitle}</div>
          <div className="wb-autotune-mini-progress" aria-hidden="true">
            <div style={{ width: `${Math.min(100, Math.max(0, w.progressPct))}%` }} />
          </div>
          {w.metrics && (
            <div className="wb-autotune-metric-pills">
              <span>CPU {w.metrics.cpuC.toFixed(1)}°</span>
              <span>HS {w.metrics.hotspotC.toFixed(1)}°</span>
              <span>SSD {w.metrics.ssdC.toFixed(1)}°</span>
              <span>Loop {w.metrics.coolantC.toFixed(1)}°</span>
              <span><VolumeIcon size={11} /> {w.metrics.noiseDba.toFixed(1)} dBA</span>
              {w.metrics.powerW !== undefined && <span>{w.metrics.powerW.toFixed(1)} W</span>}
              {w.metrics.score !== undefined && <span><strong>{w.metrics.score.toFixed(1)}</strong> pts</span>}
              {w.metrics.rpmSummary && <span className="wb-autotune-rpm-pill">{w.metrics.rpmSummary}</span>}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const EVENT_BADGE_LABELS: Record<AutoTuneActivityEvent['kind'], string> = {
  pass: 'PASS',
  best: 'BEST',
  round: 'ROUND',
  sweep: 'SWEEP',
  warn: 'WARN',
  info: 'INFO',
};

function renderSweepPointsTable(sweep: BankWorkloadSweep, bankMaxDuty: number) {
  return (
    <div className="wb-benchmark-table-wrap" style={{ marginTop: 6 }}>
      <table className="wb-benchmark-table">
        <thead>
          <tr>
            <th>Duty %</th>
            <th>RPM</th>
            <th>Focus °C</th>
            <th>°C/100 RPM</th>
            <th>Noise</th>
            <th>Power</th>
            <th>Neg Pa</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {sweep.points.map((pt, idx) => {
            const step = idx > 0 ? sweep.steps[idx - 1] : null;
            const isOptimal = idx === sweep.optimalIndex;
            const isKnee = idx === sweep.kneeIndex && sweep.hasBadDiminishingReturns;
            const isBaseline = Math.abs(pt.duty - sweep.baselineDuty) < 3 || Math.abs(pt.duty - bankMaxDuty) < 3;
            const isBad = Boolean(step?.isBadDiminishingReturn);
            const rowClass = isOptimal
              ? 'wb-autotune-row-optimal'
              : isKnee
                ? 'wb-autotune-row-knee'
                : isBad
                  ? 'wb-autotune-row-bad'
                  : undefined;
            return (
              <tr key={pt.duty} className={rowClass}>
                <td>
                  {pt.duty}%
                  {isOptimal && <span className="wb-autotune-tag optimal">Sweet Spot</span>}
                  {isKnee && <span className="wb-autotune-tag knee">Knee</span>}
                  {isBaseline && <span className="wb-autotune-tag baseline">Base</span>}
                  {isBad && <span className="wb-autotune-tag bad">Bad DR</span>}
                </td>
                <td>{Math.round(pt.rpm)}</td>
                <td>{(pt.temps.cpu * 0.4 + pt.temps.hotspot * 0.4 + pt.temps.ssd * 0.2).toFixed(1)}</td>
                <td>{step ? step.tempDropPer100Rpm.toFixed(2) : '—'}</td>
                <td>{pt.noiseDba.toFixed(1)} dBA</td>
                <td>{pt.powerW.toFixed(1)} W</td>
                <td>{pt.negativePressurePa.toFixed(3)}</td>
                <td><strong>{pt.score.toFixed(2)}</strong></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export interface AutoTuneDialogHandle {
  openAutoTune: (profileId?: ProfileId) => void;
}

export function AutoTuneDialog({
  ref,
  inputs: workbenchInputs,
  profiles,
  activeProfileId,
  onOpenChange,
  onApplyDraft,
}: {
  ref?: React.Ref<AutoTuneDialogHandle>;
  inputs: SimulationInputs;
  profiles?: ProfileDefinition[];
  activeProfileId: ProfileId;
  onOpenChange: (open: boolean) => void;
  onApplyDraft: (profile: ProfileDefinition, options?: { openSave?: boolean; sourceProfileId?: ProfileId; silent?: boolean }) => void;
}) {
  const [conditions, setConditions] = useState(DEFAULT_BENCHMARK_CONDITIONS);
  const inputs: SimulationInputs = useMemo(
    () => ({ ...workbenchInputs, ...conditions }),
    [workbenchInputs, conditions],
  );
  const available = useMemo(() => profiles ?? getAllProfiles(), [profiles]);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const runRef = useRef<AutoTuneHandle | null>(null);
  const verifyRef = useRef<ReturnType<typeof createAutoTuneVerifyRun> | null>(null);

  const [startProfileId, setStartProfileId] = useState<ProfileId>(activeProfileId);
  const [depth, setDepth] = useState<AutoTuneDepthId>('deep');
  const [proximity, setProximity] = useState<AutoTuneProximityId>('balanced');
  const [goal, setGoal] = useState<AutoTuneGoalId>('balanced');
  const [iterateUntilBest, setIterateUntilBest] = useState(true);
  const [maxPasses, setMaxPasses] = useState<number | 'unlimited'>('unlimited');
  const [targetSuiteId, setTargetSuiteId] = useState<BenchmarkSuiteId>('full');
  const [speed, setSpeed] = useState<BenchmarkSpeed>('4x');
  const [threadLimit, setThreadLimit] = useState<number | 'auto'>('auto');
  const [threadDraft, setThreadDraft] = useState<string | null>(null);
  const [useGpu, setUseGpu] = useState(true);
  const [ignoreEfficiency, setIgnoreEfficiency] = useState(false);
  const [thermalLimits, setThermalLimits] = useState<ThermalLimits>({ ...DEFAULT_THERMAL_LIMITS });

  const logicalProcessors = useSyncExternalStore(subscribeHardwareThreads, getHardwareThreads, getServerHardwareThreads);
  const workerOptions = benchmarkWorkerOptions(logicalProcessors);
  const autoWorkerLimit = benchmarkWorkerLimit(logicalProcessors);
  const maxWorkers = benchmarkMaxWorkers(logicalProcessors);
  const effectiveThreadLimit = threadLimit === 'auto' ? autoWorkerLimit : benchmarkWorkerLimit(logicalProcessors, threadLimit);

  const [progress, setProgress] = useState<AutoTuneProgress | null>(null);
  const [verifyPct, setVerifyPct] = useState<number | null>(null);
  const [verifyDetail, setVerifyDetail] = useState<AutoTuneVerifyProgress | null>(null);
  const [liveTab, setLiveTab] = useState<LiveTabId>('activity');
  const [resultTab, setResultTab] = useState<ResultTabId>('overview');
  const [dialogMode, setDialogMode] = useState<'optimizer' | 'compare'>('optimizer');
  const [compareIdA, setCompareIdA] = useState<string>(activeProfileId);
  const [compareIdB, setCompareIdB] = useState<string>(activeProfileId);
  const [liveNowMs, setLiveNowMs] = useState<number>(() => Date.now());
  const runStartedAtRef = useRef<number | null>(null);
  const [result, setResult] = useState<AutoTuneFinalResult | null>(null);
  const [runInputs, setRunInputs] = useState<SimulationInputs | null>(null);
  const [safetyPausedMsg, setSafetyPausedMsg] = useState('');
  const [savedCheckpoint, setSavedCheckpoint] = useState<AutoTuneSavedCheckpoint | null>(null);

  function refreshCheckpoint() {
    void loadRunCheckpoint('autotune').then(setSavedCheckpoint);
  }

  useEffect(() => {
    refreshCheckpoint();
  }, []);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const selectedProfile = available.find((p) => p.id === startProfileId) ?? available[0];
  const running = progress !== null || verifyPct !== null;

  useEffect(() => {
    if (!running) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [running]);

  const compareOptions = useMemo<SelectableProfileOption[]>(() => {
    const opts: SelectableProfileOption[] = [];
    if (result?.tunedProfile) {
      opts.push({
        id: '__autotune_result__',
        label: `Auto-Tuned Result (from ${result.baseProfile.label})`,
        profile: result.tunedProfile,
      });
    } else if (progress?.bestSoFar) {
      opts.push({
        id: '__autotune_live__',
        label: `Auto-Tune Live Best (P${progress.pass} R${progress.round})`,
        profile: progress.bestSoFar.profile,
      });
    }
    for (const p of available) {
      opts.push({ id: p.id, label: p.label, profile: p });
    }
    return opts;
  }, [available, progress?.bestSoFar, progress?.pass, progress?.round, result]);

  const compareEntryA = compareOptions.find((o) => o.id === compareIdA) ?? compareOptions[0];
  const compareEntryB = compareOptions.find((o) => o.id === compareIdB) ?? compareOptions[1] ?? compareOptions[0];

  function pickDefaultComparePair(primaryId: ProfileId) {
    const primary = available.find((p) => p.id === primaryId) ?? available[0];
    const aId = primary?.id ?? primaryId;
    setCompareIdA(aId);
    if (result?.tunedProfile) {
      setCompareIdB('__autotune_result__');
    } else if (progress?.bestSoFar) {
      setCompareIdB('__autotune_live__');
    } else if (primary?.baseProfileId && available.some((p) => p.id === primary.baseProfileId && p.id !== aId)) {
      setCompareIdB(primary.baseProfileId);
    } else {
      const other = available.find((p) => p.id !== aId);
      setCompareIdB(other?.id ?? aId);
    }
  }

  useEffect(() => {
    if (!running) {
      runStartedAtRef.current = null;
      return;
    }
    if (runStartedAtRef.current === null) runStartedAtRef.current = Date.now();
    setLiveNowMs(Date.now());
    const id = setInterval(() => setLiveNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  function stopAll() {
    runRef.current?.cancel();
    runRef.current = null;
    verifyRef.current?.cancel();
    verifyRef.current = null;
    setProgress(null);
    setVerifyPct(null);
    setVerifyDetail(null);
    setSafetyPausedMsg('');
  }

  useEffect(() => () => stopAll(), []);

  useImperativeHandle(ref, () => ({
    openAutoTune: (profileId) => {
      const targetId = profileId ?? activeProfileId;
      setStartProfileId(targetId);
      pickDefaultComparePair(targetId);
      if (!dialogRef.current?.open) {
        dialogRef.current?.showModal();
        onOpenChange(true);
      }
      refreshCheckpoint();
    },
  }));

  function start(resumeCheckpoint?: AutoTuneSavedCheckpoint) {
    if (running || (!resumeCheckpoint && !selectedProfile)) return;
    if (!resumeCheckpoint) {
      void clearRunCheckpoint('autotune');
    }
    setSavedCheckpoint(null);
    setResult(null);
    setCopied(false);
    setSafetyPausedMsg('');
    const requestPayload = resumeCheckpoint
      ? resumeCheckpoint.request
      : {
          baseProfile: selectedProfile!,
          inputs,
          depth,
          proximity,
          goal,
          ignoreEfficiency,
          thermalLimits: hasCustomThermalLimits(thermalLimits) ? resolveThermalLimits(thermalLimits) : undefined,
          targetSuiteId,
          speed,
          useGpu,
          iterateUntilBest,
          maxPasses,
        };
    setRunInputs(requestPayload.inputs);
    setMessage(resumeCheckpoint ? 'Resuming Auto-Tune from checkpoint…' : 'Auto-Tune running…');

    const handle = createAutoTuneRun({
      request: requestPayload,
      logicalProcessors,
      workerLimit: threadLimit === 'auto' ? undefined : threadLimit,
      createWorker: () => new Worker(new URL('../lib/physics/benchmark.worker.ts', import.meta.url)),
      createGpuWorker: () => new Worker(new URL('../lib/physics/benchmarkGpu.worker.ts', import.meta.url)),
      initialCheckpoint: resumeCheckpoint,
      onProgress: setProgress,
      onCheckpoint: (cp) => {
        saveRunCheckpoint('autotune', cp);
      },
      onPassComplete: (record: AutoTunePassRecord) => {
        if (record.promoted) {
          onApplyDraft(record.profile, { sourceProfileId: requestPayload.baseProfile.id, silent: true });
          setMessage(
            `Pass ${record.pass} improved (${record.deltaFromOriginal >= 0 ? '+' : ''}${record.deltaFromOriginal.toFixed(2)}) — loaded new tuned profile into Draft, starting Pass ${record.pass + 1}…`,
          );
        }
      },
      onComplete: (finalResult) => {
        void clearRunCheckpoint('autotune');
        setSavedCheckpoint(null);
        runRef.current = null;
        setProgress(null);
        setSafetyPausedMsg('');
        setResult(finalResult);
        if (finalResult.improved && iterateUntilBest) {
          onApplyDraft(finalResult.tunedProfile, { sourceProfileId: finalResult.baseProfile.id, silent: true });
        }
        setMessage(
          finalResult.stoppedEarly
            ? 'Auto-Tune stopped early. Best candidate preserved.'
            : finalResult.converged
              ? `Converged after ${finalResult.passesCompleted} passes — best configuration auto-loaded into Draft.`
              : finalResult.improved
                ? 'Auto-Tune complete. Found an improved configuration.'
                : 'Auto-Tune complete. Starting profile is already optimal.',
        );
      },
      onFallback: () => setMessage('A worker stopped. Continuing with one worker.'),
      onSafetyPause: (reason) => setSafetyPausedMsg(`${reason} Paused safely to protect responsiveness.`),
      onError: (errMsg) => {
        stopAll();
        setMessage(errMsg);
        refreshCheckpoint();
      },
    });
    runRef.current = handle;
    handle.start();
  }

  function verifyOnFullSuite() {
    if (!result || running) return;
    setVerifyPct(0);
    setVerifyDetail(null);
    setSafetyPausedMsg('');
    setMessage('Verifying best candidate on Full 41-Stage Suite…');

    const vRun = createAutoTuneVerifyRun({
      baseProfile: result.baseProfile,
      candidateProfile: result.tunedProfile,
      inputs: runInputs ?? inputs,
      targetSuiteId: result.targetSuiteId,
      speed,
      useGpu,
      sweepSummary: result.sweepSummary,
      proximity,
      goal: result.goal ?? goal,
      ignoreEfficiency: result.ignoreEfficiency ?? ignoreEfficiency,
      thermalLimits: result.thermalLimits,
      priorRoundLog: result.roundLog,
      priorRoundsCompleted: result.roundsCompleted,
      priorCandidatesEvaluated: result.candidatesEvaluated,
      priorPassHistory: result.passHistory,
      priorPassesCompleted: result.passesCompleted,
      priorEvaluatedHistory: result.evaluatedHistory,
      logicalProcessors,
      workerLimit: threadLimit === 'auto' ? undefined : threadLimit,
      createWorker: () => new Worker(new URL('../lib/physics/benchmark.worker.ts', import.meta.url)),
      createGpuWorker: () => new Worker(new URL('../lib/physics/benchmarkGpu.worker.ts', import.meta.url)),
      onProgress: (nextPct, detail) => {
        setVerifyPct(nextPct);
        if (detail) setVerifyDetail(detail);
      },
      onComplete: (verified) => {
        verifyRef.current = null;
        setVerifyPct(null);
        setVerifyDetail(null);
        setResult(verified);
        setMessage('Full-suite verification complete.');
      },
      onFallback: () => setMessage('A worker stopped. Continuing with one worker.'),
      onSafetyPause: (reason) => setSafetyPausedMsg(`${reason} Paused safely to protect responsiveness.`),
      onError: (errMsg) => {
        verifyRef.current = null;
        setVerifyPct(null);
        setVerifyDetail(null);
        setMessage(errMsg);
      },
    });
    verifyRef.current = vRun;
    vRun.start();
  }

  function requestClose() {
    if (running && !window.confirm('Auto-Tune is still running. Closing will cancel it. Close anyway?')) return;
    dialogRef.current?.close();
  }

  const pct = progress ? Math.min(100, Math.floor((progress.elapsedWork / Math.max(1, progress.totalWork)) * 100)) : verifyPct ?? 0;

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        className="wb-btn"
        onClick={() => {
          setStartProfileId(activeProfileId);
          pickDefaultComparePair(activeProfileId);
          dialogRef.current?.showModal();
          onOpenChange(true);
        }}
      >
        <SlidersIcon size={15} />
        <span>Auto-Tune{running ? (progress && (progress.maxPasses === null || progress.maxPasses > 1) ? ` · P${progress.pass} ${pct}%` : ` · ${pct}%`) : ''}</span>
      </button>

      <dialog
        className="wb-benchmark"
        ref={dialogRef}
        aria-labelledby="wb-autotune-title"
        onCancel={(event) => {
          if (running && !window.confirm('Auto-Tune is still running. Closing will cancel it. Close anyway?')) {
            event.preventDefault();
          }
        }}
        onClose={() => {
          if (running) {
            stopAll();
            setMessage('Auto-Tune canceled.');
            refreshCheckpoint();
          }
          onOpenChange(false);
          openerRef.current?.focus();
        }}
      >
        <header className="wb-benchmark-header">
          <div className="wb-benchmark-header-main">
            <h2 id="wb-autotune-title">Auto-Tune · Nearest-Profile Optimizer</h2>
            <p>
              Sweeps RPM diminishing returns per bank, then searches for the best fault-free config nearest to the starting profile.
            </p>
          </div>
          <div className="wb-benchmark-header-actions">
            <div className="wb-segmented" role="tablist" aria-label="Auto-Tune dialog mode">
              <button
                type="button"
                role="tab"
                aria-selected={dialogMode === 'optimizer'}
                className={`wb-btn ${dialogMode === 'optimizer' ? 'active' : ''}`}
                onClick={() => setDialogMode('optimizer')}
              >
                <SlidersIcon size={14} />
                <span>Optimizer{running ? ` · ${pct}%` : ''}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dialogMode === 'compare'}
                className={`wb-btn ${dialogMode === 'compare' ? 'active' : ''}`}
                onClick={() => setDialogMode('compare')}
              >
                <CompareIcon size={14} />
                <span>Compare Profiles</span>
              </button>
            </div>
            <button type="button" className="wb-btn" onClick={requestClose}>Close</button>
          </div>
        </header>

        <div className="wb-benchmark-body">
          <div className="wb-benchmark-container">
            {dialogMode === 'compare' && compareEntryA && compareEntryB && (
              <ProfileDiffInspector
                profileA={compareEntryA.profile}
                profileB={compareEntryB.profile}
                labelA={compareEntryA.label}
                labelB={compareEntryB.label}
                selectableProfiles={compareOptions}
                selectedIdA={compareEntryA.id}
                selectedIdB={compareEntryB.id}
                onChangeIdA={setCompareIdA}
                onChangeIdB={setCompareIdB}
                onSwapProfiles={() => {
                  setCompareIdA(compareEntryB.id);
                  setCompareIdB(compareEntryA.id);
                }}
              />
            )}

            {dialogMode === 'optimizer' && savedCheckpoint && !running && (
              <div className="wb-bench-summary-bar" style={{ marginBottom: 12 }} role="region" aria-label="Interrupted Auto-Tune">
                <div className="wb-bench-summary-meta">
                  <strong>Interrupted Auto-Tune found</strong>
                  <span>{savedCheckpoint.request.baseProfile.label}</span>
                  <span>
                    Pass {savedCheckpoint.pass} ·{' '}
                    {savedCheckpoint.nextStep.kind === 'search'
                      ? `Round ${savedCheckpoint.nextStep.nextRound}`
                      : savedCheckpoint.nextStep.kind}
                  </span>
                  <span>{savedCheckpoint.totalCandidatesEvaluated} candidates evaluated</span>
                  <span>saved {formatCheckpointAge(savedCheckpoint.savedAt)}</span>
                </div>
                <div className="wb-bench-summary-actions">
                  <button
                    type="button"
                    className="wb-btn wb-primary"
                    onClick={() => start(savedCheckpoint)}
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    className="wb-btn"
                    onClick={() => {
                      void clearRunCheckpoint('autotune');
                      setSavedCheckpoint(null);
                    }}
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}

            {dialogMode === 'optimizer' && !running && !result && (
              <div className="wb-benchmark-setup">
                <div className="wb-setup-row">
                  <div className="wb-setup-block">
                    <span className="wb-setup-label">Starting profile</span>
                    <select
                      className="wb-select"
                      aria-label="Starting profile"
                      value={selectedProfile?.id ?? ''}
                      onChange={(e) => setStartProfileId(e.target.value)}
                    >
                      {available.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                    </select>
                    <p className="wb-setup-hint">
                      Preserves hardware layout, fan models, mix topology, and sensor-loss fallbacks.
                    </p>
                  </div>

                  <div className="wb-setup-block">
                    <span className="wb-setup-label">Search depth</span>
                    <div className="wb-segmented" role="group" aria-label="Search depth">
                      {(Object.keys(AUTO_TUNE_DEPTHS) as AutoTuneDepthId[]).map((id) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={depth === id}
                          className={`wb-btn ${depth === id ? 'active' : ''}`}
                          onClick={() => setDepth(id)}
                        >
                          {AUTO_TUNE_DEPTHS[id].label}
                        </button>
                      ))}
                    </div>
                    <p className="wb-setup-hint">{AUTO_TUNE_DEPTHS[depth].description}</p>
                  </div>

                  <div className="wb-setup-block">
                    <span className="wb-setup-label">Profile proximity</span>
                    <div className="wb-segmented" role="group" aria-label="Profile proximity">
                      {(Object.keys(AUTO_TUNE_PROXIMITIES) as AutoTuneProximityId[]).map((id) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={proximity === id}
                          className={`wb-btn ${proximity === id ? 'active' : ''}`}
                          onClick={() => setProximity(id)}
                        >
                          {AUTO_TUNE_PROXIMITIES[id].label}
                        </button>
                      ))}
                    </div>
                    <p className="wb-setup-hint">{AUTO_TUNE_PROXIMITIES[proximity].description}</p>
                  </div>
                  <div className="wb-setup-block">
                    <span className="wb-setup-label">Tuning priority</span>
                    <div className="wb-segmented" role="group" aria-label="Tuning priority">
                      {(Object.keys(AUTO_TUNE_GOALS) as AutoTuneGoalId[]).map((id) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={goal === id}
                          className={`wb-btn ${goal === id ? 'active' : ''}`}
                          onClick={() => {
                            setGoal(id);
                            if (id === 'cooling') setIgnoreEfficiency(true);
                            else if (id === 'coolEfficient' || id === 'efficiency' || id === 'quiet') setIgnoreEfficiency(false);
                          }}
                        >
                          {AUTO_TUNE_GOALS[id].label}
                        </button>
                      ))}
                    </div>
                    <p className="wb-setup-hint">{AUTO_TUNE_GOALS[goal].description}</p>
                    <label className="wb-check-label" style={{ marginTop: 8 }}>
                      <input
                        type="checkbox"
                        checked={ignoreEfficiency}
                        onChange={(e) => setIgnoreEfficiency(e.target.checked)}
                      />
                      Use all RPM for every fan (ignore efficiency, noise &amp; power)
                    </label>
                    <p className="wb-setup-hint">
                      Unlocks 0–100% RPM across every fan bank (radiator, top, bottom, AeroDeck, pump) and disables noise, power, idle-ramp &amp; diminishing-returns limits.
                    </p>
                  </div>

                  <div className="wb-setup-block">
                    <span className="wb-setup-label">Auto-iterate until best</span>
                    <label className="wb-check-label">
                      <input
                        type="checkbox"
                        checked={iterateUntilBest}
                        onChange={(e) => setIterateUntilBest(e.target.checked)}
                      />
                      Auto-load each improved pass &amp; re-tune until converged
                    </label>
                    {iterateUntilBest && (
                      <div className="wb-segmented" role="group" aria-label="Max passes" style={{ marginTop: 8 }}>
                        {([3, 6, 10, 'unlimited'] as const).map((n) => (
                          <button
                            key={String(n)}
                            type="button"
                            aria-pressed={maxPasses === n}
                            className={`wb-btn ${maxPasses === n ? 'active' : ''}`}
                            onClick={() => setMaxPasses(n)}
                          >
                            {n === 'unlimited' ? 'Unlimited' : `${n} passes`}
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="wb-setup-hint">
                      {iterateUntilBest
                        ? maxPasses === 'unlimited'
                          ? 'Runs until fully converged (no further gain found), auto-loading each improved pass into Draft.'
                          : `Runs up to ${maxPasses} passes, auto-loading each improved pass into Draft until converged.`
                        : 'Runs a single sweep + search + verify pass.'}
                    </p>
                  </div>
                </div>

                <div className="wb-setup-row">
                  <div className="wb-setup-block">
                    <span className="wb-setup-label">Target verification suite</span>
                    <select
                      className="wb-select"
                      aria-label="Target verification suite"
                      value={targetSuiteId}
                      onChange={(e) => setTargetSuiteId(e.target.value as BenchmarkSuiteId)}
                    >
                      {(Object.keys(BENCHMARK_SUITES) as BenchmarkSuiteId[]).map((id) => (
                        <option key={id} value={id}>{BENCHMARK_SUITES[id].label}</option>
                      ))}
                    </select>
                    <p className="wb-setup-hint">
                      {targetSuiteId === 'full'
                        ? 'Screens rounds on a fast 3-scenario slice, then verifies top candidates on the Full 41-stage suite.'
                        : BENCHMARK_SUITES[targetSuiteId].description}
                    </p>
                  </div>

                  <div className="wb-setup-block">
                    <span className="wb-setup-label">Pace &amp; compute</span>
                    <div className="wb-segmented" role="group" aria-label="Auto-Tune pace">
                      {(Object.keys(BENCHMARK_SPEEDS) as BenchmarkSpeed[]).map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          aria-pressed={speed === sp}
                          className={`wb-btn ${speed === sp ? 'active' : ''}`}
                          onClick={() => setSpeed(sp)}
                        >
                          {BENCHMARK_SPEEDS[sp].shortLabel}
                        </button>
                      ))}
                    </div>
                    {benchmarkSupportsGpu(targetSuiteId, speed) && (
                      <label className="wb-check-label" style={{ marginTop: 8 }}>
                        <input type="checkbox" checked={useGpu} onChange={(e) => setUseGpu(e.target.checked)} />
                        WebGPU thermal assist across all workers (auto-fallback to CPU)
                      </label>
                    )}
                  </div>

                  <div className="wb-setup-block">
                    <span className="wb-setup-label">Worker threads</span>
                    <div className="wb-worker-controls">
                      <div className="wb-segmented" role="group" aria-label="Worker threads">
                        {workerOptions.map((option) => (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={threadLimit === option}
                            className={`wb-btn ${threadLimit === option ? 'active' : ''}`}
                            onClick={() => {
                              setThreadDraft(null);
                              setThreadLimit(option);
                            }}
                          >
                            {option === 'auto' ? 'Auto' : `${option}`}
                          </button>
                        ))}
                      </div>
                      {maxWorkers >= 3 && (
                        <label className="wb-thread-custom">
                          <span>Exact</span>
                          <input
                            type="number"
                            className="wb-input"
                            min={1}
                            max={maxWorkers}
                            value={threadDraft ?? String(effectiveThreadLimit)}
                            onFocus={() => setThreadDraft(String(effectiveThreadLimit))}
                            onBlur={() => setThreadDraft(null)}
                            onChange={(e) => {
                              setThreadDraft(e.target.value);
                              const parsed = Number.parseInt(e.target.value, 10);
                              if (Number.isFinite(parsed) && parsed >= 1) {
                                setThreadLimit(Math.min(maxWorkers, parsed));
                              }
                            }}
                          />
                        </label>
                      )}
                    </div>
                    <p className="wb-setup-hint">
                      {threadLimit === 'auto'
                        ? `Auto: up to ${autoWorkerLimit} threads (${Math.round(BENCHMARK_THREAD_SHARE * 100)}% of ${logicalProcessors} logical cores)`
                        : `Manual: up to ${effectiveThreadLimit} threads`}
                      {effectiveThreadLimit > autoWorkerLimit
                        ? ` · Auto-paces high thread counts and caps WebGPU to ${MAX_GPU_SLOTS} slots for browser stability.`
                        : ''}
                    </p>
                  </div>
                </div>

                <details className="wb-setup-block wb-disclosure" style={{ marginTop: 10 }}>
                  <summary>
                    <span>Thermal limits (Max °C)</span>
                    <span>
                      {hasCustomThermalLimits(thermalLimits)
                        ? `Custom limits active (${thermalLimits.cpu}/${thermalLimits.hotspot}/${thermalLimits.coolant} °C)`
                        : `Hardware max defaults (${DEFAULT_THERMAL_LIMITS.cpu}/${DEFAULT_THERMAL_LIMITS.hotspot}/${DEFAULT_THERMAL_LIMITS.edge}/${DEFAULT_THERMAL_LIMITS.vram}/${DEFAULT_THERMAL_LIMITS.ssd}/${DEFAULT_THERMAL_LIMITS.dimm1}/${DEFAULT_THERMAL_LIMITS.coolant} °C)`}
                    </span>
                  </summary>
                  <div className="wb-setup-row" style={{ marginTop: 10 }}>
                    {(
                      [
                        ['cpu', 'CPU (°C)', DEFAULT_THERMAL_LIMITS.cpu],
                        ['hotspot', 'GPU Hotspot (°C)', DEFAULT_THERMAL_LIMITS.hotspot],
                        ['edge', 'GPU Edge (°C)', DEFAULT_THERMAL_LIMITS.edge],
                        ['vram', 'GPU VRAM (°C)', DEFAULT_THERMAL_LIMITS.vram],
                        ['ssd', 'SSD (°C)', DEFAULT_THERMAL_LIMITS.ssd],
                        ['dimm1', 'DIMM (°C)', DEFAULT_THERMAL_LIMITS.dimm1],
                        ['coolant', 'AIO Coolant (°C)', DEFAULT_THERMAL_LIMITS.coolant],
                      ] as const
                    ).map(([key, label, maxLimit]) => (
                      <label key={key} className="wb-thread-custom" style={{ minWidth: 130 }}>
                        <span>{label}</span>
                        <input
                          type="number"
                          className="wb-input"
                          min={35}
                          max={maxLimit}
                          value={thermalLimits[key]}
                          onChange={(e) => {
                            const parsed = Number.parseFloat(e.target.value);
                            if (!Number.isFinite(parsed)) return;
                            const clamped = Math.max(35, Math.min(maxLimit, parsed));
                            setThermalLimits((prev) =>
                              key === 'dimm1'
                                ? { ...prev, dimm1: clamped, dimm3: clamped }
                                : { ...prev, [key]: clamped },
                            );
                          }}
                        />
                      </label>
                    ))}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="wb-btn"
                      onClick={() => setThermalLimits({ ...DEFAULT_THERMAL_LIMITS })}
                    >
                      Reset to hardware max
                    </button>
                  </div>
                </details>

                <BenchmarkConditions
                  inputs={inputs}
                  disabled={running}
                  onAmbientChange={(ambientC) => setConditions((c) => ({ ...c, ambientC }))}
                  onGpuZeroRpmChange={(gpuZeroRpm) => setConditions((c) => ({ ...c, gpuZeroRpm }))}
                  onUncertaintiesChange={(changes) => setConditions((c) => ({ ...c, uncertainties: { ...c.uncertainties, ...changes } }))}
                  onFaultsChange={(changes) => setConditions((c) => ({ ...c, faults: { ...c.faults, ...changes } }))}
                />

                <div className="wb-benchmark-actions">
                  <button type="button" className="wb-btn wb-primary" disabled={!selectedProfile} onClick={() => start()}>
                    <SlidersIcon size={15} />
                    <span>Start Auto-Tune</span>
                  </button>
                  <button type="button" className="wb-btn" onClick={() => setDialogMode('compare')}>
                    <CompareIcon size={15} />
                    <span>Compare Profiles</span>
                  </button>
                </div>
              </div>
            )}

            {dialogMode === 'optimizer' && progress && (() => {
              const wallMs = runStartedAtRef.current ? Math.max(progress.elapsedWallMs, liveNowMs - runStartedAtRef.current) : progress.elapsedWallMs;
              const phaseStep = progress.phase === 'sweep' ? 1 : progress.phase === 'verify' ? 3 : 2;
              const passLabel = progress.maxPasses === null
                ? `Pass ${progress.pass} (Unlimited)`
                : progress.maxPasses > 1
                  ? `Pass ${progress.pass}/${progress.maxPasses}`
                  : 'Single Pass';
              return (
                <div className="wb-benchmark-progress">
                  <div className="wb-autotune-stepper" aria-label="Auto-Tune phases">
                    <div className={`wb-autotune-step ${phaseStep === 1 ? 'active' : 'done'}`}>
                      <span className="wb-autotune-step-dot">{phaseStep === 1 && <span className="wb-autotune-pulse" />}</span>
                      <span>1. RPM Sweep</span>
                    </div>
                    <div className={`wb-autotune-step ${phaseStep === 2 ? 'active' : phaseStep > 2 ? 'done' : ''}`}>
                      <span className="wb-autotune-step-dot">{phaseStep === 2 && <span className="wb-autotune-pulse" />}</span>
                      <span>2. Search ({progress.round}/{progress.totalRounds})</span>
                    </div>
                    <div className={`wb-autotune-step ${phaseStep === 3 ? 'active' : ''}`}>
                      <span className="wb-autotune-step-dot">{phaseStep === 3 && <span className="wb-autotune-pulse" />}</span>
                      <span>3. Verify</span>
                    </div>
                    <div className="wb-autotune-stepper-meta">
                      <span className="wb-run-time-pill">{AUTO_TUNE_GOALS[progress.goal].shortLabel}</span>
                      {progress.ignoreEfficiency && <span className="wb-run-time-pill">All RPM</span>}
                      {hasCustomThermalLimits(progress.thermalLimits) && <span className="wb-run-time-pill">Custom Limits</span>}
                      <span className="wb-run-time-pill">{passLabel}</span>
                      {progress.mode && <span className="wb-run-time-pill">{MODE_LABELS[progress.mode]}</span>}
                      <span className="wb-run-time-pill">
                        {progress.checking
                          ? 'Preflight'
                          : progress.backend === 'starting'
                            ? 'GPU INIT'
                            : progress.backend === 'gpu'
                              ? 'GPU + CPU'
                              : 'CPU'}
                      </span>
                      <span className="wb-autotune-clock">{formatElapsedClock(wallMs)}</span>
                    </div>
                  </div>

                  <label htmlFor="wb-autotune-progress" style={{ marginTop: 10 }}>
                    <span>
                      <WindIcon size={14} /> <strong>{progress.phaseLabel}</strong>
                    </span>
                    <span>
                      {pct}% · {progress.activeWorkers} worker{progress.activeWorkers === 1 ? '' : 's'} · {progress.candidatesEvaluated} tested
                    </span>
                  </label>
                  <progress id="wb-autotune-progress" value={pct} max={100} />

                  <div className="wb-autotune-kpi-grid">
                    <div className="wb-autotune-kpi">
                      <span className="wb-autotune-kpi-label">Best Score</span>
                      <div className="wb-autotune-kpi-val">
                        {progress.bestSoFar ? (
                          <>
                            <strong>{progress.bestSoFar.result.averageScore.toFixed(2)}</strong>
                            <span className="wb-grade-badge" data-grade={progress.bestSoFar.result.grade}>
                              {progress.bestSoFar.result.grade}
                            </span>
                            {progress.baseline && (
                              <span className={`wb-autotune-delta ${progress.bestSoFar.result.averageScore >= progress.baseline.result.averageScore ? 'positive' : 'negative'}`}>
                                {progress.bestSoFar.result.averageScore >= progress.baseline.result.averageScore ? '+' : ''}
                                {(progress.bestSoFar.result.averageScore - progress.baseline.result.averageScore).toFixed(2)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span>Sweeping…</span>
                        )}
                      </div>
                    </div>

                    <div className="wb-autotune-kpi">
                      <span className="wb-autotune-kpi-label">Mean Noise</span>
                      <div className="wb-autotune-kpi-val">
                        {progress.bestSoFar ? (
                          <>
                            <strong>{progress.bestSoFar.result.noiseMeanDba.toFixed(1)} dBA</strong>
                            {progress.baseline && (
                              <span className="wb-autotune-kpi-sub">
                                {progress.bestSoFar.result.noiseMeanDba - progress.baseline.result.noiseMeanDba >= 0 ? '+' : ''}
                                {(progress.bestSoFar.result.noiseMeanDba - progress.baseline.result.noiseMeanDba).toFixed(1)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span>—</span>
                        )}
                      </div>
                    </div>

                    <div className="wb-autotune-kpi">
                      <span className="wb-autotune-kpi-label">Thermal Margin</span>
                      <div className="wb-autotune-kpi-val">
                        {progress.bestSoFar ? (
                          <>
                            {(progress.bestSoFar.result.minHeadroomC ?? 0) >= 4
                              ? <ShieldCheckIcon size={14} className="wb-advantage" />
                              : <AlertTriangleIcon size={14} className="wb-warn-text" />}
                            <strong>{(progress.bestSoFar.result.minHeadroomC ?? 0).toFixed(1)} °C</strong>
                            <span className="wb-autotune-kpi-sub">{progress.bestSoFar.result.mostLimitedSensor ?? 'CPU'}</span>
                          </>
                        ) : (
                          <span>—</span>
                        )}
                      </div>
                    </div>

                    <div className="wb-autotune-kpi">
                      <span className="wb-autotune-kpi-label">Workers &amp; Radius</span>
                      <div className="wb-autotune-kpi-val">
                        <strong>{progress.activeWorkers} active</strong>
                        <span className="wb-autotune-kpi-sub">σ {Math.round(progress.sigma * 100)}%</span>
                      </div>
                    </div>

                    <div className="wb-autotune-kpi">
                      <span className="wb-autotune-kpi-label">Profile Changes</span>
                      <div className="wb-autotune-kpi-val">
                        <strong>{progress.currentBestDiff.length}</strong>
                        <span className="wb-autotune-kpi-sub">
                          {progress.bestSoFar ? `${(progress.bestSoFar.score.distance * 100).toFixed(1)}% dist` : '0% dist'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="wb-benchmark-actions" style={{ marginTop: 10 }}>
                    {(progress.baseline && progress.bestSoFar) || progress.passHistory.some((p) => p.promoted) ? (
                      <button type="button" className="wb-btn wb-primary" onClick={() => runRef.current?.stopAndKeepBest()}>
                        Stop &amp; Keep Best
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="wb-btn danger active"
                      onClick={() => {
                        stopAll();
                        setMessage('Auto-Tune canceled.');
                        refreshCheckpoint();
                        setMessage('Auto-Tune canceled.');
                      }}
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="wb-benchmark-tablist" role="tablist" aria-label="Live Auto-Tune telemetry" style={{ marginTop: 14 }}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={liveTab === 'activity'}
                      className={`wb-btn ${liveTab === 'activity' ? 'active' : ''}`}
                      onClick={() => setLiveTab('activity')}
                    >
                      Live Mission Control ({progress.activeWorkersInfo.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={liveTab === 'curve'}
                      className={`wb-btn ${liveTab === 'curve' ? 'active' : ''}`}
                      onClick={() => setLiveTab('curve')}
                    >
                      Graphs &amp; Pareto ({progress.evaluatedHistory.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={liveTab === 'sweep'}
                      className={`wb-btn ${liveTab === 'sweep' ? 'active' : ''}`}
                      onClick={() => setLiveTab('sweep')}
                    >
                      RPM Sweep Lab ({progress.sweepSummary ? progress.sweepSummary.banks.length : progress.liveSweepBanks.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={liveTab === 'thermals'}
                      className={`wb-btn ${liveTab === 'thermals' ? 'active' : ''}`}
                      onClick={() => setLiveTab('thermals')}
                    >
                      Thermals &amp; Balance
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={liveTab === 'diff'}
                      className={`wb-btn ${liveTab === 'diff' ? 'active' : ''}`}
                      onClick={() => setLiveTab('diff')}
                    >
                      Curve Diffs ({progress.currentBestDiff.length})
                    </button>
                  </div>

                  {liveTab === 'activity' && (
                    <div role="tabpanel" style={{ marginTop: 12 }}>
                      <span className="wb-setup-label">Active Workers ({progress.activeWorkersInfo.length})</span>
                      <div style={{ marginTop: 6 }}>
                        <WorkerActivityCards workers={progress.activeWorkersInfo} />
                      </div>

                      {progress.roundCandidates.length > 0 && (
                        <div style={{ marginTop: 12 }}>
                          <span className="wb-setup-label">Current Batch Candidates ({progress.roundCandidates.length})</span>
                          <div className="wb-benchmark-table-wrap" style={{ marginTop: 6 }}>
                            <table className="wb-benchmark-table">
                              <thead>
                                <tr>
                                  <th>Candidate</th>
                                  <th>Operator</th>
                                  <th>Mutation</th>
                                  <th>Status / Stage</th>
                                  <th>Score</th>
                                  <th>Noise</th>
                                  <th>Margin</th>
                                </tr>
                              </thead>
                              <tbody>
                                {progress.roundCandidates.map((cand) => (
                                  <tr key={cand.id} className={cand.verdict === 'new-best' ? 'wb-autotune-row-optimal' : undefined}>
                                    <td>
                                      <strong>{cand.label}</strong>
                                      {cand.verdict === 'new-best' && <span className="wb-autotune-tag optimal">Best</span>}
                                      {cand.verdict === 'elite' && <span className="wb-autotune-tag baseline">Elite</span>}
                                    </td>
                                    <td><span className="wb-autotune-op-pill">{cand.operator}</span></td>
                                    <td>{cand.changeSummary}</td>
                                    <td>
                                      <span className={`wb-autotune-status-pill ${cand.status}`}>
                                        {cand.status === 'running'
                                          ? `${cand.progressPct}%${cand.currentStage ? ` · ${cand.currentStage}` : ''}`
                                          : cand.status === 'done'
                                            ? 'Done'
                                            : 'Queued'}
                                      </span>
                                    </td>
                                    <td>
                                      {cand.rawScore !== undefined ? (
                                        <>
                                          <strong>{cand.rawScore.toFixed(2)}</strong>
                                          {cand.deltaRawScore !== undefined && (
                                            <span className={`wb-autotune-delta ${cand.deltaRawScore >= 0 ? 'positive' : 'negative'}`}>
                                              {' '}({cand.deltaRawScore >= 0 ? '+' : ''}{cand.deltaRawScore.toFixed(2)})
                                            </span>
                                          )}
                                        </>
                                      ) : '—'}
                                    </td>
                                    <td>{cand.noiseMeanDba !== undefined ? `${cand.noiseMeanDba.toFixed(1)} dBA` : '—'}</td>
                                    <td>{cand.minHeadroomC !== undefined ? `${cand.minHeadroomC.toFixed(1)} °C` : '—'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      <div style={{ marginTop: 12 }}>
                        <span className="wb-setup-label">Live Event Stream</span>
                        <div className="wb-autotune-feed" aria-live="polite" style={{ marginTop: 6 }}>
                          {progress.activityLog.length === 0 ? (
                            <div className="wb-autotune-event">Waiting for first worker update…</div>
                          ) : (
                            progress.activityLog.map((ev) => (
                              <div key={ev.id} className="wb-autotune-event">
                                <span className="wb-autotune-event-time">{formatElapsedClock(ev.elapsedMs)}</span>
                                <span className={`wb-autotune-event-badge ${ev.kind}`}>{EVENT_BADGE_LABELS[ev.kind]}</span>
                                <div className="wb-autotune-event-body">
                                  <strong>{ev.title}</strong>
                                  {ev.detail && <span>{ev.detail}</span>}
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {liveTab === 'curve' && (
                    <div role="tabpanel" style={{ marginTop: 12 }}>
                      <div className="wb-autotune-two-col">
                        <ConvergenceTrajectoryChart
                          roundLog={progress.roundLog}
                          baselineScore={progress.roundLog[0]?.bestRawScore}
                        />
                        <CandidateParetoChart
                          points={progress.evaluatedHistory}
                          bestId={progress.bestSoFar?.profile.id}
                        />
                      </div>

                      {progress.operatorStats.length > 0 && (
                        <div style={{ marginTop: 12 }}>
                          <span className="wb-setup-label">Strategy Hit Rates (Improvements / Attempts)</span>
                          <div className="wb-autotune-op-chips" style={{ marginTop: 6 }}>
                            {progress.operatorStats.map((st) => (
                              <span key={st.operator} className="wb-autotune-op-chip">
                                <code>{st.operator}</code>
                                <strong>{st.improvements}/{st.attempts}</strong>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {progress.passHistory.length > 0 && (
                        <div style={{ marginTop: 12 }}>
                          <span className="wb-setup-label">Pass Progression (Auto-Loaded into Draft)</span>
                          <div className="wb-benchmark-table-wrap" style={{ marginTop: 6 }}>
                            <table className="wb-benchmark-table">
                              <thead>
                                <tr>
                                  <th>Pass</th>
                                  <th>Verified Score</th>
                                  <th>Total Δ</th>
                                  <th>Pass Δ</th>
                                  <th>Noise</th>
                                  <th>Margin</th>
                                  <th>Changes</th>
                                  <th>Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {progress.passHistory.map((p) => (
                                  <tr key={p.pass}>
                                    <td>{p.pass}</td>
                                    <td><strong>{p.rawScore.toFixed(2)}</strong></td>
                                    <td>{p.deltaFromOriginal >= 0 ? '+' : ''}{p.deltaFromOriginal.toFixed(2)}</td>
                                    <td>{p.deltaFromPrevPass >= 0 ? '+' : ''}{p.deltaFromPrevPass.toFixed(2)}</td>
                                    <td>{p.noiseMeanDba.toFixed(1)} dBA</td>
                                    <td>{p.minHeadroomC !== undefined ? `${p.minHeadroomC.toFixed(1)} °C` : '—'}</td>
                                    <td>{p.diffCount}</td>
                                    <td>
                                      <span className="wb-autotune-tag optimal">
                                        {p.promoted ? 'Loaded & Re-tuning' : 'Converged'}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {progress.roundLog.length > 0 && (
                        <div style={{ marginTop: 12 }}>
                          <span className="wb-setup-label">Search Round Log</span>
                          <div className="wb-benchmark-table-wrap" style={{ marginTop: 6 }}>
                            <table className="wb-benchmark-table">
                              <thead>
                                <tr>
                                  <th>Round</th>
                                  <th>Raw Score</th>
                                  <th>Delta</th>
                                  <th>Objective</th>
                                  <th>Noise</th>
                                  <th>Margin</th>
                                  <th>Radius</th>
                                  <th>Note</th>
                                </tr>
                              </thead>
                              <tbody>
                                {progress.roundLog.slice(-15).map((entry) => (
                                  <tr key={entry.round}>
                                    <td>{entry.round}</td>
                                    <td><strong>{entry.bestRawScore.toFixed(2)}</strong></td>
                                    <td>{entry.deltaRawScore >= 0 ? '+' : ''}{entry.deltaRawScore.toFixed(2)}</td>
                                    <td>{entry.bestObjective.toFixed(2)}</td>
                                    <td>{entry.noiseMeanDba !== undefined ? `${entry.noiseMeanDba.toFixed(1)} dBA` : '—'}</td>
                                    <td>{entry.minHeadroomC !== undefined ? `${entry.minHeadroomC.toFixed(1)} °C` : '—'}</td>
                                    <td>{Math.round(entry.sigma * 100)}%</td>
                                    <td>{entry.note}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {liveTab === 'sweep' && (
                    <div role="tabpanel" style={{ marginTop: 12 }}>
                      <RpmSweepCurveChart
                        banks={progress.sweepSummary?.banks}
                        liveBanks={progress.liveSweepBanks}
                      />
                      {progress.sweepSummary ? (
                        <div style={{ marginTop: 12 }}>
                          <span className="wb-setup-label">Phase 1 · RPM Sweet Spots &amp; Knees</span>
                          <div className="wb-benchmark-table-wrap" style={{ marginTop: 6 }}>
                            <table className="wb-benchmark-table">
                              <thead>
                                <tr>
                                  <th>Bank</th>
                                  <th>Gaming Sweet / Knee</th>
                                  <th>Combined Sweet / Knee</th>
                                  <th>Baseline Load</th>
                                  <th>Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {progress.sweepSummary.banks.map((b) => (
                                  <tr key={b.bank}>
                                    <th>{b.label}</th>
                                    <td>{b.gamingOptimalDuty}% / {b.gamingKneeDuty}% ({Math.round(b.gamingOptimalRpm)} RPM)</td>
                                    <td>{b.combinedOptimalDuty}% / {b.combinedKneeDuty}% ({Math.round(b.combinedOptimalRpm)} RPM)</td>
                                    <td>{Math.round(b.profileMaxDuty)}%</td>
                                    <td>
                                      <span className="wb-autotune-knee-badge" data-status={b.status}>
                                        {b.status === 'excessive' ? 'Exceeds knee' : b.status === 'knee-detected' ? 'Knee found' : 'Healthy'}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : progress.liveSweepBanks.length > 0 ? (
                        <>
                          <span className="wb-setup-label">Completed Sweep Banks ({progress.liveSweepBanks.length})</span>
                          <div className="wb-benchmark-table-wrap" style={{ marginTop: 6 }}>
                            <table className="wb-benchmark-table">
                              <thead>
                                <tr>
                                  <th>Bank</th>
                                  <th>Workload</th>
                                  <th>Sweet Spot</th>
                                  <th>Knee</th>
                                  <th>Baseline</th>
                                  <th>Summary</th>
                                </tr>
                              </thead>
                              <tbody>
                                {progress.liveSweepBanks.map((s) => (
                                  <tr key={`${s.bank}-${s.workload}`}>
                                    <th>{s.bank}</th>
                                    <td>{s.workload}</td>
                                    <td>{s.optimalDuty}% ({Math.round(s.optimalRpm)} RPM)</td>
                                    <td>{s.kneeDuty}% ({Math.round(s.kneeRpm)} RPM)</td>
                                    <td>{Math.round(s.baselineDuty)}%</td>
                                    <td>{s.summary}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      ) : null}
                    </div>
                  )}

                  {liveTab === 'thermals' && (
                    <div role="tabpanel" style={{ marginTop: 12 }}>
                      {progress.originalBaseline && progress.bestSoFar ? (
                        <div className="wb-autotune-two-col">
                          <SubScoreRadarChart
                            baseline={progress.originalBaseline}
                            tuned={progress.bestSoFar}
                          />
                          <PeakTempHeadroomChart
                            baseline={progress.originalBaseline}
                            tuned={progress.bestSoFar}
                            thermalLimits={progress.thermalLimits}
                          />
                        </div>
                      ) : (
                        <div className="wb-autotune-empty-card">
                          <GaugeIcon size={15} />
                          <span>Thermal headroom &amp; 5-axis balance radar will appear once baseline evaluation finishes.</span>
                        </div>
                      )}
                    </div>
                  )}

                  {liveTab === 'diff' && selectedProfile && (
                    <div role="tabpanel" style={{ marginTop: 12 }}>
                      <ProfileDiffInspector
                        profileA={progress.originalBaseline?.profile ?? selectedProfile}
                        profileB={progress.bestSoFar?.profile ?? selectedProfile}
                        labelA={`Original · ${(progress.originalBaseline?.profile ?? selectedProfile).label}`}
                        labelB={
                          progress.bestSoFar
                            ? `Auto-Tune Live Best (P${progress.pass} R${progress.round})`
                            : 'Waiting for first candidate…'
                        }
                        statusNote={
                          !progress.bestSoFar
                            ? 'RPM sweep / baseline evaluation in progress — displaying starting profile curves until the first Auto-Tune candidate finishes.'
                            : undefined
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            {dialogMode === 'optimizer' && verifyPct !== null && (
              <div className="wb-benchmark-progress">
                <label htmlFor="wb-autotune-verify">
                  <span><WindIcon size={14} /> <strong>Verifying best candidate on Full Suite…</strong></span>
                  <span>
                    {verifyPct}%{verifyDetail ? ` · ${formatElapsedClock(verifyDetail.elapsedWallMs)} · ${verifyDetail.activeWorkersInfo.length} workers` : ''}
                  </span>
                </label>
                <progress id="wb-autotune-verify" value={verifyPct} max={100} />
                {verifyDetail && verifyDetail.activeWorkersInfo.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <WorkerActivityCards workers={verifyDetail.activeWorkersInfo} />
                  </div>
                )}
              </div>
            )}

            {safetyPausedMsg && (
              <div className="wb-bench-summary-bar" role="alert">
                <span className="wb-warn-text">{safetyPausedMsg}</span>
                <button
                  type="button"
                  className="wb-btn wb-primary"
                  onClick={() => {
                    setSafetyPausedMsg('');
                    runRef.current?.resume(1);
                    verifyRef.current?.resume(1);
                  }}
                >
                  Resume safely (1 thread)
                </button>
              </div>
            )}

            {message && <p role="status" className="wb-benchmark-msg">{message}</p>}

            {dialogMode === 'optimizer' && result && !running && (
              <div className="wb-autotune-results">
                <div className="wb-bench-summary-bar">
                  <div className="wb-bench-summary-meta">
                    <strong>{result.baseProfile.label} → Auto-Tuned</strong>
                    <span>
                      {AUTO_TUNE_GOALS[result.goal ?? goal].label}
                      {result.ignoreEfficiency ? ' · All RPM (Ignore Efficiency)' : ''}
                      {hasCustomThermalLimits(result.thermalLimits) ? ' · Custom Thermal Limits' : ''}
                      {' · '}
                      {result.verifiedOnTargetSuite ? `Verified on ${BENCHMARK_SUITES[result.targetSuiteId].label}` : 'Screening suite only (stopped early)'}
                    </span>
                    <span>
                      {result.passesCompleted > 1
                        ? `${result.passesCompleted} passes${result.converged ? ' (converged)' : ''} · `
                        : ''}
                      {result.roundsCompleted} rounds · {result.candidatesEvaluated} candidates · {(result.wallMs / 1000).toFixed(1)} s
                    </span>
                  </div>
                  <div className="wb-bench-summary-actions">
                    {!result.verifiedOnTargetSuite && (
                      <button type="button" className="wb-btn wb-primary" onClick={verifyOnFullSuite}>
                        Verify on Full Suite
                      </button>
                    )}
                    <button
                      type="button"
                      className="wb-btn wb-primary"
                      onClick={() => {
                        onApplyDraft(result.tunedProfile, { sourceProfileId: result.baseProfile.id });
                        dialogRef.current?.close();
                      }}
                    >
                      Load into Profile Tuner (Draft)
                    </button>
                    <button
                      type="button"
                      className="wb-btn"
                      onClick={() => {
                        onApplyDraft(result.tunedProfile, { openSave: true, sourceProfileId: result.baseProfile.id });
                        dialogRef.current?.close();
                      }}
                    >
                      Load &amp; Save…
                    </button>
                    <button
                      type="button"
                      className="wb-btn"
                      onClick={() => {
                        void navigator.clipboard.writeText(buildAutoTuneMarkdownReport(result, runInputs ?? inputs));
                        setCopied(true);
                      }}
                    >
                      <CopyIcon size={14} />
                      <span>{copied ? 'Copied' : 'Copy Markdown'}</span>
                    </button>
                    <button
                      type="button"
                      className="wb-btn"
                      onClick={() => {
                        setResult(null);
                        setMessage('');
                      }}
                    >
                      Tune Again
                    </button>
                  </div>
                </div>

                <div className="wb-benchmark-tablist" role="tablist" aria-label="Auto-Tune result sections" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={resultTab === 'overview'}
                    className={`wb-btn ${resultTab === 'overview' ? 'active' : ''}`}
                    onClick={() => setResultTab('overview')}
                  >
                    Overview &amp; Balance
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={resultTab === 'graphs'}
                    className={`wb-btn ${resultTab === 'graphs' ? 'active' : ''}`}
                    onClick={() => setResultTab('graphs')}
                  >
                    Convergence &amp; Pareto ({result.evaluatedHistory.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={resultTab === 'sweep'}
                    className={`wb-btn ${resultTab === 'sweep' ? 'active' : ''}`}
                    onClick={() => setResultTab('sweep')}
                  >
                    RPM Sweep Lab ({result.sweepSummary.banks.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={resultTab === 'diffs'}
                    className={`wb-btn ${resultTab === 'diffs' ? 'active' : ''}`}
                    onClick={() => setResultTab('diffs')}
                  >
                    Fan Curve Diffs ({result.diff.length})
                  </button>
                </div>

                {resultTab === 'overview' && (
                  <div role="tabpanel">
                    <div className="wb-autotune-two-col" style={{ marginTop: 12 }}>
                      <SubScoreRadarChart baseline={result.baseline} tuned={result.winner} />
                      <PeakTempHeadroomChart baseline={result.baseline} tuned={result.winner} />
                    </div>

                    <div className="wb-benchmark-table-wrap" style={{ marginTop: 12 }}>
                  <table className="wb-benchmark-table">
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th>Original</th>
                        <th>Auto-Tuned</th>
                        <th>Delta</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th>Benchmark Score</th>
                        <td>{result.baseline.result.averageScore.toFixed(2)} [{result.baseline.result.grade}]</td>
                        <td><strong>{result.winner.result.averageScore.toFixed(2)} [{result.winner.result.grade}]</strong></td>
                        <td>
                          <span className={`wb-autotune-delta ${result.winner.result.averageScore >= result.baseline.result.averageScore ? 'positive' : 'negative'}`}>
                            {result.winner.result.averageScore >= result.baseline.result.averageScore ? '+' : ''}
                            {(result.winner.result.averageScore - result.baseline.result.averageScore).toFixed(2)}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <th>Auto-Tune Objective</th>
                        <td>{result.baseline.score.objective.toFixed(2)}</td>
                        <td><strong>{result.winner.score.objective.toFixed(2)}</strong></td>
                        <td>{(result.winner.score.objective - result.baseline.score.objective >= 0 ? '+' : '')}{(result.winner.score.objective - result.baseline.score.objective).toFixed(2)}</td>
                      </tr>
                      <tr>
                        <th>Thermal / Heat Soak</th>
                        <td>{result.baseline.result.subScores.thermal.toFixed(1)} / {result.baseline.result.subScores.heatSoak.toFixed(1)}</td>
                        <td>{result.winner.result.subScores.thermal.toFixed(1)} / {result.winner.result.subScores.heatSoak.toFixed(1)}</td>
                        <td>{(result.winner.result.subScores.thermal - result.baseline.result.subScores.thermal >= 0 ? '+' : '')}{(result.winner.result.subScores.thermal - result.baseline.result.subScores.thermal).toFixed(1)} / {(result.winner.result.subScores.heatSoak - result.baseline.result.subScores.heatSoak >= 0 ? '+' : '')}{(result.winner.result.subScores.heatSoak - result.baseline.result.subScores.heatSoak).toFixed(1)}</td>
                      </tr>
                      <tr>
                        <th>Acoustic &amp; Power / Airflow</th>
                        <td>{result.baseline.result.subScores.acousticPower.toFixed(1)} / {result.baseline.result.subScores.airflowDust.toFixed(1)}</td>
                        <td>{result.winner.result.subScores.acousticPower.toFixed(1)} / {result.winner.result.subScores.airflowDust.toFixed(1)}</td>
                        <td>{(result.winner.result.subScores.acousticPower - result.baseline.result.subScores.acousticPower >= 0 ? '+' : '')}{(result.winner.result.subScores.acousticPower - result.baseline.result.subScores.acousticPower).toFixed(1)} / {(result.winner.result.subScores.airflowDust - result.baseline.result.subScores.airflowDust >= 0 ? '+' : '')}{(result.winner.result.subScores.airflowDust - result.baseline.result.subScores.airflowDust).toFixed(1)}</td>
                      </tr>
                      <tr>
                        <th>Stability</th>
                        <td>{result.baseline.result.subScores.stability.toFixed(1)}</td>
                        <td>{result.winner.result.subScores.stability.toFixed(1)}</td>
                        <td>{(result.winner.result.subScores.stability - result.baseline.result.subScores.stability >= 0 ? '+' : '')}{(result.winner.result.subScores.stability - result.baseline.result.subScores.stability).toFixed(1)}</td>
                      </tr>
                      <tr>
                        <th>Noise (Mean / Peak dBA)</th>
                        <td>{result.baseline.result.noiseMeanDba.toFixed(1)} / {result.baseline.result.noisePeakDba.toFixed(1)}</td>
                        <td>{result.winner.result.noiseMeanDba.toFixed(1)} / {result.winner.result.noisePeakDba.toFixed(1)}</td>
                        <td>{(result.winner.result.noiseMeanDba - result.baseline.result.noiseMeanDba).toFixed(1)} / {(result.winner.result.noisePeakDba - result.baseline.result.noisePeakDba).toFixed(1)} dBA</td>
                      </tr>
                      <tr>
                        <th>Cooling Efficiency (J/J)</th>
                        <td>{result.baseline.result.efficiency != null ? result.baseline.result.efficiency.toFixed(1) : '—'}</td>
                        <td>{result.winner.result.efficiency != null ? result.winner.result.efficiency.toFixed(1) : '—'}</td>
                        <td>
                          {result.baseline.result.efficiency != null && result.winner.result.efficiency != null
                            ? `${result.winner.result.efficiency - result.baseline.result.efficiency >= 0 ? '+' : ''}${(result.winner.result.efficiency - result.baseline.result.efficiency).toFixed(1)} J/J`
                            : '—'}
                        </td>
                      </tr>
                      <tr>
                        <th>Peak CPU / GPU Hotspot / Edge</th>
                        <td>{result.baseline.result.peakTemps.cpu.toFixed(1)} / {result.baseline.result.peakTemps.hotspot.toFixed(1)} / {result.baseline.result.peakTemps.edge.toFixed(1)} °C</td>
                        <td>{result.winner.result.peakTemps.cpu.toFixed(1)} / {result.winner.result.peakTemps.hotspot.toFixed(1)} / {result.winner.result.peakTemps.edge.toFixed(1)} °C</td>
                        <td>{(result.winner.result.peakTemps.cpu - result.baseline.result.peakTemps.cpu).toFixed(1)} / {(result.winner.result.peakTemps.hotspot - result.baseline.result.peakTemps.hotspot).toFixed(1)} / {(result.winner.result.peakTemps.edge - result.baseline.result.peakTemps.edge).toFixed(1)} °C</td>
                      </tr>
                      <tr>
                        <th>Peak VRAM / SSD / Coolant</th>
                        <td>{result.baseline.result.peakTemps.vram.toFixed(1)} / {result.baseline.result.peakTemps.ssd.toFixed(1)} / {result.baseline.result.peakTemps.coolant.toFixed(1)} °C</td>
                        <td>{result.winner.result.peakTemps.vram.toFixed(1)} / {result.winner.result.peakTemps.ssd.toFixed(1)} / {result.winner.result.peakTemps.coolant.toFixed(1)} °C</td>
                        <td>{(result.winner.result.peakTemps.vram - result.baseline.result.peakTemps.vram).toFixed(1)} / {(result.winner.result.peakTemps.ssd - result.baseline.result.peakTemps.ssd).toFixed(1)} / {(result.winner.result.peakTemps.coolant - result.baseline.result.peakTemps.coolant).toFixed(1)} °C</td>
                      </tr>
                      <tr>
                        <th>Tightest Margin / Over Target</th>
                        <td>{(result.baseline.result.minHeadroomC ?? 0).toFixed(1)} °C / {result.baseline.result.overTargetSec.toFixed(1)} s</td>
                        <td>{(result.winner.result.minHeadroomC ?? 0).toFixed(1)} °C / {result.winner.result.overTargetSec.toFixed(1)} s</td>
                        <td>{((result.winner.result.minHeadroomC ?? 0) - (result.baseline.result.minHeadroomC ?? 0) >= 0 ? '+' : '')}{((result.winner.result.minHeadroomC ?? 0) - (result.baseline.result.minHeadroomC ?? 0)).toFixed(1)} °C</td>
                      </tr>
                      <tr>
                        <th>Pressure / Backflow / Reversals</th>
                        <td>{(result.baseline.result.maxNegativePressurePa ?? 0).toFixed(3)} Pa / {result.baseline.result.backflowCfmMean.toFixed(2)} CFM / {result.baseline.result.rpmReversals} rev</td>
                        <td>{(result.winner.result.maxNegativePressurePa ?? 0).toFixed(3)} Pa / {result.winner.result.backflowCfmMean.toFixed(2)} CFM / {result.winner.result.rpmReversals} rev</td>
                        <td>Distance {(result.winner.score.distance * 100).toFixed(1)}%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {(() => {
                  const baseIds = new Set(result.baseline.result.badFindings.map((f) => f.id));
                  const winIds = new Set(result.winner.result.badFindings.map((f) => f.id));
                  const resolved = result.baseline.result.badFindings.filter((f) => !winIds.has(f.id));
                  const remaining = result.winner.result.badFindings;
                  const newIssues = remaining.filter((f) => !baseIds.has(f.id));
                  if (resolved.length === 0 && remaining.length === 0) return null;
                  return (
                    <div className="wb-autotune-findings-strip">
                      {resolved.length > 0 && (
                        <span>
                          <strong>Resolved:</strong> {resolved.map((f) => f.label).join(', ')}
                        </span>
                      )}
                      {remaining.length > 0 && (
                        <span>
                          <strong>{newIssues.length > 0 ? 'Remaining / New:' : 'Remaining:'}</strong> {remaining.map((f) => f.label).join(', ')}
                        </span>
                      )}
                    </div>
                  );
                })()}
                  </div>
                )}

                {resultTab === 'graphs' && (
                  <div role="tabpanel" style={{ marginTop: 12 }}>
                    <div className="wb-autotune-two-col">
                      <ConvergenceTrajectoryChart
                        roundLog={result.roundLog}
                        baselineScore={result.baseline.result.averageScore}
                      />
                      <CandidateParetoChart
                        points={result.evaluatedHistory}
                        bestId={result.tunedProfile.id}
                      />
                    </div>

                    {result.passHistory.length > 1 && (
                      <div className="wb-setup-block" style={{ marginTop: 12 }}>
                        <span className="wb-setup-label">Multi-Pass Progression ({result.passesCompleted} passes)</span>
                        <div className="wb-benchmark-table-wrap">
                          <table className="wb-benchmark-table">
                            <thead>
                              <tr>
                                <th>Pass</th>
                                <th>Verified Score</th>
                                <th>Total Δ</th>
                                <th>Pass Δ</th>
                                <th>Noise</th>
                                <th>Margin</th>
                                <th>Changes</th>
                                <th>Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {result.passHistory.map((p) => (
                                <tr key={p.pass}>
                                  <td>{p.pass}</td>
                                  <td><strong>{p.rawScore.toFixed(2)}</strong></td>
                                  <td>{p.deltaFromOriginal >= 0 ? '+' : ''}{p.deltaFromOriginal.toFixed(2)}</td>
                                  <td>{p.deltaFromPrevPass >= 0 ? '+' : ''}{p.deltaFromPrevPass.toFixed(2)}</td>
                                  <td>{p.noiseMeanDba.toFixed(1)} dBA</td>
                                  <td>{p.minHeadroomC !== undefined ? `${p.minHeadroomC.toFixed(1)} °C` : '—'}</td>
                                  <td>{p.diffCount}</td>
                                  <td>
                                    <span className={`wb-autotune-tag ${p.promoted ? 'optimal' : 'baseline'}`}>
                                      {p.promoted ? 'Promoted' : 'Converged'}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {result.roundLog.length > 0 && (
                      <details className="wb-disclosure" style={{ marginTop: 12 }} open>
                        <summary>Search Round History ({result.roundLog.length} entries)</summary>
                        <div className="wb-benchmark-table-wrap" style={{ marginTop: 6 }}>
                          <table className="wb-benchmark-table">
                            <thead>
                              <tr>
                                <th>Round</th>
                                <th>Raw Score</th>
                                <th>Delta</th>
                                <th>Objective</th>
                                <th>Noise</th>
                                <th>Margin</th>
                                <th>Radius</th>
                                <th>Note</th>
                              </tr>
                            </thead>
                            <tbody>
                              {result.roundLog.map((entry, idx) => (
                                <tr key={`${entry.round}-${idx}`}>
                                  <td>{entry.pass ? `P${entry.pass} ` : ''}R{entry.round}</td>
                                  <td><strong>{entry.bestRawScore.toFixed(2)}</strong></td>
                                  <td>{entry.deltaRawScore >= 0 ? '+' : ''}{entry.deltaRawScore.toFixed(2)}</td>
                                  <td>{entry.bestObjective.toFixed(2)}</td>
                                  <td>{entry.noiseMeanDba !== undefined ? `${entry.noiseMeanDba.toFixed(1)} dBA` : '—'}</td>
                                  <td>{entry.minHeadroomC !== undefined ? `${entry.minHeadroomC.toFixed(1)} °C` : '—'}</td>
                                  <td>{Math.round(entry.sigma * 100)}%</td>
                                  <td>{entry.note}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>
                    )}
                  </div>
                )}

                {resultTab === 'sweep' && (
                  <div role="tabpanel" style={{ marginTop: 12 }}>
                    <RpmSweepCurveChart banks={result.sweepSummary.banks} />
                    <div className="wb-setup-block" style={{ marginTop: 12 }}>
                      <span className="wb-setup-label">RPM Sweet-Spot &amp; Diminishing-Returns Tables</span>
                      {result.sweepSummary.banks.map((b) => (
                        <details key={b.bank} className="wb-disclosure" style={{ marginTop: 6 }}>
                          <summary>
                            <strong>{b.label}</strong> ({b.fanModelName}) — {b.verdict}
                          </summary>
                          <div className="wb-autotune-sweep-grid">
                            {b.gamingSweep && (
                              <div>
                                <div className="wb-setup-hint" style={{ marginTop: 6 }}>1440p Gaming Sweep</div>
                                {renderSweepPointsTable(b.gamingSweep, b.profileGamingDuty)}
                              </div>
                            )}
                            {b.combinedSweep && (
                              <div>
                                <div className="wb-setup-hint" style={{ marginTop: 6 }}>Combined Full-Load Sweep</div>
                                {renderSweepPointsTable(b.combinedSweep, b.profileCombinedDuty)}
                              </div>
                            )}
                          </div>
                        </details>
                      ))}
                    </div>
                  </div>
                )}

                {resultTab === 'diffs' && (
                  <div role="tabpanel" style={{ marginTop: 12 }}>
                    <ProfileDiffInspector
                      profileA={result.baseProfile}
                      profileB={result.tunedProfile}
                      labelA={`Original · ${result.baseProfile.label}`}
                      labelB="Auto-Tuned"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
