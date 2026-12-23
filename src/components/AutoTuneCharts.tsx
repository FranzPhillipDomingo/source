'use client';

import { useMemo, useState } from 'react';
import type { ControlKey, GraphSpec, ProfileDefinition, SensorKey } from '@/lib/fanProfiles';
import type {
  AutoTuneCandidatePoint,
  AutoTuneRoundLogSummary,
  EvaluatedCandidate,
} from '@/lib/physics/autoTune';
import { bankFocusTemp, type BankRpmAnalysis, type BankWorkloadSweep } from '@/lib/physics/autoTuneSweep';
import { COOLING_COOLANT_LIMIT_C, COOLING_TARGETS } from '@/lib/physics/coolingComparison';
import { ActivityIcon, GaugeIcon, ThermometerIcon, WindIcon } from './Icons';

const SENSOR_LIMIT_BY_KEY: Record<SensorKey, number> = {
  cpu: COOLING_TARGETS[0][2],
  hotspot: COOLING_TARGETS[1][2],
  edge: COOLING_TARGETS[2][2],
  vram: COOLING_TARGETS[3][2],
  ssd: COOLING_TARGETS[4][2],
  dimm1: COOLING_TARGETS[5][2],
  dimm3: COOLING_TARGETS[6][2],
};

function safeRange(vals: number[], pad = 0.4, minSpan = 0.8): { min: number; max: number; span: number } {
  const finite = vals.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return { min: 0, max: 100, span: 100 };
  const lo = Math.min(...finite) - pad;
  const hi = Math.max(...finite) + pad;
  const span = Math.max(minSpan, hi - lo);
  return { min: lo, max: lo + span, span };
}

/* -------------------------------------------------------------------------- */
/* 1. Convergence Trajectory Chart (Score, Objective, Noise, Pass Dividers)   */
/* -------------------------------------------------------------------------- */
export function ConvergenceTrajectoryChart({
  roundLog,
  baselineScore,
}: {
  roundLog: readonly AutoTuneRoundLogSummary[];
  baselineScore?: number;
}) {
  const [showObjective, setShowObjective] = useState(true);
  const [showNoise, setShowNoise] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (roundLog.length < 2) {
    return (
      <div className="wb-autotune-empty-card">
        <GaugeIcon size={15} />
        <span>Convergence trajectory chart will appear after Round 1 completes.</span>
      </div>
    );
  }

  const W = 560;
  const H = 175;
  const padL = 44;
  const padR = showNoise ? 42 : 14;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const scoreVals = [
    ...roundLog.map((r) => r.bestRawScore),
    ...(showObjective ? roundLog.map((r) => r.bestObjective) : []),
    ...(baselineScore !== undefined ? [baselineScore] : []),
  ];
  const scoreRange = safeRange(scoreVals, 0.3, 0.8);

  const noiseVals = roundLog.map((r) => r.noiseMeanDba).filter((n): n is number => n !== undefined && Number.isFinite(n));
  const hasNoise = showNoise && noiseVals.length >= 2;
  const noiseRange = safeRange(noiseVals, 0.5, 2.0);

  const xFor = (i: number) => padL + (i / Math.max(1, roundLog.length - 1)) * plotW;
  const yScore = (v: number) => padT + (1 - (v - scoreRange.min) / scoreRange.span) * plotH;
  const yNoise = (v: number) => padT + (1 - (v - noiseRange.min) / noiseRange.span) * plotH;

  const rawPts = roundLog.map((r, i) => `${xFor(i).toFixed(1)},${yScore(r.bestRawScore).toFixed(1)}`).join(' ');
  const areaPts = `${xFor(0).toFixed(1)},${(padT + plotH).toFixed(1)} ${rawPts} ${xFor(roundLog.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`;
  const objPts = showObjective
    ? roundLog.map((r, i) => `${xFor(i).toFixed(1)},${yScore(r.bestObjective).toFixed(1)}`).join(' ')
    : '';
  const noisePts = hasNoise
    ? roundLog
        .map((r, i) => (r.noiseMeanDba !== undefined ? `${xFor(i).toFixed(1)},${yNoise(r.noiseMeanDba).toFixed(1)}` : null))
        .filter(Boolean)
        .join(' ')
    : '';
  const baseY = baselineScore !== undefined ? yScore(baselineScore) : null;

  const passBoundaries: Array<{ idx: number; pass: number }> = [];
  for (let i = 1; i < roundLog.length; i++) {
    const pPrev = roundLog[i - 1].pass ?? 1;
    const pCurr = roundLog[i].pass ?? 1;
    if (pCurr > pPrev) passBoundaries.push({ idx: i, pass: pCurr });
  }

  const activeEntry = roundLog[hoverIdx ?? roundLog.length - 1];

  return (
    <div className="wb-autotune-chart-card">
      <div className="wb-autotune-chart-head">
        <div>
          <strong>Score &amp; Noise Convergence</strong>
          <span className="wb-autotune-chart-sub">Across rounds &amp; passes</span>
        </div>
        <div className="wb-autotune-chart-controls">
          <button
            type="button"
            className={`wb-btn ${showObjective ? 'active' : ''}`}
            aria-pressed={showObjective}
            onClick={() => setShowObjective((v) => !v)}
          >
            Objective
          </button>
          <button
            type="button"
            className={`wb-btn ${showNoise ? 'active' : ''}`}
            aria-pressed={showNoise}
            onClick={() => setShowNoise((v) => !v)}
          >
            Noise dBA
          </button>
        </div>
      </div>

      <div className="wb-autotune-chart-readout">
        <span>
          <strong>{activeEntry.pass ? `P${activeEntry.pass} ` : ''}R{activeEntry.round}</strong>
        </span>
        <span>Score <strong>{activeEntry.bestRawScore.toFixed(2)}</strong></span>
        <span className={`wb-autotune-delta ${activeEntry.deltaRawScore >= 0 ? 'positive' : 'negative'}`}>
          {activeEntry.deltaRawScore >= 0 ? '+' : ''}{activeEntry.deltaRawScore.toFixed(2)}
        </span>
        <span>Obj {activeEntry.bestObjective.toFixed(2)}</span>
        {activeEntry.noiseMeanDba !== undefined && <span>{activeEntry.noiseMeanDba.toFixed(1)} dBA</span>}
        {activeEntry.minHeadroomC !== undefined && <span>{activeEntry.minHeadroomC.toFixed(1)} °C margin</span>}
        <span>σ {Math.round(activeEntry.sigma * 100)}%</span>
        <span className="wb-autotune-readout-note">{activeEntry.note}</span>
      </div>

      <div className="wb-autotune-sparkline">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`Convergence chart from ${roundLog[0].bestRawScore.toFixed(2)} to ${roundLog[roundLog.length - 1].bestRawScore.toFixed(2)}`}
        >
          {[0, 0.5, 1].map((t) => {
            const val = scoreRange.min + (1 - t) * scoreRange.span;
            const y = padT + t * plotH;
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} className="wb-autotune-spark-grid" />
                <text x={padL - 6} y={y + 3} textAnchor="end" className="wb-autotune-spark-label">
                  {val.toFixed(1)}
                </text>
                {hasNoise && (
                  <text x={W - padR + 6} y={y + 3} textAnchor="start" className="wb-autotune-spark-label-warn">
                    {(noiseRange.min + (1 - t) * noiseRange.span).toFixed(1)}
                  </text>
                )}
              </g>
            );
          })}
          {passBoundaries.map((pb) => {
            const px = xFor(pb.idx);
            return (
              <g key={pb.pass}>
                <line x1={px} y1={padT} x2={px} y2={padT + plotH} className="wb-autotune-pass-divider" />
                <text x={px + 3} y={padT + 10} className="wb-autotune-pass-tag">P{pb.pass}</text>
              </g>
            );
          })}
          {baseY !== null && (
            <line x1={padL} y1={baseY} x2={W - padR} y2={baseY} className="wb-autotune-spark-base" />
          )}
          <polygon points={areaPts} className="wb-autotune-spark-area" />
          {showObjective && <polyline points={objPts} fill="none" className="wb-autotune-spark-obj" />}
          {hasNoise && <polyline points={noisePts} fill="none" className="wb-autotune-spark-noise" />}
          <polyline points={rawPts} fill="none" className="wb-autotune-spark-line" />
          {roundLog.map((r, i) => {
            const improved = i > 0 && r.bestRawScore > roundLog[i - 1].bestRawScore + 1e-4;
            const isHovered = hoverIdx === i;
            return (
              <g key={`${r.round}-${i}`}>
                <circle
                  cx={xFor(i)}
                  cy={yScore(r.bestRawScore)}
                  r={isHovered ? 5.5 : improved || i === roundLog.length - 1 ? 4 : 2.5}
                  className={improved ? 'wb-autotune-spark-dot improved' : 'wb-autotune-spark-dot'}
                  tabIndex={0}
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onFocus={() => setHoverIdx(i)}
                >
                  <title>{`R${r.round}: ${r.bestRawScore.toFixed(2)} (${r.note})`}</title>
                </circle>
              </g>
            );
          })}
          <text x={padL} y={H - 6} className="wb-autotune-spark-label">R{roundLog[0].round}</text>
          <text x={W - padR} y={H - 6} textAnchor="end" className="wb-autotune-spark-label">
            R{roundLog[roundLog.length - 1].round}
          </text>
        </svg>
      </div>

      <div className="wb-autotune-chart-legend">
        <span><i className="wb-leg-line solid-sky" /> Raw Score</span>
        {showObjective && <span><i className="wb-leg-line dotted-purple" /> Objective</span>}
        {hasNoise && <span><i className="wb-leg-line dashed-amber" /> Mean dBA</span>}
        <span><i className="wb-leg-line dashed-muted" /> Baseline</span>
        <span><i className="wb-leg-dot green" /> New Best</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Candidate Pareto Scatter Chart (Noise dBA vs Benchmark Score)           */
/* -------------------------------------------------------------------------- */
export function CandidateParetoChart({
  points,
  bestId,
}: {
  points: readonly AutoTuneCandidatePoint[];
  bestId?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (points.length < 2) {
    return (
      <div className="wb-autotune-empty-card">
        <ActivityIcon size={15} />
        <span>Noise vs. Score Pareto scatter will populate as candidates are evaluated.</span>
      </div>
    );
  }

  const W = 560;
  const H = 205;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const noiseRange = safeRange(points.map((p) => p.noiseMeanDba), 0.6, 2.0);
  const scoreRange = safeRange(points.map((p) => p.rawScore), 0.4, 1.0);

  const xFor = (n: number) => padL + ((n - noiseRange.min) / noiseRange.span) * plotW;
  const yFor = (s: number) => padT + (1 - (s - scoreRange.min) / scoreRange.span) * plotH;

  const basePt = points.find((p) => p.isBaseline) ?? points[0];
  const bx = xFor(basePt.noiseMeanDba);
  const by = yFor(basePt.rawScore);

  // Pareto frontier (minimize noiseMeanDba, maximize rawScore)
  const sortedByNoise = [...points].sort((a, b) => a.noiseMeanDba - b.noiseMeanDba || b.rawScore - a.rawScore);
  const frontier: AutoTuneCandidatePoint[] = [];
  let maxScoreSoFar = -Infinity;
  for (const pt of sortedByNoise) {
    if (pt.rawScore > maxScoreSoFar + 1e-4) {
      frontier.push(pt);
      maxScoreSoFar = pt.rawScore;
    }
  }
  const frontierPts = frontier.map((p) => `${xFor(p.noiseMeanDba).toFixed(1)},${yFor(p.rawScore).toFixed(1)}`).join(' ');

  const bestIdx = bestId ? points.findIndex((p) => p.id === bestId) : -1;
  const activePt = points[hoverIdx ?? (bestIdx >= 0 ? bestIdx : points.length - 1)];

  return (
    <div className="wb-autotune-chart-card">
      <div className="wb-autotune-chart-head">
        <div>
          <strong>Noise vs. Score Pareto Frontier</strong>
          <span className="wb-autotune-chart-sub">{points.length} evaluated configurations</span>
        </div>
      </div>

      <div className="wb-autotune-chart-readout">
        <span>
          <strong>{activePt.isBaseline ? 'Baseline' : `P${activePt.pass} R${activePt.round}`}</strong>
        </span>
        <span className="wb-autotune-op-pill">{activePt.operator}</span>
        <span>Score <strong>{activePt.rawScore.toFixed(2)}</strong></span>
        <span>Noise <strong>{activePt.noiseMeanDba.toFixed(1)} dBA</strong></span>
        <span>Margin <strong>{activePt.minHeadroomC.toFixed(1)} °C</strong></span>
        <span className="wb-autotune-readout-note">{activePt.changeSummary}</span>
      </div>

      <div className="wb-autotune-sparkline">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Noise vs. Score Pareto scatter plot">
          {/* Win-Win Quadrant: quieter & higher score than baseline */}
          <rect
            x={padL}
            y={padT}
            width={Math.max(0, bx - padL)}
            height={Math.max(0, by - padT)}
            className="wb-autotune-pareto-zone"
          />
          {bx - padL > 75 && by - padT > 20 && (
            <text x={padL + 6} y={padT + 13} className="wb-autotune-pareto-zone-label">
              Quieter &amp; Higher Score
            </text>
          )}

          {[0, 0.5, 1].map((t) => {
            const y = padT + t * plotH;
            const sVal = scoreRange.min + (1 - t) * scoreRange.span;
            const x = padL + t * plotW;
            const nVal = noiseRange.min + t * noiseRange.span;
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} className="wb-autotune-spark-grid" />
                <text x={padL - 6} y={y + 3} textAnchor="end" className="wb-autotune-spark-label">
                  {sVal.toFixed(1)}
                </text>
                <text x={x} y={H - 6} textAnchor="middle" className="wb-autotune-spark-label">
                  {nVal.toFixed(1)} dBA
                </text>
              </g>
            );
          })}

          <line x1={bx} y1={padT} x2={bx} y2={padT + plotH} className="wb-autotune-spark-base" />
          <line x1={padL} y1={by} x2={W - padR} y2={by} className="wb-autotune-spark-base" />

          {frontier.length >= 2 && (
            <polyline points={frontierPts} fill="none" className="wb-autotune-pareto-line" />
          )}

          {points.map((pt, idx) => {
            const cx = xFor(pt.noiseMeanDba);
            const cy = yFor(pt.rawScore);
            const isBest = pt.id === bestId;
            const isBase = Boolean(pt.isBaseline);
            const headroomClass =
              pt.minHeadroomC >= 6 ? 'healthy' : pt.minHeadroomC >= 4 ? 'warn' : 'hot';
            if (isBase) {
              return (
                <polygon
                  key={`base-${idx}`}
                  points={`${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}`}
                  className="wb-autotune-pareto-base"
                  tabIndex={0}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onFocus={() => setHoverIdx(idx)}
                >
                  <title>{`Baseline: ${pt.rawScore.toFixed(2)} @ ${pt.noiseMeanDba.toFixed(1)} dBA`}</title>
                </polygon>
              );
            }
            return (
              <g key={`${pt.id}-${idx}`}>
                {isBest && <circle cx={cx} cy={cy} r={7.5} className="wb-autotune-pareto-best-ring" />}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isBest ? 4.5 : hoverIdx === idx ? 5 : 3.3}
                  className={`wb-autotune-pareto-dot ${headroomClass}${isBest ? ' best' : ''}`}
                  tabIndex={0}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onFocus={() => setHoverIdx(idx)}
                >
                  <title>{`${pt.operator}: ${pt.rawScore.toFixed(2)} @ ${pt.noiseMeanDba.toFixed(1)} dBA`}</title>
                </circle>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="wb-autotune-chart-legend">
        <span><i className="wb-leg-diamond sky" /> Baseline</span>
        <span><i className="wb-leg-dot green" /> ≥6°C margin</span>
        <span><i className="wb-leg-dot amber" /> 4–6°C</span>
        <span><i className="wb-leg-dot red" /> &lt;4°C</span>
        <span><i className="wb-leg-line solid-green" /> Pareto Frontier</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. 5-Axis Sub-Score Radar Chart                                            */
/* -------------------------------------------------------------------------- */
export function SubScoreRadarChart({
  baseline,
  tuned,
}: {
  baseline: EvaluatedCandidate;
  tuned: EvaluatedCandidate;
}) {
  const axes = [
    { key: 'thermal', label: 'Thermal' },
    { key: 'heatSoak', label: 'Heat Soak' },
    { key: 'acousticPower', label: 'Acoustic' },
    { key: 'airflowDust', label: 'Airflow' },
    { key: 'stability', label: 'Stability' },
  ] as const;

  const W = 320;
  const H = 250;
  const cx = W / 2;
  const cy = H / 2 + 6;
  const R = 76;

  const angleFor = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
  const ptFor = (i: number, val: number) => {
    const r = (Math.max(0, Math.min(100, val)) / 100) * R;
    const a = angleFor(i);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  };

  const polyFor = (cand: EvaluatedCandidate) =>
    axes
      .map((ax, i) => {
        const [x, y] = ptFor(i, cand.result.subScores[ax.key]);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="wb-autotune-chart-card">
      <div className="wb-autotune-chart-head">
        <div>
          <strong>5-Axis Balance Radar</strong>
          <span className="wb-autotune-chart-sub">Original vs. Tuned sub-scores</span>
        </div>
      </div>

      <div className="wb-autotune-sparkline" style={{ padding: 4 }}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="5-axis sub-score radar chart">
          {[25, 50, 75, 100].map((ring) => {
            const pts = axes
              .map((_, i) => {
                const [x, y] = ptFor(i, ring);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ');
            return <polygon key={ring} points={pts} className="wb-autotune-radar-ring" />;
          })}
          {axes.map((ax, i) => {
            const [xOuter, yOuter] = ptFor(i, 100);
            const [lx, ly] = ptFor(i, 126);
            const bVal = baseline.result.subScores[ax.key];
            const tVal = tuned.result.subScores[ax.key];
            const delta = tVal - bVal;
            return (
              <g key={ax.key}>
                <line x1={cx} y1={cy} x2={xOuter} y2={yOuter} className="wb-autotune-radar-axis" />
                <text x={lx} y={ly - 4} textAnchor="middle" className="wb-autotune-radar-label">
                  {ax.label}
                </text>
                <text x={lx} y={ly + 8} textAnchor="middle" className="wb-autotune-radar-val">
                  {tVal.toFixed(0)} ({delta >= 0 ? '+' : ''}{delta.toFixed(1)})
                </text>
              </g>
            );
          })}
          <polygon points={polyFor(baseline)} className="wb-autotune-radar-orig" />
          <polygon points={polyFor(tuned)} className="wb-autotune-radar-tuned" />
          {axes.map((ax, i) => {
            const [x, y] = ptFor(i, tuned.result.subScores[ax.key]);
            return <circle key={ax.key} cx={x} cy={y} r={3.2} className="wb-autotune-radar-dot" />;
          })}
        </svg>
      </div>

      <div className="wb-autotune-chart-legend">
        <span><i className="wb-leg-line dashed-muted" /> Original</span>
        <span><i className="wb-leg-line solid-sky" /> Auto-Tuned</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Peak Temperature & Headroom Bullet Chart                                */
/* -------------------------------------------------------------------------- */
export function PeakTempHeadroomChart({
  baseline,
  tuned,
  thermalLimits,
}: {
  baseline: EvaluatedCandidate;
  tuned: EvaluatedCandidate;
  thermalLimits?: Partial<Record<keyof typeof SENSOR_LIMIT_BY_KEY | 'coolant', number>>;
}) {
  const lim = (key: keyof typeof SENSOR_LIMIT_BY_KEY | 'coolant', fallback: number) =>
    thermalLimits?.[key] ?? fallback;
  const rows: Array<{ key: string; label: string; limit: number; orig: number; next: number }> = [
    { key: 'cpu', label: 'CPU', limit: lim('cpu', SENSOR_LIMIT_BY_KEY.cpu), orig: baseline.result.peakTemps.cpu, next: tuned.result.peakTemps.cpu },
    { key: 'hotspot', label: 'GPU Hotspot', limit: lim('hotspot', SENSOR_LIMIT_BY_KEY.hotspot), orig: baseline.result.peakTemps.hotspot, next: tuned.result.peakTemps.hotspot },
    { key: 'edge', label: 'GPU Edge', limit: lim('edge', SENSOR_LIMIT_BY_KEY.edge), orig: baseline.result.peakTemps.edge, next: tuned.result.peakTemps.edge },
    { key: 'vram', label: 'GPU VRAM', limit: lim('vram', SENSOR_LIMIT_BY_KEY.vram), orig: baseline.result.peakTemps.vram, next: tuned.result.peakTemps.vram },
    { key: 'ssd', label: 'SSD', limit: lim('ssd', SENSOR_LIMIT_BY_KEY.ssd), orig: baseline.result.peakTemps.ssd, next: tuned.result.peakTemps.ssd },
    { key: 'dimm', label: 'DIMM', limit: lim('dimm1', SENSOR_LIMIT_BY_KEY.dimm1), orig: baseline.result.peakTemps.dimm, next: tuned.result.peakTemps.dimm },
    { key: 'coolant', label: 'AIO Coolant', limit: lim('coolant', COOLING_COOLANT_LIMIT_C), orig: baseline.result.peakTemps.coolant, next: tuned.result.peakTemps.coolant },
  ];

  return (
    <div className="wb-autotune-chart-card">
      <div className="wb-autotune-chart-head">
        <div>
          <strong>Peak Temperatures &amp; Thermal Margin</strong>
          <span className="wb-autotune-chart-sub">Tick = Original · Bar = Tuned</span>
        </div>
      </div>

      <div className="wb-autotune-temp-list">
        {rows.map((r) => {
          const minT = 20;
          const span = Math.max(10, r.limit - minT);
          const origPct = Math.max(0, Math.min(100, ((r.orig - minT) / span) * 100));
          const nextPct = Math.max(0, Math.min(100, ((r.next - minT) / span) * 100));
          const dangerPct = Math.max(0, ((r.limit - 5 - minT) / span) * 100);
          const margin = r.limit - r.next;
          const delta = r.next - r.orig;
          const status = margin >= 6 ? 'healthy' : margin >= 3 ? 'warn' : 'hot';
          return (
            <div key={r.key} className="wb-autotune-temp-bar-row">
              <div className="wb-autotune-temp-meta">
                <span><strong>{r.label}</strong> <small>/{r.limit}°C</small></span>
                <span className="wb-autotune-temp-nums">
                  {r.orig.toFixed(1)}° → <strong>{r.next.toFixed(1)}°</strong>
                  <span className={`wb-autotune-delta ${delta <= 0 ? 'positive' : 'negative'}`}>
                    {' '}({delta > 0 ? '+' : ''}{delta.toFixed(1)})
                  </span>
                  <span className={`wb-autotune-margin-tag ${status}`}>
                    {margin >= 0 ? '+' : ''}{margin.toFixed(1)}° left
                  </span>
                </span>
              </div>
              <div className="wb-autotune-temp-track" aria-label={`${r.label}: ${r.next.toFixed(1)} of ${r.limit} °C`}>
                <div className="wb-autotune-temp-danger" style={{ left: `${dangerPct}%`, right: 0 }} />
                <div className={`wb-autotune-temp-fill ${status}`} style={{ width: `${nextPct}%` }} />
                <div className="wb-autotune-temp-orig-tick" style={{ left: `${origPct}%` }} title={`Original: ${r.orig.toFixed(1)} °C`} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. RPM Sweep Diminishing-Returns & Sweet-Spot Chart                        */
/* -------------------------------------------------------------------------- */
export function RpmSweepCurveChart({
  banks,
  liveBanks,
}: {
  banks?: readonly BankRpmAnalysis[];
  liveBanks?: readonly BankWorkloadSweep[];
}) {
  const bankKeys = useMemo(() => {
    if (banks && banks.length > 0) return banks.map((b) => b.bank);
    if (liveBanks && liveBanks.length > 0) return [...new Set(liveBanks.map((b) => b.bank))];
    return [] as ControlKey[];
  }, [banks, liveBanks]);

  const [selectedBank, setSelectedBank] = useState<ControlKey | null>(null);
  const [workload, setWorkload] = useState<'gaming' | 'combined'>('gaming');
  const [showNoise, setShowNoise] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const activeBank = selectedBank && bankKeys.includes(selectedBank) ? selectedBank : bankKeys[0];
  const sweep: BankWorkloadSweep | null = useMemo(() => {
    if (!activeBank) return null;
    if (banks && banks.length > 0) {
      const b = banks.find((x) => x.bank === activeBank);
      return (workload === 'combined' ? b?.combinedSweep : b?.gamingSweep) ?? b?.gamingSweep ?? b?.combinedSweep ?? null;
    }
    if (liveBanks && liveBanks.length > 0) {
      return (
        liveBanks.find((x) => x.bank === activeBank && x.workload === workload) ??
        liveBanks.find((x) => x.bank === activeBank) ??
        null
      );
    }
    return null;
  }, [activeBank, banks, liveBanks, workload]);

  if (!sweep || sweep.points.length < 2) {
    return (
      <div className="wb-autotune-empty-card">
        <WindIcon size={15} />
        <span>RPM sweep chart will appear as soon as the first bank sweep finishes.</span>
      </div>
    );
  }

  const W = 560;
  const H = 200;
  const padL = 42;
  const padR = 44;
  const padT = 18;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const pts = sweep.points;
  const focusTemps = pts.map((p) => bankFocusTemp(sweep.bank, p.temps));
  const minD = pts[0].duty;
  const maxD = Math.max(minD + 1, pts[pts.length - 1].duty);
  const scoreRange = safeRange(pts.map((p) => p.score), 0.5, 1.5);
  const tempRange = safeRange(focusTemps, 0.8, 2.5);
  const noiseRange = safeRange(pts.map((p) => p.noiseDba), 1.0, 4.0);

  const xFor = (d: number) => padL + ((d - minD) / (maxD - minD)) * plotW;
  const yScore = (s: number) => padT + (1 - (s - scoreRange.min) / scoreRange.span) * plotH;
  const yTemp = (t: number) => padT + (1 - (t - tempRange.min) / tempRange.span) * plotH;
  const yNoise = (n: number) => padT + (1 - (n - noiseRange.min) / noiseRange.span) * plotH;

  const scoreLine = pts.map((p) => `${xFor(p.duty).toFixed(1)},${yScore(p.score).toFixed(1)}`).join(' ');
  const tempLine = pts.map((p, i) => `${xFor(p.duty).toFixed(1)},${yTemp(focusTemps[i]).toFixed(1)}`).join(' ');
  const noiseLine = pts.map((p) => `${xFor(p.duty).toFixed(1)},${yNoise(p.noiseDba).toFixed(1)}`).join(' ');

  const optX = xFor(sweep.optimalDuty);
  const kneeX = xFor(sweep.kneeDuty);
  const baseX = xFor(Math.max(minD, Math.min(maxD, sweep.baselineDuty)));

  const activeIdx = hoverIdx !== null && hoverIdx < pts.length ? hoverIdx : sweep.optimalIndex;
  const activePt = pts[activeIdx];
  const activeStep = activeIdx > 0 ? sweep.steps[activeIdx - 1] : null;

  return (
    <div className="wb-autotune-chart-card">
      <div className="wb-autotune-chart-head">
        <div className="wb-autotune-chart-controls">
          {bankKeys.map((b) => (
            <button
              key={b}
              type="button"
              className={`wb-btn ${activeBank === b ? 'active' : ''}`}
              onClick={() => {
                setSelectedBank(b);
                setHoverIdx(null);
              }}
            >
              {b}
            </button>
          ))}
        </div>
        <div className="wb-autotune-chart-controls">
          <button
            type="button"
            className={`wb-btn ${workload === 'gaming' ? 'active' : ''}`}
            onClick={() => setWorkload('gaming')}
          >
            1440p Gaming
          </button>
          <button
            type="button"
            className={`wb-btn ${workload === 'combined' ? 'active' : ''}`}
            onClick={() => setWorkload('combined')}
          >
            Combined
          </button>
          <button
            type="button"
            className={`wb-btn ${showNoise ? 'active' : ''}`}
            onClick={() => setShowNoise((v) => !v)}
          >
            dBA
          </button>
        </div>
      </div>

      <div className="wb-autotune-chart-readout">
        <span><strong>{activePt.duty}%</strong> ({Math.round(activePt.rpm)} RPM)</span>
        <span>Score <strong>{activePt.score.toFixed(2)}</strong></span>
        <span>Focus <strong>{focusTemps[activeIdx].toFixed(1)} °C</strong></span>
        {activeStep && (
          <span>{activeStep.tempDropPer100Rpm.toFixed(2)} °C/100 RPM</span>
        )}
        <span>{activePt.noiseDba.toFixed(1)} dBA</span>
        <span>{activePt.powerW.toFixed(1)} W</span>
        <span>Neg {activePt.negativePressurePa.toFixed(3)} Pa</span>
      </div>

      <div className="wb-autotune-sparkline">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`RPM sweep chart for ${sweep.bank}`}>
          {sweep.hasBadDiminishingReturns && kneeX < W - padR && (
            <rect
              x={kneeX}
              y={padT}
              width={Math.max(0, W - padR - kneeX)}
              height={plotH}
              className="wb-autotune-sweep-dr-zone"
            />
          )}
          {[0, 0.5, 1].map((t) => {
            const y = padT + t * plotH;
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} className="wb-autotune-spark-grid" />
                <text x={padL - 6} y={y + 3} textAnchor="end" className="wb-autotune-spark-label">
                  {(scoreRange.min + (1 - t) * scoreRange.span).toFixed(1)}
                </text>
                <text x={W - padR + 6} y={y + 3} textAnchor="start" className="wb-autotune-spark-label-orange">
                  {(tempRange.min + (1 - t) * tempRange.span).toFixed(1)}°
                </text>
              </g>
            );
          })}

          <line x1={baseX} y1={padT} x2={baseX} y2={padT + plotH} className="wb-autotune-spark-base" />
          <text x={baseX} y={padT + 10} textAnchor="middle" className="wb-autotune-sweep-tag-base">Base</text>

          <line x1={optX} y1={padT} x2={optX} y2={padT + plotH} className="wb-autotune-sweep-opt-line" />
          <text x={optX} y={padT + 21} textAnchor="middle" className="wb-autotune-sweep-tag-opt">Sweet</text>

          {sweep.hasBadDiminishingReturns && (
            <>
              <line x1={kneeX} y1={padT} x2={kneeX} y2={padT + plotH} className="wb-autotune-sweep-knee-line" />
              <text x={kneeX} y={padT + 10} textAnchor="middle" className="wb-autotune-sweep-tag-knee">Knee</text>
            </>
          )}

          {showNoise && <polyline points={noiseLine} fill="none" className="wb-autotune-spark-noise" />}
          <polyline points={tempLine} fill="none" className="wb-autotune-sweep-temp-line" />
          <polyline points={scoreLine} fill="none" className="wb-autotune-spark-line" />

          {pts.map((pt, i) => (
            <g key={pt.duty}>
              <circle
                cx={xFor(pt.duty)}
                cy={yScore(pt.score)}
                r={hoverIdx === i || i === sweep.optimalIndex ? 4.5 : 3}
                className={i === sweep.optimalIndex ? 'wb-autotune-spark-dot improved' : 'wb-autotune-spark-dot'}
                tabIndex={0}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                onFocus={() => setHoverIdx(i)}
              >
                <title>{`${pt.duty}% (${Math.round(pt.rpm)} RPM): Score ${pt.score.toFixed(2)}`}</title>
              </circle>
              <text x={xFor(pt.duty)} y={H - 6} textAnchor="middle" className="wb-autotune-spark-label">
                {pt.duty}%
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="wb-autotune-chart-legend">
        <span><i className="wb-leg-line solid-sky" /> Score</span>
        <span><i className="wb-leg-line dashed-orange" /> Focus °C</span>
        {showNoise && <span><i className="wb-leg-line dashed-amber" /> Noise dBA</span>}
        <span><i className="wb-leg-line solid-green" /> Sweet Spot ({sweep.optimalDuty}%)</span>
        {sweep.hasBadDiminishingReturns && <span><i className="wb-leg-line dashed-amber" /> Knee ({sweep.kneeDuty}%)</span>}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Before vs. After Fan Curve Diff Overlay Chart                           */
/* -------------------------------------------------------------------------- */
export function CurveDiffOverlayChart({
  baseProfile,
  tunedProfile,
}: {
  baseProfile: ProfileDefinition;
  tunedProfile: ProfileDefinition;
}) {
  const baseGraphs = useMemo(
    () => baseProfile.curves.filter((c): c is GraphSpec => c.kind === 'graph'),
    [baseProfile],
  );
  const tunedByName = useMemo(
    () => new Map(tunedProfile.curves.map((c) => [c.name, c])),
    [tunedProfile],
  );
  const changedNames = useMemo(() => {
    const out: string[] = [];
    for (const bg of baseGraphs) {
      const tg = tunedByName.get(bg.name);
      if (
        tg?.kind === 'graph' &&
        tg.points.some((p, i) => !bg.points[i] || p[0] !== bg.points[i][0] || p[1] !== bg.points[i][1])
      ) {
        out.push(bg.name);
      }
    }
    return out;
  }, [baseGraphs, tunedByName]);

  const selectable = changedNames.length > 0 ? changedNames : baseGraphs.map((g) => g.name);
  const [selectedName, setSelectedName] = useState<string>('');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const activeName = selectable.includes(selectedName) ? selectedName : selectable[0];
  const baseCurve = baseGraphs.find((g) => g.name === activeName);
  const tunedCurve = activeName ? (tunedByName.get(activeName) as GraphSpec | undefined) : undefined;

  if (!baseCurve || !tunedCurve || tunedCurve.kind !== 'graph') {
    return (
      <div className="wb-autotune-empty-card">
        <ThermometerIcon size={15} />
        <span>No graph curves available to overlay.</span>
      </div>
    );
  }

  const W = 540;
  const H = 190;
  const padL = 38;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const limitT = SENSOR_LIMIT_BY_KEY[baseCurve.sensor];
  const minT = Math.min(20, baseCurve.points[0][0], tunedCurve.points[0][0]);
  const maxT = Math.max(limitT + 3, baseCurve.points.at(-1)![0], tunedCurve.points.at(-1)![0]);

  const xFor = (t: number) => padL + ((t - minT) / Math.max(1, maxT - minT)) * plotW;
  const yFor = (d: number) => padT + (1 - Math.max(0, Math.min(100, d)) / 100) * plotH;

  const origPts = baseCurve.points.map(([t, d]) => `${xFor(t).toFixed(1)},${yFor(d).toFixed(1)}`).join(' ');
  const tunedPts = tunedCurve.points.map(([t, d]) => `${xFor(t).toFixed(1)},${yFor(d).toFixed(1)}`).join(' ');
  const deltaPoly = [
    ...tunedCurve.points.map(([t, d]) => `${xFor(t).toFixed(1)},${yFor(d).toFixed(1)}`),
    ...[...baseCurve.points].reverse().map(([t, d]) => `${xFor(t).toFixed(1)},${yFor(d).toFixed(1)}`),
  ].join(' ');

  const ptIdx = hoverIdx !== null && hoverIdx < tunedCurve.points.length ? hoverIdx : Math.min(1, tunedCurve.points.length - 1);
  const origPt = baseCurve.points[ptIdx] ?? tunedCurve.points[ptIdx];
  const tunedPt = tunedCurve.points[ptIdx];

  return (
    <div className="wb-autotune-chart-card">
      <div className="wb-autotune-chart-head">
        <div>
          <strong>Fan Curve Before vs. After</strong>
          <span className="wb-autotune-chart-sub">
            {changedNames.length > 0 ? `${changedNames.length} modified curves` : 'No curve changes yet'}
          </span>
        </div>
        <select
          className="wb-select"
          aria-label="Select fan curve to compare"
          value={activeName}
          onChange={(e) => {
            setSelectedName(e.target.value);
            setHoverIdx(null);
          }}
        >
          {selectable.map((name) => (
            <option key={name} value={name}>
              {name}{changedNames.includes(name) ? ' (modified)' : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="wb-autotune-chart-readout">
        <span>Sensor <strong>{baseCurve.sensor.toUpperCase()}</strong> (limit {limitT}°C)</span>
        <span>Point #{ptIdx + 1}:</span>
        <span>Orig <strong>{origPt[0]}°C → {origPt[1]}%</strong></span>
        <span>Tuned <strong>{tunedPt[0]}°C → {tunedPt[1]}%</strong></span>
        <span className={`wb-autotune-delta ${tunedPt[1] <= origPt[1] ? 'positive' : 'negative'}`}>
          {tunedPt[1] - origPt[1] >= 0 ? '+' : ''}{(tunedPt[1] - origPt[1]).toFixed(1)}%
        </span>
      </div>

      <div className="wb-autotune-sparkline">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Curve overlay for ${activeName}`}>
          {[0, 25, 50, 75, 100].map((d) => {
            const y = yFor(d);
            return (
              <g key={d}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} className="wb-autotune-spark-grid" />
                <text x={padL - 6} y={y + 3} textAnchor="end" className="wb-autotune-spark-label">
                  {d}%
                </text>
              </g>
            );
          })}
          {[20, 40, 60, 80, 100].filter((t) => t >= minT && t <= maxT).map((t) => (
            <text key={t} x={xFor(t)} y={H - 6} textAnchor="middle" className="wb-autotune-spark-label">
              {t}°
            </text>
          ))}
          <line x1={xFor(limitT)} y1={padT} x2={xFor(limitT)} y2={padT + plotH} className="wb-autotune-sweep-knee-line" />
          <polygon points={deltaPoly} className="wb-autotune-curve-delta-fill" />
          <polyline points={origPts} fill="none" className="wb-autotune-curve-orig" />
          <polyline points={tunedPts} fill="none" className="wb-autotune-curve-tuned" />
          {baseCurve.points.map(([t, d], i) => (
            <circle key={`o-${i}`} cx={xFor(t)} cy={yFor(d)} r={2.8} className="wb-autotune-curve-orig-dot" />
          ))}
          {tunedCurve.points.map(([t, d], i) => (
            <circle
              key={`t-${i}`}
              cx={xFor(t)}
              cy={yFor(d)}
              r={hoverIdx === i ? 5 : 3.5}
              className="wb-autotune-curve-tuned-dot"
              tabIndex={0}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              onFocus={() => setHoverIdx(i)}
            >
              <title>{`${t}°C → ${d}%`}</title>
            </circle>
          ))}
        </svg>
      </div>

      <div className="wb-autotune-chart-legend">
        <span><i className="wb-leg-line dashed-muted" /> Original</span>
        <span><i className="wb-leg-line solid-green" /> Auto-Tuned</span>
        <span><i className="wb-leg-line dashed-amber" /> Sensor Limit ({limitT}°C)</span>
      </div>
    </div>
  );
}
