'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { getProfile, type ProfileDefinition, type ProfileId } from '@/lib/fanProfiles';
import { COOLING_COOLANT_LIMIT_C, COOLING_TARGETS } from '@/lib/physics/coolingComparison';
import {
  partitionBenchmarkScenarios,
  stageLabel,
  type BenchmarkResult,
  type BenchmarkStage,
} from '@/lib/physics/benchmark';
import type { BenchmarkSeriesColumn } from '@/lib/physics/benchmarkSeries';
import {
  buildTelemetryTimeline,
  nearestTimelineIndex,
  type TelemetryTimelinePoint,
  type TelemetryTimelineStage,
} from '@/lib/physics/benchmarkTelemetryView';
import { profileShortLabel } from './BenchmarkLiveStats';

// Validated categorical dark palette (dataviz reference, passes contrast/CVD on dark surfaces).
const SERIES_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
const SERIES_DASHES: Array<string | undefined> = [undefined, '7 3', '2 3', '10 3 2 3', '4 2', '1 3', '6 2 2 2', '3 2'];

const TARGET_C: Partial<Record<BenchmarkSeriesColumn, number>> = {
  cpu: COOLING_TARGETS[0][2],
  hotspot: COOLING_TARGETS[1][2],
  edge: COOLING_TARGETS[2][2],
  vram: COOLING_TARGETS[3][2],
  ssd: COOLING_TARGETS[4][2],
  dimm: COOLING_TARGETS[5][2],
  coolant: COOLING_COOLANT_LIMIT_C,
};

interface ChartSeriesDef {
  key: BenchmarkSeriesColumn;
  label: string;
  color: string;
  dash?: string;
  targetC?: number;
}

interface ChartDef {
  id: string;
  title: string;
  unit: string;
  precision: number;
  series: ChartSeriesDef[];
  showTargets?: boolean;
}

const BANK_SERIES: Array<{ suffix: 'Radiator' | 'Top' | 'Bottom' | 'Aerodeck' | 'Pump' | 'Gpu'; label: string; index: number }> = [
  { suffix: 'Radiator', label: 'Side radiator', index: 0 },
  { suffix: 'Top', label: 'Top / back', index: 1 },
  { suffix: 'Bottom', label: 'Bottom intake', index: 2 },
  { suffix: 'Aerodeck', label: 'Aerodeck', index: 3 },
  { suffix: 'Pump', label: 'AIO pump', index: 4 },
  { suffix: 'Gpu', label: 'GPU fan', index: 5 },
];

const RPM_SERIES: ChartSeriesDef[] = BANK_SERIES.map(({ suffix, label, index }) => ({
  key: `rpm${suffix}` as BenchmarkSeriesColumn,
  label,
  color: SERIES_COLORS[index],
  dash: SERIES_DASHES[index],
}));

const DUTY_SERIES: ChartSeriesDef[] = BANK_SERIES.map(({ suffix, label, index }) => ({
  key: `duty${suffix}` as BenchmarkSeriesColumn,
  label,
  color: SERIES_COLORS[index],
  dash: SERIES_DASHES[index],
}));

const TEMP_CORE_SERIES: ChartSeriesDef[] = [
  { key: 'cpu', label: 'CPU', color: SERIES_COLORS[0], targetC: TARGET_C.cpu },
  { key: 'hotspot', label: 'GPU hotspot', color: SERIES_COLORS[1], dash: SERIES_DASHES[1], targetC: TARGET_C.hotspot },
  { key: 'edge', label: 'GPU edge', color: SERIES_COLORS[2], dash: SERIES_DASHES[2], targetC: TARGET_C.edge },
  { key: 'vram', label: 'GPU VRAM', color: SERIES_COLORS[3], dash: SERIES_DASHES[3], targetC: TARGET_C.vram },
  { key: 'coolant', label: 'Coolant', color: SERIES_COLORS[4], dash: SERIES_DASHES[4], targetC: TARGET_C.coolant },
];

const TEMP_BOARD_SERIES: ChartSeriesDef[] = [
  { key: 'ssd', label: 'SSD', color: SERIES_COLORS[0], targetC: TARGET_C.ssd },
  { key: 'dimm', label: 'DIMM', color: SERIES_COLORS[1], dash: SERIES_DASHES[1], targetC: TARGET_C.dimm },
  { key: 'caseAir', label: 'Case air', color: SERIES_COLORS[2], dash: SERIES_DASHES[2] },
  { key: 'caseShell', label: 'Case shell', color: SERIES_COLORS[3], dash: SERIES_DASHES[3] },
  { key: 'psu', label: 'PSU bay', color: SERIES_COLORS[4], dash: SERIES_DASHES[4] },
];

const CHART_DEFS: ChartDef[] = [
  { id: 'rpm', title: 'Fan & pump speed', unit: 'RPM', precision: 0, series: RPM_SERIES },
  { id: 'duty', title: 'Fan & pump PWM duty', unit: '%', precision: 0, series: DUTY_SERIES },
  { id: 'temps-core', title: 'Core temperatures', unit: '°C', precision: 1, series: TEMP_CORE_SERIES, showTargets: true },
  { id: 'temps-board', title: 'Board, ambient & PSU temperatures', unit: '°C', precision: 1, series: TEMP_BOARD_SERIES, showTargets: true },
  {
    id: 'noise',
    title: 'Acoustic noise',
    unit: 'dBA',
    precision: 1,
    series: [{ key: 'noise', label: 'Noise', color: SERIES_COLORS[0] }],
  },
  {
    id: 'power',
    title: 'Heat rejected & fan power',
    unit: 'W',
    precision: 0,
    series: [
      { key: 'rejectedW', label: 'Heat rejected', color: SERIES_COLORS[0] },
      { key: 'powerW', label: 'Fan power', color: SERIES_COLORS[1], dash: SERIES_DASHES[1] },
    ],
  },
  {
    id: 'airflow',
    title: 'Airflow',
    unit: 'CFM',
    precision: 1,
    series: [
      { key: 'netIntake', label: 'Net intake', color: SERIES_COLORS[0] },
      { key: 'netExhaust', label: 'Net exhaust', color: SERIES_COLORS[1], dash: SERIES_DASHES[1] },
      { key: 'backflowCfm', label: 'Backflow', color: SERIES_COLORS[2], dash: SERIES_DASHES[2] },
      { key: 'unfilteredCfm', label: 'Unfiltered intake', color: SERIES_COLORS[3], dash: SERIES_DASHES[3] },
    ],
  },
  {
    id: 'pressure',
    title: 'Case pressure',
    unit: 'Pa',
    precision: 2,
    series: [{ key: 'casePressurePa', label: 'Case mean', color: SERIES_COLORS[0] }],
  },
  {
    id: 'dust',
    title: 'Dust ingress rate',
    unit: 'mg/h',
    precision: 2,
    series: [{ key: 'dustRateMgHr', label: 'Internal dust', color: SERIES_COLORS[0] }],
  },
  {
    id: 'stagnant',
    title: 'Stagnant hot air',
    unit: '%',
    precision: 1,
    series: [{ key: 'stagnantHotPct', label: 'Stagnant hot cells', color: SERIES_COLORS[0] }],
  },
];

const CHART_W = 640;
const CHART_H = 184;
const PAD_L = 48;
const PAD_R = 14;
const PAD_T = 14;
const PAD_B = 24;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;

function formatValue(value: number, precision: number, unit: string): string {
  if (!Number.isFinite(value)) return '—';
  if (precision === 0) return `${Math.round(value).toLocaleString()} ${unit}`;
  return `${value.toFixed(precision)} ${unit}`;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec)) return '0 s';
  if (sec < 60) return `${Number(sec.toFixed(1))} s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
}

function formatTickTime(sec: number, durationSec: number): string {
  if (durationSec < 120) return `${Math.round(sec)}s`;
  if (durationSec < 3600) return `${(sec / 60).toFixed(sec % 60 === 0 ? 0 : 1)}m`;
  return `${(sec / 3600).toFixed(1)}h`;
}

function buildScale(values: number[], precision: number): { lo: number; hi: number; ticks: number[] } {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return { lo: 0, hi: 1, ticks: [0, 0.5, 1] };
  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (min === max) {
    const pad = max === 0 ? 1 : Math.abs(max) * 0.1;
    min -= pad;
    max += pad;
  }
  const rawStep = (max - min) / 3;
  const mag = 10 ** Math.floor(Math.log10(Math.max(rawStep, 1e-9)));
  const norm = rawStep / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  const safeHi = hi === lo ? lo + step : hi;
  const decimals = Math.max(0, Math.min(4, -Math.floor(Math.log10(step)) + 1));
  for (let v = lo; v <= safeHi + step * 0.25; v += step) {
    ticks.push(Number(v.toFixed(decimals)));
  }
  if (precision >= 0 && ticks.length > 6) return { lo, hi: safeHi, ticks: [lo, (lo + safeHi) / 2, safeHi] };
  return { lo, hi: safeHi, ticks };
}

function ChartCard({
  chart,
  timeline,
  hidden,
  onToggleSeries,
  cursorPoint,
  showTargets,
  timelineLabel,
  onScrubIndex,
}: {
  chart: ChartDef;
  timeline: { points: TelemetryTimelinePoint[]; stages: TelemetryTimelineStage[]; durationSec: number; availableColumns: BenchmarkSeriesColumn[] };
  hidden: Set<BenchmarkSeriesColumn>;
  onToggleSeries: (key: BenchmarkSeriesColumn) => void;
  cursorPoint: TelemetryTimelinePoint;
  showTargets: boolean;
  timelineLabel: string;
  onScrubIndex: (index: number) => void;
}) {
  const availableSeries = chart.series.filter((s) => timeline.availableColumns.includes(s.key));
  if (availableSeries.length === 0) return null;
  const shownSeries = availableSeries.filter((s) => !hidden.has(s.key));
  const duration = Math.max(1e-6, timeline.durationSec);
  const xFor = (t: number) => PAD_L + (Math.min(duration, Math.max(0, t)) / duration) * PLOT_W;

  const values = shownSeries.flatMap((s) => timeline.points.map((p) => p[s.key]));
  const { lo, hi, ticks } = buildScale(values, chart.precision);
  const yFor = (v: number) => PAD_T + (1 - (v - lo) / Math.max(1e-9, hi - lo)) * PLOT_H;

  const handlePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((event.clientX - rect.left) / rect.width) * CHART_W;
    const ratio = Math.min(1, Math.max(0, (svgX - PAD_L) / PLOT_W));
    onScrubIndex(nearestTimelineIndex(timeline.points, ratio * duration));
  };

  const handleKeyDown = (event: React.KeyboardEvent<SVGSVGElement>) => {
    const current = nearestTimelineIndex(timeline.points, cursorPoint.t);
    const last = timeline.points.length - 1;
    let next: number | null = null;
    if (event.key === 'ArrowLeft') next = Math.max(0, current - 1);
    else if (event.key === 'ArrowRight') next = Math.min(last, current + 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    if (next !== null) {
      event.preventDefault();
      onScrubIndex(next);
    }
  };

  const cursorX = xFor(cursorPoint.t);
  const readout = shownSeries
    .map((s) => `${s.label} ${formatValue(cursorPoint[s.key], chart.precision, chart.unit)}`)
    .join(', ');

  return (
    <article className="wb-graph-card">
      <header className="wb-graph-card-head">
        <h4>{chart.title}</h4>
        <span className="wb-graph-unit">{chart.unit}</span>
      </header>

      {shownSeries.length === 0 ? (
        <p className="wb-empty-note">All series hidden — enable a series in the legend below.</p>
      ) : (
        <svg
          className="wb-graph-svg"
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          role="img"
          tabIndex={0}
          aria-label={`${chart.title} (${chart.unit}) for ${timelineLabel}. At ${formatTime(cursorPoint.t)}: ${readout || 'no series visible'}. Use left and right arrow keys to scrub time.`}
          onPointerMove={handlePointer}
          onPointerDown={handlePointer}
          onKeyDown={handleKeyDown}
        >
          {ticks.map((tick) => {
            const y = yFor(tick);
            return (
              <g key={tick}>
                <line x1={PAD_L} y1={y} x2={CHART_W - PAD_R} y2={y} className="wb-graph-gridline" />
                <text x={PAD_L - 6} y={y + 3} textAnchor="end" className="wb-graph-axis">
                  {chart.precision === 0 ? Math.round(tick).toLocaleString() : tick.toFixed(Math.min(chart.precision, 2))}
                </text>
              </g>
            );
          })}

          {timeline.stages.map((stage, idx) => {
            const startX = xFor(stage.startSec);
            const endX = xFor(stage.endSec);
            return (
              <g key={`${stage.index}-${stage.startSec}`}>
                {idx > 0 && (
                  <line x1={startX} y1={PAD_T} x2={startX} y2={PAD_T + PLOT_H} className="wb-graph-stage-line">
                    <title>{`Stage ${stage.index + 1}: ${stage.label}`}</title>
                  </line>
                )}
                {timeline.stages.length > 1 && endX - startX > 26 && (
                  <text x={(startX + endX) / 2} y={PAD_T + 9} textAnchor="middle" className="wb-graph-stage-tag">
                    S{stage.index + 1}
                  </text>
                )}
              </g>
            );
          })}

          {showTargets && chart.showTargets && shownSeries.map((s) => {
            if (s.targetC === undefined || s.targetC < lo || s.targetC > hi) return null;
            const y = yFor(s.targetC);
            return (
              <line
                key={`target-${s.key}`}
                x1={PAD_L}
                y1={y}
                x2={CHART_W - PAD_R}
                y2={y}
                stroke={s.color}
                strokeWidth="1"
                strokeDasharray="3 4"
                opacity="0.55"
              >
                <title>{`${s.label} thermal target ${s.targetC} ${chart.unit}`}</title>
              </line>
            );
          })}

          {shownSeries.map((s) => {
            const pts = timeline.points
              .map((p) => `${xFor(p.t).toFixed(1)},${yFor(p[s.key]).toFixed(1)}`)
              .join(' ');
            return (
              <polyline
                key={s.key}
                points={pts}
                fill="none"
                stroke={s.color}
                strokeWidth="2"
                strokeDasharray={s.dash}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}

          <line x1={cursorX} y1={PAD_T} x2={cursorX} y2={PAD_T + PLOT_H} className="wb-graph-cursor" />
          {shownSeries.map((s) => (
            <circle
              key={`dot-${s.key}`}
              cx={cursorX}
              cy={yFor(cursorPoint[s.key])}
              r="4"
              fill={s.color}
              className="wb-graph-dot"
            >
              <title>{`${s.label}: ${formatValue(cursorPoint[s.key], chart.precision, chart.unit)} at ${formatTime(cursorPoint.t)}`}</title>
            </circle>
          ))}

          <text x={PAD_L} y={CHART_H - 6} className="wb-graph-axis">{formatTickTime(0, duration)}</text>
          <text x={PAD_L + PLOT_W / 2} y={CHART_H - 6} textAnchor="middle" className="wb-graph-axis">
            {formatTickTime(duration / 2, duration)}
          </text>
          <text x={CHART_W - PAD_R} y={CHART_H - 6} textAnchor="end" className="wb-graph-axis">
            {formatTickTime(duration, duration)}
          </text>
        </svg>
      )}

      {availableSeries.length > 1 ? (
        <div className="wb-graph-legend" role="group" aria-label={`${chart.title} series visibility`}>
          {availableSeries.map((s) => {
            const isVisible = !hidden.has(s.key);
            return (
              <button
                key={s.key}
                type="button"
                className={`wb-graph-legend-btn ${isVisible ? '' : 'is-hidden'}`}
                aria-pressed={isVisible}
                onClick={() => onToggleSeries(s.key)}
                title={s.targetC !== undefined ? `Target ${s.targetC} ${chart.unit}` : undefined}
              >
                <svg className="wb-graph-swatch" width="18" height="8" viewBox="0 0 18 8" aria-hidden="true">
                  <line x1="0" y1="4" x2="18" y2="4" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash} strokeLinecap="round" />
                </svg>
                <span>{s.label}</span>
                {s.targetC !== undefined && <small className="wb-graph-target-hint">≤{s.targetC}{chart.unit}</small>}
                <strong>{isVisible ? formatValue(cursorPoint[s.key], chart.precision, chart.unit) : 'hidden'}</strong>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="wb-graph-single-readout">
          <span>{availableSeries[0].label}</span>
          <strong>{formatValue(cursorPoint[availableSeries[0].key], chart.precision, chart.unit)}</strong>
        </div>
      )}

      <details className="wb-graph-data">
        <summary>Data table ({timeline.points.length} samples)</summary>
        <div className="wb-graph-data-scroll">
          <table className="wb-graph-data-table">
            <caption>{chart.title} ({chart.unit})</caption>
            <thead>
              <tr>
                <th scope="col">Time</th>
                {availableSeries.map((s) => (
                  <th scope="col" key={s.key}>{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {timeline.points.map((p, idx) => (
                <tr key={idx}>
                  <th scope="row">{p.t.toFixed(1)} s</th>
                  {availableSeries.map((s) => (
                    <td key={s.key}>{formatValue(p[s.key], chart.precision, chart.unit)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </article>
  );
}

export function BenchmarkTelemetryCharts({
  results,
  stages,
  profiles,
}: {
  results: BenchmarkResult[];
  stages: readonly BenchmarkStage[];
  profiles: readonly ProfileDefinition[];
}) {
  const scenarios = useMemo(() => partitionBenchmarkScenarios(stages), [stages]);
  const [selectedProfile, setSelectedProfile] = useState<ProfileId>(results[0]?.profileId ?? 'stable');
  const effectiveProfileId = results.some((r) => r.profileId === selectedProfile)
    ? selectedProfile
    : (results[0]?.profileId ?? selectedProfile);
  const [scenarioId, setScenarioId] = useState<string>(scenarios[0]?.id ?? '');
  const effectiveScenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0];
  const [selectedStage, setSelectedStage] = useState<number | null>(null);
  const [cursorIdx, setCursorIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hidden, setHidden] = useState<Set<BenchmarkSeriesColumn>>(() => new Set());
  const [showTargets, setShowTargets] = useState(true);

  const fanProfile = useMemo(() => {
    const found = profiles.find((p) => p.id === effectiveProfileId);
    if (found) return found;
    try {
      return getProfile(effectiveProfileId);
    } catch {
      return undefined;
    }
  }, [profiles, effectiveProfileId]);

  const timeline = useMemo(() => {
    if (!effectiveScenario) return null;
    return buildTelemetryTimeline(
      effectiveProfileId,
      results,
      stages,
      effectiveScenario.indices,
      selectedStage,
      fanProfile,
    );
  }, [effectiveProfileId, effectiveScenario, results, stages, selectedStage, fanProfile]);

  useEffect(() => {
    setSelectedStage(null);
  }, [scenarioId, effectiveProfileId]);

  useEffect(() => {
    setCursorIdx(0);
    setPlaying(false);
  }, [timeline]);

  const pointCount = timeline?.points.length ?? 0;
  const lastIndex = Math.max(0, pointCount - 1);

  useEffect(() => {
    if (!playing || pointCount < 2) return;
    if (cursorIdx >= lastIndex) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setCursorIdx((idx) => Math.min(lastIndex, idx + 1)), 120);
    return () => window.clearTimeout(timer);
  }, [playing, cursorIdx, lastIndex, pointCount]);

  if (!timeline || pointCount === 0 || !effectiveScenario) {
    return <p className="wb-empty-note">No telemetry data is available for the selected profile/stage.</p>;
  }

  const cursorIndex = Math.min(cursorIdx, lastIndex);
  const cursorPoint = timeline.points[cursorIndex];
  const currentStage = timeline.stages.find((s) => cursorPoint.t >= s.startSec && cursorPoint.t <= s.endSec) ?? timeline.stages.at(-1);
  const scenarioLabel = scenarios.length > 1 ? effectiveScenario.label : 'All stages';
  const selectedStageLabel = selectedStage !== null && stages[selectedStage]
    ? `Stage ${selectedStage + 1}: ${stageLabel(stages[selectedStage])}`
    : `${scenarioLabel} (${effectiveScenario.indices.length} stages)`;
  const timelineLabel = `${profileShortLabel(effectiveProfileId)}, ${selectedStageLabel}`;

  const scrubTo = (index: number) => {
    setPlaying(false);
    setCursorIdx(Math.max(0, Math.min(lastIndex, index)));
  };

  const toggleSeries = (key: BenchmarkSeriesColumn) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const hasTargetCharts = timeline.availableColumns.some((col) => col in TARGET_C);

  return (
    <section className="wb-graph-view" aria-labelledby="wb-graph-view-heading">
      <div className="wb-graph-controls">
        {results.length > 1 && (
          <label className="wb-graph-control">
            <span>Profile</span>
            <select
              className="wb-select"
              value={effectiveProfileId}
              onChange={(e) => setSelectedProfile(e.target.value as ProfileId)}
            >
              {results.map((r) => (
                <option key={r.profileId} value={r.profileId}>
                  {profileShortLabel(r.profileId)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="wb-graph-control">
          <span>Scenario</span>
          <select
            className="wb-select"
            value={effectiveScenario.id}
            onChange={(e) => {
              setScenarioId(e.target.value);
              setSelectedStage(null);
            }}
          >
            {scenarios.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {scenarios.length > 1 ? sc.label : `All stages (${sc.indices.length})`}
              </option>
            ))}
          </select>
        </label>
        <label className="wb-graph-control">
          <span>Stage</span>
          <select
            className="wb-select"
            value={selectedStage === null ? 'all' : String(selectedStage)}
            onChange={(e) => setSelectedStage(e.target.value === 'all' ? null : Number(e.target.value))}
          >
            <option value="all">Whole scenario ({effectiveScenario.indices.length} stages)</option>
            {effectiveScenario.indices.map((idx) => (
              <option key={idx} value={idx}>
                {idx + 1}. {stageLabel(stages[idx])} ({stages[idx].seconds} s)
              </option>
            ))}
          </select>
        </label>
        {hasTargetCharts && (
          <label className="wb-check-label wb-graph-targets-toggle">
            <input type="checkbox" checked={showTargets} onChange={(e) => setShowTargets(e.target.checked)} />
            Thermal targets
          </label>
        )}
      </div>

      <div className="wb-graph-playback">
        <button
          type="button"
          className="wb-btn wb-primary"
          disabled={pointCount < 2}
          onClick={() => {
            if (playing) {
              setPlaying(false);
              return;
            }
            if (cursorIdx >= lastIndex) setCursorIdx(0);
            setPlaying(true);
          }}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <input
          type="range"
          className="wb-graph-scrubber"
          aria-label="Timeline position"
          min={0}
          max={lastIndex}
          step={1}
          value={cursorIndex}
          onChange={(e) => scrubTo(Number(e.target.value))}
        />
        <span className="wb-graph-time" aria-live="off">
          {formatTime(cursorPoint.t)} / {formatTime(timeline.durationSec)}
        </span>
      </div>

      <div className="wb-graph-stage-readout">
        <h3 id="wb-graph-view-heading" className="wb-graph-readout-title">
          {profileShortLabel(effectiveProfileId)} · {selectedStageLabel}
        </h3>
        {currentStage && (
          <span>
            At cursor: stage #{currentStage.index + 1} · {currentStage.label} · +{formatTime(Math.max(0, cursorPoint.t - currentStage.startSec))}
            {currentStage.legacy ? ' · stage-summary estimate' : ''}
          </span>
        )}
      </div>

      {timeline.legacy && (
        <p className="wb-graph-notice" role="status">
          Legacy report: no time series was recorded for this run. Showing stage-aggregate peaks/means; RPM is estimated from mean PWM duty. Run a new benchmark to capture time-resolved telemetry.
        </p>
      )}

      <div className="wb-graph-grid">
        {CHART_DEFS.map((chart) => (
          <ChartCard
            key={chart.id}
            chart={chart}
            timeline={timeline}
            hidden={hidden}
            onToggleSeries={toggleSeries}
            cursorPoint={cursorPoint}
            showTargets={showTargets}
            timelineLabel={timelineLabel}
            onScrubIndex={scrubTo}
          />
        ))}
      </div>

      {timeline.stages.length > 1 && (
        <p className="wb-graph-stage-legend">
          Stage markers: {timeline.stages.map((s) => `S${s.index + 1} ${s.label}`).join(' · ')}
        </p>
      )}
    </section>
  );
}
