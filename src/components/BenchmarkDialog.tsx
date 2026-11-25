'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getAllProfiles, getProfile, type ProfileDefinition, type ProfileId } from '@/lib/fanProfiles';
import { WORKLOAD_PRESETS, type CFDMetrics, type SimulationInputs } from '@/lib/physics/cfdSolver';
import { COOLING_TARGETS, SCORE_TIE_POINTS, type CoolingIssue, type ScoreGrade } from '@/lib/physics/coolingComparison';
import { BenchmarkLiveStats, profileShortLabel } from './BenchmarkLiveStats';
import {
  BENCHMARK_SPEEDS,
  BENCHMARK_SUITES,
  rankBenchmark,
  stageLabel,
  totalBenchmarkSeconds,
  TRANSITION_SECONDS,
  type BenchmarkMessage,
  type BenchmarkProgress,
  type BenchmarkRequest,
  type BenchmarkResult,
  type BenchmarkSpeed,
  type BenchmarkStage,
  type BenchmarkSuiteId,
} from '@/lib/physics/benchmark';
import {
  ActivityIcon,
  AlertTriangleIcon,
  DustIcon,
  FaultIcon,
  GaugeIcon,
  InfoCircleIcon,
  ShieldCheckIcon,
  VolumeIcon,
  WindIcon,
} from './Icons';

type ResultTabId = 'overview' | 'badmetrics' | 'stress' | 'stages';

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
  stages,
  speed,
  wallMs,
}: {
  results: BenchmarkResult[];
  stages: readonly BenchmarkStage[];
  speed: BenchmarkSpeed;
  wallMs: number | null;
}) {
  const [activeTab, setActiveTab] = useState<ResultTabId>('overview');
  const ranked = useMemo(() => rankBenchmark(results), [results]);
  const winning = ranked.filter((result) => result.rank === 1);
  const bestLabels = winning.map(({ profileId }) => profileShortLabel(profileId)).join(' + ');

  const stressStages = useMemo(
    () =>
      stages
        .map((stage, index) => ({ stage, index }))
        .filter(({ stage }) =>
          stage.category === 'burst' ||
          stage.category === 'sensorFault' ||
          stage.category === 'hardwareFault' ||
          stage.category === 'dustStress',
        ),
    [stages],
  );

  const tabs: Array<{ id: ResultTabId; label: string }> = [
    { id: 'overview', label: 'Overview & Scorecard' },
    { id: 'badmetrics', label: 'All Bad Metrics' },
    { id: 'stress', label: `Fail Sensors & Dust (${stressStages.length})` },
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
              {wallMs !== null && (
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
                    <dt>Noise (mean / peak)</dt>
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
                      {result.badFindings.slice(0, 5).map((issue) => (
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
                    ['Mean / peak noise', (r) => `${r.noiseMeanDba.toFixed(1)} / ${r.noisePeakDba.toFixed(1)} dBA`, (r) => r.noiseMeanDba, true],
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
          <h3>Fail Sensors, Micro-Bursts, Fan Stall &amp; Dust Stress</h3>
          {stressStages.length === 0 ? (
            <p className="wb-empty-note">The selected suite ran clean workloads only. Run the <strong>Full diagnostic suite</strong> or <strong>Fail sensors, dust &amp; fault stress</strong> suite to evaluate sensor failures and dust buildup.</p>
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
                            : stage.category === 'hardwareFault' ? <><AlertTriangleIcon size={12} /> Hardware Fault</>
                            : <><ActivityIcon size={12} /> Transient Burst</>}
                        </span>
                        <h4>{stageLabel(stage)}</h4>
                      </div>
                      <span>{stage.seconds} s</span>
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
          <p>Expand any stage to inspect all 7 sensor peaks, noise, dust ingress, hunting reversals, and sub-scores.</p>
          {stages.map((stage, index) => {
            const profiles = ranked.map((result) => ({ ...result, ...result.readings[index] }))
              .sort((a, b) => a.overTargetSec - b.overTargetSec || b.score - a.score);
            const best = profiles.filter((value) => value.overTargetSec === profiles[0].overTargetSec
              && profiles[0].score - value.score < SCORE_TIE_POINTS);
            return (
              <details className="wb-benchmark-stage" key={index}>
                <summary>
                  <span>{index + 1}. {stageLabel(stage)} · {stage.seconds}s</span>
                  <strong>{best.map(({ profileId }) => profileShortLabel(profileId)).join(' + ')}</strong>
                </summary>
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
              </details>
            );
          })}
        </section>
      )}
    </div>
  );
}

export function BenchmarkDialog({
  inputs,
  profiles,
  onOpenChange,
  onDustChange,
}: {
  inputs: SimulationInputs;
  profiles?: ProfileDefinition[];
  onOpenChange: (open: boolean) => void;
  onDustChange?: (dust: number) => void;
}) {
  const available = useMemo(() => profiles ?? getAllProfiles(), [profiles]);
  const availableIds = useMemo(() => available.map((p) => p.id), [available]);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const workersRef = useRef<Worker[]>([]);
  const runTokenRef = useRef(0);

  const [selected, setSelected] = useState<ProfileId[]>(availableIds);
  const [suiteId, setSuiteId] = useState<BenchmarkSuiteId>('full');
  const [speed, setSpeed] = useState<BenchmarkSpeed>('4x');
  const [progress, setProgress] = useState<BenchmarkProgress | null>(null);
  const [results, setResults] = useState<BenchmarkResult[] | null>(null);
  const [runInputs, setRunInputs] = useState<SimulationInputs | null>(null);
  const [runSuiteId, setRunSuiteId] = useState<BenchmarkSuiteId>('full');
  const [runSpeed, setRunSpeed] = useState<BenchmarkSpeed>('4x');
  const [wallMs, setWallMs] = useState<number | null>(null);
  const [workerThreads, setWorkerThreads] = useState(1);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setSelected((prev) => {
      const valid = prev.filter((id) => availableIds.includes(id));
      const added = availableIds.filter((id) => !valid.includes(id));
      return added.length ? [...valid, ...added] : valid;
    });
  }, [availableIds]);

  const stopWorkers = () => {
    runTokenRef.current++;
    for (const worker of workersRef.current) worker.terminate();
    workersRef.current = [];
    setProgress(null);
  };

  useEffect(() => stopWorkers, []);

  function start() {
    if (workersRef.current.length > 0 || selected.length < 2) return;
    const token = ++runTokenRef.current;
    const activeSuite = suiteId;
    const activeSpeed = speed;
    const suiteStages = BENCHMARK_SUITES[activeSuite].stages;
    const totalSec = totalBenchmarkSeconds(suiteStages);

    setMessage('');
    setResults(null);
    setWallMs(null);
    setRunInputs(inputs);
    setRunSuiteId(activeSuite);
    setRunSpeed(activeSpeed);

    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    const poolSize = Math.min(selected.length, Math.max(1, Math.min(8, cores)));
    setWorkerThreads(poolSize);

    const buckets: ProfileId[][] = Array.from({ length: poolSize }, () => []);
    selected.forEach((id, idx) => buckets[idx % poolSize].push(id));

    const startedAt = performance.now();
    const profileProgress = new Map<ProfileId, { elapsedSec: number; stage: number; stageElapsedSec: number; metrics: CFDMetrics | null }>(
      selected.map((id) => [id, { elapsedSec: 0, stage: 0, stageElapsedSec: 0, metrics: null }]),
    );
    const completedResults = new Map<ProfileId, BenchmarkResult>();

    setProgress({
      elapsedSec: 0,
      totalSec,
      stage: 0,
      stageCount: suiteStages.length,
      stageElapsedSec: 0,
      samples: [],
    });

    const emitMergedProgress = () => {
      let elapsedSum = 0;
      let minStage = suiteStages.length - 1;
      let minStageElapsed = 0;
      const samples: Array<{ profileId: ProfileId; metrics: CFDMetrics }> = [];
      for (const id of selected) {
        const entry = profileProgress.get(id)!;
        elapsedSum += entry.elapsedSec;
        if (entry.stage < minStage) {
          minStage = entry.stage;
          minStageElapsed = entry.stageElapsedSec;
        } else if (entry.stage === minStage) {
          minStageElapsed = Math.max(minStageElapsed, entry.stageElapsedSec);
        }
        if (entry.metrics) samples.push({ profileId: id, metrics: entry.metrics });
      }
      setProgress({
        elapsedSec: elapsedSum / selected.length,
        totalSec,
        stage: minStage,
        stageCount: suiteStages.length,
        stageElapsedSec: minStageElapsed,
        samples,
      });
    };

    const spawned: Worker[] = [];
    try {
      for (const bucket of buckets) {
        const worker = new Worker(new URL('../lib/physics/benchmark.worker.ts', import.meta.url));
        spawned.push(worker);
        worker.onmessage = ({ data }: MessageEvent<BenchmarkMessage>) => {
          if (runTokenRef.current !== token) return;
          if (data.kind === 'progress') {
            for (const sample of data.samples) {
              profileProgress.set(sample.profileId, {
                elapsedSec: data.elapsedSec,
                stage: data.stage,
                stageElapsedSec: data.stageElapsedSec,
                metrics: sample.metrics,
              });
            }
            emitMergedProgress();
          } else if (data.kind === 'complete') {
            for (const res of data.results) {
              completedResults.set(res.profileId, res);
              const prev = profileProgress.get(res.profileId);
              profileProgress.set(res.profileId, {
                elapsedSec: totalSec,
                stage: suiteStages.length - 1,
                stageElapsedSec: suiteStages[suiteStages.length - 1].seconds,
                metrics: prev?.metrics ?? null,
              });
            }
            if (completedResults.size === selected.length) {
              const ordered = selected.map((id) => completedResults.get(id)!);
              stopWorkers();
              setWallMs(performance.now() - startedAt);
              setResults(ordered);
            } else {
              emitMergedProgress();
            }
          } else {
            stopWorkers();
            setMessage(data.message);
          }
        };
        worker.onerror = () => {
          if (runTokenRef.current !== token) return;
          stopWorkers();
          setMessage('A benchmark worker stopped unexpectedly.');
        };
        worker.postMessage({
          inputs,
          profiles: bucket,
          customProfiles: available,
          suiteId: activeSuite,
          speed: activeSpeed,
        } satisfies BenchmarkRequest);
      }
      workersRef.current = spawned;
    } catch {
      for (const worker of spawned) worker.terminate();
      stopWorkers();
      setMessage('The benchmark worker could not start.');
    }
  }

  const suiteMeta = BENCHMARK_SUITES[suiteId];
  const suiteTotalSec = totalBenchmarkSeconds(suiteMeta.stages);
  const activeStages = BENCHMARK_SUITES[progress ? runSuiteId : suiteId].stages;
  const percent = progress ? Math.min(100, Math.floor((progress.elapsedSec / Math.max(1, progress.totalSec)) * 100)) : 0;
  const currentStage = progress ? activeStages[progress.stage] : null;
  const currentLoad = currentStage ? WORKLOAD_PRESETS[currentStage.workload] : null;
  const running = progress !== null;
  const dustPct = Math.round((inputs.uncertainties.dustBuildup ?? 0) * 100);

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
                <span className="wb-setup-label">Simulation speed (multi-core)</span>
                <div className="wb-segmented" role="group" aria-label="Simulation speed">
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
                <p className="wb-setup-hint">{BENCHMARK_SPEEDS[speed].note}</p>
              </div>
            </div>

            <div className="wb-benchmark-controls">
              <fieldset disabled={running}>
                <legend>
                  <span>Select profiles ({selected.length}/{availableIds.length})</span>
                  <span className="wb-legend-actions">
                    <button type="button" className="wb-link-btn" onClick={() => setSelected(availableIds)}>All</button>
                    <button type="button" className="wb-link-btn" onClick={() => setSelected(availableIds.slice(0, 2))}>Top 2</button>
                  </span>
                </legend>
                {availableIds.map((profileId) => (
                  <label key={profileId} className={selected.includes(profileId) ? 'checked' : undefined}>
                    <input
                      type="checkbox"
                      checked={selected.includes(profileId)}
                      onChange={(event) => setSelected((previous) =>
                        event.target.checked ? [...previous, profileId] : previous.filter((id) => id !== profileId))}
                    />
                    {getProfile(profileId).label}
                  </label>
                ))}
              </fieldset>

              <div className="wb-benchmark-actions">
                {onDustChange && (
                  <label className="wb-bench-dust-control">
                    <span>Base dust: <strong>{dustPct}%</strong></span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={running}
                      value={dustPct}
                      aria-label="Base dust buildup percentage"
                      onChange={(e) => onDustChange(Number(e.target.value) / 100)}
                    />
                  </label>
                )}
                {running ? (
                  <button
                    className="wb-btn danger active"
                    onClick={() => {
                      stopWorkers();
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

          {progress && currentStage && currentLoad && (
            <div className="wb-benchmark-progress">
              <label htmlFor="wb-benchmark-progress">
                <span>
                  <WindIcon size={14} /> <strong>{stageLabel(currentStage)}</strong>
                </span>
                <span>
                  {progress.elapsedSec.toFixed(0)} / {progress.totalSec} s · {percent}% · {workerThreads} worker{workerThreads > 1 ? 's' : ''}
                </span>
              </label>
              <progress id="wb-benchmark-progress" value={progress.elapsedSec} max={progress.totalSec} />
              <div className="wb-benchmark-stage-status">
                Stage {progress.stage + 1}/{progress.stageCount} · {progress.stageElapsedSec.toFixed(0)}/{currentStage.seconds} s
                {' · '}CPU {currentLoad.cpuWatts + (runInputs?.faults.burstActive ? 42 : 0)} W · GPU {currentLoad.gpuWatts} W
                {currentStage.dustBuildup ? ` · Dust ${Math.round(currentStage.dustBuildup * 100)}%` : ''}
                {currentStage.faults ? ' · Fault injected' : ''}
              </div>
            </div>
          )}

          {message && <p role="status" className="wb-benchmark-msg">{message}</p>}

          {(progress || results) && runInputs && (
            <p className="wb-benchmark-settings">
              Conditions: Room {runInputs.ambientC} °C · Base dust {Math.round((runInputs.uncertainties.dustBuildup ?? 0) * 100)}% ·
              GPU Zero RPM {runInputs.gpuZeroRpm ? 'on' : 'off'} · Speed {BENCHMARK_SPEEDS[runSpeed].shortLabel}
              {Object.values(runInputs.faults).some(Boolean) ? ' · Workbench faults active' : ''}
            </p>
          )}

          {progress && runInputs && progress.samples.length > 0 && (
            <BenchmarkLiveStats samples={progress.samples} ambientC={runInputs.ambientC} />
          )}

          <details className="wb-benchmark-stage">
            <summary>
              <span><VolumeIcon size={14} /> Scoring rubric &amp; stage sequence ({activeStages.length} stages)</span>
            </summary>
            <ol>
              {activeStages.map((stage, index) => {
                const workload = WORKLOAD_PRESETS[stage.workload];
                return (
                  <li key={index}>
                    <strong>{stageLabel(stage)}</strong> · {stage.seconds}s · CPU {workload.cpuWatts} W / GPU {workload.gpuWatts} W
                    {stage.burstPattern ? ' · 3 s +42 W pulses' : ''}
                    {stage.dustBuildup ? ` · ${Math.round(stage.dustBuildup * 100)}% dust` : ''}
                    {stage.ambientDeltaC ? ` · +${stage.ambientDeltaC}°C room` : ''}
                    {stage.faults ? ` · Faults: ${Object.keys(stage.faults).join(', ')}` : ''}
                  </li>
                );
              })}
            </ol>
            <p>
              <strong>Ranking:</strong> Profiles with zero time over thermal targets ({COOLING_TARGETS.map(([, l, t]) => `${l} ${t}°C`).join(', ')}) rank first; next is overall multi-axis score (0–100).
            </p>
            <p>
              <strong>Overall Score (0–100):</strong> 42% Thermal Protection (worst + RMS across all 7 sensors + coolant + tight-margin penalty) + 24% Acoustics &amp; Power (dBA log bank model + W) + 20% Airflow &amp; Dust Hygiene (unfiltered negative-pressure dust ingress, GPU hot-air recirculation, stagnant pockets, backflow, bypass) + 14% Control Stability (fan hunting reversals, RPM jitter, Zero-RPM chassis stalls, micro-burst overreaction, cooldown soak, unsafe sensor fallbacks).
            </p>
          </details>

          {results && (
            <BenchmarkResults
              results={results}
              stages={BENCHMARK_SUITES[runSuiteId].stages}
              speed={runSpeed}
              wallMs={wallMs}
            />
          )}
        </div>
      </dialog>
    </>
  );
}
