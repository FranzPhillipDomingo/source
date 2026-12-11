'use client';

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
  type ProfileDefinition,
  type ProfileId,
} from '@/lib/fanProfiles';
import { DEFAULT_UNCERTAINTIES, WORKLOAD_PRESETS, type SimulationInputs } from '@/lib/physics/cfdSolver';
import {
  COOLING_SCORE_WEIGHTS,
  COOLING_TARGETS,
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

type ResultTabId = 'overview' | 'leaderboard' | 'badmetrics' | 'stress' | 'stages';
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

function stageEnvironmentLabel(inputs: SimulationInputs, stage: BenchmarkStage) {
  const { ambientC, dustBuildup } = benchmarkStageEnvironment(inputs, stage);
  return `${ambientC} °C · ${Math.round(dustBuildup * 100)}% dust`;
}

function deltaC(change: number) {
  const rounded = Number(change.toFixed(1));
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} °C`;
}

function stageHasSevereOverrun(reading: BenchmarkReading, stage: BenchmarkStage): boolean {
  if (reading.overTargetSec <= 0 && reading.thermalViolationDegSec <= 0) return false;
  const dur = Math.max(1e-6, stage.seconds);
  return reading.thermalViolationDegSec / dur >= 0.5 || reading.overTargetSec / dur >= 0.5;
}

function stageHasCriticalFault(reading: BenchmarkReading): boolean {
  return reading.unsafeFallbackSec > 0 || reading.fanStallSec > 5;
}

function sortStageRows<T extends { reading: BenchmarkReading }>(rows: T[], stage: BenchmarkStage): T[] {
  return [...rows].sort((a, b) => {
    const faultDiff = Number(stageHasCriticalFault(a.reading)) - Number(stageHasCriticalFault(b.reading));
    if (faultDiff !== 0) return faultDiff;
    const severeDiff = Number(stageHasSevereOverrun(a.reading, stage)) - Number(stageHasSevereOverrun(b.reading, stage));
    if (severeDiff !== 0) return severeDiff;
    const scoreDiff = b.reading.score - a.reading.score;
    if (Math.abs(scoreDiff) >= SCORE_TIE_POINTS) return scoreDiff;
    return a.reading.thermalViolationDegSec - b.reading.thermalViolationDegSec || a.reading.overTargetSec - b.reading.overTargetSec;
  });
}

function IssueRow({ issue }: { issue: CoolingIssue }) {
  const icon = issue.severity === 'info' ? <InfoCircleIcon size={14} /> : <AlertTriangleIcon size={14} />;
  return (
    <li className="wb-finding-item" data-severity={issue.severity}>
      <span className="wb-finding-icon">{icon}</span>
      <div>
        <strong>{issue.label}</strong>
        <span>{issue.detail}</span>
      </div>
    </li>
  );
}

function GradeBadge({ grade }: { grade: ScoreGrade }) {
  return <span className="wb-grade-badge" data-grade={grade} aria-label={`Grade ${grade}`}>{grade}</span>;
}

function buildMarkdownSummary(
  ranked: ReturnType<typeof rankBenchmark>,
  suiteLabel: string,
  inputs: SimulationInputs,
  stages: readonly BenchmarkStage[],
): string {
  const scenarios = partitionBenchmarkScenarios(stages);
  const scores = ranked.map((r) => r.averageScore);
  const lines = [
    `# ${suiteLabel} · Benchmark Report`,
    `- **Conditions:** ${inputs.ambientC} °C room · ${Math.round((inputs.uncertainties.dustBuildup ?? 0) * 100)}% base dust · GPU Zero RPM ${inputs.gpuZeroRpm ? 'on' : 'off'}`,
    '',
    '| Rank | Profile | Grade | Score | Over Target | Tightest Margin | Mean / Peak dBA | Dust (mg) | Reversals |',
    '| ---: | --- | :---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...ranked.map((r) => {
      const margin = r.minHeadroomC !== undefined
        ? `${r.minHeadroomC >= 0 ? '+' : ''}${r.minHeadroomC.toFixed(1)} °C (${r.mostLimitedSensor ?? 'CPU'})`
        : '—';
      return `| #${r.rank} | ${profileShortLabel(r.profileId)} | ${r.grade} | ${formatPreciseMetric(r.averageScore, scores, 2, 5)} | ${r.overTargetSec.toFixed(1)} s (${r.thermalViolationDegSec.toFixed(1)} °C·s) | ${margin} | ${r.noiseMeanDba.toFixed(1)} / ${r.noisePeakDba.toFixed(1)} | ${r.dustIngressMg.toFixed(3)} | ${r.rpmReversals} |`;
    }),
  ];
  if (ranked.some((r) => r.badFindings.length > 0)) {
    lines.push(
      '',
      '## Detected Flaws & Risks',
      ...ranked.map((r) =>
        `- **${profileShortLabel(r.profileId)}:** ${r.badFindings.length ? r.badFindings.map((f) => `${f.severity}:${f.label}`).join('; ') : 'None'}`,
      ),
    );
  }
  if (scenarios.length >= 2) {
    lines.push(
      '',
      '## Scenario Breakdown',
      `| Profile | ${scenarios.map((s) => s.label).join(' | ')} |`,
      `| --- | ${scenarios.map(() => '---:').join(' | ')} |`,
      ...ranked.map((r) => {
        const cells = scenarios.map((sc) => {
          const sum = summarizeScenarioScore(r.readings, stages, sc.indices);
          return `${sum.score.toFixed(1)} [${sum.grade}]`;
        });
        return `| ${profileShortLabel(r.profileId)} | ${cells.join(' | ')} |`;
      }),
    );
  }
  return lines.join('\n');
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
}) {
  const [activeTab, setActiveTab] = useState<ResultTabId>('overview');
  const [copyStatus, setCopyStatus] = useState('');
  const [manualCopyText, setManualCopyText] = useState('');
  const [saving, setSaving] = useState(false);
  const [scenarioFilter, setScenarioFilter] = useState<string>('all');
  const [issuesOnly, setIssuesOnly] = useState(false);

  const { label: suiteLabel, stages: suiteStages } = BENCHMARK_SUITES[suiteId];
  // History entries can predate the current stage list; render them with their stored conditions.
  const stages = stagesOverride ?? suiteStages;
  const ranked = useMemo(() => rankBenchmark(results), [results]);
  const allScores = useMemo(() => ranked.map((r) => r.averageScore), [ranked]);
  const winning = ranked.filter((result) => result.rank === 1);
  const bestLabels = winning.map(({ profileId }) => profileShortLabel(profileId)).join(' + ');
  const scenarios = useMemo(() => partitionBenchmarkScenarios(stages), [stages]);
  const currentProfileIds = useMemo(() => new Set(ranked.map((result) => result.profileId)), [ranked]);
  const runInLeaderboard = suiteId === 'full' && inputs.ambientC === 30
    && Math.round((inputs.uncertainties.dustBuildup ?? 0) * 100) === 5;
  // The just-finished run is not saved yet, so fold it into the leaderboard from memory.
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
    [historyEntries, ranked, savedHistoryId, suiteId, inputs],
  );

  useEffect(() => {
    setScenarioFilter('all');
    setIssuesOnly(false);
  }, [results, suiteId]);

  useEffect(() => {
    if (!copyStatus || manualCopyText) return;
    const timer = setTimeout(() => setCopyStatus(''), 4000);
    return () => clearTimeout(timer);
  }, [copyStatus, manualCopyText]);

  const insights = useMemo(() => {
    if (!ranked.length) return null;
    const quietest = [...ranked].sort((a, b) => a.noiseMeanDba - b.noiseMeanDba)[0];
    const cleanest = [...ranked].sort((a, b) => a.dustIngressMg - b.dustIngressMg)[0];
    const coolestCpu = [...ranked].sort((a, b) => a.peakTemps.cpu - b.peakTemps.cpu)[0];
    const bestFault = ranked
      .filter((r) => r.subScores.faultResilience !== null)
      .sort((a, b) => (b.subScores.faultResilience ?? 0) - (a.subScores.faultResilience ?? 0))[0] ?? ranked[0];
    return { quietest, cleanest, coolestCpu, bestFault };
  }, [ranked]);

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

  const stressStages = useMemo(
    () =>
      stages
        .map((stage, index) => ({ stage, index }))
        .filter(({ stage }) =>
          stage.category === 'burst' ||
          stage.category === 'sensorFault' ||
          stage.category === 'hardwareFault' ||
          stage.category === 'ambientStress' ||
          stage.category === 'dustStress' ||
          (stage.category === 'cooldown' && Boolean(stage.dustBuildup || stage.ambientDeltaC)),
        ),
    [stages],
  );

  const tabs: Array<{ id: ResultTabId; label: string }> = [
    { id: 'overview', label: 'Overview & Scorecard' },
    { id: 'leaderboard', label: 'History Leaderboard' },
    { id: 'badmetrics', label: 'Diagnostic Matrix' },
    { id: 'stress', label: `Stress Tests (${stressStages.length})` },
    { id: 'stages', label: `Switches & Stages (${stages.length})` },
  ];

  const handleTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    let nextIndex = -1;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex >= 0) {
      event.preventDefault();
      setActiveTab(tabs[nextIndex].id);
      document.getElementById(`wb-bench-tab-${tabs[nextIndex].id}`)?.focus();
    }
  };

  const visibleScenarios = scenarios.filter((sc) => scenarioFilter === 'all' || sc.id === scenarioFilter);

  const switchRows = visibleScenarios.flatMap((sc) =>
    sc.indices.slice(1).flatMap((stageIndex) => {
      const stage = stages[stageIndex];
      const prevStage = stages[stageIndex - 1];
      const values = ranked.map((result) => result.readings[stageIndex]);
      if (issuesOnly && values.every((v) => v.overTargetSec <= 0 && v.issues.length === 0)) return [];
      const cooldown = stage.workload === 'idle';
      const cpuKey = cooldown ? 'cpuSwitchEndC' : 'cpuSwitchPeakC';
      const gpuKey = cooldown ? 'hotspotSwitchEndC' : 'hotspotSwitchPeakC';
      const bestCpu = Math.min(...values.map((value) => Number(value[cpuKey].toFixed(1))));
      const bestGpu = Math.min(...values.map((value) => Number(value[gpuKey].toFixed(1))));
      return [
        <tr key={stageIndex}>
          <th scope="row"><span>{stageLabel(prevStage)} →</span><strong>{stageLabel(stage)}</strong></th>
          {values.map((reading, column) => {
            const cpu = reading[cpuKey].toFixed(1);
            const gpu = reading[gpuKey].toFixed(1);
            return (
              <td key={ranked[column].profileId}>
                <div className={Number(cpu) === bestCpu ? 'wb-benchmark-coolest' : undefined}>
                  CPU <strong>{cpu} °C</strong> <small>({deltaC(reading[cpuKey] - reading.cpuStartC)})</small>
                  {Number(cpu) === bestCpu && <span className="wb-benchmark-best-label">Coolest</span>}
                </div>
                <div className={Number(gpu) === bestGpu ? 'wb-benchmark-coolest' : undefined}>
                  GPU hs <strong>{gpu} °C</strong> <small>({deltaC(reading[gpuKey] - reading.hotspotStartC)})</small>
                  {Number(gpu) === bestGpu && <span className="wb-benchmark-best-label">Coolest</span>}
                </div>
              </td>
            );
          })}
        </tr>,
      ];
    }),
  );

  const hasStageFindings = !issuesOnly || visibleScenarios.some((sc) =>
    sc.indices.some((idx) => ranked.some((r) => r.readings[idx].overTargetSec > 0 || r.readings[idx].issues.length > 0)),
  );

  return (
    <div className="wb-benchmark-results">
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

      <div className="wb-benchmark-tablist" role="tablist" aria-label="Benchmark report sections">
        {tabs.map((tab, idx) => (
          <button
            key={tab.id}
            id={`wb-bench-tab-${tab.id}`}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.id}
            aria-controls={`wb-bench-panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            className={`wb-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(e) => handleTabKeyDown(e, idx)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <section id="wb-bench-panel-overview" role="tabpanel" aria-labelledby="wb-bench-tab-overview">
          <div className="wb-benchmark-winner">
            <div className="wb-winner-main">
              <span className="wb-winner-eyebrow">
                <ShieldCheckIcon size={14} /> {winning.length > 1 ? 'Tied for overall best' : 'Overall best profile'}
              </span>
              <strong>{bestLabels}</strong>
            </div>
            <div className="wb-winner-meta">
              <GradeBadge grade={winning[0].grade} />
              <span>{formatPreciseMetric(winning[0].averageScore, allScores, 2, 5)} / 100</span>
              {savedHistoryId && <span className="wb-run-time-pill">History · {savedHistoryId}</span>}
              {fromCache ? <span className="wb-run-time-pill">Cached match</span> : wallMs !== null && (
                <span className="wb-run-time-pill">
                  {(wallMs / 1000).toFixed(2)} s · {BENCHMARK_SPEEDS[speed].shortLabel}
                </span>
              )}
            </div>
          </div>

          {insights && ranked.length > 1 && (
            <div className="wb-insight-strip" aria-label="Diagnostic highlights">
              <div className="wb-insight-card">
                <div className="wb-insight-label">Lowest Peak CPU</div>
                <div className="wb-insight-value">{profileShortLabel(insights.coolestCpu.profileId)} · {insights.coolestCpu.peakTemps.cpu.toFixed(1)} °C</div>
                <div className="wb-insight-sub">GPU hotspot peak {insights.coolestCpu.peakTemps.hotspot.toFixed(1)} °C</div>
              </div>
              <div className="wb-insight-card">
                <div className="wb-insight-label">Quietest Acoustics</div>
                <div className="wb-insight-value">{profileShortLabel(insights.quietest.profileId)} · {insights.quietest.noiseMeanDba.toFixed(1)} dBA</div>
                <div className="wb-insight-sub">Peak {insights.quietest.noisePeakDba.toFixed(1)} dBA · {insights.quietest.efficiency?.toFixed(1) ?? '—'} J/J</div>
              </div>
              <div className="wb-insight-card">
                <div className="wb-insight-label">Cleanest Dust Hygiene</div>
                <div className="wb-insight-value">{profileShortLabel(insights.cleanest.profileId)} · {insights.cleanest.dustIngressMg.toFixed(3)} mg</div>
                <div className="wb-insight-sub">{insights.cleanest.unfilteredIntakeCfmMean.toFixed(2)} CFM mean unfiltered</div>
              </div>
              <div className="wb-insight-card">
                <div className="wb-insight-label">Fault &amp; Burst Resilience</div>
                <div className="wb-insight-value">
                  {profileShortLabel(insights.bestFault.profileId)} · {(insights.bestFault.subScores.faultResilience ?? insights.bestFault.subScores.stability).toFixed(1)}
                </div>
                <div className="wb-insight-sub">{insights.bestFault.rpmReversals} reversals · {insights.bestFault.unsafeFallbackSec.toFixed(1)} s unsafe</div>
              </div>
            </div>
          )}

          {scenarios.length >= 2 && (
            <div className="wb-scenario-card">
              <h3>Scenario Scorecard ({scenarios.length} balanced diagnostic scenarios)</h3>
              <p>Equal {Math.round(1000 / scenarios.length) / 10}% scenario weight per column. Click a scenario header to inspect its stages.</p>
              <div className="wb-benchmark-table-wrap" role="region" aria-label="Scenario scores across full suite" tabIndex={0}>
                <table className="wb-benchmark-table">
                  <thead>
                    <tr>
                      <th scope="col">Profile</th>
                      {scenarios.map((sc) => (
                        <th scope="col" key={sc.id}>
                          <button
                            type="button"
                            className="wb-link-btn"
                            onClick={() => {
                              setScenarioFilter(sc.id);
                              setActiveTab('stages');
                            }}
                          >
                            {sc.label}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.map((r) => {
                      const summaries = scenarios.map((sc) => summarizeScenarioScore(r.readings, stages, sc.indices));
                      return (
                        <tr key={r.profileId}>
                          <th scope="row">#{r.rank} {profileShortLabel(r.profileId)}</th>
                          {summaries.map((sum, idx) => {
                            const colScores = ranked.map((peer) => summarizeScenarioScore(peer.readings, stages, scenarios[idx].indices).score);
                            const isBest = Math.abs(sum.score - Math.max(...colScores)) < SCORE_TIE_POINTS;
                            return (
                              <td key={scenarios[idx].id} className={isBest ? 'wb-benchmark-coolest' : undefined}>
                                <span className="wb-scenario-pill">
                                  <span>{sum.score.toFixed(1)}</span>
                                  <GradeBadge grade={sum.grade} />
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="wb-benchmark-ranks">
            {ranked.map((result) => {
              const criticalGate = result.unsafeFallbackSec > 0 || result.fanStallSec > 5;
              const severeOverrunGate = !criticalGate && hasSevereThermalOverrun(result);
              const minorOverrun = !criticalGate && !severeOverrunGate && result.overTargetSec > 0;
              return (
                <article className="wb-benchmark-rank" data-rank={result.rank} key={result.profileId}>
                  <div className="wb-rank-head">
                    <div>
                      <span className="wb-rank-number">#{result.rank}</span>
                      <strong>{profileShortLabel(result.profileId)}</strong>
                    </div>
                    <GradeBadge grade={result.grade} />
                  </div>

                  <div className="wb-rank-headline-score">
                    <strong title={`${result.averageScore.toFixed(5)} / 100`}>
                      {formatPreciseMetric(result.averageScore, allScores, 2, 5)}
                    </strong>
                    <span>/ 100 overall</span>
                    {criticalGate && <span className="wb-tier-tag wb-disadvantage">Fault fail</span>}
                    {severeOverrunGate && <span className="wb-tier-tag wb-disadvantage">Thermal runaway</span>}
                    {minorOverrun && <span className="wb-tier-tag wb-warn-text">Minor overrun</span>}
                  </div>

                  <div className="wb-subscore-list" aria-label="Sub-score breakdown">
                    {[
                      ['Thermal protection', result.subScores.thermal, '#ffffff'],
                      ['Heat-up soak', result.subScores.heatSoak, '#d4d4d4'],
                      ['Acoustics & power', result.subScores.acousticPower, '#e5e5e5'],
                      ['Airflow & dust', result.subScores.airflowDust, '#a3a3a3'],
                      ['Control stability', result.subScores.stability, '#737373'],
                      ...(result.subScores.faultResilience !== null
                        ? [['Fault resilience', result.subScores.faultResilience, '#f5f5f5'] as const]
                        : []),
                      ...(result.subScores.dustResilience !== null
                        ? [['Dust stress', result.subScores.dustResilience, '#a3a3a3'] as const]
                        : []),
                    ].map(([label, val, color]) => (
                      <div className="wb-subscore-row" key={String(label)}>
                        <span>{label}</span>
                        <div className="wb-subscore-bar">
                          <div style={{ width: `${Number(val)}%`, background: String(color) }} />
                        </div>
                        <span>{Number(val).toFixed(0)}</span>
                      </div>
                    ))}
                  </div>

                  <dl>
                    <div>
                      <dt>Over thermal target</dt>
                      <dd className={result.overTargetSec > 0 ? 'wb-disadvantage' : 'wb-advantage'}>
                        {result.overTargetSec > 0 && <AlertTriangleIcon size={11} className="wb-inline-icon" />}
                        {result.overTargetSec.toFixed(2)} s ({result.thermalViolationDegSec.toFixed(1)} °C·s)
                      </dd>
                    </div>
                    <div>
                      <dt>Noise (eq / peak)</dt>
                      <dd>{result.noiseMeanDba.toFixed(1)} / {result.noisePeakDba.toFixed(1)} dBA</dd>
                    </div>
                    <div>
                      <dt>Dust ingress / unfilt</dt>
                      <dd className={result.unfilteredIntakeCfmMean >= 0.8 ? 'wb-warn-text' : undefined}>
                        {result.dustIngressMg.toFixed(3)} mg · {result.unfilteredIntakeCfmMean.toFixed(1)} CFM
                        {result.unfilteredIntakeCfmMean >= 0.8 && <span className="wb-warn-tag">High</span>}
                      </dd>
                    </div>
                    <div>
                      <dt>Heat / cooling energy</dt>
                      <dd>{result.efficiency?.toFixed(1) ?? '—'} J/J</dd>
                    </div>
                  </dl>

                  {result.badFindings.length > 0 ? (
                    <div className="wb-rank-findings">
                      <div className="wb-findings-title">Detected flaws &amp; risks ({result.badFindings.length})</div>
                      <ul className="wb-findings-list">
                        {result.badFindings.map((issue) => (
                          <IssueRow key={issue.id} issue={issue} />
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="wb-rank-clean">
                      <ShieldCheckIcon size={14} /> No major thermal, dust, hunting, or fallback flaws detected.
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {activeTab === 'leaderboard' && (
        <section id="wb-bench-panel-leaderboard" role="tabpanel" aria-labelledby="wb-bench-tab-leaderboard">
          <h3>History Score Leaderboard</h3>
          <p>
            Best overall score per profile across saved Full diagnostic suite reports at 30 °C room / 5% dust, newest score breaking ties.{' '}
            {runInLeaderboard
              ? savedHistoryId
                ? 'This report is saved and counted once.'
                : 'This run is included from memory — save it to keep it in the leaderboard.'
              : 'This run does not match the leaderboard conditions.'}
          </p>
          <FdsLeaderboard
            variant="embedded"
            entries={leaderboardEntries}
            currentProfileIds={currentProfileIds}
          />
        </section>
      )}

      {activeTab === 'badmetrics' && (
        <section id="wb-bench-panel-badmetrics" role="tabpanel" aria-labelledby="wb-bench-tab-badmetrics">
          <h3>Diagnostic Pathology &amp; Telemetry Matrix</h3>
          <p>Every thermal, soak, acoustic, aerodynamic, dust, control-stability, and fault metric measured across the benchmark run.</p>
          <div className="wb-benchmark-table-wrap" role="region" aria-label="Full diagnostic matrix" tabIndex={0}>
            <table className="wb-benchmark-table wb-matrix-table">
              <thead>
                <tr>
                  <th scope="col">Metric</th>
                  {ranked.map((r) => (
                    <th scope="col" key={r.profileId}>#{r.rank} {profileShortLabel(r.profileId)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['Overall score', (r) => `${formatPreciseMetric(r.averageScore, allScores, 2, 5)} (${r.grade})`, (r) => r.averageScore, false],
                    ['Over thermal targets', (r) => `${r.overTargetSec.toFixed(2)} s`, (r) => r.overTargetSec, true],
                    ['Overshoot severity', (r) => `${r.thermalViolationDegSec.toFixed(1)} °C·s`, (r) => r.thermalViolationDegSec, true],
                    ['Low margin (< 4 °C)', (r) => `${r.lowMarginSec.toFixed(1)} s`, (r) => r.lowMarginSec, true],
                    ['Tightest thermal margin', (r) => r.minHeadroomC !== undefined ? `${r.minHeadroomC >= 0 ? '+' : ''}${r.minHeadroomC.toFixed(1)} °C (${r.mostLimitedSensor ?? 'CPU'})` : '—', (r) => -(r.minHeadroomC ?? 0), true],
                    ['Equivalent / peak noise', (r) => `${r.noiseMeanDba.toFixed(1)} / ${r.noisePeakDba.toFixed(1)} dBA`, (r) => r.noiseMeanDba, true],
                    ['Cooling efficiency', (r) => `${r.efficiency?.toFixed(1) ?? '—'} J/J`, (r) => r.efficiency ?? 0, false],
                    ['Case air rise / soak climb', (r) => `+${(r.caseAirRiseMeanC ?? 0).toFixed(1)} / +${(r.heatSoakClimbC ?? 0).toFixed(1)} °C`, (r) => r.heatSoakClimbC ?? 0, true],
                    ['Internal dust ingress', (r) => `${r.dustIngressMg.toFixed(3)} mg`, (r) => r.dustIngressMg, true],
                    ['Unfiltered dust air', (r) => `${r.unfilteredIntakeCfmMean.toFixed(2)} CFM`, (r) => r.unfilteredIntakeCfmMean, true],
                    ['Peak negative pressure', (r) => `${(r.maxNegativePressurePa ?? 0).toFixed(2)} Pa`, (r) => r.maxNegativePressurePa ?? 0, true],
                    ['Bottom front bypass', (r) => `${(r.bypassPctMean ?? 0).toFixed(0)} %`, (r) => r.bypassPctMean ?? 0, true],
                    ['Stagnant hot air', (r) => `${r.stagnantHotPctMean.toFixed(1)} %`, (r) => r.stagnantHotPctMean, true],
                    ['GPU intake preheat', (r) => `+${r.recirculationMeanC.toFixed(1)} °C`, (r) => r.recirculationMeanC, true],
                    ['Fan backflow', (r) => `${r.backflowCfmMean.toFixed(2)} CFM`, (r) => r.backflowCfmMean, true],
                    ['Micro-burst fan ramp', (r) => `+${Math.round(r.maxBurstWasteRpm ?? 0)} RPM`, (r) => r.maxBurstWasteRpm ?? 0, true],
                    ['Fan hunting reversals', (r) => `${r.rpmReversals}`, (r) => r.rpmReversals, true],
                    ['RPM volatility', (r) => `${r.rpmJitterPerMin.toFixed(2)} /min`, (r) => r.rpmJitterPerMin, true],
                    ...(ranked.some((r) => (r.seriesInterferenceSec ?? 0) > 0)
                      ? [['Series intake starvation', (r: BenchmarkResult) => `${(r.seriesInterferenceSec ?? 0).toFixed(1)} s`, (r: BenchmarkResult) => r.seriesInterferenceSec ?? 0, true] as [string, (r: BenchmarkResult) => string, (r: BenchmarkResult) => number, boolean]]
                      : []),
                    ['Unplanned fan stalls', (r) => `${r.fanStallCycles}× · ${r.fanStallSec.toFixed(1)} s`, (r) => r.fanStallSec, true],
                    ['Unsafe sensor fallback', (r) => `${r.unsafeFallbackSec.toFixed(1)} s`, (r) => r.unsafeFallbackSec, true],
                    ['Peak CPU / Coolant', (r) => `${r.peakTemps.cpu.toFixed(1)} / ${r.peakTemps.coolant.toFixed(1)} °C`, (r) => r.peakTemps.cpu, true],
                    ['Peak GPU HS / Edge', (r) => `${r.peakTemps.hotspot.toFixed(1)} / ${r.peakTemps.edge.toFixed(1)} °C`, (r) => r.peakTemps.hotspot, true],
                    ['Peak VRAM / SSD / DIMM', (r) => `${r.peakTemps.vram.toFixed(0)} / ${r.peakTemps.ssd.toFixed(0)} / ${r.peakTemps.dimm.toFixed(0)} °C`, (r) => r.peakTemps.ssd, true],
                    ['Peak Air / Shell / PSU', (r) => `${(r.peakTemps.caseAir ?? 0).toFixed(1)} / ${(r.peakTemps.caseShell ?? 0).toFixed(1)} / ${(r.peakTemps.psu ?? 0).toFixed(1)} °C`, (r) => r.peakTemps.caseShell ?? 0, true],
                  ] as Array<[string, (r: BenchmarkResult) => string, (r: BenchmarkResult) => number, boolean]>
                ).map(([label, format, num, lowerBest]) => {
                  const nums = ranked.map(num);
                  const bestVal = lowerBest ? Math.min(...nums) : Math.max(...nums);
                  const allSame = Math.min(...nums) === Math.max(...nums);
                  return (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      {ranked.map((r, i) => (
                        <td key={r.profileId} className={!allSame && nums[i] === bestVal ? 'wb-benchmark-coolest' : undefined}>
                          {format(r)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'stress' && (
        <section id="wb-bench-panel-stress" role="tabpanel" aria-labelledby="wb-bench-tab-stress">
          <h3>Stress &amp; Fault Resilience Results</h3>
          {stressStages.length === 0 ? (
            <p className="wb-empty-note">Select <strong>Full diagnostic suite</strong>, <strong>Room warming and dust</strong>, or <strong>Fail sensors, dust &amp; fault stress</strong> to inspect fault resilience.</p>
          ) : (
            <div className="wb-stress-grid">
              {stressStages.map(({ stage, index }) => {
                const rowRanked = sortStageRows(
                  ranked.map((r) => ({ profileId: r.profileId, reading: r.readings[index] })),
                  stage,
                );
                return (
                  <article className="wb-stress-card" key={index}>
                    <header className="wb-stress-head">
                      <div>
                        <span className="wb-stage-cat" data-cat={stage.category ?? 'baseline'}>
                          {stage.category === 'sensorFault' ? <><FaultIcon size={12} /> Fail Sensor</>
                            : stage.category === 'dustStress' ? <><DustIcon size={12} /> Dust Buildup</>
                            : stage.category === 'ambientStress' ? <><ThermometerIcon size={12} /> Room Warming</>
                            : stage.category === 'hardwareFault' ? <><AlertTriangleIcon size={12} /> Hardware Fault</>
                            : stage.category === 'cooldown' ? <><ThermometerIcon size={12} /> Cooldown Recovery</>
                            : <><ActivityIcon size={12} /> Transient Burst</>}
                        </span>
                        <h4>{stageLabel(stage)}</h4>
                      </div>
                      <span>{stage.seconds} s · {stageEnvironmentLabel(inputs, stage)}</span>
                    </header>
                    <div className="wb-benchmark-table-wrap">
                      <table className="wb-benchmark-table">
                        <thead>
                          <tr>
                            <th scope="col">Profile</th>
                            <th scope="col">Score</th>
                            <th scope="col">CPU / HS peak</th>
                            <th scope="col">Over target</th>
                            <th scope="col">Specific risk</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rowRanked.map(({ profileId, reading }) => {
                            const specific = stage.category === 'burst'
                              ? `+${Math.round(reading.burstWasteRpm)} RPM burst`
                              : stage.category === 'sensorFault'
                                ? reading.unsafeFallbackSec > 0
                                  ? `${reading.unsafeFallbackSec.toFixed(1)} s unsafe fallback`
                                  : `Safe (${reading.cpuPeakC.toFixed(1)} / ${reading.hotspotPeakC.toFixed(1)} °C)`
                                : stage.category === 'dustStress'
                                  ? `${reading.dustIngressMg.toFixed(3)} mg dust`
                                  : stage.category === 'ambientStress'
                                    ? `${reading.hotspotTailC.toFixed(1)} °C GPU hotspot at tail`
                                    : stage.category === 'cooldown'
                                      ? reading.issues.some((i) => i.id === 'idle-fallback-leak')
                                        ? `Phantom idle ramp (${reading.noiseMeanDba.toFixed(1)} dBA)`
                                        : `Tail ${reading.cpuTailC.toFixed(1)} / ${reading.hotspotTailC.toFixed(1)} °C`
                                      : stage.faults?.stallPump || stage.faults?.stallRadiatorFans
                                        ? `${reading.cpuPeakC.toFixed(1)} °C CPU peak`
                                        : stage.faults?.stallBottomFans || stage.faults?.stallAerodeckFans
                                          ? `+${reading.recirculationMeanC.toFixed(1)} °C GPU preheat · ${reading.unfilteredIntakeCfmMean.toFixed(1)} CFM unfilt`
                                          : `${reading.backflowCfmMean.toFixed(1)} CFM backflow`;
                            return (
                              <tr key={profileId}>
                                <th scope="row">{profileShortLabel(profileId)}</th>
                                <td><strong>{reading.score.toFixed(1)}</strong></td>
                                <td>{reading.cpuPeakC.toFixed(1)} / {reading.hotspotPeakC.toFixed(1)} °C</td>
                                <td className={reading.overTargetSec > 0 ? 'wb-disadvantage' : 'wb-advantage'}>
                                  {reading.overTargetSec > 0 && <AlertTriangleIcon size={11} className="wb-inline-icon" />}
                                  {reading.overTargetSec > 0 ? `${reading.overTargetSec.toFixed(1)} s` : '0.0 s'}
                                </td>
                                <td className={reading.unsafeFallbackSec > 0 || reading.burstWasteRpm >= 450 ? 'wb-warn-text' : undefined}>
                                  {specific}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === 'stages' && (
        <section id="wb-bench-panel-stages" role="tabpanel" aria-labelledby="wb-bench-tab-stages">
          {scenarios.length >= 2 && (
            <div className="wb-stage-filter-bar" role="group" aria-label="Filter stages by scenario">
              <button
                type="button"
                className={`wb-btn ${scenarioFilter === 'all' ? 'active' : ''}`}
                onClick={() => setScenarioFilter('all')}
              >
                All scenarios ({scenarios.length})
              </button>
              {scenarios.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  className={`wb-btn ${scenarioFilter === sc.id ? 'active' : ''}`}
                  onClick={() => setScenarioFilter(sc.id)}
                >
                  {sc.label} ({sc.indices.length})
                </button>
              ))}
              <label className="wb-check-label" style={{ marginLeft: 'auto' }}>
                <input type="checkbox" checked={issuesOnly} onChange={(e) => setIssuesOnly(e.target.checked)} />
                Overruns / findings only
              </label>
            </div>
          )}

          <h3>Workload switches · first {TRANSITION_SECONDS} seconds</h3>
          <p>Load switches show the peak; cooldown rows show the temperature after {TRANSITION_SECONDS} s. Parentheses show change since switch.</p>
          <div className="wb-benchmark-table-wrap" role="region" aria-label="Workload switch results" tabIndex={0}>
            <table className="wb-benchmark-table">
              <thead>
                <tr>
                  <th scope="col">Workload switch</th>
                  {ranked.map(({ profileId }) => (
                    <th scope="col" key={profileId}>{profileShortLabel(profileId)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {switchRows.length > 0 ? switchRows : (
                  <tr>
                    <td colSpan={ranked.length + 1} className="wb-empty-cell">No workload switches match the current filter.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <h3>Per-stage telemetry ({visibleScenarios.reduce((sum, sc) => sum + sc.indices.length, 0)} stages)</h3>
          {visibleScenarios.map((sc) => {
            const filteredIndices = issuesOnly
              ? sc.indices.filter((idx) => ranked.some((r) => r.readings[idx].overTargetSec > 0 || r.readings[idx].issues.length > 0))
              : sc.indices;
            if (!filteredIndices.length) return null;
            const scenarioWinner = [...ranked]
              .map((r) => ({ profileId: r.profileId, ...summarizeScenarioScore(r.readings, stages, sc.indices) }))
              .sort((a, b) => Number(a.hasCriticalFault) - Number(b.hasCriticalFault) || Number(a.isSevere) - Number(b.isSevere) || b.score - a.score)[0];

            return (
              <details
                className="wb-scenario-group"
                key={sc.id}
                open={scenarios.length <= 2 || scenarioFilter !== 'all'}
              >
                <summary>
                  <span>{sc.label} ({filteredIndices.length} stages)</span>
                  <small>
                    Best: {profileShortLabel(scenarioWinner.profileId)} · {scenarioWinner.score.toFixed(1)} [{scenarioWinner.grade}]
                  </small>
                </summary>
                {filteredIndices.map((index) => {
                  const stage = stages[index];
                  const profilesRows = sortStageRows(
                    ranked.map((result) => ({ profileId: result.profileId, reading: result.readings[index] })),
                    stage,
                  );
                  const topRow = profilesRows[0];
                  const topSevere = stageHasSevereOverrun(topRow.reading, stage);
                  const best = profilesRows.filter(
                    (value) =>
                      stageHasCriticalFault(value.reading) === stageHasCriticalFault(topRow.reading) &&
                      stageHasSevereOverrun(value.reading, stage) === topSevere &&
                      topRow.reading.score - value.reading.score < SCORE_TIE_POINTS,
                  );
                  return (
                    <section className="wb-benchmark-stage" key={index}>
                      <header className="wb-benchmark-stage-heading">
                        <h4>{index + 1}. {stageLabel(stage)} · {stage.seconds} s · {stageEnvironmentLabel(inputs, stage)}</h4>
                        <strong>{best.map(({ profileId }) => profileShortLabel(profileId)).join(' + ')}</strong>
                      </header>
                      <div className="wb-benchmark-table-wrap" role="region" aria-label={stageLabel(stage)} tabIndex={0}>
                        <table className="wb-benchmark-table">
                          <thead>
                            <tr>
                              <th scope="col">Profile</th>
                              <th scope="col">Score</th>
                              <th scope="col">CPU peak / tail</th>
                              <th scope="col">GPU hs peak / tail</th>
                              <th scope="col">VRAM / SSD / DIMM</th>
                              <th scope="col">Noise</th>
                              <th scope="col">Dust / Unfilt</th>
                              <th scope="col">Reversals</th>
                              <th scope="col">Over target</th>
                            </tr>
                          </thead>
                          <tbody>
                            {profilesRows.map(({ profileId, reading }) => (
                              <tr key={profileId}>
                                <th scope="row">{profileShortLabel(profileId)}</th>
                                <td><strong>{reading.score.toFixed(1)}</strong></td>
                                <td>{reading.cpuPeakC.toFixed(1)} / {reading.cpuTailC.toFixed(1)} °C</td>
                                <td>{reading.hotspotPeakC.toFixed(1)} / {reading.hotspotTailC.toFixed(1)} °C</td>
                                <td>{reading.vramPeakC.toFixed(0)} / {reading.ssdPeakC.toFixed(0)} / {reading.dimmPeakC.toFixed(0)} °C</td>
                                <td>{reading.noiseMeanDba.toFixed(1)} dBA</td>
                                <td>{reading.dustIngressMg.toFixed(3)} mg · {reading.unfilteredIntakeCfmMean.toFixed(1)} CFM</td>
                                <td>{reading.rpmReversals}</td>
                                <td className={reading.overTargetSec > 0 ? 'wb-disadvantage' : undefined}>
                                  {reading.overTargetSec > 0 && <AlertTriangleIcon size={11} className="wb-inline-icon" />}
                                  {reading.overTargetSec.toFixed(2)} s
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  );
                })}
              </details>
            );
          })}
          {!hasStageFindings && <p className="wb-empty-note">No stage findings match the current filter.</p>}
        </section>
      )}
    </div>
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
  openSavedReport: (id: string) => void;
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
  const [useGpu, setUseGpu] = useState(false);

  const [viewMode, setViewMode] = useState<ModalViewMode>('benchmark');
  const [setupExpanded, setSetupExpanded] = useState(true);
  const [progress, setProgress] = useState<BenchmarkRunProgress | null>(null);
  const [safetyPausedMsg, setSafetyPausedMsg] = useState('');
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

  function start() {
    if (runRef.current) return;
    const runProfiles = available.filter(({ id }) => selected.includes(id));
    if (runProfiles.length < 1) return;

    const { ambientC, gpuZeroRpm, uncertainties, faults } = inputs;
    const cacheKey = JSON.stringify([suiteId, ambientC, gpuZeroRpm, uncertainties, faults, runProfiles]);
    const cached = lastReportRef.current;
    const useCached = speed === 'instant' && cached?.key === cacheKey;
    const startedAt = performance.now();

    setViewMode('benchmark');
    setSetupExpanded(false);
    setSavedHistoryId(null);
    setMessage('Benchmark running…');
    setSafetyPausedMsg('');
    setRunInputs(inputs);
    setRunSuiteId(suiteId);
    setRunSpeed(speed);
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
      request: {
        inputs,
        profiles: runProfiles.map(({ id }) => id),
        customProfiles: runProfiles,
        suiteId,
        speed,
        useGpu,
      },
      logicalProcessors,
      workerLimit: threadLimit === 'auto' ? undefined : threadLimit,
      createWorker: () => new Worker(new URL('../lib/physics/benchmark.worker.ts', import.meta.url)),
      createGpuWorker: () => new Worker(new URL('../lib/physics/benchmarkGpu.worker.ts', import.meta.url)),
      onProgress: setProgress,
      onComplete: (completedResults) => {
        lastReportRef.current = { key: cacheKey, results: completedResults };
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
      void fetchHistory();
    },
    openSavedReport: (id) => {
      if (!dialogRef.current?.open) {
        dialogRef.current?.showModal();
        onOpenChange(true);
      }
      void fetchHistory();
      void loadHistoryReport(id);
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
                {(running || results !== null) && (
                  <div className="wb-bench-summary-bar">
                    <div className="wb-bench-summary-meta">
                      <strong>{BENCHMARK_SUITES[runSuiteId].label}</strong>
                      <span>{results ? results.length : selected.length} profiles</span>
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
                          }}
                        >
                          Cancel run
                        </button>
                      ) : (
                        <button type="button" className="wb-btn wb-primary" disabled={selected.length === 0} onClick={start}>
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
                            ? `Allows up to ${autoWorkerLimit} worker ${autoWorkerLimit === 1 ? 'thread' : 'threads'} (75% of ${logicalProcessors} available)`
                            : `Allows up to ${effectiveThreadLimit} worker ${effectiveThreadLimit === 1 ? 'thread' : 'threads'} (max ${maxWorkers})`}
                          {suiteScenarioCount > 1
                            ? `; runs up to ${maxConcurrentWorkers} active across ${suiteScenarioCount} scenarios per profile.`
                            : `; runs up to ${maxConcurrentWorkers} active (1 per profile for single-scenario suites).`}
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
                              {group.map(({ id, label }) => {
                                const isChecked = selected.includes(id);
                                return (
                                  <label key={id} className={`wb-profile-chip ${isChecked ? 'checked' : ''}`}>
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={(event) => setSelection(event.target.checked
                                        ? [...selected, id] : selected.filter((value) => value !== id))}
                                    />
                                    {label}
                                  </label>
                                );
                              })}
                            </div>
                          );
                        })}
                      </fieldset>

                      <div className="wb-benchmark-actions">
                        <button type="button" className="wb-btn wb-primary" disabled={selected.length === 0} onClick={start}>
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
                        <strong>Overall score</strong> weights each scenario equally ({activeScenarios.length >= 2 ? `1/${activeScenarios.length}` : '100%'}) using simulated stage seconds. Sub-scores contribute {Math.round(COOLING_SCORE_WEIGHTS.thermal * 100)}% thermal protection, {Math.round(COOLING_SCORE_WEIGHTS.heatSoak * 100)}% heat-up soak, {Math.round(COOLING_SCORE_WEIGHTS.acousticPower * 100)}% acoustics &amp; power, {Math.round(COOLING_SCORE_WEIGHTS.airflowDust * 100)}% airflow &amp; dust, and {Math.round(COOLING_SCORE_WEIGHTS.stability * 100)}% stability, with continuous degree-second deductions for overruns.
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
