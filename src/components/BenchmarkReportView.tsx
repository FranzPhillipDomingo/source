'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { formatPreciseMetric } from '@/lib/benchmarkHistory';
import { getProfile, profileCategory, type ProfileCategory, type ProfileDefinition } from '@/lib/fanProfiles';
import type { SimulationInputs } from '@/lib/physics/cfdSolver';
import { SCORE_TIE_POINTS, type CoolingIssue, type ScoreGrade } from '@/lib/physics/coolingComparison';
import {
  BENCHMARK_SPEEDS,
  BENCHMARK_SUITES,
  benchmarkStageEnvironment,
  hasSevereThermalOverrun,
  partitionBenchmarkScenarios,
  rankBenchmark,
  stageLabel,
  summarizeScenarioScore,
  TRANSITION_SECONDS,
  type BenchmarkReading,
  type BenchmarkResult,
  type BenchmarkSpeed,
  type BenchmarkStage,
  type BenchmarkSuiteId,
} from '@/lib/physics/benchmark';
import { profileShortLabel } from './BenchmarkLiveStats';
import { BenchmarkTelemetryCharts } from './BenchmarkTelemetryCharts';
import {
  ActivityIcon,
  AlertTriangleIcon,
  DustIcon,
  FaultIcon,
  InfoCircleIcon,
  ShieldCheckIcon,
  ThermometerIcon,
} from './Icons';

export type BenchmarkReportTabId = 'overview' | 'graphs' | 'leaderboard' | 'badmetrics' | 'stress' | 'stages';

const PROFILE_CHANNEL_TAGS: Partial<Record<ProfileCategory, string>> = {
  'Stable releases': 'Stable',
  'Test profiles': 'Testing',
  'Fan swaps': 'Fan swap',
  'Beta releases': 'Beta',
  'Alpha releases': 'Alpha',
  'Baseline': 'Baseline',
  'Curve presets': 'Preset',
};

export function profileChannelTag(profile: Pick<ProfileDefinition, 'id' | 'label' | 'fanHardware' | 'category'>) {
  return PROFILE_CHANNEL_TAGS[profileCategory(profile)];
}

export function stageEnvironmentLabel(inputs: SimulationInputs, stage: BenchmarkStage) {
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

export function buildMarkdownSummary(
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

export interface BenchmarkReportViewProps {
  results: BenchmarkResult[];
  suiteId: BenchmarkSuiteId;
  inputs: SimulationInputs;
  speed: BenchmarkSpeed;
  wallMs: number | null;
  fromCache: boolean;
  profiles: readonly ProfileDefinition[];
  savedHistoryId: string | null;
  stagesOverride?: readonly BenchmarkStage[];
  ignoreEfficiency?: boolean;
  toolbar?: React.ReactNode;
  leaderboardSlot?: React.ReactNode;
}

export function BenchmarkReportView({
  results,
  suiteId,
  inputs,
  speed,
  wallMs,
  fromCache,
  profiles,
  savedHistoryId,
  stagesOverride,
  ignoreEfficiency,
  toolbar,
  leaderboardSlot,
}: BenchmarkReportViewProps) {
  const [activeTab, setActiveTab] = useState<BenchmarkReportTabId>('overview');
  const [scenarioFilter, setScenarioFilter] = useState<string>('all');
  const [issuesOnly, setIssuesOnly] = useState(false);

  const { stages: suiteStages } = BENCHMARK_SUITES[suiteId];
  // History entries can predate the current stage list; render them with their stored conditions.
  const stages = stagesOverride ?? suiteStages;
  const ranked = useMemo(() => rankBenchmark(results), [results]);
  const allScores = useMemo(() => ranked.map((r) => r.averageScore), [ranked]);
  const winning = ranked.filter((result) => result.rank === 1);
  const bestLabels = winning.map(({ profileId }) => profileShortLabel(profileId)).join(' + ');
  const scenarios = useMemo(() => partitionBenchmarkScenarios(stages), [stages]);
  const runInLeaderboard = suiteId === 'full' && inputs.ambientC === 30
    && Math.round((inputs.uncertainties.dustBuildup ?? 0) * 100) === 5 && !ignoreEfficiency;

  useEffect(() => {
    setScenarioFilter('all');
    setIssuesOnly(false);
  }, [results, suiteId]);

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

  const tabs: Array<{ id: BenchmarkReportTabId; label: string }> = [
    { id: 'overview', label: 'Overview & Scorecard' },
    { id: 'graphs', label: 'Graph View' },
    ...(leaderboardSlot ? [{ id: 'leaderboard' as const, label: 'History Leaderboard' }] : []),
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
      {toolbar}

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
              {ignoreEfficiency && <span className="wb-run-time-pill">All RPM · Ignore Efficiency</span>}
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
              const profile = profiles.find((p) => p.id === result.profileId) ?? (() => {
                try {
                  return getProfile(result.profileId);
                } catch {
                  return undefined;
                }
              })();
              const tag = profile ? profileChannelTag(profile) : undefined;
              return (
                <article className="wb-benchmark-rank" data-rank={result.rank} key={result.profileId}>
                  <div className="wb-rank-head">
                    <div>
                      <span className="wb-rank-number">#{result.rank}</span>
                      {tag && <span className="wb-channel-tag">{tag}</span>}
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

      {activeTab === 'graphs' && (
        <section id="wb-bench-panel-graphs" role="tabpanel" aria-labelledby="wb-bench-tab-graphs">
          <h3>Telemetry Graph View</h3>
          <p>Every recorded fan, temperature, acoustic, power, airflow, pressure, and dust signal across the run. Scrub or play the timeline to replay how the benchmark unfolded.</p>
          <BenchmarkTelemetryCharts results={results} stages={stages} profiles={profiles} />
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
          {leaderboardSlot}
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
