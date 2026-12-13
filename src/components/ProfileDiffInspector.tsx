'use client';

import React, { memo, useMemo, useState } from 'react';
import {
  CONTROL_KEYS,
  type ControlKey,
  type CurvePoint,
  type CurveSpec,
  type GraphSpec,
  type ProfileDefinition,
  type TriggerSpec,
} from '@/lib/fanProfiles';
import {
  CONTROL_LABELS,
  CONTROL_SHORT_LABELS,
  SENSOR_LABEL_BY_KEY,
  SENSOR_LIMIT_BY_KEY,
  buildProfileDiffTextReport,
  comparePointCurves,
  compareProfiles,
  filterCurveDiffs,
  mixOperationLabel,
  type ControlDiffEntry,
  type CurveDiffItem,
  type DiffStatus,
  type GraphDiffBand,
  type ProfileComparisonModel,
  type ProfileDiffFilter,
} from '@/lib/profileDiff';
import { CopyIcon } from './Icons';

export interface SelectableProfileOption {
  id: string;
  label: string;
  profile: ProfileDefinition;
}

export interface ProfileDiffInspectorProps {
  profileA: ProfileDefinition;
  profileB: ProfileDefinition;
  labelA?: string;
  labelB?: string;
  statusNote?: string;
  selectableProfiles?: ReadonlyArray<SelectableProfileOption>;
  selectedIdA?: string;
  selectedIdB?: string;
  onChangeIdA?: (id: string) => void;
  onChangeIdB?: (id: string) => void;
  onSwapProfiles?: () => void;
}

type InspectorViewMode = 'all' | 'graph' | 'table' | 'text';

const STATUS_BADGE_TEXT: Record<DiffStatus, string> = {
  changed: 'Modified',
  added: 'Added in B',
  removed: 'Removed in B',
  'kind-changed': 'Type Changed',
  unchanged: 'Same',
};

function formatDeltaNumber(delta: number | undefined | null, unit = ''): string {
  if (delta === undefined || delta === null || Math.abs(delta) < 1e-6) return '0' + unit;
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta}${unit}`;
}

function deltaToneClass(delta: number | null | undefined): string {
  if (delta === null || delta === undefined || Math.abs(delta) < 1e-6) return '';
  return delta > 0 ? 'wb-pdiff-delta-up' : 'wb-pdiff-delta-down';
}

function formatCurveBrief(curve: CurveSpec | null): string {
  if (!curve) return '—';
  switch (curve.kind) {
    case 'graph':
      return `${SENSOR_LABEL_BY_KEY[curve.sensor]} · ${curve.points.map(([t, d]) => `${t}°→${d}%`).join(', ')}`;
    case 'trigger':
      return `${SENSOR_LABEL_BY_KEY[curve.sensor]} · ${curve.idleTemp}°/${curve.idleSpeed}% → ${curve.loadTemp}°/${curve.loadSpeed}%`;
    case 'flat':
      return `${curve.percent}%`;
    case 'mix':
      return `${mixOperationLabel(curve.operation)}(${curve.children.join(', ')})`;
  }
}

/* -------------------------------------------------------------------------- */
/* Shared Graph SVG Renderer (used by Cards, Zoom Focus, and GPU Curve)       */
/* -------------------------------------------------------------------------- */
function PointCurveOverlaySvg({
  pointsA,
  pointsB,
  diffBands,
  limitTemp,
  minT,
  maxT,
  width,
  height,
  hoverTemp,
  onHoverTemp,
  ariaLabel,
  large = false,
}: {
  pointsA: readonly CurvePoint[] | null;
  pointsB: readonly CurvePoint[] | null;
  diffBands: readonly GraphDiffBand[];
  limitTemp?: number;
  minT: number;
  maxT: number;
  width: number;
  height: number;
  hoverTemp: number | null;
  onHoverTemp: (tempC: number | null) => void;
  ariaLabel: string;
  large?: boolean;
}) {
  const padL = large ? 42 : 34;
  const padR = large ? 16 : 12;
  const padT = large ? 16 : 12;
  const padB = large ? 28 : 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const domainMinT = Math.min(20, minT);
  const domainMaxT = Math.max(limitTemp !== undefined ? limitTemp + 4 : 95, maxT);
  const spanT = Math.max(1, domainMaxT - domainMinT);

  const xFor = (t: number) => padL + ((t - domainMinT) / spanT) * plotW;
  const yFor = (d: number) => padT + (1 - Math.max(0, Math.min(100, d)) / 100) * plotH;

  const polyStr = (pts: readonly CurvePoint[] | null) =>
    pts ? pts.map(([t, d]) => `${xFor(t).toFixed(1)},${yFor(d).toFixed(1)}`).join(' ') : '';

  const tempTicks = [20, 40, 60, 80, 100].filter((t) => t >= domainMinT && t <= domainMaxT);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} className="wb-pdiff-svg">
      {[0, 25, 50, 75, 100].map((d) => {
        const y = yFor(d);
        return (
          <g key={d}>
            <line x1={padL} y1={y} x2={width - padR} y2={y} className="wb-autotune-spark-grid" />
            <text x={padL - 5} y={y + 3} textAnchor="end" className="wb-autotune-spark-label">
              {d}%
            </text>
          </g>
        );
      })}
      {tempTicks.map((t) => (
        <g key={t}>
          <line x1={xFor(t)} y1={padT} x2={xFor(t)} y2={padT + plotH} className="wb-autotune-spark-grid" />
          <text x={xFor(t)} y={height - 6} textAnchor="middle" className="wb-autotune-spark-label">
            {t}°
          </text>
        </g>
      ))}
      {limitTemp !== undefined && limitTemp >= domainMinT && limitTemp <= domainMaxT && (
        <line
          x1={xFor(limitTemp)}
          y1={padT}
          x2={xFor(limitTemp)}
          y2={padT + plotH}
          className="wb-autotune-sweep-knee-line"
        />
      )}

      {diffBands.map((band, idx) => (
        <polygon
          key={idx}
          points={band.points.map(([t, d]) => `${xFor(t).toFixed(1)},${yFor(d).toFixed(1)}`).join(' ')}
          className={band.polarity === 'higher' ? 'wb-pdiff-band-higher' : 'wb-pdiff-band-lower'}
        />
      ))}

      {pointsA && pointsA.length >= 2 && (
        <polyline points={polyStr(pointsA)} fill="none" className="wb-autotune-curve-orig" />
      )}
      {pointsB && pointsB.length >= 2 && (
        <polyline points={polyStr(pointsB)} fill="none" className="wb-autotune-curve-tuned" />
      )}

      {hoverTemp !== null && (
        <line
          x1={xFor(hoverTemp)}
          y1={padT}
          x2={xFor(hoverTemp)}
          y2={padT + plotH}
          className="wb-pdiff-hover-line"
        />
      )}

      {pointsA?.map(([t, d], i) => (
        <circle
          key={`a-${i}`}
          cx={xFor(t)}
          cy={yFor(d)}
          r={hoverTemp === t ? 4.5 : large ? 3.5 : 2.6}
          className="wb-autotune-curve-orig-dot"
          tabIndex={0}
          onMouseEnter={() => onHoverTemp(t)}
          onMouseLeave={() => onHoverTemp(null)}
          onFocus={() => onHoverTemp(t)}
          onBlur={() => onHoverTemp(null)}
        >
          <title>{`Profile A: ${t}°C → ${d}%`}</title>
        </circle>
      ))}
      {pointsB?.map(([t, d], i) => (
        <circle
          key={`b-${i}`}
          cx={xFor(t)}
          cy={yFor(d)}
          r={hoverTemp === t ? 5.2 : large ? 4.2 : 3.2}
          className="wb-autotune-curve-tuned-dot"
          tabIndex={0}
          onMouseEnter={() => onHoverTemp(t)}
          onMouseLeave={() => onHoverTemp(null)}
          onFocus={() => onHoverTemp(t)}
          onBlur={() => onHoverTemp(null)}
        >
          <title>{`Profile B: ${t}°C → ${d}%`}</title>
        </circle>
      ))}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Controls Duty Range & Adrenalin GPU Curve Overview                         */
/* -------------------------------------------------------------------------- */
function ControlRangeOverviewSvg({ controls }: { controls: readonly ControlDiffEntry[] }) {
  const active = controls.filter((c) => c.status !== 'disabled-both');
  const rowH = 34;
  const W = 520;
  const H = Math.max(80, active.length * rowH + 28);
  const padL = 78;
  const padR = 16;
  const plotW = W - padL - padR;
  const xFor = (pct: number) => padL + (Math.max(0, Math.min(100, pct)) / 100) * plotW;

  return (
    <div className="wb-autotune-chart-card">
      <div className="wb-autotune-chart-head">
        <div>
          <strong>Control Duty Ranges &amp; Start Thresholds</strong>
          <span className="wb-autotune-chart-sub">Top bar = Profile A · Bottom bar = Profile B</span>
        </div>
      </div>
      <div className="wb-autotune-sparkline">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Control duty range comparison">
          {[0, 25, 50, 75, 100].map((pct) => (
            <g key={pct}>
              <line x1={xFor(pct)} y1={8} x2={xFor(pct)} y2={H - 18} className="wb-autotune-spark-grid" />
              <text x={xFor(pct)} y={H - 5} textAnchor="middle" className="wb-autotune-spark-label">
                {pct}%
              </text>
            </g>
          ))}
          {active.map((ctrl, idx) => {
            const y = 14 + idx * rowH;
            const a = ctrl.a;
            const b = ctrl.b;
            return (
              <g key={ctrl.bank}>
                <text x={padL - 8} y={y + 14} textAnchor="end" className="wb-pdiff-svg-label">
                  {ctrl.shortLabel}
                </text>
                {a && (
                  <g>
                    <rect
                      x={xFor(a.minPercent)}
                      y={y + 2}
                      width={Math.max(2, xFor(a.maxPercent) - xFor(a.minPercent))}
                      height={7}
                      rx={2}
                      className="wb-pdiff-bar-a"
                    />
                    <line x1={xFor(a.startPercent)} y1={y} x2={xFor(a.startPercent)} y2={y + 11} className="wb-pdiff-tick-a" />
                  </g>
                )}
                {b && (
                  <g>
                    <rect
                      x={xFor(b.minPercent)}
                      y={y + 12}
                      width={Math.max(2, xFor(b.maxPercent) - xFor(b.minPercent))}
                      height={7}
                      rx={2}
                      className="wb-pdiff-bar-b"
                    />
                    <line x1={xFor(b.startPercent)} y1={y + 10} x2={xFor(b.startPercent)} y2={y + 21} className="wb-pdiff-tick-b" />
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function AdrenalinGpuOverviewCard({ model }: { model: ProfileComparisonModel }) {
  const [hoverTemp, setHoverTemp] = useState<number | null>(null);
  const geom = useMemo(
    () => comparePointCurves(model.hardware.gpuCurveA, model.hardware.gpuCurveB),
    [model.hardware.gpuCurveA, model.hardware.gpuCurveB],
  );

  return (
    <div className="wb-autotune-chart-card">
      <div className="wb-autotune-chart-head">
        <div>
          <strong>Adrenalin GPU Curve (Hotspot)</strong>
          <span className="wb-autotune-chart-sub">
            {model.hardware.gpuCurveChanged ? `Max ${formatDeltaNumber(geom.maxSignedDutyDiff, '%')}` : 'Identical'}
          </span>
        </div>
        <span className={`wb-pdiff-status ${model.hardware.gpuCurveChanged ? 'changed' : 'unchanged'}`}>
          {model.hardware.gpuCurveChanged ? 'Modified' : 'Same'}
        </span>
      </div>
      <div className="wb-autotune-sparkline">
        <PointCurveOverlaySvg
          pointsA={model.hardware.gpuCurveA}
          pointsB={model.hardware.gpuCurveB}
          diffBands={geom.diffBands}
          limitTemp={SENSOR_LIMIT_BY_KEY.hotspot}
          minT={geom.minT}
          maxT={geom.maxT}
          width={420}
          height={146}
          hoverTemp={hoverTemp}
          onHoverTemp={setHoverTemp}
          ariaLabel="Adrenalin GPU curve comparison"
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Zoomed Focus Curve Overlay Card                                            */
/* -------------------------------------------------------------------------- */
function FocusedGraphCurveCard({
  item,
  labelA,
  labelB,
  onClose,
}: {
  item: CurveDiffItem;
  labelA: string;
  labelB: string;
  onClose: () => void;
}) {
  const [hoverTemp, setHoverTemp] = useState<number | null>(null);
  const gd = item.graphDiff;
  if (!gd) return null;

  const ptsA = item.a?.kind === 'graph' ? item.a.points : null;
  const ptsB = item.b?.kind === 'graph' ? item.b.points : null;
  const activeRow =
    gd.knotRows.find((r) => r.tempC === hoverTemp) ??
    gd.knotRows.find((r) => r.tempC === gd.maxDiffTempC) ??
    gd.knotRows[0];

  return (
    <div className="wb-autotune-chart-card wb-pdiff-focus-card">
      <div className="wb-autotune-chart-head">
        <div>
          <strong>Zoomed Curve: {item.name}</strong>
          <span className="wb-autotune-chart-sub">
            {item.primarySensor ? `${SENSOR_LABEL_BY_KEY[item.primarySensor]} (limit ${SENSOR_LIMIT_BY_KEY[item.primarySensor]}°C)` : ''}
            {item.banks.length > 0 ? ` · ${item.banks.map((b) => CONTROL_SHORT_LABELS[b]).join(', ')}` : ''}
          </span>
        </div>
        <div className="wb-autotune-chart-controls">
          <span className={`wb-pdiff-status ${item.status}`}>{STATUS_BADGE_TEXT[item.status]}</span>
          <button type="button" className="wb-btn wb-btn-xs" onClick={onClose}>
            Close Zoom
          </button>
        </div>
      </div>

      {activeRow && (
        <div className="wb-autotune-chart-readout">
          <span>Temp <strong>{activeRow.tempC}°C</strong></span>
          <span>A ({labelA}): <strong>{activeRow.dutyA !== null ? `${activeRow.dutyA}%` : '—'}</strong>{activeRow.rpmA !== null ? ` (${activeRow.rpmA} RPM)` : ''}</span>
          <span>B ({labelB}): <strong>{activeRow.dutyB !== null ? `${activeRow.dutyB}%` : '—'}</strong>{activeRow.rpmB !== null ? ` (${activeRow.rpmB} RPM)` : ''}</span>
          {activeRow.deltaDuty !== null && (
            <span className={deltaToneClass(activeRow.deltaDuty)}>
              Δ {formatDeltaNumber(activeRow.deltaDuty, '%')}
            </span>
          )}
        </div>
      )}

      <div className="wb-pdiff-focus-layout">
        <div className="wb-autotune-sparkline">
          <PointCurveOverlaySvg
            pointsA={ptsA}
            pointsB={ptsB}
            diffBands={gd.diffBands}
            limitTemp={item.primarySensor ? SENSOR_LIMIT_BY_KEY[item.primarySensor] : undefined}
            minT={gd.minT}
            maxT={gd.maxT}
            width={680}
            height={230}
            hoverTemp={hoverTemp}
            onHoverTemp={setHoverTemp}
            ariaLabel={`Zoomed comparison for ${item.name}`}
            large
          />
        </div>

        <div className="wb-benchmark-table-wrap">
          <table className="wb-benchmark-table wb-pdiff-mini-table">
            <thead>
              <tr>
                <th>Temp</th>
                <th>A %</th>
                <th>B %</th>
                <th>Δ</th>
              </tr>
            </thead>
            <tbody>
              {gd.knotRows.map((row) => (
                <tr
                  key={row.tempC}
                  className={hoverTemp === row.tempC ? 'wb-pdiff-row-changed' : undefined}
                  onMouseEnter={() => setHoverTemp(row.tempC)}
                  onMouseLeave={() => setHoverTemp(null)}
                >
                  <td>{row.tempC}°C</td>
                  <td>{row.dutyA !== null ? `${row.dutyA}%` : '—'}</td>
                  <td>{row.dutyB !== null ? `${row.dutyB}%` : '—'}</td>
                  <td className={deltaToneClass(row.deltaDuty)}>
                    {row.deltaDuty !== null ? formatDeltaNumber(row.deltaDuty, '%') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="wb-pdiff-dyn-pills">
        {gd.dynamics.map((d) => (
          <span key={d.key} className={`wb-pdiff-dyn-pill ${d.changed ? 'changed' : ''}`}>
            {d.label}: {d.a !== null ? String(d.a) : '—'} → {d.b !== null ? String(d.b) : '—'}{d.unit ?? ''}
          </span>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Individual Curve Card inside Graph Grid (Memoized)                         */
/* -------------------------------------------------------------------------- */
const CurveDiffCard = memo(function CurveDiffCard({
  item,
  isFocused,
  onFocus,
}: {
  item: CurveDiffItem;
  isFocused: boolean;
  onFocus: (name: string) => void;
}) {
  const [hoverTemp, setHoverTemp] = useState<number | null>(null);

  const renderGraphSvg = () => {
    const gd = item.graphDiff;
    if (!gd) return null;
    const ptsA = item.a?.kind === 'graph' ? item.a.points : null;
    const ptsB = item.b?.kind === 'graph' ? item.b.points : null;
    return (
      <div className="wb-autotune-sparkline">
        <PointCurveOverlaySvg
          pointsA={ptsA}
          pointsB={ptsB}
          diffBands={gd.diffBands}
          limitTemp={item.primarySensor ? SENSOR_LIMIT_BY_KEY[item.primarySensor] : undefined}
          minT={gd.minT}
          maxT={gd.maxT}
          width={360}
          height={148}
          hoverTemp={hoverTemp}
          onHoverTemp={setHoverTemp}
          ariaLabel={`Graph diff for ${item.name}`}
        />
      </div>
    );
  };

  const renderTriggerSvg = () => {
    const a = item.a?.kind === 'trigger' ? item.a : null;
    const b = item.b?.kind === 'trigger' ? item.b : null;
    const W = 360;
    const H = 116;
    const padL = 34;
    const padR = 12;
    const padT = 10;
    const padB = 20;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const temps = [
      ...(a ? [a.idleTemp, a.loadTemp] : []),
      ...(b ? [b.idleTemp, b.loadTemp] : []),
    ];
    const minT = Math.min(25, ...(temps.length ? temps : [40]) ) - 5;
    const maxT = Math.max(95, ...(temps.length ? temps : [85])) + 5;
    const xFor = (t: number) => padL + ((t - minT) / Math.max(1, maxT - minT)) * plotW;
    const yFor = (d: number) => padT + (1 - Math.max(0, Math.min(100, d)) / 100) * plotH;

    const trigPoly = (t: TriggerSpec) =>
      `${xFor(minT).toFixed(1)},${yFor(t.idleSpeed).toFixed(1)} ${xFor(t.idleTemp).toFixed(1)},${yFor(t.idleSpeed).toFixed(1)} ${xFor(t.loadTemp).toFixed(1)},${yFor(t.loadSpeed).toFixed(1)} ${xFor(maxT).toFixed(1)},${yFor(t.loadSpeed).toFixed(1)}`;

    return (
      <div className="wb-autotune-sparkline">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Trigger step chart for ${item.name}`} className="wb-pdiff-svg">
          {[0, 50, 100].map((d) => (
            <g key={d}>
              <line x1={padL} y1={yFor(d)} x2={W - padR} y2={yFor(d)} className="wb-autotune-spark-grid" />
              <text x={padL - 5} y={yFor(d) + 3} textAnchor="end" className="wb-autotune-spark-label">{d}%</text>
            </g>
          ))}
          {a && <polyline points={trigPoly(a)} fill="none" className="wb-autotune-curve-orig" />}
          {b && <polyline points={trigPoly(b)} fill="none" className="wb-autotune-curve-tuned" />}
          <text x={padL} y={H - 5} className="wb-autotune-spark-label">{Math.round(minT)}°</text>
          <text x={W - padR} y={H - 5} textAnchor="end" className="wb-autotune-spark-label">{Math.round(maxT)}°</text>
        </svg>
      </div>
    );
  };

  const renderFlatSvg = () => {
    const fd = item.flatDiff;
    if (!fd) return null;
    const W = 360;
    const H = 64;
    const padL = 24;
    const padR = 46;
    const plotW = W - padL - padR;
    const wFor = (pct: number) => (Math.max(0, Math.min(100, pct)) / 100) * plotW;

    return (
      <div className="wb-autotune-sparkline">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Flat duty comparison for ${item.name}`} className="wb-pdiff-svg">
          <text x={4} y={22} className="wb-autotune-spark-label">A</text>
          <rect x={padL} y={11} width={plotW} height={12} rx={3} fill="rgba(255,255,255,0.06)" />
          {fd.percentA !== null && (
            <rect x={padL} y={11} width={wFor(fd.percentA)} height={12} rx={3} className="wb-pdiff-bar-a" />
          )}
          <text x={W - 4} y={21} textAnchor="end" className="wb-autotune-spark-label">
            {fd.percentA !== null ? `${fd.percentA}%` : '—'}
          </text>

          <text x={4} y={46} className="wb-autotune-spark-label">B</text>
          <rect x={padL} y={35} width={plotW} height={12} rx={3} fill="rgba(255,255,255,0.06)" />
          {fd.percentB !== null && (
            <rect x={padL} y={35} width={wFor(fd.percentB)} height={12} rx={3} className="wb-pdiff-bar-b" />
          )}
          <text x={W - 4} y={45} textAnchor="end" className="wb-autotune-spark-label">
            {fd.percentB !== null ? `${fd.percentB}%` : '—'}
          </text>
        </svg>
      </div>
    );
  };

  const renderMixVisual = () => {
    const md = item.mixDiff;
    if (!md) return null;
    return (
      <div className="wb-pdiff-mix-box">
        <div className="wb-pdiff-mix-op">
          <span>Operation:</span>
          {md.operationChanged ? (
            <strong>{md.operationLabelA ?? '—'} → {md.operationLabelB ?? '—'}</strong>
          ) : (
            <strong>{md.operationLabelB ?? md.operationLabelA ?? '—'}</strong>
          )}
        </div>
        <div className="wb-pdiff-mix-chips">
          {md.sharedChildren.map((ch) => (
            <span key={`s-${ch}`} className="wb-pdiff-mix-chip shared">{ch}</span>
          ))}
          {md.addedChildren.map((ch) => (
            <span key={`a-${ch}`} className="wb-pdiff-mix-chip added">+ {ch}</span>
          ))}
          {md.removedChildren.map((ch) => (
            <span key={`r-${ch}`} className="wb-pdiff-mix-chip removed">− {ch}</span>
          ))}
        </div>
      </div>
    );
  };

  const renderKindChanged = () => (
    <div className="wb-pdiff-kind-changed-box">
      <div><strong>A [{item.kindA?.toUpperCase()}]:</strong> {formatCurveBrief(item.a)}</div>
      <div><strong>B [{item.kindB?.toUpperCase()}]:</strong> {formatCurveBrief(item.b)}</div>
    </div>
  );

  const hoverRow = hoverTemp !== null ? item.graphDiff?.knotRows.find((r) => r.tempC === hoverTemp) : null;

  return (
    <article className={`wb-pdiff-card ${item.status}${isFocused ? ' focused' : ''}`}>
      <div className="wb-pdiff-card-head">
        <div className="wb-pdiff-card-title-wrap">
          <strong className="wb-pdiff-card-title" title={item.name}>{item.name}</strong>
          <div className="wb-pdiff-card-badges">
            <span className="wb-pdiff-kind-badge">{item.kind.toUpperCase()}</span>
            {item.banks.map((b) => (
              <span key={b} className="wb-pdiff-bank-pill">{CONTROL_SHORT_LABELS[b]}</span>
            ))}
            {item.isFallback && <span className="wb-pdiff-fallback-pill">Fallback</span>}
          </div>
        </div>
        <div className="wb-pdiff-card-actions">
          <span className={`wb-pdiff-status ${item.status}`}>{STATUS_BADGE_TEXT[item.status]}</span>
          {item.graphDiff && (
            <button type="button" className="wb-btn wb-btn-xs" onClick={() => onFocus(item.name)}>
              Zoom
            </button>
          )}
        </div>
      </div>

      {item.status === 'kind-changed'
        ? renderKindChanged()
        : item.kind === 'graph'
          ? renderGraphSvg()
          : item.kind === 'trigger'
            ? renderTriggerSvg()
            : item.kind === 'flat'
              ? renderFlatSvg()
              : renderMixVisual()}

      <div className="wb-pdiff-card-foot">
        {hoverRow ? (
          <span>
            <strong>{hoverRow.tempC}°C:</strong> A {hoverRow.dutyA ?? '—'}% → B {hoverRow.dutyB ?? '—'}%{' '}
            {hoverRow.deltaDuty !== null && (
              <span className={deltaToneClass(hoverRow.deltaDuty)}>({formatDeltaNumber(hoverRow.deltaDuty, '%')})</span>
            )}
          </span>
        ) : (
          <span title={item.summaryText}>{item.summaryText}</span>
        )}
      </div>
    </article>
  );
});

/* -------------------------------------------------------------------------- */
/* Main ProfileDiffInspector Component                                        */
/* -------------------------------------------------------------------------- */
export function ProfileDiffInspector({
  profileA,
  profileB,
  labelA,
  labelB,
  statusNote,
  selectableProfiles,
  selectedIdA,
  selectedIdB,
  onChangeIdA,
  onChangeIdB,
  onSwapProfiles,
}: ProfileDiffInspectorProps) {
  const [viewMode, setViewMode] = useState<InspectorViewMode>('all');
  const [diffMode, setDiffMode] = useState<ProfileDiffFilter['diffMode']>('all');
  const [bankFilter, setBankFilter] = useState<ProfileDiffFilter['bank']>('all');
  const [kindFilter, setKindFilter] = useState<ProfileDiffFilter['kind']>('all');
  const [sortBy, setSortBy] = useState<ProfileDiffFilter['sortBy']>('changed-first');
  const [includeFallbacks, setIncludeFallbacks] = useState(true);
  const [search, setSearch] = useState('');
  const [focusedCurveName, setFocusedCurveName] = useState<string | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(() => new Set());
  const [textIncludeUnchanged, setTextIncludeUnchanged] = useState(false);
  const [copied, setCopied] = useState(false);

  const model = useMemo(
    () => compareProfiles(profileA, profileB, { labelA, labelB }),
    [profileA, profileB, labelA, labelB],
  );

  const filter: ProfileDiffFilter = useMemo(
    () => ({
      diffMode,
      bank: bankFilter,
      kind: kindFilter,
      includeFallbacks,
      search,
      sortBy,
    }),
    [diffMode, bankFilter, kindFilter, includeFallbacks, search, sortBy],
  );

  const filteredCurves = useMemo(
    () => filterCurveDiffs(model.curves, filter),
    [model.curves, filter],
  );

  const textReport = useMemo(
    () => buildProfileDiffTextReport(model, { includeUnchanged: textIncludeUnchanged, filter }),
    [model, textIncludeUnchanged, filter],
  );

  const focusedCurve = useMemo(
    () => (focusedCurveName ? model.curves.find((c) => c.name === focusedCurveName) ?? null : null),
    [model.curves, focusedCurveName],
  );

  const diffCurveCount = model.summary.totalCurves - model.summary.unchangedCurves;

  const toggleRow = (name: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const resetFilters = () => {
    setDiffMode('all');
    setBankFilter('all');
    setKindFilter('all');
    setIncludeFallbacks(true);
    setSearch('');
  };

  return (
    <div className="wb-pdiff-root">
      {/* Top Banner + Optional Profile Picker */}
      <div className="wb-pdiff-banner">
        <div className="wb-pdiff-banner-head">
          <div className="wb-pdiff-banner-titles">
            <span className="wb-pdiff-readonly-pill">View Mode · Read-Only</span>
            <span className="wb-pdiff-side-badge a">A: {model.labelA}</span>
            <span className="wb-pdiff-side-badge b">B: {model.labelB}</span>
          </div>
          {selectableProfiles && selectableProfiles.length > 0 && (
            <div className="wb-pdiff-picker-row">
              <label className="wb-pdiff-picker-field">
                <span>Profile A</span>
                <select
                  className="wb-select"
                  aria-label="Profile A"
                  value={selectedIdA ?? ''}
                  onChange={(e) => onChangeIdA?.(e.target.value)}
                >
                  {selectableProfiles.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </label>
              {onSwapProfiles && (
                <button type="button" className="wb-btn" onClick={onSwapProfiles} title="Swap Profile A and Profile B">
                  Swap A ↔ B
                </button>
              )}
              <label className="wb-pdiff-picker-field">
                <span>Profile B</span>
                <select
                  className="wb-select"
                  aria-label="Profile B"
                  value={selectedIdB ?? ''}
                  onChange={(e) => onChangeIdB?.(e.target.value)}
                >
                  {selectableProfiles.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>
        {statusNote && <p className="wb-pdiff-status-note">{statusNote}</p>}
      </div>

      {/* 5-Card KPI Strip */}
      <div className="wb-autotune-kpi-grid">
        <div className="wb-autotune-kpi">
          <span className="wb-autotune-kpi-label">Total Differences</span>
          <div className="wb-autotune-kpi-val">
            <strong>{model.summary.areIdentical ? 'Identical' : model.summary.totalDifferences}</strong>
            <span className="wb-autotune-kpi-sub">
              {model.summary.changedCurves} mod · +{model.summary.addedCurves} · −{model.summary.removedCurves}
            </span>
          </div>
        </div>
        <div className="wb-autotune-kpi">
          <span className="wb-autotune-kpi-label">Curves</span>
          <div className="wb-autotune-kpi-val">
            <strong>{diffCurveCount} / {model.summary.totalCurves}</strong>
            <span className="wb-autotune-kpi-sub">
              {model.summary.countsByKind.graph}G · {model.summary.countsByKind.mix}M · {model.summary.countsByKind.flat}F · {model.summary.countsByKind.trigger}T
            </span>
          </div>
        </div>
        <div className="wb-autotune-kpi">
          <span className="wb-autotune-kpi-label">Controls</span>
          <div className="wb-autotune-kpi-val">
            <strong>{model.summary.changedControls} / {model.summary.totalActiveControls}</strong>
            <span className="wb-autotune-kpi-sub">banks changed</span>
          </div>
        </div>
        <div className="wb-autotune-kpi">
          <span className="wb-autotune-kpi-label">Hardware &amp; Layout</span>
          <div className="wb-autotune-kpi-val">
            <strong>{model.summary.hardwareChanges === 0 ? 'Identical' : `${model.summary.hardwareChanges} diffs`}</strong>
            <span className="wb-autotune-kpi-sub">
              {model.hardware.rows[0]?.changed ? 'Layout differs' : 'Layout matches'}
            </span>
          </div>
        </div>
        <div className="wb-autotune-kpi">
          <span className="wb-autotune-kpi-label">Largest Curve Shift</span>
          <div className="wb-autotune-kpi-val">
            {model.summary.largestGraphShift ? (
              <>
                <strong className={deltaToneClass(model.summary.largestGraphShift.maxSignedDelta)}>
                  {formatDeltaNumber(model.summary.largestGraphShift.maxSignedDelta, '%')}
                </strong>
                <span className="wb-autotune-kpi-sub" title={model.summary.largestGraphShift.name}>
                  {model.summary.largestGraphShift.tempC !== null ? `@ ${model.summary.largestGraphShift.tempC}°C` : ''}
                </span>
              </>
            ) : (
              <strong>None</strong>
            )}
          </div>
        </div>
      </div>

      {/* Toolbar: View Switcher + Shared Filters */}
      <div className="wb-pdiff-toolbar">
        <div className="wb-benchmark-tablist" role="tablist" aria-label="Profile comparison view formats" style={{ borderBottom: 'none', paddingBottom: 0 }}>
          {(
            [
              ['all', 'All Views'],
              ['graph', 'Graph'],
              ['table', 'Table'],
              ['text', 'Text'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={viewMode === id}
              className={`wb-tab-btn ${viewMode === id ? 'active' : ''}`}
              onClick={() => setViewMode(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="wb-pdiff-filter-row">
          <div className="wb-segmented" role="group" aria-label="Filter by diff status">
            <button type="button" className={`wb-btn ${diffMode === 'all' ? 'active' : ''}`} onClick={() => setDiffMode('all')}>
              All ({model.summary.totalCurves})
            </button>
            <button type="button" className={`wb-btn ${diffMode === 'changed' ? 'active' : ''}`} onClick={() => setDiffMode('changed')}>
              Changed ({diffCurveCount})
            </button>
            <button type="button" className={`wb-btn ${diffMode === 'unchanged' ? 'active' : ''}`} onClick={() => setDiffMode('unchanged')}>
              Same ({model.summary.unchangedCurves})
            </button>
          </div>

          <select
            className="wb-select"
            aria-label="Filter by fan bank"
            value={bankFilter}
            onChange={(e) => setBankFilter(e.target.value as ProfileDiffFilter['bank'])}
          >
            <option value="all">All banks</option>
            {CONTROL_KEYS.map((k) => (
              <option key={k} value={k}>{CONTROL_LABELS[k]}</option>
            ))}
            <option value="unassigned">Unassigned</option>
          </select>

          <select
            className="wb-select"
            aria-label="Filter by curve kind"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as ProfileDiffFilter['kind'])}
          >
            <option value="all">All types</option>
            <option value="graph">Graph</option>
            <option value="mix">Mix</option>
            <option value="flat">Flat</option>
            <option value="trigger">Trigger</option>
          </select>

          <select
            className="wb-select"
            aria-label="Sort curves"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ProfileDiffFilter['sortBy'])}
          >
            <option value="changed-first">Changed first</option>
            <option value="largest-delta">Largest delta</option>
            <option value="profile-order">Profile order</option>
            <option value="name">Name (A–Z)</option>
          </select>

          <input
            type="search"
            className="wb-input wb-pdiff-search"
            placeholder="Search curve, sensor, mix child…"
            aria-label="Search curves"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <label className="wb-check-label">
            <input
              type="checkbox"
              checked={includeFallbacks}
              onChange={(e) => setIncludeFallbacks(e.target.checked)}
            />
            Show fallback plumbing ({model.summary.fallbackCurveCount})
          </label>

          <span className="wb-pdiff-count-pill">
            Showing {filteredCurves.length} of {model.summary.totalCurves}
          </span>
        </div>
      </div>

      {/* 1. GRAPH VIEW */}
      {(viewMode === 'all' || viewMode === 'graph') && (
        <section className="wb-pdiff-section" aria-label="Graph comparison">
          <div className="wb-pdiff-section-head">
            <h3>Graph Comparison ({filteredCurves.length} curves)</h3>
            <div className="wb-autotune-chart-legend">
              <span><i className="wb-leg-line dashed-muted" /> Profile A</span>
              <span><i className="wb-leg-line solid-green" /> Profile B</span>
              <span><i className="wb-leg-dot amber" /> B Higher</span>
              <span><i className="wb-leg-dot green" /> B Lower</span>
              <span><i className="wb-leg-line dashed-amber" /> Sensor Limit</span>
            </div>
          </div>

          {focusedCurve && focusedCurve.graphDiff && (
            <FocusedGraphCurveCard
              item={focusedCurve}
              labelA={model.labelA}
              labelB={model.labelB}
              onClose={() => setFocusedCurveName(null)}
            />
          )}

          <details className="wb-disclosure" open>
            <summary>Controls Duty Range &amp; Adrenalin GPU Curve Overview</summary>
            <div className="wb-pdiff-controls-visual" style={{ marginTop: 8 }}>
              <ControlRangeOverviewSvg controls={model.controls} />
              <AdrenalinGpuOverviewCard model={model} />
            </div>
          </details>

          {filteredCurves.length === 0 ? (
            <div className="wb-autotune-empty-card">
              <span>No curves match the current filters.</span>
              <button type="button" className="wb-btn wb-btn-xs" onClick={resetFilters}>
                Reset filters
              </button>
            </div>
          ) : (
            <div className="wb-pdiff-graph-grid">
              {filteredCurves.map((item) => (
                <CurveDiffCard
                  key={item.name}
                  item={item}
                  isFocused={focusedCurveName === item.name}
                  onFocus={(name) => setFocusedCurveName((prev) => (prev === name ? null : name))}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2. TABLE VIEW */}
      {(viewMode === 'all' || viewMode === 'table') && (
        <section className="wb-pdiff-section" aria-label="Table comparison">
          <div className="wb-pdiff-section-head">
            <h3>Table Comparison</h3>
          </div>

          <details className="wb-disclosure" open>
            <summary>Hardware, Layout &amp; Fan Models ({model.hardware.changedCount} differences)</summary>
            <div className="wb-benchmark-table-wrap" style={{ marginTop: 8 }}>
              <table className="wb-benchmark-table">
                <thead>
                  <tr>
                    <th>Property</th>
                    <th>Profile A</th>
                    <th>Profile B</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {model.hardware.rows.map((r) => (
                    <tr key={r.key} className={r.changed ? 'wb-pdiff-row-changed' : undefined}>
                      <th>{r.label}</th>
                      <td>{r.a ?? '—'}</td>
                      <td>{r.b ?? '—'}</td>
                      <td>
                        <span className={`wb-pdiff-status ${r.changed ? 'changed' : 'unchanged'}`}>
                          {r.changed ? 'Changed' : 'Same'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>

          <details className="wb-disclosure" open>
            <summary>Fan &amp; Pump Controls ({model.summary.changedControls} of {model.summary.totalActiveControls} changed)</summary>
            <div className="wb-benchmark-table-wrap" style={{ marginTop: 8 }}>
              <table className="wb-benchmark-table">
                <thead>
                  <tr>
                    <th>Bank</th>
                    <th>Assigned Curve</th>
                    <th>Min – Max %</th>
                    <th>Start / Stop %</th>
                    <th>Offset</th>
                    <th>Step Up / Down</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {model.controls.filter((c) => c.status !== 'disabled-both').map((c) => {
                    const a = c.a;
                    const b = c.b;
                    const rowCls =
                      c.status === 'changed'
                        ? 'wb-pdiff-row-changed'
                        : c.status === 'added'
                          ? 'wb-pdiff-row-added'
                          : c.status === 'removed'
                            ? 'wb-pdiff-row-removed'
                            : undefined;
                    return (
                      <tr key={c.bank} className={rowCls}>
                        <th>{c.label}</th>
                        <td>
                          {a && b && a.curve !== b.curve
                            ? `${a.curve} → ${b.curve}`
                            : (b?.curve ?? a?.curve ?? '—')}
                        </td>
                        <td>
                          {a ? `${a.minPercent}–${a.maxPercent}%` : '—'}
                          {' → '}
                          {b ? `${b.minPercent}–${b.maxPercent}%` : '—'}
                        </td>
                        <td>
                          {a ? `${a.startPercent}/${a.stopPercent}%` : '—'}
                          {' → '}
                          {b ? `${b.startPercent}/${b.stopPercent}%` : '—'}
                        </td>
                        <td>
                          {a ? `${a.offset}%` : '—'} → {b ? `${b.offset}%` : '—'}
                        </td>
                        <td>
                          {a ? `${a.stepUp}/${a.stepDown}` : '—'} → {b ? `${b.stepUp}/${b.stepDown}` : '—'}
                        </td>
                        <td>
                          <span className={`wb-pdiff-status ${c.status}`}>{STATUS_BADGE_TEXT[c.status as DiffStatus] ?? c.status}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>

          <div className="wb-benchmark-table-wrap">
            <table className="wb-benchmark-table">
              <thead>
                <tr>
                  <th>Curve ({filteredCurves.length})</th>
                  <th>Type</th>
                  <th>Banks</th>
                  <th>Sensor / Op</th>
                  <th>Profile A</th>
                  <th>Profile B</th>
                  <th>Difference</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredCurves.map((c) => {
                  const isExpanded = expandedRows.has(c.name);
                  const canExpand = Boolean(c.graphDiff || c.triggerDiff || c.mixDiff);
                  const rowCls =
                    c.status === 'changed' || c.status === 'kind-changed'
                      ? 'wb-pdiff-row-changed'
                      : c.status === 'added'
                        ? 'wb-pdiff-row-added'
                        : c.status === 'removed'
                          ? 'wb-pdiff-row-removed'
                          : undefined;
                  const sensorOrOp =
                    c.primarySensor
                      ? SENSOR_LABEL_BY_KEY[c.primarySensor]
                      : c.mixDiff
                        ? (c.mixDiff.operationLabelB ?? c.mixDiff.operationLabelA ?? '—')
                        : '—';

                  return (
                    <React.Fragment key={c.name}>
                      <tr className={rowCls}>
                        <th>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {canExpand && (
                              <button
                                type="button"
                                className="wb-btn wb-btn-xs"
                                aria-expanded={isExpanded}
                                onClick={() => toggleRow(c.name)}
                              >
                                {isExpanded ? '−' : '+'}
                              </button>
                            )}
                            <span>{c.name}</span>
                          </div>
                        </th>
                        <td>{c.kind.toUpperCase()}</td>
                        <td>{c.banks.length > 0 ? c.banks.map((b) => CONTROL_SHORT_LABELS[b]).join(', ') : '—'}</td>
                        <td>{sensorOrOp}</td>
                        <td className="wb-pdiff-cell-wrap">{formatCurveBrief(c.a)}</td>
                        <td className="wb-pdiff-cell-wrap">{formatCurveBrief(c.b)}</td>
                        <td className="wb-pdiff-cell-wrap">{c.summaryText}</td>
                        <td>
                          <span className={`wb-pdiff-status ${c.status}`}>{STATUS_BADGE_TEXT[c.status]}</span>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={8} className="wb-pdiff-subtable-cell">
                            {c.graphDiff && (
                              <div className="wb-pdiff-subtable-inner">
                                <table className="wb-benchmark-table wb-pdiff-mini-table">
                                  <thead>
                                    <tr>
                                      <th>Temp</th>
                                      <th>Profile A %</th>
                                      <th>Profile B %</th>
                                      <th>Δ Duty</th>
                                      {c.graphDiff.knotRows.some((r) => r.rpmA !== null || r.rpmB !== null) && (
                                        <th>RPM (A → B)</th>
                                      )}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {c.graphDiff.knotRows.map((r) => (
                                      <tr key={r.tempC}>
                                        <td>{r.tempC}°C</td>
                                        <td>{r.dutyA !== null ? `${r.dutyA}%` : '—'}{r.isKnotA ? '' : ' (interp)'}</td>
                                        <td>{r.dutyB !== null ? `${r.dutyB}%` : '—'}{r.isKnotB ? '' : ' (interp)'}</td>
                                        <td className={deltaToneClass(r.deltaDuty)}>
                                          {r.deltaDuty !== null ? formatDeltaNumber(r.deltaDuty, '%') : '—'}
                                        </td>
                                        {c.graphDiff!.knotRows.some((x) => x.rpmA !== null || x.rpmB !== null) && (
                                          <td>{r.rpmA ?? '—'} → {r.rpmB ?? '—'}</td>
                                        )}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                                <div className="wb-pdiff-dyn-pills" style={{ marginTop: 6 }}>
                                  {c.graphDiff.dynamics.map((d) => (
                                    <span key={d.key} className={`wb-pdiff-dyn-pill ${d.changed ? 'changed' : ''}`}>
                                      {d.label}: {d.a !== null ? String(d.a) : '—'} → {d.b !== null ? String(d.b) : '—'}{d.unit ?? ''}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                            {c.triggerDiff && (
                              <div className="wb-pdiff-dyn-pills">
                                {c.triggerDiff.fields.map((f) => (
                                  <span key={f.key} className={`wb-pdiff-dyn-pill ${f.changed ? 'changed' : ''}`}>
                                    {f.label}: {String(f.a ?? '—')}{f.unit ?? ''} → {String(f.b ?? '—')}{f.unit ?? ''}
                                  </span>
                                ))}
                              </div>
                            )}
                            {c.mixDiff && (
                              <div className="wb-pdiff-mix-chips">
                                {c.mixDiff.sharedChildren.map((ch) => (
                                  <span key={`s-${ch}`} className="wb-pdiff-mix-chip shared">{ch}</span>
                                ))}
                                {c.mixDiff.addedChildren.map((ch) => (
                                  <span key={`a-${ch}`} className="wb-pdiff-mix-chip added">+ {ch}</span>
                                ))}
                                {c.mixDiff.removedChildren.map((ch) => (
                                  <span key={`r-${ch}`} className="wb-pdiff-mix-chip removed">− {ch}</span>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 3. TEXT VIEW */}
      {(viewMode === 'all' || viewMode === 'text') && (
        <section className="wb-pdiff-section" aria-label="Text comparison">
          <div className="wb-pdiff-section-head">
            <h3>Text Summary &amp; Diff Report</h3>
            <div className="wb-autotune-chart-controls">
              <label className="wb-check-label">
                <input
                  type="checkbox"
                  checked={textIncludeUnchanged}
                  onChange={(e) => setTextIncludeUnchanged(e.target.checked)}
                />
                Include unchanged items
              </label>
              <button
                type="button"
                className="wb-btn"
                onClick={() => {
                  void navigator.clipboard.writeText(textReport);
                  setCopied(true);
                }}
              >
                <CopyIcon size={14} />
                <span>{copied ? 'Copied' : 'Copy Text Diff'}</span>
              </button>
            </div>
          </div>

          <ul className="wb-pdiff-narrative">
            {model.summary.narrativeLines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>

          <pre className="wb-pdiff-text-wrap" aria-label="Structured text diff">
            {textReport.split('\n').map((line, i) => {
              const cls =
                line.startsWith('#')
                  ? 'hdr'
                  : line.startsWith('+ ') || line.startsWith('[ADDED]') || line.includes('+ child:')
                    ? 'add'
                    : line.startsWith('- ') || line.startsWith('[REMOVED]') || line.includes('- child:')
                      ? 'del'
                      : line.startsWith('~ ') || line.startsWith('[CHANGED]') || line.startsWith('[TYPE]')
                        ? 'mod'
                        : 'ctx';
              return (
                <div key={i} className={`wb-pdiff-text-line ${cls}`}>
                  {line || ' '}
                </div>
              );
            })}
          </pre>
        </section>
      )}
    </div>
  );
}
