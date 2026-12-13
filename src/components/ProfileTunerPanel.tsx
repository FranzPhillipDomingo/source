'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { clamp } from '@/lib/caseGeometry';
import { FAN_MODEL_OPTIONS, findFanModelKey, type ChassisFanBank, type FanModelKey } from '@/lib/fanHardware';
import {
  CONTROL_KEYS,
  interpolateCurve,
  type ControlKey,
  type ControlProfileSpec,
  type CurvePoint,
  type CurveSpec,
  type GraphSpec,
  type ProfileDefinition,
  type SensorKey,
} from '@/lib/fanProfiles';
import {
  MIX_OPERATION_OPTIONS,
  SAVE_CHANNEL_META,
  SENSOR_OPTIONS,
  applyLayoutChange,
  cloneProfileAsDraft,
  collectControlCurveNames,
  createDefaultCurve,
  findCurveReferencers,
  isFallbackPlumbingCurve,
  suggestSaveSlug,
  validateSaveSlug,
  wouldCreateMixCycle,
  type SaveChannel,
} from '@/lib/profileEditor';
import type { CFDMetrics } from '@/lib/physics/cfdSolver';

const CONTROL_TITLES: Record<ControlKey, string> = {
  radiator: 'Radiator Fans',
  top: 'Top / Back Exhaust',
  bottom: 'Bottom / Inner Front',
  aerodeck: 'Vertical AeroDeck',
  pump: 'AIO Pump',
};

function GraphCurveSvg({
  curve,
  liveTemp,
  onChangePoints,
}: {
  curve: GraphSpec;
  liveTemp: number | null;
  onChangePoints: (pts: CurvePoint[]) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const W = 320;
  const H = 156;
  const padL = 28;
  const padR = 10;
  const padT = 10;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const minT = 0;
  const maxT = 110;

  const toX = (t: number) => padL + (clamp(t, minT, maxT) / maxT) * plotW;
  const toY = (d: number) => padT + (1 - clamp(d, 0, 100) / 100) * plotH;
  const fromClient = (clientX: number, clientY: number): CurvePoint => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * H;
    const t = Math.round(clamp(((x - padL) / plotW) * maxT, 0, 115) * 2) / 2;
    const d = Math.round(clamp((1 - (y - padT) / plotH) * 100, 0, 100));
    return [t, d];
  };

  const polyPoints = curve.points.map(([t, d]) => `${toX(t).toFixed(1)},${toY(d).toFixed(1)}`).join(' ');
  const liveDuty = liveTemp !== null ? interpolateCurve(curve.points, liveTemp) : null;

  return (
    <svg
      ref={svgRef}
      className="wb-curve-svg"
      viewBox={`0 0 ${W} ${H}`}
      onPointerMove={(e) => {
        if (dragIdx === null) return;
        const [t, d] = fromClient(e.clientX, e.clientY);
        const minAllowed = dragIdx > 0 ? curve.points[dragIdx - 1][0] : 0;
        const maxAllowed = dragIdx < curve.points.length - 1 ? curve.points[dragIdx + 1][0] : 115;
        const clampedT = clamp(t, minAllowed, maxAllowed);
        const next = curve.points.map((pt, i) => (i === dragIdx ? ([clampedT, d] as CurvePoint) : pt));
        onChangePoints(next);
      }}
      onPointerUp={() => setDragIdx(null)}
      onPointerCancel={() => setDragIdx(null)}
      onDoubleClick={(e) => {
        const pt = fromClient(e.clientX, e.clientY);
        const next = [...curve.points, pt].sort((a, b) => a[0] - b[0]);
        onChangePoints(next);
      }}
    >
      {[0, 25, 50, 75, 100].map((d) => (
        <g key={d}>
          <line x1={padL} y1={toY(d)} x2={W - padR} y2={toY(d)} className="wb-curve-grid" />
          <text x={padL - 4} y={toY(d) + 3} textAnchor="end" className="wb-curve-axis-label">
            {d}
          </text>
        </g>
      ))}
      {[0, 20, 40, 60, 80, 100].map((t) => (
        <g key={t}>
          <line x1={toX(t)} y1={padT} x2={toX(t)} y2={H - padB} className="wb-curve-grid" />
          <text x={toX(t)} y={H - 6} textAnchor="middle" className="wb-curve-axis-label">
            {t}°
          </text>
        </g>
      ))}
      <polyline points={polyPoints} fill="none" className="wb-curve-line" />
      {liveTemp !== null && liveDuty !== null && (
        <g>
          <line x1={toX(liveTemp)} y1={padT} x2={toX(liveTemp)} y2={H - padB} className="wb-curve-live-cursor" />
          <circle cx={toX(liveTemp)} cy={toY(liveDuty)} r={4} className="wb-curve-live-dot" />
        </g>
      )}
      {curve.points.map(([t, d], i) => (
        <circle
          key={i}
          cx={toX(t)}
          cy={toY(d)}
          r={dragIdx === i ? 6 : 4.5}
          className={`wb-curve-handle${dragIdx === i ? ' dragging' : ''}`}
          onPointerDown={(e) => {
            e.stopPropagation();
            (e.target as SVGCircleElement).setPointerCapture(e.pointerId);
            setDragIdx(i);
          }}
        />
      ))}
    </svg>
  );
}

export function ProfileTunerPanel({
  baseProfile,
  draftProfile,
  onChangeDraft,
  onRevertDraft,
  metrics,
  sourceRelPath,
  focusControl,
  onSaved,
  onOpenAutoTune,
  openSaveTrigger,
}: {
  baseProfile: ProfileDefinition;
  draftProfile: ProfileDefinition | null;
  onChangeDraft: (next: ProfileDefinition) => void;
  onRevertDraft: () => void;
  metrics: CFDMetrics | null;
  sourceRelPath?: string;
  focusControl?: ControlKey | null;
  onSaved: (saved: { profile: ProfileDefinition; relPath: string }) => void;
  onOpenAutoTune?: () => void;
  openSaveTrigger?: number;
}) {
  const active = draftProfile ?? baseProfile;
  const isDirty = Boolean(draftProfile);
  const [subTab, setSubTab] = useState<'controls' | 'curves' | 'hardware'>('controls');
  const [bankFilter, setBankFilter] = useState<'all' | ControlKey>('all');
  const [showFallbacks, setShowFallbacks] = useState(false);
  const [selectedCurveName, setSelectedCurveName] = useState<string>(active.controls.radiator.curve);
  const [newCurveKind, setNewCurveKind] = useState<CurveSpec['kind']>('graph');
  const [newCurveName, setNewCurveName] = useState('');
  const [curveError, setCurveError] = useState('');

  // Save As drawer state
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveChannel, setSaveChannel] = useState<SaveChannel>('testing');
  const [saveSlug, setSaveSlug] = useState(() => suggestSaveSlug('testing', baseProfile.label));
  const [saveLabel, setSaveLabel] = useState(() => `${baseProfile.label} (Tuned)`);
  const [inheritEnv, setInheritEnv] = useState(true);
  const [overwrite, setOverwrite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (openSaveTrigger && openSaveTrigger > 0) setSaveOpen(true);
  }, [openSaveTrigger]);

  useEffect(() => {
    if (focusControl && active.controls[focusControl]) {
      setSubTab('controls');
      setSelectedCurveName(active.controls[focusControl]!.curve);
    }
  }, [focusControl]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSaveSlug(suggestSaveSlug(saveChannel, baseProfile.label));
    setSaveLabel(`${baseProfile.label} (Tuned)`);
    setSelectedCurveName(baseProfile.controls.radiator.curve);
    setCurveError('');
    setOverwrite(false);
    setSaveMessage(null);
  }, [baseProfile.id, baseProfile.label]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutateDraft = (updater: (draft: ProfileDefinition) => ProfileDefinition) => {
    const base = draftProfile ? structuredClone(draftProfile) : cloneProfileAsDraft(baseProfile);
    onChangeDraft(updater(base));
  };

  const updateControl = (key: ControlKey, patch: Partial<ControlProfileSpec>) => {
    mutateDraft((d) => {
      const curr = d.controls[key];
      if (!curr) return d;
      d.controls[key] = { ...curr, ...patch };
      return d;
    });
  };

  const updateCurve = (name: string, updater: (c: CurveSpec) => CurveSpec) => {
    mutateDraft((d) => {
      d.curves = d.curves.map((c) => (c.name === name ? updater(c) : c));
      return d;
    });
  };

  const filteredCurves = useMemo(() => {
    const bankSet = bankFilter === 'all' ? null : collectControlCurveNames(active, bankFilter);
    return active.curves.filter((c) => {
      if (!showFallbacks && isFallbackPlumbingCurve(c)) return false;
      if (bankSet && !bankSet.has(c.name)) return false;
      return true;
    });
  }, [active, bankFilter, showFallbacks]);

  const selectedCurve = active.curves.find((c) => c.name === selectedCurveName) ?? filteredCurves[0] ?? active.curves[0];
  const slugError = validateSaveSlug(saveChannel, saveSlug);

  const handleSave = async () => {
    if (slugError || !saveLabel.trim()) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch('/api/profiles', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          channel: saveChannel,
          slug: saveSlug.trim(),
          label: saveLabel.trim(),
          profile: active,
          sourceProfileId: baseProfile.id,
          sourceRelPath,
          inheritEnvironment: inheritEnv,
          overwrite,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        exists?: boolean;
        relPath?: string;
        profile?: ProfileDefinition;
      };
      if (!res.ok || !data.profile || !data.relPath) {
        if (res.status === 409) setOverwrite(true);
        setSaveMessage({ kind: 'error', text: data.error ?? 'Failed to save profile.' });
        return;
      }
      setSaveMessage({ kind: 'ok', text: `Saved to ${data.relPath}` });
      setSaveOpen(false);
      onSaved({ profile: data.profile, relPath: data.relPath });
    } catch (err) {
      setSaveMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="wb-tuner-root">
      <div className="wb-card wb-tuner-header">
        <div className="wb-card-title" role="heading" aria-level={2}>
          <span>Profile Tuner · {baseProfile.label}</span>
          {isDirty && <span className="wb-unsaved-badge">Unsaved edits</span>}
        </div>
        <div className="wb-tuner-actions">
          {onOpenAutoTune && (
            <button type="button" className="wb-btn" onClick={onOpenAutoTune}>
              Auto-Tune…
            </button>
          )}
          <button
            type="button"
            className="wb-btn wb-primary"
            onClick={() => setSaveOpen((v) => !v)}
          >
            {saveOpen ? 'Close Save' : 'Save Profile…'}
          </button>
          {isDirty && (
            <button type="button" className="wb-btn" onClick={onRevertDraft}>
              Revert
            </button>
          )}
        </div>
        {saveMessage && (
          <p className={`wb-save-status ${saveMessage.kind}`} role="status">
            {saveMessage.text}
          </p>
        )}

        {saveOpen && (
          <div className="wb-save-drawer">
            <div className="wb-save-grid">
              <label>
                Channel
                <select
                  className="wb-select"
                  value={saveChannel}
                  onChange={(e) => {
                    const next = e.target.value as SaveChannel;
                    setSaveChannel(next);
                    setSaveSlug(suggestSaveSlug(next, baseProfile.label));
                    setOverwrite(false);
                  }}
                >
                  {(Object.keys(SAVE_CHANNEL_META) as SaveChannel[]).map((ch) => (
                    <option key={ch} value={ch}>
                      {SAVE_CHANNEL_META[ch].label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Folder Slug
                <input
                  type="text"
                  className="wb-input"
                  value={saveSlug}
                  onChange={(e) => {
                    setSaveSlug(e.target.value);
                    setOverwrite(false);
                  }}
                  placeholder="e.g. 2.4.0-custom"
                />
              </label>
              <label>
                Display Label
                <input
                  type="text"
                  className="wb-input"
                  value={saveLabel}
                  onChange={(e) => setSaveLabel(e.target.value)}
                />
              </label>
            </div>
            <div className="wb-save-path-preview">
              Target: <code>{SAVE_CHANNEL_META[saveChannel].dir}/{saveSlug.trim() || '…'}/fancontrol-b4-matx.json</code>
            </div>
            {slugError && <p className="wb-save-status error">{slugError}</p>}
            <div className="wb-save-checks">
              <label className="wb-check-label">
                <input type="checkbox" checked={inheritEnv} onChange={(e) => setInheritEnv(e.target.checked)} />
                Inherit room &amp; dust compensation
              </label>
              <label className="wb-check-label">
                <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />
                Overwrite if exists
              </label>
            </div>
            <button
              type="button"
              className="wb-btn wb-primary"
              disabled={saving || Boolean(slugError) || !saveLabel.trim()}
              onClick={handleSave}
            >
              {saving ? 'Saving…' : 'Write Profile to Disk'}
            </button>
          </div>
        )}

        <div className="wb-tuner-subtabs" role="tablist" aria-label="Profile tuner sections">
          {(['controls', 'curves', 'hardware'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={subTab === t}
              className={`wb-btn ${subTab === t ? 'active' : ''}`}
              onClick={() => setSubTab(t)}
            >
              {t === 'controls' ? 'Controls' : t === 'curves' ? 'Curves' : 'Hardware'}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'controls' && (
        <div className="wb-tuner-list">
          {CONTROL_KEYS.map((key) => {
            const ctrl = active.controls[key];
            const isOptional = key === 'bottom' || key === 'aerodeck';
            if (!ctrl) {
              if (!isOptional) return null;
              return (
                <div key={key} className="wb-card wb-ctrl-card">
                  <div className="wb-card-title">
                    <span>{CONTROL_TITLES[key]} (Disabled)</span>
                    <button
                      type="button"
                      className="wb-btn wb-btn-xs"
                      onClick={() =>
                        mutateDraft((d) => {
                          const fallbackCurve = d.curves[0]?.name ?? 'Flat 40%';
                          if (!d.curves.length) d.curves.push({ kind: 'flat', name: fallbackCurve, percent: 40 });
                          d.controls[key] = {
                            curve: fallbackCurve,
                            offset: 0,
                            minPercent: 10,
                            maxPercent: 100,
                            stepUp: 100,
                            stepDown: 10,
                            startPercent: 0,
                            stopPercent: 0,
                          };
                          return d;
                        })
                      }
                    >
                      Enable
                    </button>
                  </div>
                </div>
              );
            }

            const canDisable =
              isOptional &&
              !(key === 'bottom' && !active.controls.aerodeck) &&
              !(key === 'aerodeck' && !active.controls.bottom);

            return (
              <div key={key} className="wb-card wb-ctrl-card">
                <div className="wb-card-title">
                  <span>{CONTROL_TITLES[key]}</span>
                  <div className="wb-ctrl-head-right">
                    <span className="wb-sim-clock">
                      {metrics?.duties[key] !== undefined ? `${Math.round(metrics.duties[key]!)}%` : '—'}
                    </span>
                    {canDisable && (
                      <button
                        type="button"
                        className="wb-btn wb-btn-xs"
                        onClick={() =>
                          mutateDraft((d) => {
                            delete d.controls[key];
                            return d;
                          })
                        }
                      >
                        Disable
                      </button>
                    )}
                  </div>
                </div>

                <div className="wb-ctrl-curve-row">
                  <select
                    className="wb-select"
                    aria-label={`${CONTROL_TITLES[key]} fan curve`}
                    value={ctrl.curve}
                    onChange={(e) => updateControl(key, { curve: e.target.value })}
                  >
                    {active.curves.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="wb-btn wb-btn-xs"
                    onClick={() => {
                      setSelectedCurveName(ctrl.curve);
                      setSubTab('curves');
                    }}
                  >
                    Edit →
                  </button>
                </div>

                <div className="wb-ctrl-manual-toggle">
                  <label className="wb-check-label">
                    <input
                      type="checkbox"
                      checked={Boolean(ctrl.manualControl)}
                      onChange={(e) =>
                        updateControl(key, {
                          manualControl: e.target.checked,
                          manualValue: ctrl.manualValue ?? 50,
                        })
                      }
                    />
                    Manual Control
                  </label>
                  {ctrl.manualControl && (
                    <div className="wb-ctrl-manual-slider">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={ctrl.manualValue ?? 50}
                        onChange={(e) => updateControl(key, { manualValue: Number(e.target.value) })}
                      />
                      <input
                        type="number"
                        className="wb-num-input"
                        min={0}
                        max={100}
                        value={ctrl.manualValue ?? 50}
                        onChange={(e) => updateControl(key, { manualValue: Number(e.target.value) })}
                      />
                    </div>
                  )}
                </div>

                <div className="wb-ctrl-num-grid">
                  {(
                    [
                      ['Offset %', 'offset', -50, 50],
                      ['Min %', 'minPercent', 0, 100],
                      ['Max %', 'maxPercent', 0, 100],
                      ['Start %', 'startPercent', 0, 100],
                      ['Stop %', 'stopPercent', 0, 100],
                      ['Step Up', 'stepUp', 1, 100],
                      ['Step Down', 'stepDown', 1, 100],
                    ] as const
                  ).map(([lbl, field, min, max]) => (
                    <label key={field} className="wb-num-field">
                      <span>{lbl}</span>
                      <input
                        type="number"
                        className="wb-num-input"
                        min={min}
                        max={max}
                        value={ctrl[field]}
                        onChange={(e) => updateControl(key, { [field]: Number(e.target.value) })}
                      />
                    </label>
                  ))}
                  <label className="wb-check-label wb-force-apply">
                    <input
                      type="checkbox"
                      checked={Boolean(ctrl.forceApply)}
                      onChange={(e) => updateControl(key, { forceApply: e.target.checked })}
                    />
                    Force Apply
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'curves' && (
        <div className="wb-card wb-curves-card">
          <div className="wb-curves-toolbar">
            <select
              className="wb-select"
              aria-label="Filter curves by bank"
              value={bankFilter}
              onChange={(e) => setBankFilter(e.target.value as 'all' | ControlKey)}
            >
              <option value="all">All curves</option>
              {CONTROL_KEYS.filter((k) => active.controls[k]).map((k) => (
                <option key={k} value={k}>
                  {CONTROL_TITLES[k]}
                </option>
              ))}
            </select>
            <label className="wb-check-label">
              <input
                type="checkbox"
                checked={showFallbacks}
                onChange={(e) => setShowFallbacks(e.target.checked)}
              />
              Show fallbacks
            </label>
          </div>

          <div className="wb-curve-picker-row">
            <select
              className="wb-select"
              aria-label="Select curve to edit"
              value={selectedCurve?.name ?? ''}
              onChange={(e) => {
                setSelectedCurveName(e.target.value);
                setCurveError('');
              }}
            >
              {filteredCurves.map((c) => (
                <option key={c.name} value={c.name}>
                  [{c.kind.toUpperCase()}] {c.name}
                </option>
              ))}
            </select>
            {selectedCurve && (
              <button
                type="button"
                className="wb-btn wb-btn-xs danger"
                onClick={() => {
                  const refs = findCurveReferencers(active, selectedCurve.name);
                  if (refs.length > 0) {
                    setCurveError(`In use by ${refs[0]}`);
                    return;
                  }
                  setCurveError('');
                  mutateDraft((d) => {
                    d.curves = d.curves.filter((c) => c.name !== selectedCurve.name);
                    return d;
                  });
                }}
              >
                Delete
              </button>
            )}
          </div>
          {curveError && <p className="wb-save-status error">{curveError}</p>}

          <div className="wb-new-curve-row">
            <select
              className="wb-select"
              aria-label="New curve type"
              value={newCurveKind}
              onChange={(e) => setNewCurveKind(e.target.value as CurveSpec['kind'])}
            >
              <option value="graph">Graph</option>
              <option value="trigger">Trigger</option>
              <option value="flat">Flat</option>
              <option value="mix">Mix</option>
            </select>
            <input
              type="text"
              className="wb-input"
              placeholder="New curve name…"
              value={newCurveName}
              onChange={(e) => setNewCurveName(e.target.value)}
            />
            <button
              type="button"
              className="wb-btn wb-btn-xs"
              disabled={!newCurveName.trim() || active.curves.some((c) => c.name === newCurveName.trim())}
              onClick={() => {
                const name = newCurveName.trim();
                const created = createDefaultCurve(newCurveKind, name, active.curves);
                mutateDraft((d) => {
                  d.curves.push(created);
                  return d;
                });
                setSelectedCurveName(name);
                setNewCurveName('');
                setCurveError('');
              }}
            >
              + Add
            </button>
          </div>

          {selectedCurve?.kind === 'graph' && (
            <div className="wb-graph-editor">
              <div className="wb-graph-meta-row">
                <select
                  className="wb-select"
                  aria-label="Graph temperature source"
                  value={selectedCurve.sensor}
                  onChange={(e) =>
                    updateCurve(selectedCurve.name, (c) =>
                      c.kind === 'graph' ? { ...c, sensor: e.target.value as SensorKey } : c,
                    )
                  }
                >
                  {SENSOR_OPTIONS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <div className="wb-nudge-row">
                  <button
                    type="button"
                    className="wb-btn wb-btn-xs"
                    onClick={() =>
                      updateCurve(selectedCurve.name, (c) =>
                        c.kind === 'graph'
                          ? { ...c, points: c.points.map(([t, d]) => [t, clamp(d - 5, 0, 100)]) }
                          : c,
                      )
                    }
                  >
                    -5%
                  </button>
                  <button
                    type="button"
                    className="wb-btn wb-btn-xs"
                    onClick={() =>
                      updateCurve(selectedCurve.name, (c) =>
                        c.kind === 'graph'
                          ? { ...c, points: c.points.map(([t, d]) => [t, clamp(d + 5, 0, 100)]) }
                          : c,
                      )
                    }
                  >
                    +5%
                  </button>
                  <button
                    type="button"
                    className="wb-btn wb-btn-xs"
                    onClick={() =>
                      updateCurve(selectedCurve.name, (c) =>
                        c.kind === 'graph'
                          ? { ...c, points: c.points.map(([t, d]) => [clamp(t - 2, 0, 115), d]) }
                          : c,
                      )
                    }
                  >
                    -2°C
                  </button>
                  <button
                    type="button"
                    className="wb-btn wb-btn-xs"
                    onClick={() =>
                      updateCurve(selectedCurve.name, (c) =>
                        c.kind === 'graph'
                          ? { ...c, points: c.points.map(([t, d]) => [clamp(t + 2, 0, 115), d]) }
                          : c,
                      )
                    }
                  >
                    +2°C
                  </button>
                </div>
              </div>

              <GraphCurveSvg
                curve={selectedCurve}
                liveTemp={metrics?.physicalTemps[selectedCurve.sensor] ?? null}
                onChangePoints={(points) =>
                  updateCurve(selectedCurve.name, (c) => (c.kind === 'graph' ? { ...c, points } : c))
                }
              />

              <div className="wb-point-list">
                {selectedCurve.points.map(([t, d], idx) => (
                  <div key={idx} className="wb-point-row">
                    <input
                      type="number"
                      className="wb-num-input"
                      aria-label={`Point ${idx + 1} temperature`}
                      min={0}
                      max={115}
                      step={0.5}
                      value={t}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateCurve(selectedCurve.name, (c) => {
                          if (c.kind !== 'graph') return c;
                          const next = c.points.map((p, i) => (i === idx ? ([val, p[1]] as CurvePoint) : p));
                          return { ...c, points: next.sort((a, b) => a[0] - b[0]) };
                        });
                      }}
                    />
                    <span>°C →</span>
                    <input
                      type="number"
                      className="wb-num-input"
                      aria-label={`Point ${idx + 1} duty %`}
                      min={0}
                      max={100}
                      step={1}
                      value={d}
                      onChange={(e) => {
                        const val = clamp(Number(e.target.value), 0, 100);
                        updateCurve(selectedCurve.name, (c) => {
                          if (c.kind !== 'graph') return c;
                          const next = c.points.map((p, i) => (i === idx ? ([p[0], val] as CurvePoint) : p));
                          return { ...c, points: next };
                        });
                      }}
                    />
                    <span>%</span>
                    {selectedCurve.points.length > 2 && (
                      <button
                        type="button"
                        className="wb-btn wb-btn-xs"
                        onClick={() =>
                          updateCurve(selectedCurve.name, (c) =>
                            c.kind === 'graph'
                              ? { ...c, points: c.points.filter((_, i) => i !== idx) }
                              : c,
                          )
                        }
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  className="wb-btn wb-btn-xs"
                  onClick={() =>
                    updateCurve(selectedCurve.name, (c) => {
                      if (c.kind !== 'graph') return c;
                      const last = c.points.at(-1) ?? [70, 50];
                      const nextPt: CurvePoint = [clamp(last[0] + 5, 0, 115), clamp(last[1] + 10, 0, 100)];
                      return { ...c, points: [...c.points, nextPt].sort((a, b) => a[0] - b[0]) };
                    })
                  }
                >
                  + Add point
                </button>
              </div>

              <div className="wb-ctrl-num-grid">
                {(
                  [
                    ['Hyst Up °C', 'hystUp', 0, 20, 0.2],
                    ['Hyst Down °C', 'hystDown', 0, 20, 0.2],
                    ['Resp Up (s)', 'upDelay', 0, 30, 1],
                    ['Resp Down (s)', 'downDelay', 0, 30, 1],
                  ] as const
                ).map(([lbl, field, min, max, step]) => (
                  <label key={field} className="wb-num-field">
                    <span>{lbl}</span>
                    <input
                      type="number"
                      className="wb-num-input"
                      min={min}
                      max={max}
                      step={step}
                      value={selectedCurve[field]}
                      onChange={(e) =>
                        updateCurve(selectedCurve.name, (c) =>
                          c.kind === 'graph' ? { ...c, [field]: Number(e.target.value) } : c,
                        )
                      }
                    />
                  </label>
                ))}
                <label className="wb-check-label wb-force-apply">
                  <input
                    type="checkbox"
                    checked={selectedCurve.ignoreAtLimits}
                    onChange={(e) =>
                      updateCurve(selectedCurve.name, (c) =>
                        c.kind === 'graph' ? { ...c, ignoreAtLimits: e.target.checked } : c,
                      )
                    }
                  />
                  Ignore hysteresis at limits
                </label>
              </div>
            </div>
          )}

          {selectedCurve?.kind === 'trigger' && (
            <div className="wb-ctrl-num-grid">
              <label className="wb-num-field wb-force-apply">
                <span>Sensor</span>
                <select
                  className="wb-select"
                  value={selectedCurve.sensor}
                  onChange={(e) =>
                    updateCurve(selectedCurve.name, (c) =>
                      c.kind === 'trigger' ? { ...c, sensor: e.target.value as SensorKey } : c,
                    )
                  }
                >
                  {SENSOR_OPTIONS.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              {(
                [
                  ['Load Temp °C', 'loadTemp', 0, 115],
                  ['Load Speed %', 'loadSpeed', 0, 100],
                  ['Idle Temp °C', 'idleTemp', 0, 115],
                  ['Idle Speed %', 'idleSpeed', 0, 100],
                  ['Resp Up (s)', 'upDelay', 0, 30],
                  ['Resp Down (s)', 'downDelay', 0, 30],
                ] as const
              ).map(([lbl, field, min, max]) => (
                <label key={field} className="wb-num-field">
                  <span>{lbl}</span>
                  <input
                    type="number"
                    className="wb-num-input"
                    min={min}
                    max={max}
                    value={selectedCurve[field]}
                    onChange={(e) =>
                      updateCurve(selectedCurve.name, (c) =>
                        c.kind === 'trigger' ? { ...c, [field]: Number(e.target.value) } : c,
                      )
                    }
                  />
                </label>
              ))}
            </div>
          )}

          {selectedCurve?.kind === 'flat' && (
            <div className="wb-slider-row">
              <label>Flat Speed (%)</label>
              <span>{selectedCurve.percent}%</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={selectedCurve.percent}
                onChange={(e) =>
                  updateCurve(selectedCurve.name, (c) =>
                    c.kind === 'flat' ? { ...c, percent: Number(e.target.value) } : c,
                  )
                }
              />
            </div>
          )}

          {selectedCurve?.kind === 'mix' && (
            <div className="wb-mix-editor">
              <label className="wb-num-field">
                <span>Mix Function</span>
                <select
                  className="wb-select"
                  value={selectedCurve.operation}
                  onChange={(e) =>
                    updateCurve(selectedCurve.name, (c) =>
                      c.kind === 'mix' ? { ...c, operation: Number(e.target.value) } : c,
                    )
                  }
                >
                  {MIX_OPERATION_OPTIONS.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label} — {op.description}
                    </option>
                  ))}
                </select>
              </label>
              <div className="wb-mix-children">
                {selectedCurve.children.map((child, idx) => (
                  <div key={`${child}-${idx}`} className="wb-mix-child-row">
                    <span>{child}</span>
                    <button
                      type="button"
                      className="wb-btn wb-btn-xs"
                      onClick={() =>
                        updateCurve(selectedCurve.name, (c) =>
                          c.kind === 'mix'
                            ? { ...c, children: c.children.filter((_, i) => i !== idx) }
                            : c,
                        )
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <select
                  className="wb-select"
                  aria-label="Add child curve to mix"
                  value=""
                  onChange={(e) => {
                    const candidate = e.target.value;
                    if (!candidate) return;
                    if (wouldCreateMixCycle(active.curves, selectedCurve.name, candidate)) {
                      setCurveError('Cannot add curve: would create a circular Mix dependency.');
                      return;
                    }
                    setCurveError('');
                    updateCurve(selectedCurve.name, (c) =>
                      c.kind === 'mix' && !c.children.includes(candidate)
                        ? { ...c, children: [...c.children, candidate] }
                        : c,
                    );
                  }}
                >
                  <option value="">+ Add child curve…</option>
                  {active.curves
                    .filter((c) => c.name !== selectedCurve.name && !selectedCurve.children.includes(c.name))
                    .map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'hardware' && (
        <div className="wb-card wb-hw-card">
          <div className="wb-hw-grid">
            <label className="wb-num-field">
              <span>Case Layout</span>
              <select
                className="wb-select"
                value={active.caseLayout ?? 'horizontal'}
                onChange={(e) => mutateDraft((d) => applyLayoutChange(d, e.target.value as 'horizontal' | 'verticalAerodeck'))}
              >
                <option value="horizontal">Horizontal B4-mATX</option>
                <option value="verticalAerodeck">Vertical + AeroDeck</option>
              </select>
            </label>
            <label className="wb-num-field">
              <span>Radiator Direction</span>
              <select
                className="wb-select"
                value={active.radiatorDirection ?? 'intake'}
                onChange={(e) =>
                  mutateDraft((d) => ({ ...d, radiatorDirection: e.target.value as 'intake' | 'exhaust' }))
                }
              >
                <option value="intake">Intake</option>
                <option value="exhaust">Exhaust</option>
              </select>
            </label>
            <label className="wb-num-field">
              <span>Top / Back Direction</span>
              <select
                className="wb-select"
                value={active.topDirection ?? 'exhaust'}
                onChange={(e) =>
                  mutateDraft((d) => ({ ...d, topDirection: e.target.value as 'exhaust' | 'intake' }))
                }
              >
                <option value="exhaust">Exhaust</option>
                <option value="intake">Intake</option>
              </select>
            </label>
          </div>

          {active.caseLayout === 'verticalAerodeck' && active.controls.bottom && (
            <div className="wb-save-checks">
              <label className="wb-check-label">
                <input
                  type="checkbox"
                  checked={active.bottomMod === 'upperGpuLouver'}
                  onChange={(e) =>
                    mutateDraft((d) => ({
                      ...d,
                      bottomMod: e.target.checked ? 'upperGpuLouver' : undefined,
                    }))
                  }
                />
                Upper GPU Louver
              </label>
              <label className="wb-check-label">
                <input
                  type="checkbox"
                  checked={Boolean(active.bottomSpacers)}
                  onChange={(e) =>
                    mutateDraft((d) => ({
                      ...d,
                      bottomSpacers: e.target.checked,
                    }))
                  }
                />
                12 mm Bottom Spacers
              </label>
            </div>
          )}

          <div className="wb-hw-fans">
            {(['radiator', 'top', 'bottom', 'aerodeck'] as ChassisFanBank[]).map((bank) => {
              if (bank === 'aerodeck' && active.caseLayout !== 'verticalAerodeck') return null;
              const currentKey = findFanModelKey(active.fanHardware?.[bank]) ?? '';
              return (
                <label key={bank} className="wb-num-field">
                  <span>{CONTROL_TITLES[bank]} Model</span>
                  <select
                    className="wb-select"
                    value={currentKey}
                    onChange={(e) => {
                      const val = e.target.value as FanModelKey | '';
                      mutateDraft((d) => {
                        const nextHw = { ...(d.fanHardware ?? {}) };
                        if (!val) delete nextHw[bank];
                        else nextHw[bank] = FAN_MODEL_OPTIONS.find((o) => o.key === val)!.hardware;
                        d.fanHardware = Object.keys(nextHw).length > 0 ? nextHw : undefined;
                        return d;
                      });
                    }}
                  >
                    <option value="">Default (profile stock)</option>
                    {FAN_MODEL_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
