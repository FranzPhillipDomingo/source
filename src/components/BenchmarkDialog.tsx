'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getAllProfiles, type ProfileDefinition, type ProfileId } from '@/lib/fanProfiles';
import { DEFAULT_UNCERTAINTIES, WORKLOAD_PRESETS, type SimulationInputs } from '@/lib/physics/cfdSolver';
import { COOLING_SCORE_WEIGHTS, COOLING_TARGETS, SCORE_TIE_POINTS, type CoolingIssue, type ScoreGrade } from '@/lib/physics/coolingComparison';
import { BenchmarkLiveStats, profileShortLabel } from './BenchmarkLiveStats';
import { BenchmarkConditions, type BenchmarkConditionHandlers } from './BenchmarkConditions';
import { AIRFLOW_CONTROLS, HARDWARE_FAULT_CONTROLS, SENSOR_FAULT_CONTROLS } from './simulationControls';
import {
  BENCHMARK_SPEEDS,
  BENCHMARK_SUITES,
  benchmarkStageEnvironment,
  rankBenchmark,
  stageLabel,
  totalBenchmarkSeconds,
  TRANSITION_SECONDS,
  type BenchmarkResult,
  type BenchmarkSpeed,
  type BenchmarkStage,
  type BenchmarkSuiteId,
} from '@/lib/physics/benchmark';
import { BENCHMARK_THREAD_SHARE, createBenchmarkRun, type BenchmarkRunProgress } from '@/lib/physics/benchmarkQueue';
import {
  ActivityIcon,
  AlertTriangleIcon,
  DustIcon,
  FaultIcon,
  GaugeIcon,
  InfoCircleIcon,
  ShieldCheckIcon,
  ThermometerIcon,
  VolumeIcon,
  WindIcon,
} from './Icons';

type ResultTabId = 'overview' | 'badmetrics' | 'stress' | 'stages';

function stageEnvironmentLabel(inputs: SimulationInputs, stage: BenchmarkStage) {
  const { ambientC, dustBuildup } = benchmarkStageEnvironment(inputs, stage);
  return `${ambientC} °C room · ${Math.round(dustBuildup * 100)}% dust`;
}

function deltaC(change: number) {
  const rounded = Number(change.toFixed(1));
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(1)} °C`;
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

function BenchmarkResults({
  results,
  suiteId,
  inputs,
  speed,
  wallMs,
  fromCache,
}: {
  results: BenchmarkResult[];
  suiteId: BenchmarkSuiteId;
  inputs: SimulationInputs;
  speed: BenchmarkSpeed;
  wallMs: number | null;
  fromCache: boolean;
}) {
  const [activeTab, setActiveTab] = useState<ResultTabId>('overview');
  const [copyStatus, setCopyStatus] = useState('');
  const [manualCopyText, setManualCopyText] = useState('');
  const { label: suiteLabel, stages } = BENCHMARK_SUITES[suiteId];
  const ranked = useMemo(() => rankBenchmark(results), [results]);
  const winning = ranked.filter((result) => result.rank === 1);
  const bestLabels = winning.map(({ profileId }) => profileShortLabel(profileId)).join(' + ');

  async function copyFullResults(event: React.MouseEvent<HTMLButtonElement>) {
    const button = event.currentTarget;
    setCopyStatus('');
    setManualCopyText('');
    const report = {
      title: 'Fan Control Benchmark Results',
      suite: { id: suiteId, label: suiteLabel },
      speed,
      wallTimeMs: wallMs,
      reusedMatchingBenchmark: fromCache,
      simulatedSeconds: totalBenchmarkSeconds(stages),
      workloadSwitchWindowSeconds: TRANSITION_SECONDS,
      inputs,
      thermalTargetsC: Object.fromEntries(COOLING_TARGETS.map(([, label, target]) => [label, target])),
      scoreWeights: COOLING_SCORE_WEIGHTS,
      winningProfiles: winning.map(({ profileId }) => profileShortLabel(profileId)),
      profiles: ranked.map(({ profileId, rank, averageScore, grade, subScores, readings, ...metrics }) => ({
        profileId,
        profile: profileShortLabel(profileId),
        scoredResults: { rank, grade, averageScore, subScores },
        diagnosticMetrics: metrics,
        stages: readings.map(({ score, subScores, ...telemetry }, index) => {
          const stage = stages[index];
          return {
            stageNumber: index + 1,
            label: stageLabel(stage),
            conditions: stage,
            environment: benchmarkStageEnvironment(inputs, stage),
            workloadPower: WORKLOAD_PRESETS[stage.workload],
            scoredResults: { score, subScores },
            telemetry,
          };
        }),
      })),
    };

    const reportText = JSON.stringify(report, null, 2);
    try {
      await navigator.clipboard.writeText(reportText);
      setCopyStatus('Full results copied.');
      return;
    } catch {
      // Some browsers disable the Clipboard API on local network HTTP pages.
    }

    if (!button.isConnected) return;
    const field = document.createElement('textarea');
    field.value = reportText;
    field.readOnly = true;
    field.style.cssText = 'position: fixed; top: 0; left: 0; opacity: 0; pointer-events: none;';
    const previousFocus = document.activeElement;
    let copied = false;
    try {
      // The copy field must be inside the modal to receive focus.
      (button.closest('dialog') ?? document.body).append(field);
      field.focus({ preventScroll: true });
      field.select();
      copied = document.execCommand('copy');
    } catch {
      // Show the full report for manual copying if the browser blocks both methods.
    } finally {
      field.remove();
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
    }

    if (!copied) setManualCopyText(reportText);
    setCopyStatus(copied ? 'Full results copied.' : 'Automatic copy failed. Select and copy the results below.');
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
          stage.category === 'dustStress',
        ),
    [stages],
  );

  const tabs: Array<{ id: ResultTabId; label: string }> = [
    { id: 'overview', label: 'Overview & Scorecard' },
    { id: 'badmetrics', label: 'All Bad Metrics' },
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
      const nextBtn = document.getElementById(`wb-bench-tab-${tabs[nextIndex].id}`);
      nextBtn?.focus();
    }
  };

  return (
    <div className="wb-benchmark-results">
      <div className="wb-benchmark-copy">
        <button type="button" className="wb-btn" onClick={copyFullResults}>Copy full results</button>
        <span role="status">{copyStatus}</span>
      </div>
      {manualCopyText && (
        <textarea
          aria-label="Full benchmark results"
          readOnly
          rows={8}
          style={{ width: '100%' }}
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
                <ShieldCheckIcon size={15} /> {winning.length > 1 ? 'Tied for overall best' : 'Overall best profile'}
              </span>
              <strong>{bestLabels}</strong>
            </div>
            <div className="wb-winner-meta">
              <GradeBadge grade={winning[0].grade} />
              <span>{winning[0].averageScore.toFixed(1)} / 100</span>
              {fromCache ? <span className="wb-run-time-pill">Reused matching benchmark</span> : wallMs !== null && (
                <span className="wb-run-time-pill">
                  Completed in {(wallMs / 1000).toFixed(2)} s · {BENCHMARK_SPEEDS[speed].shortLabel}
                </span>
              )}
            </div>
          </div>

          <div className="wb-benchmark-ranks">
            {ranked.map((result) => (
              <article className="wb-benchmark-rank" data-rank={result.rank} key={result.profileId}>
                <div className="wb-rank-head">
                  <div>
                    <span className="wb-rank-number">#{result.rank}</span>
                    <strong>{profileShortLabel(result.profileId)}</strong>
                  </div>
                  <GradeBadge grade={result.grade} />
                </div>

                <div className="wb-rank-headline-score">
                  <strong>{result.averageScore.toFixed(1)}</strong>
                  <span>/ 100 overall</span>
                </div>

                <div className="wb-subscore-list" aria-label="Sub-score breakdown">
                  {[
                    ['Thermal protection', result.subScores.thermal, 'var(--accent)'],
                    ['Acoustics & power', result.subScores.acousticPower, 'var(--ok)'],
                    ['Airflow & dust', result.subScores.airflowDust, 'var(--warn)'],
                    ['Control stability', result.subScores.stability, 'var(--profile-c)'],
                    ...(result.subScores.faultResilience !== null
                      ? [['Fault resilience', result.subScores.faultResilience, '#94d2ff'] as const]
                      : []),
                    ...(result.subScores.dustResilience !== null
                      ? [['Dust stress', result.subScores.dustResilience, '#f6b97a'] as const]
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
                      {result.overTargetSec.toFixed(2)} s ({result.thermalViolationDegSec.toFixed(1)} °C·s)
                    </dd>
                  </div>
                  <div>
                    <dt>Noise (equivalent / peak)</dt>
                    <dd>{result.noiseMeanDba.toFixed(1)} / {result.noisePeakDba.toFixed(1)} dBA</dd>
                  </div>
                  <div>
                    <dt>Dust ingress / unfiltered</dt>
                    <dd className={result.unfilteredIntakeCfmMean >= 0.8 ? 'wb-warn-text' : undefined}>
                      {result.dustIngressMg.toFixed(3)} mg · {result.unfilteredIntakeCfmMean.toFixed(1)} CFM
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
            ))}
          </div>
        </section>
      )}

      {activeTab === 'badmetrics' && (
        <section id="wb-bench-panel-badmetrics" role="tabpanel" aria-labelledby="wb-bench-tab-badmetrics">
          <h3>Calculated Flaws, Stress &amp; Pathology Matrix</h3>
          <p>Every thermal, acoustic, aerodynamic, dust, control-stability, and fault penalty computed directly from the 3D CFD and controller run.</p>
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
                    ['Overall score', (r) => `${r.averageScore.toFixed(1)} (${r.grade})`, (r) => r.averageScore, false],
                    ['Over thermal targets', (r) => `${r.overTargetSec.toFixed(2)} s`, (r) => r.overTargetSec, true],
                    ['Overshoot severity', (r) => `${r.thermalViolationDegSec.toFixed(1)} °C·s`, (r) => r.thermalViolationDegSec, true],
                    ['Low margin (< 4 °C)', (r) => `${r.lowMarginSec.toFixed(1)} s`, (r) => r.lowMarginSec, true],
                    ['Equivalent / peak noise', (r) => `${r.noiseMeanDba.toFixed(1)} / ${r.noisePeakDba.toFixed(1)} dBA`, (r) => r.noiseMeanDba, true],
                    ['Cooling efficiency', (r) => `${r.efficiency?.toFixed(1) ?? '—'} J/J`, (r) => r.efficiency ?? 0, false],
                    ['Internal dust ingress', (r) => `${r.dustIngressMg.toFixed(3)} mg`, (r) => r.dustIngressMg, true],
                    ['Unfiltered dust air', (r) => `${r.unfilteredIntakeCfmMean.toFixed(2)} CFM`, (r) => r.unfilteredIntakeCfmMean, true],
                    ['Stagnant hot air', (r) => `${r.stagnantHotPctMean.toFixed(1)} %`, (r) => r.stagnantHotPctMean, true],
                    ['GPU intake preheat', (r) => `+${r.recirculationMeanC.toFixed(1)} °C`, (r) => r.recirculationMeanC, true],
                    ['Fan backflow', (r) => `${r.backflowCfmMean.toFixed(2)} CFM`, (r) => r.backflowCfmMean, true],
                    ['Fan hunting reversals', (r) => `${r.rpmReversals}`, (r) => r.rpmReversals, true],
                    ['RPM volatility', (r) => `${r.rpmJitterPerMin.toFixed(2)} /min`, (r) => r.rpmJitterPerMin, true],
                    ['Unplanned fan stalls', (r) => `${r.fanStallCycles}× · ${r.fanStallSec.toFixed(1)} s`, (r) => r.fanStallSec, true],
                    ['Unsafe sensor fallback', (r) => `${r.unsafeFallbackSec.toFixed(1)} s`, (r) => r.unsafeFallbackSec, true],
                    ['Peak CPU / Coolant', (r) => `${r.peakTemps.cpu.toFixed(1)} / ${r.peakTemps.coolant.toFixed(1)} °C`, (r) => r.peakTemps.cpu, true],
                    ['Peak GPU HS / Edge', (r) => `${r.peakTemps.hotspot.toFixed(1)} / ${r.peakTemps.edge.toFixed(1)} °C`, (r) => r.peakTemps.hotspot, true],
                    ['Peak VRAM / SSD / DIMM', (r) => `${r.peakTemps.vram.toFixed(0)} / ${r.peakTemps.ssd.toFixed(0)} / ${r.peakTemps.dimm.toFixed(0)} °C`, (r) => r.peakTemps.ssd, true],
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
          <h3>Stress test results</h3>
          {stressStages.length === 0 ? (
            <p className="wb-empty-note">Select <strong>Room warming and dust</strong> to compare environmental changes or <strong>Full diagnostic suite</strong> to test faults.</p>
          ) : (
            <div className="wb-stress-grid">
              {stressStages.map(({ stage, index }) => {
                const rowRanked = ranked.map((r) => ({ profileId: r.profileId, reading: r.readings[index] }))
                  .sort((a, b) => a.reading.overTargetSec - b.reading.overTargetSec || b.reading.score - a.reading.score);
                return (
                  <article className="wb-stress-card" key={index}>
                    <header className="wb-stress-head">
                      <div>
                        <span className="wb-stage-cat" data-cat={stage.category ?? 'baseline'}>
                          {stage.category === 'sensorFault' ? <><FaultIcon size={12} /> Fail Sensor</>
                            : stage.category === 'dustStress' ? <><DustIcon size={12} /> Dust Buildup</>
                            : stage.category === 'ambientStress' ? <><ThermometerIcon size={12} /> Room Warming</>
                            : stage.category === 'hardwareFault' ? <><AlertTriangleIcon size={12} /> Hardware Fault</>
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
                                  : 'Safe fallback'
                                : stage.category === 'dustStress'
                                  ? `${reading.dustIngressMg.toFixed(3)} mg dust`
                                  : stage.category === 'ambientStress'
                                    ? `${reading.hotspotTailC.toFixed(1)} °C GPU hotspot at tail`
                                    : `${reading.backflowCfmMean.toFixed(1)} CFM backflow`;
                            return (
                              <tr key={profileId}>
                                <th scope="row">{profileShortLabel(profileId)}</th>
                                <td><strong>{reading.score.toFixed(1)}</strong></td>
                                <td>{reading.cpuPeakC.toFixed(1)} / {reading.hotspotPeakC.toFixed(1)} °C</td>
                                <td className={reading.overTargetSec > 0 ? 'wb-disadvantage' : 'wb-advantage'}>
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
          <h3>Workload switches · first {TRANSITION_SECONDS} seconds</h3>
          <p>Load switches show the peak. Cooldown rows show the temperature after {TRANSITION_SECONDS} seconds. Parentheses show the change since the switch.</p>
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
                {stages.slice(1).map((stage, index) => {
                  const stageIndex = index + 1;
                  const values = ranked.map((result) => result.readings[stageIndex]);
                  const cooldown = stage.workload === 'idle';
                  const cpuKey = cooldown ? 'cpuSwitchEndC' : 'cpuSwitchPeakC';
                  const gpuKey = cooldown ? 'hotspotSwitchEndC' : 'hotspotSwitchPeakC';
                  const bestCpu = Math.min(...values.map((value) => Number(value[cpuKey].toFixed(1))));
                  const bestGpu = Math.min(...values.map((value) => Number(value[gpuKey].toFixed(1))));
                  return (
                    <tr key={stageIndex}>
                      <th scope="row"><span>{stageLabel(stages[index])} →</span><strong>{stageLabel(stage)}</strong></th>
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <h3>Full per-stage telemetry</h3>
          {stages.map((stage, index) => {
            const profiles = ranked.map((result) => ({ ...result, ...result.readings[index] }))
              .sort((a, b) => a.overTargetSec - b.overTargetSec || b.score - a.score);
            const best = profiles.filter((value) => value.overTargetSec === profiles[0].overTargetSec
              && profiles[0].score - value.score < SCORE_TIE_POINTS);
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
                      {profiles.map((result) => (
                        <tr key={result.profileId}>
                          <th scope="row">{profileShortLabel(result.profileId)}</th>
                          <td><strong>{result.score.toFixed(1)}</strong></td>
                          <td>{result.cpuPeakC.toFixed(1)} / {result.cpuTailC.toFixed(1)} °C</td>
                          <td>{result.hotspotPeakC.toFixed(1)} / {result.hotspotTailC.toFixed(1)} °C</td>
                          <td>{result.vramPeakC.toFixed(0)} / {result.ssdPeakC.toFixed(0)} / {result.dimmPeakC.toFixed(0)} °C</td>
                          <td>{result.noiseMeanDba.toFixed(1)} dBA</td>
                          <td>{result.dustIngressMg.toFixed(3)} mg · {result.unfilteredIntakeCfmMean.toFixed(1)} CFM</td>
                          <td>{result.rpmReversals}</td>
                          <td className={result.overTargetSec > 0 ? 'wb-disadvantage' : undefined}>
                            {result.overTargetSec.toFixed(2)} s
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </section>
      )}
    </div>
  );
}

function profileCategory({ id, label }: ProfileDefinition) {
  if (id === 'stable' || id === 'stableLite' || /^1\.\d+\.\d+/i.test(label)) return 'Stable releases';
  if (id === 'main') return 'Baseline';
  if (['average', 'basic', 'amateur'].includes(id)) return 'Curve presets';
  if (/^\d+\.\d+\.\d+-(alpha|beta)\b/i.test(label)) return 'Pre-release versions';
  return 'Other profiles';
}

const profileCategories = ['Stable releases', 'Pre-release versions', 'Baseline', 'Curve presets', 'Other profiles'];

export function BenchmarkDialog({
  inputs,
  profiles,
  onOpenChange,
  ...conditionHandlers
}: {
  inputs: SimulationInputs;
  profiles?: ProfileDefinition[];
  onOpenChange: (open: boolean) => void;
} & BenchmarkConditionHandlers) {
  const available = useMemo(() => profiles ?? getAllProfiles(), [profiles]);
  const availableIds = useMemo(() => available.map((p) => p.id), [available]);
  const stableIds = availableIds.filter((id) => id === 'stable' || id === 'stableLite' || id === 'beta3');
  const betaIds = availableIds.filter((id) => id === 'beta3' || id === 'beta2' || id === 'profileAlpha');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const runRef = useRef<ReturnType<typeof createBenchmarkRun> | null>(null);
  const lastReportRef = useRef<{ key: string; results: BenchmarkResult[] } | null>(null);

  const [selection, setSelection] = useState<ProfileId[] | null>(null);
  const selected = selection?.filter((id) => availableIds.includes(id)) ?? availableIds;
  const [suiteId, setSuiteId] = useState<BenchmarkSuiteId>('full');
  const [speed, setSpeed] = useState<BenchmarkSpeed>('4x');
  const [progress, setProgress] = useState<BenchmarkRunProgress | null>(null);
  const [results, setResults] = useState<BenchmarkResult[] | null>(null);
  const [runInputs, setRunInputs] = useState<SimulationInputs | null>(null);
  const [runSuiteId, setRunSuiteId] = useState<BenchmarkSuiteId>('full');
  const [runSpeed, setRunSpeed] = useState<BenchmarkSpeed>('4x');
  const [wallMs, setWallMs] = useState<number | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [message, setMessage] = useState('');

  function stopRun() {
    runRef.current?.cancel();
    runRef.current = null;
    setProgress(null);
  }

  useEffect(() => () => {
    runRef.current?.cancel();
    runRef.current = null;
  }, []);

  function start() {
    if (runRef.current) return;
    const runProfiles = available.filter(({ id }) => selected.includes(id));
    if (runProfiles.length < 2) return;

    const { ambientC, gpuZeroRpm, uncertainties, faults } = inputs;
    const cacheKey = JSON.stringify([suiteId, ambientC, gpuZeroRpm, uncertainties, faults, runProfiles]);
    const cached = lastReportRef.current;
    const useCached = speed === 'instant' && cached?.key === cacheKey;
    const startedAt = performance.now();

    setMessage('');
    setRunInputs(inputs);
    setRunSuiteId(suiteId);
    setRunSpeed(speed);
    setFromCache(useCached);
    setWallMs(null);
    if (useCached) {
      setResults(cached.results);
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
      },
      logicalProcessors: navigator.hardwareConcurrency,
      createWorker: () => new Worker(new URL('../lib/physics/benchmark.worker.ts', import.meta.url)),
      onProgress: setProgress,
      onComplete: (results) => {
        lastReportRef.current = { key: cacheKey, results };
        stopRun();
        setMessage('');
        setWallMs(performance.now() - startedAt);
        setResults(results);
      },
      onFallback: () => setMessage('A benchmark worker stopped. Continuing with one worker.'),
      onError: (message) => {
        stopRun();
        setMessage(message);
      },
    });
    runRef.current = run;
    run.start();
  }

  const suiteMeta = BENCHMARK_SUITES[suiteId];
  const suiteTotalSec = totalBenchmarkSeconds(suiteMeta.stages);
  const activeStages = BENCHMARK_SUITES[progress ? runSuiteId : suiteId].stages;
  const percent = progress ? Math.min(100, Math.floor((progress.elapsedSec / Math.max(1, progress.totalSec)) * 100)) : 0;
  const running = progress !== null;

  return (
    <>
      <button
        ref={openerRef}
        className="wb-btn"
        onClick={() => {
          dialogRef.current?.showModal();
          onOpenChange(true);
        }}
      >
        <GaugeIcon size={15} />
        <span>Benchmark{running ? ` · ${percent}%` : ''}</span>
      </button>
      <dialog
        className="wb-benchmark"
        ref={dialogRef}
        aria-labelledby="wb-benchmark-title"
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
          <div>
            <h2 id="wb-benchmark-title">Diagnostic Profile Benchmark</h2>
            <p>{suiteMeta.stages.length} stages · {suiteTotalSec} simulated seconds · {BENCHMARK_SPEEDS[speed].label}</p>
          </div>
          <button className="wb-btn" onClick={() => dialogRef.current?.close()}>Close</button>
        </header>

        <div className="wb-benchmark-body">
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
                <span className="wb-setup-label">Benchmark pace</span>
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
                  {BENCHMARK_SPEEDS[speed].note} Up to {BENCHMARK_THREAD_SHARE * 100}% of logical threads, one worker per profile.
                </p>
              </div>
            </div>

            <BenchmarkConditions inputs={inputs} disabled={running} {...conditionHandlers} />
            {['stable', 'stableLite', 'beta3', 'beta2'].some((id) => selected.includes(id)) && (
              <p className="wb-setup-hint">Stable, Stable Lite, Beta.3, and Beta.2 use the simulated room temperature and configured dust estimate to adjust their compensated intake and pump curves, alongside the paired RX 9070 GRE AMD Adrenalin curve.</p>
            )}

            <div className="wb-benchmark-controls">
              <fieldset disabled={running}>
                <legend>
                  <span>Select profiles ({selected.length}/{availableIds.length})</span>
                  <span className="wb-legend-actions">
                    <button type="button" className="wb-link-btn" onClick={() => setSelection(null)}>All</button>
                    {stableIds.length >= 2 && (
                      <button type="button" className="wb-link-btn" onClick={() => setSelection(stableIds)}>Compare stable</button>
                    )}
                    {betaIds.length >= 2 && (
                      <button type="button" className="wb-link-btn" onClick={() => setSelection(betaIds)}>Compare betas</button>
                    )}
                  </span>
                </legend>
                {profileCategories.map((category) => {
                  const group = available.filter((profile) => profileCategory(profile) === category);
                  if (!group.length) return null;

                  return (
                    <div className="wb-benchmark-profile-group" role="group" aria-label={category} key={category}>
                      <div className="wb-benchmark-profile-heading" aria-hidden="true">{category}</div>
                      {group.map(({ id, label }) => (
                        <label key={id} className={selected.includes(id) ? 'checked' : undefined}>
                          <input
                            type="checkbox"
                            checked={selected.includes(id)}
                            onChange={(event) => setSelection(event.target.checked
                              ? [...selected, id] : selected.filter((value) => value !== id))}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  );
                })}
              </fieldset>

              <div className="wb-benchmark-actions">
                {running ? (
                  <button
                    className="wb-btn danger active"
                    onClick={() => {
                      stopRun();
                      setMessage('Benchmark canceled.');
                    }}
                  >
                    Cancel run
                  </button>
                ) : (
                  <button className="wb-btn wb-primary" disabled={selected.length < 2} onClick={start}>
                    <GaugeIcon size={15} />
                    <span>Run benchmark ({BENCHMARK_SPEEDS[speed].shortLabel})</span>
                  </button>
                )}
                {selected.length < 2 && <span className="wb-warn-text">Select at least two profiles.</span>}
              </div>
            </div>
          </div>

          {progress && (
            <div className="wb-benchmark-progress">
              <label htmlFor="wb-benchmark-progress">
                <span>
                  <WindIcon size={14} /> <strong>{progress.completedCount}/{progress.profileCount} profiles complete</strong>
                </span>
                <span>
                  {percent}% · {progress.active.length} worker{progress.active.length === 1 ? '' : 's'}
                </span>
              </label>
              <progress id="wb-benchmark-progress" value={progress.elapsedSec} max={progress.totalSec} />
              {progress.active.map((job) => {
                const stage = activeStages[job.stage];
                const load = WORKLOAD_PRESETS[stage.workload];
                return (
                  <div className="wb-benchmark-stage-status" key={job.profileId}>
                    <strong>{profileShortLabel(job.profileId)} · {stageLabel(stage)}</strong>
                    {' · '}Stage {job.stage + 1}/{job.stageCount} · {job.stageElapsedSec.toFixed(0)}/{stage.seconds} s
                    {' · '}CPU {load.cpuWatts + (runInputs?.faults.burstActive ? 42 : 0)} W · GPU {load.gpuWatts} W
                    {' · '}{stageEnvironmentLabel(runInputs ?? inputs, stage)}
                    {stage.faults ? ' · Fault injected' : ''}
                  </div>
                );
              })}
            </div>
          )}

          {message && <p role="status" className="wb-benchmark-msg">{message}</p>}

          {(progress || results) && runInputs && (
            <p className="wb-benchmark-settings">
              Room {runInputs.ambientC} °C · Base dust {Math.round((runInputs.uncertainties.dustBuildup ?? 0) * 100)}% ·
              GPU Zero RPM {runInputs.gpuZeroRpm ? 'on' : 'off'} · Speed {BENCHMARK_SPEEDS[runSpeed].shortLabel}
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
              stages={activeStages}
              inputs={runInputs}
            />
          )}

          <section className="wb-benchmark-stage">
            <h3 className="wb-benchmark-stage-heading"><VolumeIcon size={14} /> Scoring rubric &amp; stage sequence ({activeStages.length} stages)</h3>
            <ol>
              {activeStages.map((stage, index) => {
                const workload = WORKLOAD_PRESETS[stage.workload];
                return (
                  <li key={index}>
                    <strong>{stageLabel(stage)}</strong> · {stage.seconds}s · CPU {workload.cpuWatts} W / GPU {workload.gpuWatts} W
                    {stage.burstPattern ? ' · 3 s +42 W pulses' : ''}
                    {' · '}{stageEnvironmentLabel(progress && runInputs ? runInputs : inputs, stage)}
                    {stage.faults ? ` · Faults: ${Object.keys(stage.faults).join(', ')}` : ''}
                  </li>
                );
              })}
            </ol>
            <p>
              <strong>Ranking</strong> starts with safe fallback and fan operation, then shorter and smaller thermal overruns, then the overall score. Thermal targets are {COOLING_TARGETS.map(([, l, t]) => `${l} ${t} °C`).join(', ')}.
            </p>
            <p>
              <strong>Overall score</strong> weights each stage by its duration. The four sub-scores contribute {COOLING_SCORE_WEIGHTS.thermal * 100}% thermal protection, {COOLING_SCORE_WEIGHTS.acousticPower * 100}% acoustics and power, {COOLING_SCORE_WEIGHTS.airflowDust * 100}% airflow and dust, and {COOLING_SCORE_WEIGHTS.stability * 100}% control stability before deductions.
            </p>
          </section>

          {results && runInputs && (
            <BenchmarkResults
              results={results}
              suiteId={runSuiteId}
              inputs={runInputs}
              speed={runSpeed}
              wallMs={wallMs}
              fromCache={fromCache}
            />
          )}
        </div>
      </dialog>
    </>
  );
}
