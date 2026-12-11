'use client';

import React, { useState } from 'react';
import type { BottomFanMod, CaseLayoutId, FanDirection, RadiatorDirection } from '@/lib/caseGeometry';
import type { FanHardwareOverrides } from '@/lib/fanHardware';
import type { ControlKey } from '@/lib/fanProfiles';
import type { ActuatorKey, CFDMetrics, ManualFanOverrides } from '@/lib/physics/cfdSolver';

export interface RotorMeta {
  id: string;
  bank: ActuatorKey;
  label: string;
}

export function getBankRotors(bank: ActuatorKey, layout: CaseLayoutId): RotorMeta[] {
  const isVertical = layout === 'verticalAerodeck';
  switch (bank) {
    case 'radiator':
      return (isVertical ? ['Lower', 'Mid', 'Upper'] : ['Rear', 'Mid', 'Front']).map((pos, i) => ({
        id: `side-${i}`,
        bank,
        label: `Radiator · ${pos}`,
      }));
    case 'top':
      return (isVertical ? ['Lower', 'Upper'] : ['Rear', 'Center']).map((pos, i) => ({
        id: `top-${i}`,
        bank,
        label: `${isVertical ? 'Back' : 'Top'} · ${pos}`,
      }));
    case 'bottom':
      return (isVertical ? ['Lower', 'Mid', 'Upper'] : ['Rear', 'Mid', 'Front']).map((pos, i) => ({
        id: `bottom-${i}`,
        bank,
        label: `${isVertical ? 'Inner Front' : 'Bottom'} · ${pos}`,
      }));
    case 'aerodeck':
      return ['Lower', 'Mid', 'Upper'].map((pos, i) => ({
        id: `aerodeck-${i}`,
        bank,
        label: `AeroDeck · ${pos}`,
      }));
    case 'gpu':
      return (isVertical ? ['Lower', 'Center', 'Upper'] : ['Rear', 'Center', 'Tip']).map((pos, i) => ({
        id: `gpu-${i}`,
        bank,
        label: `GPU · ${pos}`,
      }));
    case 'psu':
      return [{ id: 'psu-0', bank, label: 'PSU · SP850 V2 92 mm' }];
    case 'pump':
      return [];
  }
}

export function rotorBankFromId(rotorId: string): ActuatorKey | null {
  if (rotorId.startsWith('side-')) return 'radiator';
  if (rotorId.startsWith('top-')) return 'top';
  if (rotorId.startsWith('bottom-')) return 'bottom';
  if (rotorId.startsWith('aerodeck-')) return 'aerodeck';
  if (rotorId.startsWith('gpu-')) return 'gpu';
  if (rotorId.startsWith('psu-')) return 'psu';
  return null;
}

export function getRotorLabel(rotorId: string, layout: CaseLayoutId): string {
  const bank = rotorBankFromId(rotorId);
  if (!bank) return rotorId;
  return getBankRotors(bank, layout).find((r) => r.id === rotorId)?.label ?? rotorId;
}

interface ChannelRow {
  key: ActuatorKey;
  label: string;
  duty: number;
  dutyB?: number;
  rpm: number;
  sub: string;
  color: string;
}

export function ManualFanControlCard({
  metrics,
  metricsB,
  vsMode,
  caseLayout,
  fanHardware,
  manualFans,
  onChangeManualFans,
  selectedRotorId,
  onSelectRotor,
}: {
  metrics: CFDMetrics;
  metricsB: CFDMetrics | null;
  vsMode: boolean;
  caseLayout: CaseLayoutId;
  fanHardware?: FanHardwareOverrides;
  manualFans: ManualFanOverrides;
  onChangeManualFans: React.Dispatch<React.SetStateAction<ManualFanOverrides>>;
  selectedRotorId: string | null;
  onSelectRotor: (rotorId: string) => void;
}) {
  const [expandedBanks, setExpandedBanks] = useState<Partial<Record<ActuatorKey, boolean>>>({});

  const radDir: RadiatorDirection = metrics.radiatorDirection ?? 'intake';
  const topDir: FanDirection = metrics.topDirection ?? 'exhaust';
  const bottomMod: BottomFanMod | undefined = metrics.bottomMod;
  const bottomSpacers = Boolean(metrics.bottomSpacers);

  const rows: ChannelRow[] = [
    {
      key: 'radiator',
      label: `Radiator${radDir === 'exhaust' ? ' (exhaust)' : ''} · 3× ${fanHardware?.radiator?.name ?? 'RS120'}`,
      duty: metrics.duties.radiator,
      dutyB: metricsB?.duties.radiator,
      rpm: metrics.rpms.radiator,
      sub: `${metrics.flowsCfm.radiator.toFixed(1)} CFM (R ${metrics.flowsCfm.radiatorRear.toFixed(1)} · M ${metrics.flowsCfm.radiatorMid.toFixed(1)} · F ${metrics.flowsCfm.radiatorFront.toFixed(1)})`,
      color: '#ffffff',
    },
    {
      key: 'top',
      label: `${caseLayout === 'verticalAerodeck' ? 'Back' : 'Top'}${topDir === 'intake' ? ' (intake)' : ''} · 2× ${fanHardware?.top?.name ?? '15 mm slim'}`,
      duty: metrics.duties.top,
      dutyB: metricsB?.duties.top,
      rpm: metrics.rpms.top,
      sub: `${metrics.flowsCfm.top.toFixed(1)} CFM (Rear ${metrics.flowsCfm.topRear.toFixed(1)} vs Center ${metrics.flowsCfm.topCenter.toFixed(1)})`,
      color: '#d4d4d4',
    },
    ...(metrics.duties.bottom !== undefined
      ? [
          {
            key: 'bottom' as const,
            label: `${caseLayout === 'verticalAerodeck' ? 'Inner front' : 'Bottom'}${bottomMod === 'upperGpuLouver' || bottomSpacers ? ` (${[...(bottomSpacers ? ['spacers'] : []), ...(bottomMod === 'upperGpuLouver' ? ['GPU louver'] : [])].join(' + ')})` : ''} · 3× ${fanHardware?.bottom?.name ?? 'P12 Pro Rev'}`,
            duty: metrics.duties.bottom,
            dutyB: metricsB?.duties.bottom,
            rpm: metrics.rpms.bottom ?? 0,
            sub: `${(metrics.flowsCfm.bottom ?? 0).toFixed(1)} CFM (Front bypass ${metrics.flowsCfm.bottomBypass.toFixed(1)} CFM)`,
            color: '#a3a3a3',
          },
        ]
      : []),
    ...(metrics.duties.aerodeck !== undefined
      ? [
          {
            key: 'aerodeck' as const,
            label: `AeroDeck · 3× ${fanHardware?.aerodeck?.name ?? 'P12 Pro PST CO'}`,
            duty: metrics.duties.aerodeck,
            dutyB: metricsB?.duties.aerodeck,
            rpm: metrics.rpms.aerodeck ?? 0,
            sub:
              metrics.duties.bottom !== undefined
                ? `${(metrics.flowsCfm.aerodeck ?? 0).toFixed(1)} CFM → gap plenum → inner front`
                : `${(metrics.flowsCfm.aerodeck ?? 0).toFixed(1)} CFM → open front → GPU (${metrics.flowsCfm.bottomBypass.toFixed(1)} CFM bypass)`,
            color: '#e5e5e5',
          },
        ]
      : []),
    {
      key: 'gpu',
      label: 'GPU · 3× WINDFORCE',
      duty: metrics.duties.gpu,
      dutyB: metricsB?.duties.gpu,
      rpm: metrics.rpms.gpu,
      sub: `Screen Cooling ${metrics.flowsCfm.gpuScreenCooling.toFixed(1)} · Side fins ${metrics.flowsCfm.gpuSideFins.toFixed(1)} CFM`,
      color: '#f87171',
    },
    {
      key: 'pump',
      label: 'Pump · Nautilus 360',
      duty: metrics.duties.pump,
      dutyB: metricsB?.duties.pump,
      rpm: metrics.rpms.pump,
      sub: `Hose pocket ΔP ${metrics.pressuresPa.hosePocket.toFixed(1)} Pa · GPU ΔP ${metrics.pressuresPa.gpuPlenum.toFixed(1)} Pa`,
      color: '#737373',
    },
    {
      key: 'psu',
      label: 'PSU · SP850 V2 92 mm',
      duty: metrics.duties.psu,
      dutyB: metricsB?.duties.psu,
      rpm: metrics.rpms.psu,
      sub: `PSU Bay ${metrics.diagnostics.psuC.toFixed(1)} °C`,
      color: '#efcf88',
    },
  ];

  const manualCount =
    Object.keys(manualFans.channels ?? {}).length + Object.keys(manualFans.rotors ?? {}).length;

  const setChannelManual = (key: ActuatorKey, pct: number | null) => {
    onChangeManualFans((prev) => {
      const nextChannels = { ...(prev.channels ?? {}) };
      const nextRotors = { ...(prev.rotors ?? {}) };
      if (pct === null) {
        delete nextChannels[key];
      } else {
        nextChannels[key] = Math.max(0, Math.min(100, Math.round(pct)));
      }
      for (const r of getBankRotors(key, caseLayout)) delete nextRotors[r.id];
      return {
        ...(Object.keys(nextChannels).length ? { channels: nextChannels } : {}),
        ...(Object.keys(nextRotors).length ? { rotors: nextRotors } : {}),
      };
    });
  };

  const setRotorManual = (rotorId: string, pct: number | null) => {
    onChangeManualFans((prev) => {
      const nextRotors = { ...(prev.rotors ?? {}) };
      if (pct === null) delete nextRotors[rotorId];
      else nextRotors[rotorId] = Math.max(0, Math.min(100, Math.round(pct)));
      return {
        ...(prev.channels && Object.keys(prev.channels).length ? { channels: prev.channels } : {}),
        ...(Object.keys(nextRotors).length ? { rotors: nextRotors } : {}),
      };
    });
  };

  return (
    <div className="wb-card">
      <div className="wb-card-title" role="heading" aria-level={2}>
        <span>Fans &amp; Manual Control{vsMode ? ' · A' : ''}</span>
        <span className="wb-manual-head-actions">
          {manualCount > 0 ? (
            <button
              type="button"
              className="wb-btn wb-btn-xs warn"
              onClick={() => onChangeManualFans({})}
              title="Clear all manual channel and individual rotor overrides"
            >
              Reset all ({manualCount})
            </button>
          ) : (
            <span>Auto</span>
          )}
        </span>
      </div>

      {rows.map((row) => {
        const rotors = getBankRotors(row.key, caseLayout);
        const channelOverride = manualFans.channels?.[row.key];
        const hasRotorOverride = rotors.some((r) => manualFans.rotors?.[r.id] !== undefined);
        const isManual = channelOverride !== undefined || hasRotorOverride;
        const sliderVal = Math.round(channelOverride ?? row.duty);
        const selectedInBank = selectedRotorId ? rotors.some((r) => r.id === selectedRotorId) : false;
        const isExpanded = Boolean(expandedBanks[row.key] ?? (selectedInBank || hasRotorOverride));

        return (
          <div key={row.key} className={`wb-fan-card${isManual ? ' wb-fan-card-manual' : ''}`}>
            <div className="wb-fan-head">
              <strong>{row.label}</strong>
              <span>
                {row.duty.toFixed(0)}% · {Math.round(row.rpm)} RPM
              </span>
            </div>
            <div className="wb-bar-track">
              <div className="wb-bar-fill" style={{ width: `${row.duty}%`, background: row.color }} />
            </div>
            {vsMode && row.dutyB !== undefined && (
              <div className="wb-bar-track wb-bar-track-b">
                <div className="wb-bar-fill" style={{ width: `${row.dutyB}%`, background: 'var(--profile-b)' }} />
              </div>
            )}
            <div className="wb-fan-sub">{row.sub}</div>

            <div className="wb-fan-manual-row">
              <button
                type="button"
                className={`wb-btn wb-btn-xs ${isManual ? 'warn' : ''}`}
                aria-pressed={isManual}
                onClick={() => setChannelManual(row.key, isManual ? null : Math.round(row.duty))}
              >
                {isManual ? 'Manual' : 'Auto'}
              </button>
              <input
                type="range"
                aria-label={`${row.label} manual PWM %`}
                min={0}
                max={100}
                step={1}
                value={sliderVal}
                onChange={(e) => setChannelManual(row.key, Number(e.target.value))}
              />
              <input
                type="number"
                className="wb-num-input"
                aria-label={`${row.label} manual PWM % value`}
                min={0}
                max={100}
                value={sliderVal}
                onChange={(e) => setChannelManual(row.key, Number(e.target.value))}
              />
              <div className="wb-quick-pcts">
                {[0, 50, 100].map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="wb-btn wb-btn-xs"
                    onClick={() => setChannelManual(row.key, p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {rotors.length > 1 && (
              <div className="wb-rotor-split">
                <button
                  type="button"
                  className="wb-link-btn wb-rotor-toggle"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedBanks((prev) => ({ ...prev, [row.key]: !isExpanded }))}
                >
                  {isExpanded ? '▾' : '▸'} Individual fans ({rotors.length})
                </button>
                {isExpanded && (
                  <div className="wb-rotor-list">
                    {rotors.map((r) => {
                      const rOverride = manualFans.rotors?.[r.id];
                      const rDuty = metrics.rotorDuties?.[r.id] ?? row.duty;
                      const rRpm = metrics.rotorRpms?.[r.id] ?? row.rpm;
                      const rFlow = metrics.rotorFlowsCfm?.[r.id];
                      const rManual = rOverride !== undefined;
                      const isSel = selectedRotorId === r.id;
                      return (
                        <div key={r.id} className={`wb-rotor-row${isSel ? ' selected' : ''}`}>
                          <div className="wb-rotor-row-head">
                            <button
                              type="button"
                              className="wb-link-btn wb-rotor-name"
                              onClick={() => onSelectRotor(r.id)}
                              title="Select & focus this fan in 3D"
                            >
                              {r.label}
                            </button>
                            <span className="wb-rotor-telemetry">
                              {Math.round(rDuty)}% · {Math.round(rRpm)} RPM
                              {rFlow !== undefined ? ` · ${rFlow.toFixed(1)} CFM` : ''}
                            </span>
                          </div>
                          <div className="wb-fan-manual-row">
                            <button
                              type="button"
                              className={`wb-btn wb-btn-xs ${rManual ? 'warn' : ''}`}
                              aria-pressed={rManual}
                              onClick={() => setRotorManual(r.id, rManual ? null : Math.round(rDuty))}
                            >
                              {rManual ? 'Manual' : 'Auto'}
                            </button>
                            <input
                              type="range"
                              aria-label={`${r.label} manual %`}
                              min={0}
                              max={100}
                              step={1}
                              value={Math.round(rOverride ?? rDuty)}
                              onChange={(e) => setRotorManual(r.id, Number(e.target.value))}
                            />
                            <input
                              type="number"
                              className="wb-num-input"
                              aria-label={`${r.label} manual % value`}
                              min={0}
                              max={100}
                              value={Math.round(rOverride ?? rDuty)}
                              onChange={(e) => setRotorManual(r.id, Number(e.target.value))}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ViewportFanQuickControl({
  rotorId,
  caseLayout,
  metrics,
  manualFans,
  onChangeManualFans,
  onClose,
  onTuneBank,
}: {
  rotorId: string;
  caseLayout: CaseLayoutId;
  metrics: CFDMetrics | null;
  manualFans: ManualFanOverrides;
  onChangeManualFans: React.Dispatch<React.SetStateAction<ManualFanOverrides>>;
  onClose: () => void;
  onTuneBank: (bank: ControlKey) => void;
}) {
  const bank = rotorBankFromId(rotorId);
  const [scope, setScope] = useState<'rotor' | 'bank'>('rotor');
  if (!bank) return null;

  const isMulti = getBankRotors(bank, caseLayout).length > 1;
  const effectiveScope = isMulti ? scope : 'bank';
  const label = getRotorLabel(rotorId, caseLayout);
  const rDuty = metrics?.rotorDuties?.[rotorId] ?? metrics?.duties[bank] ?? 0;
  const rRpm = metrics?.rotorRpms?.[rotorId] ?? metrics?.rpms[bank] ?? 0;
  const rFlow = metrics?.rotorFlowsCfm?.[rotorId];

  const isManual =
    effectiveScope === 'rotor'
      ? manualFans.rotors?.[rotorId] !== undefined
      : manualFans.channels?.[bank] !== undefined;
  const sliderVal = Math.round(
    effectiveScope === 'rotor'
      ? (manualFans.rotors?.[rotorId] ?? rDuty)
      : (manualFans.channels?.[bank] ?? metrics?.duties[bank] ?? 0),
  );

  const setVal = (pct: number | null) => {
    onChangeManualFans((prev) => {
      if (effectiveScope === 'rotor') {
        const nextRotors = { ...(prev.rotors ?? {}) };
        if (pct === null) delete nextRotors[rotorId];
        else nextRotors[rotorId] = Math.max(0, Math.min(100, Math.round(pct)));
        return {
          ...(prev.channels && Object.keys(prev.channels).length ? { channels: prev.channels } : {}),
          ...(Object.keys(nextRotors).length ? { rotors: nextRotors } : {}),
        };
      }
      const nextChannels = { ...(prev.channels ?? {}) };
      const nextRotors = { ...(prev.rotors ?? {}) };
      if (pct === null) delete nextChannels[bank];
      else nextChannels[bank] = Math.max(0, Math.min(100, Math.round(pct)));
      for (const r of getBankRotors(bank, caseLayout)) delete nextRotors[r.id];
      return {
        ...(Object.keys(nextChannels).length ? { channels: nextChannels } : {}),
        ...(Object.keys(nextRotors).length ? { rotors: nextRotors } : {}),
      };
    });
  };

  const canTune = bank === 'radiator' || bank === 'top' || bank === 'bottom' || bank === 'aerodeck';

  return (
    <div className="wb-3d-fan-bar" role="region" aria-label={`3D fan control for ${label}`}>
      <div className="wb-3d-fan-bar-head">
        <div>
          <strong>{label}</strong>
          <span className="wb-3d-fan-stats">
            {Math.round(rDuty)}% · {Math.round(rRpm)} RPM{rFlow !== undefined ? ` · ${rFlow.toFixed(1)} CFM` : ''}
          </span>
        </div>
        <div className="wb-3d-fan-head-actions">
          {isMulti && (
            <div className="wb-scope-toggle" role="group" aria-label="Control scope">
              <button
                type="button"
                className={`wb-btn wb-btn-xs ${scope === 'rotor' ? 'active' : ''}`}
                onClick={() => setScope('rotor')}
              >
                This fan
              </button>
              <button
                type="button"
                className={`wb-btn wb-btn-xs ${scope === 'bank' ? 'active' : ''}`}
                onClick={() => setScope('bank')}
              >
                Whole bank
              </button>
            </div>
          )}
          {canTune && (
            <button type="button" className="wb-btn wb-btn-xs" onClick={() => onTuneBank(bank)}>
              Tune curve →
            </button>
          )}
          <button type="button" className="wb-btn wb-btn-xs" aria-label="Close 3D fan control" onClick={onClose}>
            ×
          </button>
        </div>
      </div>

      <div className="wb-fan-manual-row">
        <button
          type="button"
          className={`wb-btn wb-btn-xs ${isManual ? 'warn' : ''}`}
          aria-pressed={isManual}
          onClick={() => setVal(isManual ? null : sliderVal)}
        >
          {isManual ? 'Manual' : 'Auto'}
        </button>
        <input
          type="range"
          aria-label="3D fan manual %"
          min={0}
          max={100}
          step={1}
          value={sliderVal}
          onChange={(e) => setVal(Number(e.target.value))}
        />
        <input
          type="number"
          className="wb-num-input"
          aria-label="3D fan manual % value"
          min={0}
          max={100}
          value={sliderVal}
          onChange={(e) => setVal(Number(e.target.value))}
        />
        <div className="wb-quick-pcts">
          {[0, 50, 100].map((p) => (
            <button key={p} type="button" className="wb-btn wb-btn-xs" onClick={() => setVal(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
