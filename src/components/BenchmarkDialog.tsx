'use client';

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  clearRunCheckpoint,
  formatCheckpointAge,
  loadRunCheckpoint,
  saveRunCheckpoint,
  type BenchmarkSavedCheckpoint,
} from '@/lib/runCheckpoints';
import {
  buildBenchmarkReport,
  extractHardwareConfigFromProfile,
  extractProfileStatsFromResult,
  formatPreciseMetric,
  type BenchmarkHistoryReport,
  type BenchmarkHistorySummary,
} from '@/lib/benchmarkHistory';
import {
  buildBenchmarkProfileGroups,
  getAllProfiles,
  getBenchmarkProfileCategory,
  getProfile,
  profileCategory,
  type ProfileCategory,
  type ProfileDefinition,
  type ProfileId,
} from '@/lib/fanProfiles';
import { DEFAULT_UNCERTAINTIES, WORKLOAD_PRESETS, type SimulationInputs } from '@/lib/physics/cfdSolver';
import {
  COOLING_SCORE_WEIGHTS,
  COOLING_TARGETS,
  IGNORE_EFFICIENCY_SCORE_WEIGHTS,
  SCORE_TIE_POINTS,
  type CoolingIssue,
  type ScoreGrade,
} from '@/lib/physics/coolingComparison';
import { BenchmarkLiveStats, profileShortLabel } from './BenchmarkLiveStats';
import { BenchmarkConditions } from './BenchmarkConditions';
import { FdsLeaderboard } from './FdsLeaderboard';
import {
  AIRFLOW_CONTROLS,
  DEFAULT_BENCHMARK_CONDITIONS,
  HARDWARE_FAULT_CONTROLS,
  SENSOR_FAULT_CONTROLS,
} from './simulationControls';
import {
  BENCHMARK_SPEEDS,
  BENCHMARK_SUITES,
  benchmarkStageEnvironment,
  hasSevereThermalOverrun,
  partitionBenchmarkScenarios,
  rankBenchmark,
  stageLabel,
  summarizeScenarioScore,
  totalBenchmarkSeconds,
  TRANSITION_SECONDS,
  type BenchmarkReading,
  type BenchmarkProgress,
  type BenchmarkResult,
  type BenchmarkSpeed,
  type BenchmarkStage,
  type BenchmarkSuiteId,
} from '@/lib/physics/benchmark';
import {
  benchmarkMaxWorkers,
  benchmarkSupportsGpu,
  benchmarkWorkerLimit,
  benchmarkWorkerOptions,
  createBenchmarkRun,
  type BenchmarkRunProgress,
} from '@/lib/physics/benchmarkQueue';
import { MAX_GPU_SLOTS } from '@/lib/physics/gpuThermalSolver';
import {
  ActivityIcon,
  AlertTriangleIcon,
  CopyIcon,
  DustIcon,
  FaultIcon,
  GaugeIcon,
  HistoryIcon,
  InfoCircleIcon,
  ShieldCheckIcon,
  SlidersIcon,
  ThermometerIcon,
  TrashIcon,
  VolumeIcon,
  WindIcon,
} from './Icons';
import { BenchmarkReportView, buildMarkdownSummary, profileChannelTag, stageEnvironmentLabel } from './BenchmarkReportView';
type ModalViewMode = 'benchmark' | 'history';

function groupActiveNodes(nodes: readonly BenchmarkProgress[]): [ProfileId, BenchmarkProgress[]][] {
  const groups = new Map<ProfileId, BenchmarkProgress[]>();
  for (const node of nodes) {
    const list = groups.get(node.profileId);
    if (list) list.push(node);
    else groups.set(node.profileId, [node]);
  }
  for (const list of groups.values()) list.sort((a, b) => a.stage - b.stage);
  return [...groups];
}

function BenchmarkResults({
  results,
  suiteId,
  inputs,
  speed,
  wallMs,
  fromCache,
  profiles,
  savedHistoryId,
  historyEntries,
  onSaveToHistory,
  stagesOverride,
  ignoreEfficiency,
}: {
  results: BenchmarkResult[];
  suiteId: BenchmarkSuiteId;
  inputs: SimulationInputs;
  speed: BenchmarkSpeed;
  wallMs: number | null;
  fromCache: boolean;
  profiles: readonly ProfileDefinition[];
  savedHistoryId: string | null;
  historyEntries: BenchmarkHistorySummary[];
  onSaveToHistory: () => Promise<void>;
  stagesOverride?: readonly BenchmarkStage[];
  ignoreEfficiency?: boolean;
}) {
  const [copyStatus, setCopyStatus] = useState('');
  const [manualCopyText, setManualCopyText] = useState('');
  const [saving, setSaving] = useState(false);

  const { label: suiteLabel, stages: suiteStages } = BENCHMARK_SUITES[suiteId];
  const stages = stagesOverride ?? suiteStages;
  const ranked = useMemo(() => rankBenchmark(results), [results]);
  const currentProfileIds = useMemo(() => new Set(ranked.map((result) => result.profileId)), [ranked]);
  const leaderboardEntries = useMemo(
    () => (savedHistoryId ? historyEntries : [
      ...historyEntries,
      {
        savedAt: new Date().toISOString(),
        suiteId,
        suiteLabel,
        speed,
        wallTimeMs: wallMs,
        simulatedSeconds: totalBenchmarkSeconds(stages),
        gpuZeroRpm: inputs.gpuZeroRpm,
        reusedMatchingBenchmark: fromCache,
        ambientC: inputs.ambientC,
        dustPct: Math.round((inputs.uncertainties.dustBuildup ?? 0) * 100),
        profiles: ranked.map((result) => {
          let def = profiles.find((p) => p.id === result.profileId);
          if (!def) {
            try {
              def = getProfile(result.profileId);
            } catch {
              def = undefined;
            }
          }
          return {
            profileId: result.profileId,
            profile: profileShortLabel(result.profileId),
            score: result.averageScore,
            grade: result.grade,
            stats: extractProfileStatsFromResult(result, stages),
            ...(def ? { hardware: extractHardwareConfigFromProfile(def) } : {}),
          };
        }),
      },
    ]),
    [historyEntries, ranked, savedHistoryId, suiteId, inputs, stages, suiteLabel, speed, wallMs, fromCache, profiles],
  );

  useEffect(() => {
    if (!copyStatus || manualCopyText) return;
    const timer = setTimeout(() => setCopyStatus(''), 4000);
    return () => clearTimeout(timer);
  }, [copyStatus, manualCopyText]);

  async function copyText(reportText: string, successMessage: string, button: HTMLButtonElement) {
    setCopyStatus('');
    setManualCopyText('');
    try {
      await navigator.clipboard.writeText(reportText);
      setCopyStatus(successMessage);
      return;
    } catch {
      // Clipboard API may be unavailable on HTTP local origins.
    }

    if (!button.isConnected) return;
    const field = document.createElement('textarea');
    field.value = reportText;
    field.readOnly = true;
    field.style.cssText = 'position: fixed; top: 0; left: 0; opacity: 0; pointer-events: none;';
    const previousFocus = document.activeElement;
    let copied = false;
    try {
      (button.closest('dialog') ?? document.body).append(field);
      field.focus({ preventScroll: true });
      field.select();
      copied = document.execCommand('copy');
    } catch {
      // Fallback handled below.
    } finally {
      field.remove();
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
    }
    if (!copied) setManualCopyText(reportText);
    setCopyStatus(copied ? successMessage : 'Automatic copy failed. Select and copy below.');
  }

  function handleCopyJson(event: React.MouseEvent<HTMLButtonElement>) {
    const report = buildBenchmarkReport({
      results,
      suiteId,
      inputs,
      speed,
      wallMs,
      fromCache,
      profileName: profileShortLabel,
      profiles,
      stages,
    });
    void copyText(JSON.stringify(report, null, 2), 'Full JSON report copied.', event.currentTarget);
  }

  function handleCopyMarkdown(event: React.MouseEvent<HTMLButtonElement>) {
    const md = buildMarkdownSummary(ranked, suiteLabel, inputs, stages);
    void copyText(md, 'Markdown summary copied.', event.currentTarget);
  }

  async function handleSave() {
    if (saving || savedHistoryId) return;
    setSaving(true);
    try {
      await onSaveToHistory();
    } finally {
      setSaving(false);
    }
  }

  const toolbar = (
    <>
      <div className="wb-benchmark-results-bar">
        <div className="wb-benchmark-copy">
          <button type="button" className="wb-btn" onClick={handleCopyJson}>
            <CopyIcon size={13} />
            <span>Copy JSON</span>
          </button>
          <button type="button" className="wb-btn" onClick={handleCopyMarkdown}>
            <CopyIcon size={13} />
            <span>Copy Markdown</span>
          </button>
          <button
            type="button"
            className={`wb-btn ${savedHistoryId ? '' : 'wb-primary'}`}
            disabled={saving || Boolean(savedHistoryId)}
            onClick={handleSave}
          >
            <HistoryIcon size={13} />
            <span>{savedHistoryId ? 'Saved in history' : saving ? 'Saving…' : 'Save report'}</span>
          </button>
          {copyStatus && <span role="status" className="wb-setup-hint" style={{ margin: 0 }}>{copyStatus}</span>}
        </div>
      </div>

      {manualCopyText && (
        <textarea
          aria-label="Full benchmark results"
          readOnly
          rows={7}
          style={{ width: '100%', marginTop: 8, background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 6, padding: 8 }}
          value={manualCopyText}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </>
  );

  return (
    <BenchmarkReportView
      results={results}
      suiteId={suiteId}
      inputs={inputs}
      speed={speed}
      wallMs={wallMs}
      fromCache={fromCache}
      profiles={profiles}
      savedHistoryId={savedHistoryId}
      stagesOverride={stagesOverride}
      ignoreEfficiency={ignoreEfficiency}
      toolbar={toolbar}
      leaderboardSlot={<FdsLeaderboard variant="embedded" entries={leaderboardEntries} currentProfileIds={currentProfileIds} />}
    />
  );
}

const subscribeHardwareThreads = () => () => {};
const getHardwareThreads = () =>
  typeof navigator !== 'undefined' && Number.isFinite(navigator.hardwareConcurrency) && navigator.hardwareConcurrency >= 1
    ? navigator.hardwareConcurrency
    : 1;
const getServerHardwareThreads = () => 9;

export interface BenchmarkDialogHandle {
  openBenchmark: (options?: { suiteId?: BenchmarkSuiteId }) => void;
}

export function BenchmarkDialog({
  ref,
  inputs: workbenchInputs,
  profiles,
  onOpenChange,
  historyEntries: externalHistoryEntries,
  historyLoading: externalHistoryLoading,
  historyError: externalHistoryError,
  onRefreshHistory,
  onOpenLeaderboard,
}: {
  ref?: React.Ref<BenchmarkDialogHandle>;
  inputs: SimulationInputs;
  profiles?: ProfileDefinition[];
  onOpenChange: (open: boolean) => void;
  historyEntries?: BenchmarkHistorySummary[];
  historyLoading?: boolean;
  historyError?: string;
  onRefreshHistory?: () => Promise<void>;
  onOpenLeaderboard?: () => void;
}) {
  const [conditions, setConditions] = useState(DEFAULT_BENCHMARK_CONDITIONS);
  const inputs: SimulationInputs = useMemo(
    () => ({ ...workbenchInputs, ...conditions }),
    [workbenchInputs, conditions],
  );
  const available = useMemo(() => profiles ?? getAllProfiles(), [profiles]);
  const availableIds = useMemo(() => available.map((p) => p.id), [available]);
  const { latestVersion, profileCategories, latestIds } = useMemo(
    () => buildBenchmarkProfileGroups(available),
    [available],
  );
  const stableIds = availableIds.filter((id) => id === 'stable' || id === 'stableLite' || id === 'beta3');
  const betaIds = availableIds.filter((id) => id === 'beta3' || id === 'beta2' || id === 'profileAlpha');

  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const runRef = useRef<ReturnType<typeof createBenchmarkRun> | null>(null);
  const lastReportRef = useRef<{ key: string; results: BenchmarkResult[] } | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLElement>(null);
  const focusedResultsRef = useRef<BenchmarkResult[] | null>(null);
  const wasRunningRef = useRef(false);

  const [selection, setSelection] = useState<ProfileId[] | null>(null);
  const selected = selection?.filter((id) => availableIds.includes(id)) ?? availableIds;
  const [profileSearch, setProfileSearch] = useState('');
  const [suiteId, setSuiteId] = useState<BenchmarkSuiteId>('full');
  const [speed, setSpeed] = useState<BenchmarkSpeed>('4x');
  const [threadLimit, setThreadLimit] = useState<number | 'auto'>('auto');
  const [threadDraft, setThreadDraft] = useState<string | null>(null);
  const logicalProcessors = useSyncExternalStore(subscribeHardwareThreads, getHardwareThreads, getServerHardwareThreads);
  const workerOptions = benchmarkWorkerOptions(logicalProcessors);
  const autoWorkerLimit = benchmarkWorkerLimit(logicalProcessors);
  const maxWorkers = benchmarkMaxWorkers(logicalProcessors);
  const effectiveThreadLimit = threadLimit === 'auto'
    ? autoWorkerLimit
    : benchmarkWorkerLimit(logicalProcessors, threadLimit);
  const [useGpu, setUseGpu] = useState(true);
  const [ignoreEfficiency, setIgnoreEfficiency] = useState(false);
  const [runIgnoreEfficiency, setRunIgnoreEfficiency] = useState(false);

  const [viewMode, setViewMode] = useState<ModalViewMode>('benchmark');
  const [setupExpanded, setSetupExpanded] = useState(true);
  const [progress, setProgress] = useState<BenchmarkRunProgress | null>(null);
  const [safetyPausedMsg, setSafetyPausedMsg] = useState('');
  const [savedCheckpoint, setSavedCheckpoint] = useState<BenchmarkSavedCheckpoint | null>(null);

  const refreshCheckpoint = useCallback(() => {
    void loadRunCheckpoint('benchmark').then(setSavedCheckpoint);
  }, []);

  useEffect(() => {
    refreshCheckpoint();
  }, [refreshCheckpoint]);

  useEffect(() => {
    if (!progress) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [progress]);
  const [results, setResults] = useState<BenchmarkResult[] | null>(null);
  const [runInputs, setRunInputs] = useState<SimulationInputs | null>(null);
  const [runSuiteId, setRunSuiteId] = useState<BenchmarkSuiteId>('full');
  const [runSpeed, setRunSpeed] = useState<BenchmarkSpeed>('4x');
  const [wallMs, setWallMs] = useState<number | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [message, setMessage] = useState('');

  const [internalHistoryEntries, setInternalHistoryEntries] = useState<BenchmarkHistorySummary[]>([]);
  const [internalHistoryLoading, setInternalHistoryLoading] = useState(false);
  const [internalHistoryError, setInternalHistoryError] = useState('');
  const [historyNotice, setHistoryNotice] = useState('');
  const [savedHistoryId, setSavedHistoryId] = useState<string | null>(null);
  const [historyStages, setHistoryStages] = useState<readonly BenchmarkStage[] | null>(null);

  const historyEntries = externalHistoryEntries ?? internalHistoryEntries;
  const historyLoading = externalHistoryLoading ?? internalHistoryLoading;
  const historyError = externalHistoryError ?? internalHistoryError;

  const fetchHistory = useCallback(async () => {
    if (onRefreshHistory) {
      await onRefreshHistory();
      return;
    }
    setInternalHistoryLoading(true);
    setInternalHistoryError('');
    try {
      const res = await fetch('/api/benchmark-history');
      if (!res.ok) throw new Error('Failed to load saved reports.');
      const data = (await res.json()) as { entries?: BenchmarkHistorySummary[] };
      if (Array.isArray(data.entries)) setInternalHistoryEntries(data.entries);
    } catch (err) {
      setInternalHistoryError(err instanceof Error ? err.message : 'Could not load benchmark history.');
    } finally {
      setInternalHistoryLoading(false);
    }
  }, [onRefreshHistory]);

  function stopRun() {
    runRef.current?.cancel();
    runRef.current = null;
    setProgress(null);
    setSafetyPausedMsg('');
  }

  function requestClose() {
    if (runRef.current && !window.confirm('A benchmark is still running. Closing will cancel it. Close anyway?')) return;
    dialogRef.current?.close();
  }

  useEffect(() => () => {
    runRef.current?.cancel();
    runRef.current = null;
  }, []);

  function start(resumeCheckpoint?: BenchmarkSavedCheckpoint) {
    if (runRef.current) return;
    const runProfiles = available.filter(({ id }) => selected.includes(id));
    if (!resumeCheckpoint && runProfiles.length < 1) return;

    const requestPayload = resumeCheckpoint
      ? resumeCheckpoint.request
      : {
          inputs,
          profiles: runProfiles.map(({ id }) => id),
          customProfiles: runProfiles,
          suiteId,
          speed,
          useGpu,
          ignoreEfficiency,
        };

    const cacheKey = JSON.stringify([
      requestPayload.suiteId ?? suiteId,
      requestPayload.inputs.ambientC,
      requestPayload.inputs.gpuZeroRpm,
      requestPayload.inputs.uncertainties,
      requestPayload.inputs.faults,
      Boolean(requestPayload.ignoreEfficiency),
      requestPayload.customProfiles ?? runProfiles,
    ]);
    const cached = lastReportRef.current;
    const useCached = !resumeCheckpoint && speed === 'instant' && cached?.key === cacheKey;
    const startedAt = performance.now();

    if (!resumeCheckpoint) {
      void clearRunCheckpoint('benchmark');
    }
    setSavedCheckpoint(null);

    setViewMode('benchmark');
    setSetupExpanded(false);
    setSavedHistoryId(null);
    setMessage(resumeCheckpoint ? 'Resuming benchmark from checkpoint…' : 'Benchmark running…');
    setSafetyPausedMsg('');
    setRunInputs(requestPayload.inputs);
    setRunSuiteId(requestPayload.suiteId ?? suiteId);
    setRunSpeed(requestPayload.speed ?? speed);
    setRunIgnoreEfficiency(Boolean(requestPayload.ignoreEfficiency));
    setFromCache(useCached);
    setWallMs(null);
    setHistoryStages(null);
    if (useCached) {
      setResults(cached.results);
      setMessage('Benchmark complete (cached). Results are ready.');
      return;
    }

    setResults(null);
    const run = createBenchmarkRun({
      request: requestPayload,
      logicalProcessors,
      workerLimit: threadLimit === 'auto' ? undefined : threadLimit,
      createWorker: () => new Worker(new URL('../lib/physics/benchmark.worker.ts', import.meta.url)),
      createGpuWorker: () => new Worker(new URL('../lib/physics/benchmarkGpu.worker.ts', import.meta.url)),
      initialCheckpoint: resumeCheckpoint?.progress,
      onProgress: setProgress,
      onCheckpoint: (cp) => {
        saveRunCheckpoint('benchmark', {
          version: 1,
          savedAt: new Date().toISOString(),
          request: requestPayload,
          progress: cp,
        });
      },
      onComplete: (completedResults) => {
        lastReportRef.current = { key: cacheKey, results: completedResults };
        void clearRunCheckpoint('benchmark');
        setSavedCheckpoint(null);
        stopRun();
        setMessage('Benchmark complete. Results are ready.');
        setWallMs(performance.now() - startedAt);
        setResults(completedResults);
      },
      onFallback: () => setMessage('A benchmark worker stopped. Continuing with one worker.'),
      onSafetyPause: (pauseReason) => setSafetyPausedMsg(`${pauseReason} Paused safely to protect responsiveness.`),
      onError: (errMsg) => {
        stopRun();
        setMessage(errMsg);
        refreshCheckpoint();
      },
    });
    runRef.current = run;
    run.start();
  }

  async function saveCurrentReport() {
    if (!results || !runInputs || savedHistoryId) return;
    const report = buildBenchmarkReport({
      results,
      suiteId: runSuiteId,
      inputs: runInputs,
      speed: runSpeed,
      wallMs,
      fromCache,
      profileName: profileShortLabel,
      profiles: available,
      ignoreEfficiency: runIgnoreEfficiency,
    });
    const res = await fetch('/api/benchmark-history', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ report }),
    });
    if (!res.ok) {
      setMessage('Could not save report to benchmark-history/.');
      return;
    }
    const payload = (await res.json()) as { id?: string };
    if (payload.id) setSavedHistoryId(payload.id);
    await fetchHistory();
  }

  async function loadHistoryReport(id: string) {
    if (results && !savedHistoryId && !window.confirm('Opening this report will replace the current unsaved benchmark results. Continue?')) return;
    setInternalHistoryError('');
    setHistoryNotice('');
    try {
      const res = await fetch(`/api/benchmark-history?id=${encodeURIComponent(id)}`);
      if (!res.ok) throw new Error('Could not load saved benchmark report.');
      const payload = (await res.json()) as { id: string; entry: BenchmarkHistoryReport };
      const { entry } = payload;
      setRunInputs(entry.inputs);
      setRunSuiteId(entry.suite.id);
      setRunSpeed(entry.speed);
      setRunIgnoreEfficiency(Boolean(entry.ignoreEfficiency));
      setWallMs(entry.wallTimeMs);
      setFromCache(entry.reusedMatchingBenchmark);
      setResults(entry.results);
      setHistoryStages(entry.profiles[0]?.stages.map((s) => s.conditions) ?? null);
      setSavedHistoryId(payload.id);
      setSetupExpanded(false);
      setViewMode('benchmark');
      setMessage('');
    } catch (err) {
      setInternalHistoryError(err instanceof Error ? err.message : 'Failed to load saved report.');
    }
  }

  async function deleteHistoryReport(id: string) {
    if (!window.confirm('Delete this saved benchmark report? This cannot be undone.')) return;
    setInternalHistoryError('');
    setHistoryNotice('');
    try {
      const res = await fetch(`/api/benchmark-history?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete benchmark report.');
      if (savedHistoryId === id) setSavedHistoryId(null);
      await fetchHistory();
      setHistoryNotice('Saved report deleted.');
      historyRef.current?.focus();
    } catch (err) {
      setInternalHistoryError(err instanceof Error ? err.message : 'Failed to delete saved report.');
    }
  }

  useImperativeHandle(ref, () => ({
    openBenchmark: (options) => {
      if (options?.suiteId) setSuiteId(options.suiteId);
      setViewMode('benchmark');
      setSetupExpanded(true);
      if (!dialogRef.current?.open) {
        dialogRef.current?.showModal();
        onOpenChange(true);
      }
      refreshCheckpoint();
      void fetchHistory();
    },
  }));

  const suiteMeta = BENCHMARK_SUITES[suiteId];
  const suiteTotalSec = totalBenchmarkSeconds(suiteMeta.stages);
  const suiteScenarioCount = useMemo(() => partitionBenchmarkScenarios(suiteMeta.stages).length, [suiteMeta.stages]);
  const maxConcurrentWorkers = Math.min(effectiveThreadLimit, Math.max(1, selected.length) * suiteScenarioCount);
  const activeStages = historyStages ?? BENCHMARK_SUITES[progress ? runSuiteId : results ? runSuiteId : suiteId].stages;
  const activeScenarios = useMemo(() => partitionBenchmarkScenarios(activeStages), [activeStages]);
  const percent = progress ? Math.min(100, Math.floor((progress.elapsedSec / Math.max(1, progress.totalSec)) * 100)) : 0;
  const running = progress !== null;
  const canShowSetup = setupExpanded && !running;
  const searchQuery = profileSearch.trim().toLowerCase();
  const filteredProfiles = available.filter((profile) =>
    !searchQuery || profile.label.toLowerCase().includes(searchQuery) || profile.id.toLowerCase().includes(searchQuery),
  );

  useEffect(() => {
    const isRunning = progress !== null;
    if (isRunning && !wasRunningRef.current) progressRef.current?.focus();
    wasRunningRef.current = isRunning;
  }, [progress]);

  useEffect(() => {
    if (!results || viewMode !== 'benchmark') return;
    if (focusedResultsRef.current === results) return;
    focusedResultsRef.current = results;
    resultsRef.current?.focus();
  }, [results, viewMode]);

  return (
    <>
      <button
        ref={openerRef}
        className="wb-btn"
        onClick={() => {
          dialogRef.current?.showModal();
          onOpenChange(true);
          void fetchHistory();
        }}
      >
        <GaugeIcon size={15} />
        <span>Benchmark{running ? ` · ${percent}%` : ''}</span>
      </button>
      <dialog
        className="wb-benchmark"
        ref={dialogRef}
        aria-labelledby="wb-benchmark-title"
        onCancel={(event) => {
          if (runRef.current && !window.confirm('A benchmark is still running. Closing will cancel it. Close anyway?')) {
            event.preventDefault();
          }
        }}
        onClose={() => {
          if (runRef.current) {
            stopRun();
            setMessage('Benchmark canceled.');
          }
          onOpenChange(false);
          openerRef.current?.focus();
        }}
      >
        <header className="wb-benchmark-header">
          <div className="wb-benchmark-header-main">
            <h2 id="wb-benchmark-title">Diagnostic Profile Benchmark</h2>
            <p>
              {suiteMeta.label} · {suiteMeta.stages.length} stages ({suiteTotalSec.toLocaleString()} s) · {BENCHMARK_SPEEDS[speed].label}
            </p>
          </div>
          <div className="wb-benchmark-header-actions">
            <button
              type="button"
              className={`wb-btn ${viewMode === 'history' ? 'active' : ''}`}
              onClick={() => {
                setViewMode((m) => (m === 'history' ? 'benchmark' : 'history'));
                if (viewMode !== 'history') void fetchHistory();
              }}
            >
              <HistoryIcon size={14} />
              <span>History ({historyEntries.length})</span>
            </button>
            <button type="button" className="wb-btn" onClick={requestClose}>Close</button>
          </div>
        </header>

        <div className="wb-benchmark-body">
          <div className="wb-benchmark-container">
            {viewMode === 'history' ? (
              <section ref={historyRef} tabIndex={-1} aria-label="Saved benchmark history">
                <div className="wb-bench-summary-bar" style={{ marginBottom: 12 }}>
                  <div className="wb-bench-summary-meta">
                    <strong>Saved Benchmark Reports</strong>
                    <span>Stored in workspace benchmark-history/</span>
                  </div>
                  <div className="wb-bench-summary-actions">
                    {onOpenLeaderboard && (
                      <button
                        type="button"
                        className="wb-btn"
                        onClick={() => {
                          dialogRef.current?.close();
                          onOpenLeaderboard();
                        }}
                      >
                        FDS Leaderboard
                      </button>
                    )}
                    <button type="button" className="wb-btn" onClick={() => setViewMode('benchmark')}>
                      Back to benchmark
                    </button>
                  </div>
                </div>
                {historyError && <p role="alert" className="wb-benchmark-msg">{historyError}</p>}
                {historyNotice && <p role="status" className="wb-setup-hint">{historyNotice}</p>}
                {historyLoading ? (
                  <p>Loading saved benchmark reports…</p>
                ) : historyEntries.length === 0 ? (
                  <div className="wb-setup-block">
                    <p style={{ margin: 0 }}>No saved benchmark reports yet. Run a benchmark and click <strong>Save report</strong> to store it here.</p>
                  </div>
                ) : (
                  <div className="wb-history-list">
                    {historyEntries.map((entry) => (
                      <article className="wb-history-item" key={entry.id}>
                        <div className="wb-history-meta">
                          <strong>
                            {entry.suiteLabel} · Winner: {entry.winningProfiles.join(' + ') || '—'} ({entry.winnerScore.toFixed(2)} [{entry.winnerGrade}])
                          </strong>
                          <span>
                            {new Date(entry.savedAt).toLocaleString()} · {entry.profileCount} profiles · {entry.ambientC} °C · {entry.dustPct}% dust · {entry.speed}
                          </span>
                        </div>
                        <div className="wb-history-actions">
                          <button type="button" className="wb-btn wb-primary" onClick={() => void loadHistoryReport(entry.id)}>
                            Open report
                          </button>
                          <button
                            type="button"
                            className="wb-btn"
                            aria-label={`Delete report ${entry.id}`}
                            onClick={() => void deleteHistoryReport(entry.id)}
                          >
                            <TrashIcon size={14} />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <>
                {savedCheckpoint && !running && (() => {
                  const partialCount = Object.values(savedCheckpoint.progress.partialReadings ?? {}).reduce(
                    (sum, arr) => sum + (Array.isArray(arr) ? arr.filter(Boolean).length : 0),
                    0,
                  );
                  const suiteLabel = BENCHMARK_SUITES[savedCheckpoint.request.suiteId ?? 'full'].label;
                  return (
                    <div className="wb-bench-summary-bar" style={{ marginBottom: 12 }} role="region" aria-label="Interrupted benchmark">
                      <div className="wb-bench-summary-meta">
                        <strong>Interrupted benchmark found</strong>
                        <span>
                          {savedCheckpoint.progress.completedResults.length}/{savedCheckpoint.request.profiles.length} profiles
                          {partialCount > 0 ? ` (+${partialCount} stages)` : ''}
                        </span>
                        <span>{suiteLabel}</span>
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
                            void clearRunCheckpoint('benchmark');
                            setSavedCheckpoint(null);
                          }}
                        >
                          Discard
                        </button>
                      </div>
                    </div>
                  );
                })()}
                {(running || results !== null) && (
                  <div className="wb-bench-summary-bar">
                    <div className="wb-bench-summary-meta">
                      <strong>{BENCHMARK_SUITES[runSuiteId].label}</strong>
                      <span>{progress ? progress.profileCount : results ? results.length : selected.length} profiles</span>
                      <span>{(runInputs ?? inputs).ambientC} °C · {Math.round(((runInputs ?? inputs).uncertainties.dustBuildup ?? 0) * 100)}% dust</span>
                      <span>{BENCHMARK_SPEEDS[runSpeed].shortLabel}</span>
                    </div>
                    <div className="wb-bench-summary-actions">
                      {!running && (
                        <button
                          type="button"
                          className={`wb-btn ${setupExpanded ? 'active' : ''}`}
                          onClick={() => setSetupExpanded((v) => !v)}
                        >
                          <SlidersIcon size={14} />
                          <span>{setupExpanded ? 'Hide setup' : 'Configure'}</span>
                        </button>
                      )}
                      {running ? (
                        <button
                          type="button"
                          className="wb-btn danger active"
                          onClick={() => {
                            stopRun();
                            setMessage('Benchmark canceled.');
                            refreshCheckpoint();
                          }}
                        >
                          Cancel run
                        </button>
                      ) : (
                        <button type="button" className="wb-btn wb-primary" disabled={selected.length === 0} onClick={() => start()}>
                          <GaugeIcon size={14} />
                          <span>Run again</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {canShowSetup && (
                  <div className="wb-benchmark-setup">
                    <div className="wb-setup-row">
                      <div className="wb-setup-block">
                        <span className="wb-setup-label">Benchmark suite</span>
                        <div className="wb-segmented" role="group" aria-label="Benchmark suite">
                          {(Object.keys(BENCHMARK_SUITES) as BenchmarkSuiteId[]).map((id) => (
                            <button
                              key={id}
                              type="button"
                              disabled={running}
                              aria-pressed={suiteId === id}
                              className={`wb-btn ${suiteId === id ? 'active' : ''}`}
                              onClick={() => setSuiteId(id)}
                            >
                              {BENCHMARK_SUITES[id].label}
                            </button>
                          ))}
                        </div>
                        <p className="wb-setup-hint">{suiteMeta.description}</p>
                      </div>

                      <div className="wb-setup-block">
                        <span className="wb-setup-label">Pace &amp; compute</span>
                        <div className="wb-segmented" role="group" aria-label="Benchmark pace">
                          {(Object.keys(BENCHMARK_SPEEDS) as BenchmarkSpeed[]).map((sp) => (
                            <button
                              key={sp}
                              type="button"
                              disabled={running}
                              aria-pressed={speed === sp}
                              className={`wb-btn ${speed === sp ? 'active' : ''}`}
                              onClick={() => setSpeed(sp)}
                            >
                              {BENCHMARK_SPEEDS[sp].shortLabel}
                            </button>
                          ))}
                        </div>
                        <p className="wb-setup-hint">
                          {BENCHMARK_SPEEDS[speed].note}{' '}
                          {suiteScenarioCount > 1
                            ? `Splits each profile across up to ${suiteScenarioCount} workers.`
                            : 'One worker per profile (stages carry heat sequentially).'}
                        </p>
                        {benchmarkSupportsGpu(suiteId, speed) && (
                          <label className="wb-check-label" style={{ marginTop: 8 }}>
                            <input type="checkbox" disabled={running} checked={useGpu} onChange={(e) => setUseGpu(e.target.checked)} />
                            WebGPU thermal assist across all workers (auto-fallback to CPU)
                          </label>
                        )}
                        <div style={{ marginTop: 10 }}>
                          <span className="wb-setup-label">Scoring mode</span>
                          <div className="wb-segmented" role="group" aria-label="Scoring mode">
                            <button
                              type="button"
                              disabled={running}
                              aria-pressed={!ignoreEfficiency}
                              className={`wb-btn ${!ignoreEfficiency ? 'active' : ''}`}
                              onClick={() => setIgnoreEfficiency(false)}
                            >
                              Standard
                            </button>
                            <button
                              type="button"
                              disabled={running}
                              aria-pressed={ignoreEfficiency}
                              className={`wb-btn ${ignoreEfficiency ? 'active' : ''}`}
                              onClick={() => setIgnoreEfficiency(true)}
                            >
                              All RPM (Ignore Efficiency)
                            </button>
                          </div>
                          <p className="wb-setup-hint">
                            {ignoreEfficiency
                              ? 'Ignores fan noise, wattage, idle-ramp & burst-RPM penalties; weights thermal (48%) and heat-soak (20%) higher.'
                              : 'Standard FDS rubric (required for FDS Leaderboard eligibility).'}
                          </p>
                        </div>
                      </div>

                      <div className="wb-setup-block">
                        <span className="wb-setup-label">Worker threads</span>
                        <div className="wb-worker-controls">
                          <div className="wb-segmented" role="group" aria-label="Worker threads">
                            {workerOptions.map((option) => (
                              <button
                                key={option}
                                type="button"
                                disabled={running}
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
                                aria-label="Exact worker threads"
                                disabled={running}
                                min={1}
                                max={maxWorkers}
                                value={threadDraft ?? String(effectiveThreadLimit)}
                                onFocus={() => setThreadDraft(String(effectiveThreadLimit))}
                                onBlur={() => setThreadDraft(null)}
                                onChange={(event) => {
                                  const raw = event.target.value;
                                  setThreadDraft(raw);
                                  const parsed = Number.parseInt(raw, 10);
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
                            ? `Allows up to ${autoWorkerLimit} worker ${autoWorkerLimit === 1 ? 'thread' : 'threads'} (50% of ${logicalProcessors} available)`
                            : `Allows up to ${effectiveThreadLimit} worker ${effectiveThreadLimit === 1 ? 'thread' : 'threads'} (max ${maxWorkers})`}
                          {suiteScenarioCount > 1
                            ? `; runs up to ${maxConcurrentWorkers} active across ${suiteScenarioCount} scenarios per profile.`
                            : `; runs up to ${maxConcurrentWorkers} active (1 per profile for single-scenario suites).`}
                          {effectiveThreadLimit > autoWorkerLimit
                            ? ` · Auto-paces high thread counts and caps WebGPU to ${MAX_GPU_SLOTS} slots for browser stability.`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <BenchmarkConditions
                      inputs={inputs}
                      disabled={running}
                      onAmbientChange={(ambientC) => setConditions((c) => ({ ...c, ambientC }))}
                      onGpuZeroRpmChange={(gpuZeroRpm) => setConditions((c) => ({ ...c, gpuZeroRpm }))}
                      onUncertaintiesChange={(changes) => setConditions((c) => ({ ...c, uncertainties: { ...c.uncertainties, ...changes } }))}
                      onFaultsChange={(changes) => setConditions((c) => ({ ...c, faults: { ...c.faults, ...changes } }))}
                    />

                    <div className="wb-benchmark-controls">
                      <fieldset className="wb-profile-picker" disabled={running}>
                        <div className="wb-profile-picker-head">
                          <span className="wb-profile-picker-title">
                            Profiles · <strong>{selected.length}/{availableIds.length}</strong> selected
                          </span>
                          <span className="wb-legend-actions">
                            <button type="button" className="wb-link-btn" onClick={() => setSelection(null)}>All</button>
                            {latestIds.length >= 2 && (
                              <button type="button" className="wb-link-btn" onClick={() => setSelection(latestIds)}>Latest</button>
                            )}
                            {stableIds.length >= 2 && (
                              <button type="button" className="wb-link-btn" onClick={() => setSelection(stableIds)}>Stable</button>
                            )}
                            {betaIds.length >= 2 && (
                              <button type="button" className="wb-link-btn" onClick={() => setSelection(betaIds)}>Betas</button>
                            )}
                            <button type="button" className="wb-link-btn" onClick={() => setSelection([])}>Clear</button>
                          </span>
                        </div>
                        <div className="wb-profile-filter-bar">
                          <input
                            type="search"
                            className="wb-input wb-profile-search"
                            aria-label="Filter profiles by name"
                            placeholder="Filter profiles…"
                            value={profileSearch}
                            onChange={(e) => setProfileSearch(e.target.value)}
                          />
                        </div>
                        {searchQuery && filteredProfiles.length === 0 && (
                          <p className="wb-setup-hint" role="status">
                            No profiles match “{profileSearch.trim()}”.
                            <button
                              type="button"
                              className="wb-link-btn"
                              style={{ marginLeft: 8 }}
                              onClick={() => setProfileSearch('')}
                            >
                              Clear filter
                            </button>
                          </p>
                        )}
                        {profileCategories.map((category) => {
                          const group = available.filter(
                            (profile) =>
                              getBenchmarkProfileCategory(profile, latestVersion) === category &&
                              (!searchQuery || profile.label.toLowerCase().includes(searchQuery) || profile.id.toLowerCase().includes(searchQuery)),
                          );
                          if (!group.length) return null;

                          return (
                            <div className="wb-benchmark-profile-group" role="group" aria-label={category} key={category}>
                              <div className="wb-benchmark-profile-heading" aria-hidden="true">{category}</div>
                              {group.map((profile) => {
                                const { id, label } = profile;
                                const isChecked = selected.includes(id);
                                const tag = profileChannelTag(profile);
                                return (
                                  <label key={id} className={`wb-profile-chip ${isChecked ? 'checked' : ''}`}>
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={(event) => setSelection(event.target.checked
                                        ? [...selected, id] : selected.filter((value) => value !== id))}
                                    />
                                    {tag && <span className="wb-channel-tag">{tag}</span>}
                                    {label}
                                  </label>
                                );
                              })}
                            </div>
                          );
                        })}
                      </fieldset>

                      <div className="wb-benchmark-actions">
                        <button type="button" className="wb-btn wb-primary" disabled={selected.length === 0} onClick={() => start()}>
                          <GaugeIcon size={15} />
                          <span>Run benchmark ({BENCHMARK_SPEEDS[speed].shortLabel})</span>
                        </button>
                        {selected.length === 0 && <span className="wb-warn-text">Select at least one profile.</span>}
                      </div>
                    </div>

                    <details className="wb-setup-block wb-disclosure">
                      <summary>
                        <span className="wb-title-with-icon"><VolumeIcon size={13} /> Scoring rubric &amp; stage sequence</span>
                        <span>{activeScenarios.length} scenario{activeScenarios.length === 1 ? '' : 's'} · {activeStages.length} stages</span>
                      </summary>
                      <ol style={{ margin: '8px 0', paddingLeft: 20 }}>
                        {activeStages.map((stage, index) => {
                          const workload = WORKLOAD_PRESETS[stage.workload];
                          return (
                            <li key={index} style={{ fontSize: 'var(--text-xs)', color: 'var(--muted)', marginBottom: 2 }}>
                              <strong style={{ color: 'var(--text)' }}>{stageLabel(stage)}</strong> · {stage.seconds}s · CPU {workload.cpuWatts} W / GPU {workload.gpuWatts} W
                              {stage.burstPattern ? ' · 3 s +42 W pulses' : ''}
                              {' · '}{stageEnvironmentLabel(progress && runInputs ? runInputs : inputs, stage)}
                              {stage.faults ? ` · Faults: ${Object.keys(stage.faults).join(', ')}` : ''}
                            </li>
                          );
                        })}
                      </ol>
                      <p>
                        <strong>Ranking</strong> places critical faults (unsafe sensor fallbacks or &gt; 5 s stalls) and severe sustained thermal runaway behind healthy profiles, then sorts by overall score. Thermal targets are {COOLING_TARGETS.map(([, l, t]) => `${l} ${t} °C`).join(', ')}.
                      </p>
                      <p>
                        <strong>Overall score</strong> weights each scenario equally ({activeScenarios.length >= 2 ? `1/${activeScenarios.length}` : '100%'}) using simulated stage seconds. Sub-scores contribute {Math.round((ignoreEfficiency ? IGNORE_EFFICIENCY_SCORE_WEIGHTS : COOLING_SCORE_WEIGHTS).thermal * 100)}% thermal protection, {Math.round((ignoreEfficiency ? IGNORE_EFFICIENCY_SCORE_WEIGHTS : COOLING_SCORE_WEIGHTS).heatSoak * 100)}% heat-up soak, {Math.round((ignoreEfficiency ? IGNORE_EFFICIENCY_SCORE_WEIGHTS : COOLING_SCORE_WEIGHTS).acousticPower * 100)}% acoustics &amp; power, {Math.round((ignoreEfficiency ? IGNORE_EFFICIENCY_SCORE_WEIGHTS : COOLING_SCORE_WEIGHTS).airflowDust * 100)}% airflow &amp; dust, and {Math.round((ignoreEfficiency ? IGNORE_EFFICIENCY_SCORE_WEIGHTS : COOLING_SCORE_WEIGHTS).stability * 100)}% stability, with continuous degree-second deductions for overruns.
                      </p>
                    </details>
                  </div>
                )}

                {progress && (
                  <div className="wb-benchmark-progress" ref={progressRef} tabIndex={-1}>
                    <label htmlFor="wb-benchmark-progress">
                      <span>
                        <WindIcon size={14} /> <strong>{progress.completedCount}/{progress.profileCount} profiles complete</strong>
                        <span className="wb-run-time-pill">
                          {progress.checking
                            ? 'Preflight check'
                            : progress.backend === 'starting'
                              ? 'GPU INIT'
                              : progress.backend === 'gpu'
                                ? 'GPU + CPU'
                                : 'CPU'}
                        </span>
                      </span>
                      <span>
                        {percent}% · {progress.active.length} worker{progress.active.length === 1 ? '' : 's'}
                      </span>
                    </label>
                    <progress id="wb-benchmark-progress" value={progress.elapsedSec} max={progress.totalSec} />
                    {groupActiveNodes(progress.active).map(([profileId, nodes]) => (
                      <div className="wb-benchmark-nodes" key={profileId}>
                        <div className="wb-benchmark-nodes-head">
                          <strong>{profileShortLabel(profileId)}</strong>
                          {nodes.length > 1 && <span className="wb-node-count">{nodes.length} workers</span>}
                        </div>
                        {nodes.map((job) => {
                          const stage = activeStages[job.stage];
                          const load = WORKLOAD_PRESETS[stage.workload];
                          const scenario = activeScenarios.length > 1
                            ? activeScenarios.find((sc) => sc.indices.includes(job.stage))
                            : undefined;
                          const stageNumber = scenario ? job.stage - scenario.indices[0] + 1 : job.stage + 1;
                          const stageTotal = scenario ? scenario.indices.length : job.stageCount;
                          return (
                            <div className="wb-benchmark-stage-status" key={job.stage}>
                              {scenario ? `${scenario.label} · ` : ''}{stageLabel(stage)}
                              {' · '}Stage {stageNumber}/{stageTotal} · {job.stageElapsedSec.toFixed(0)}/{stage.seconds} s
                              {' · '}CPU {load.cpuWatts + (runInputs?.faults.burstActive ? 42 : 0)} W · GPU {load.gpuWatts} W
                              {' · '}{stageEnvironmentLabel(runInputs ?? inputs, stage)}
                              {stage.faults ? ' · Fault injected' : ''}
                            </div>
                          );
                        })}
                      </div>
                    ))}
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
                      }}
                    >
                      Resume safely (1 thread)
                    </button>
                  </div>
                )}

                {message && <p role="status" className="wb-benchmark-msg">{message}</p>}

                {(progress || results) && runInputs && (
                  <p className="wb-benchmark-settings">
                    Room {runInputs.ambientC} °C · Base dust {Math.round((runInputs.uncertainties.dustBuildup ?? 0) * 100)}% ·
                    GPU Zero RPM {runInputs.gpuZeroRpm ? 'on' : 'off'} · Pace {BENCHMARK_SPEEDS[runSpeed].shortLabel}
                    {AIRFLOW_CONTROLS.filter(({ key }) => runInputs.uncertainties[key] !== DEFAULT_UNCERTAINTIES[key]).map(({ key, label }) => (
                      <span key={key}> · {label} {runInputs.uncertainties[key].toFixed(2)}×</span>
                    ))}
                    {[...SENSOR_FAULT_CONTROLS, ...HARDWARE_FAULT_CONTROLS].filter(([key]) => runInputs.faults[key]).map(([key, label]) => (
                      <span key={key}> · {label}</span>
                    ))}
                  </p>
                )}

                {progress && runInputs && (
                  <BenchmarkLiveStats
                    profiles={progress.telemetry}
                    activeNodes={progress.active}
                    stages={activeStages}
                    inputs={runInputs}
                    ignoreEfficiency={runIgnoreEfficiency}
                  />
                )}

                {results && runInputs && (
                  <div ref={resultsRef} role="region" aria-label="Benchmark results" tabIndex={-1}>
                    <BenchmarkResults
                      results={results}
                      suiteId={runSuiteId}
                      inputs={runInputs}
                      speed={runSpeed}
                      wallMs={wallMs}
                      fromCache={fromCache}
                      profiles={available}
                      savedHistoryId={savedHistoryId}
                      historyEntries={historyEntries}
                      onSaveToHistory={saveCurrentReport}
                      stagesOverride={historyStages ?? undefined}
                      ignoreEfficiency={runIgnoreEfficiency}
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
