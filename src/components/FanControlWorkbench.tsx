'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AirflowViewport,
  AirflowViewportHandle,
  CameraPresetKey,
  CameraState,
} from '@/components/AirflowViewport';
import { ManualFanControlCard, ViewportFanQuickControl } from '@/components/ManualFanControlCard';
import { ProfileTunerPanel } from '@/components/ProfileTunerPanel';
import { ProfileComparison } from '@/components/ProfileComparison';
import { BenchmarkDialog, type BenchmarkDialogHandle } from '@/components/BenchmarkDialog';
import { AutoTuneDialog, type AutoTuneDialogHandle } from '@/components/AutoTuneDialog';
import { FdsLeaderboard, FdsStandingStrip } from '@/components/FdsLeaderboard';
import { getProbeLocations, ComponentHeatLegend, TemperatureLegend, TemperatureProbe } from '@/components/TemperatureProbe';
import { ThermalHistoryChart, type ThermalSample } from '@/components/ThermalHistoryChart';
import { useCaseSimulation } from '@/components/useCaseSimulation';
import { AIRFLOW_CONTROLS, DUST_PERCENT_RANGE, HARDWARE_FAULT_CONTROLS, ROOM_AMBIENT_RANGE, SENSOR_FAULT_CONTROLS } from '@/components/simulationControls';
import {
  AlertTriangleIcon,
  CompareIcon,
  CubeIcon,
  DustIcon,
  FaultIcon,
  InfoCircleIcon,
  ShieldCheckIcon,
  ThermometerIcon,
  TrophyIcon,
} from '@/components/Icons';
import { buildHistoryLeaderboard, type BenchmarkHistorySummary } from '@/lib/benchmarkHistory';
import {
  CASE_CENTER, CaseLayoutId, DESK_GAP_MM, REASONING_ITEMS, Vec3, VERTICAL_DESK_GAP_MM, getCaseSpecs,
} from '@/lib/caseGeometry';
import type { BottomFanMod, FanDirection, FanHardwareOverrides, RadiatorDirection } from '@/lib/fanHardware';
import { getAllProfiles, getProfile, registerProfiles, type ControlKey, ProfileDefinition, ProfileId } from '@/lib/fanProfiles';
import { cloneProfileAsDraft, DRAFT_PROFILE_ID } from '@/lib/profileEditor';
import { extractAirSlice, gridBoundsForLayout, slicePositionMm, SliceAxis, SliceMetric, SliceTextureData } from '@/lib/physics/airflowField';
import { coolingPerformance } from '@/lib/physics/coolingComparison';
import { FIELD_SCALES, scaleCss } from '@/lib/physics/fieldColors';
import {
  CFDMetrics,
  DEFAULT_FAULTS,
  DEFAULT_UNCERTAINTIES,
  type ManualFanOverrides,
  PhysicsUncertainties,
  SimulationFaults,
  SimulationInputs,
  WORKLOAD_PRESETS,
  WorkloadPresetId,
} from '@/lib/physics/cfdSolver';

const VERTICAL_SPECS = getCaseSpecs('verticalAerodeck');
const INITIAL_PARTS: Record<string, boolean> = Object.fromEntries(
  VERTICAL_SPECS.components.map((c) => [c.id, true]),
);
const INITIAL_FLOWS: Record<string, boolean> = Object.fromEntries(
  VERTICAL_SPECS.flows.map((f) => [f.id, true]),
);

function getFlowSpeeds(metrics: CFDMetrics): Record<string, number> {
  const f = metrics.flowsCfm;
  return {
    side: Math.max(0.25, f.radiator / 35),
    ...(f.bottom !== undefined ? { bottom: Math.max(0.25, f.bottom / 38) } : {}),
    ...(f.aerodeck !== undefined ? { aerodeck: Math.max(0.25, f.aerodeck / 38) } : {}),
    gpu: Math.max(0.25, (f.gpuScreenCooling + metrics.rpms.gpu / 900) / 14),
    gpuSide: Math.max(0.25, f.gpuSideFins / 18),
    gpuRear: Math.max(0.2, Math.abs(f.rearPassiveBleed) / 12),
    top: Math.max(0.25, f.top / 35),
    warm: Math.max(0.25, (f.top + f.gpuScreenCooling) / 45),
    vents: Math.max(0.2, (Math.abs(f.rearPassiveBleed) + Math.abs(f.frontPassiveBleed)) / 14),
    psu: Math.max(0.2, metrics.rpms.psu / 900),
  };
}

const CHECK_ROWS: [string, string, number, (m: CFDMetrics) => number][] = [
  ['Acoustic noise', 'dBA', 1, (m) => m.diagnostics.noiseDba],
  ['Unfiltered dust intake', 'CFM', 2, (m) => m.diagnostics.unfilteredIntakeCfm],
  ['Internal dust ingress', 'mg/hr', 3, (m) => m.diagnostics.dustIngressMgHr],
  ['Filter dust load', 'mg/hr', 2, (m) => m.diagnostics.filterLoadMgHr],
  ['Stagnant hot cells', '%', 1, (m) => m.diagnostics.stagnantHotPct],
  ['PSU bay temperature', '°C', 1, (m) => m.diagnostics.psuC],
  ['Case air mean', '°C', 1, (m) => m.diagnostics.meanAirTempC],
  ['Case air peak', '°C', 1, (m) => m.diagnostics.maxAirTempC],
  ['Case shell (est.)', '°C', 1, (m) => m.diagnostics.caseShellTempC],
  ['Case-air rise above room', '°C', 1, (m) => m.diagnostics.caseAirRiseC],
  ['Thermal soak rate', '°C/min', 2, (m) => m.diagnostics.soakRateCPerMin],
  ['Radiator air warming', '°C', 1, (m) => m.diagnostics.radAirAddedC],
  ['SSD air warming', '°C', 1, (m) => m.diagnostics.ssdAirAddedC],
  ['RAM air warming', '°C', 1, (m) => m.diagnostics.dimmAirAddedC],
  ['GPU intake air', '°C', 1, (m) => m.diagnostics.gpuIntakeTempC],
  ['Hose pocket air', '°C', 1, (m) => m.diagnostics.hosePocketTempC],
  ['Fan backflow', 'CFM', 2, (m) => m.diagnostics.backflowCfm],
  ['Bottom front bypass', '%', 0, (m) => m.diagnostics.bypassPct],
  ['Airflow per cooling watt', 'CFM/W', 1, (m) => m.diagnostics.cfmPerWatt],
  ['Heat input', 'W', 1, (m) => m.heatBalance.inputW],
  ['Heat through vents', 'W', 1, (m) => m.heatBalance.exhaustW],
  ['Heat through surfaces and PSU', 'W', 1, (m) => m.heatBalance.surfaceLossW],
  ['Heat stored per second', 'W', 1, (m) => m.heatBalance.storedW],
  ['Unaccounted heat', 'W', 3, (m) => Math.abs(m.heatBalance.residualW)],
  ['Case intake', 'CFM', 1, (m) => m.flowsCfm.netIntake],
  ['Case exhaust', 'CFM', 1, (m) => m.flowsCfm.netExhaust],
  ['Intake/exhaust mismatch', 'CFM', 2, (m) => m.flowsCfm.balanceErrorCfm],
  ['Peak local flow divergence', 's⁻¹', 2, (m) => m.maxDivergence],
];

function ModelChecks({ a, b, layout, hasBottomFans, fanHardware, radiatorDirection = 'intake', topDirection = 'exhaust', bottomMod, bottomSpacers = false }: {
  a: CFDMetrics;
  b: CFDMetrics | null;
  layout: CaseLayoutId;
  hasBottomFans: boolean;
  fanHardware?: FanHardwareOverrides;
  radiatorDirection?: RadiatorDirection;
  topDirection?: FanDirection;
  bottomMod?: BottomFanMod;
  bottomSpacers?: boolean;
}) {
  const bounds = gridBoundsForLayout(layout);
  const isVertical = layout === 'verticalAerodeck';
  const deckName = fanHardware?.aerodeck?.name ?? 'P12 Pro PST CO';
  const radName = fanHardware?.radiator?.name ?? 'RS120';
  const topName = fanHardware?.top?.name ?? '15 mm slim';
  const radRole = radiatorDirection === 'exhaust' ? 'exhausting' : 'intake';
  const topRole = topDirection === 'intake' ? 'intake' : 'exhaust';
  return (
    <details className="wb-card wb-model-checks">
      <summary>Model, acoustics &amp; conservation checks</summary>
      <p>{bounds.nx} × {bounds.ny} × {bounds.nz} grid at 10 mm. Airflow relaxes around the current fan speeds using pressure, porous resistance and buoyancy. The heat balance includes CPU and GPU power, board power and PSU losses.</p>
      <p>Fan RPM uses the recorded stock calibration or the selected profile’s fan model. Dust increases filter, mesh, radiator and GPU fin resistance.</p>
      {isVertical ? (
        <p>Standard Lian Li Vertical Mode rotates the B4-mATX onto its rear integrated feet ({VERTICAL_DESK_GAP_MM} mm clearance above tabletop) with the 41.2 mm Vertical AeroDeck (3 × {deckName}) bolted on the front face{hasBottomFans ? ` in series with the inner front 3 × P12 Pro Reverse${bottomMod === 'upperGpuLouver' || bottomSpacers ? ` (${[...(bottomSpacers ? ['12 mm GPU-side spacers on lower/middle fans'] : []), ...(bottomMod === 'upperGpuLouver' ? ['120 mm louvered GPU deflector on upper fan'] : [])].join(' + ')})` : ''}` : ' with the inner front/bottom fans removed'}, 3 × {radName} {radRole} on the side radiator, and 2 × {topName} {topRole} on the back tray.</p>
      ) : (
        <>
          <p>The tabletop leaves a modeled {DESK_GAP_MM} mm gap under the case. Sideways flow through this gap adds resistance to the bottom intake.</p>
          <p>The case is modeled at 400 mm long, with 55 mm between the rightmost bottom fan and the front wall.</p>
        </>
      )}
      <table className="wb-compare-table">
        <thead>
          <tr><th scope="col">Check</th><th scope="col">{b ? 'A' : 'Value'}</th>{b && <th scope="col">B</th>}</tr>
        </thead>
        <tbody>
          {CHECK_ROWS.map(([label, units, precision, value]) => (
            <tr key={label}>
              <th scope="row">{label} ({units})</th>
              <td>{value(a).toFixed(precision)}</td>
              {b && <td>{value(b).toFixed(precision)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export function FanControlWorkbench() {
  const vpRef = useRef<AirflowViewportHandle>(null);
  const cameraRef = useRef<CameraState>({
    target: [...CASE_CENTER], yaw: -0.68, pitch: 0.34, dist: 930, ortho: false, xray: false,
  });
  const [vsMode, setVsMode] = useState(false);
  const [profileIdB, setProfileIdB] = useState<ProfileId>('alpha4');

  const [profileId, setProfileId] = useState<ProfileId>('stable');
  const [presetId, setPresetId] = useState<WorkloadPresetId>('gaming');
  const [cpuWatts, setCpuWatts] = useState<number>(WORKLOAD_PRESETS.gaming.cpuWatts);
  const [gpuWatts, setGpuWatts] = useState<number>(WORKLOAD_PRESETS.gaming.gpuWatts);
  const [ambientC, setAmbientC] = useState<number>(25);
  const [gpuZeroRpm, setGpuZeroRpm] = useState<boolean>(true);
  const [uncertainties, setUncertainties] = useState<PhysicsUncertainties>(DEFAULT_UNCERTAINTIES);
  const [faults, setFaults] = useState<SimulationFaults>(DEFAULT_FAULTS);

  const [paused, setPaused] = useState(false);
  const [benchmarkOpen, setBenchmarkOpen] = useState(false);
  const [autoTuneOpen, setAutoTuneOpen] = useState(false);
  const [tunerSaveTrigger, setTunerSaveTrigger] = useState(0);
  const [mainView, setMainView] = useState<'workbench' | 'leaderboard'>('workbench');
  const [expandedLeaderboardProfileId, setExpandedLeaderboardProfileId] = useState<ProfileId | null>(null);
  const [historyEntries, setHistoryEntries] = useState<BenchmarkHistorySummary[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const benchmarkDialogRef = useRef<BenchmarkDialogHandle>(null);
  const autoTuneDialogRef = useRef<AutoTuneDialogHandle>(null);
  const [sidebarTab, setSidebarTab] = useState<'live' | 'profile' | 'tuning' | 'inspect'>('live');
  const [manualFans, setManualFans] = useState<ManualFanOverrides>({});
  const [selectedRotorId, setSelectedRotorId] = useState<string | null>(null);
  const [draftProfile, setDraftProfile] = useState<ProfileDefinition | null>(null);
  const [tunerFocusControl, setTunerFocusControl] = useState<ControlKey | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetKey>('assembled');
  const [xray, setXray] = useState(false);
  const [ortho, setOrtho] = useState(false);
  const [showCfdParticles, setShowCfdParticles] = useState(true);
  const [thermalView, setThermalView] = useState(false);
  const [roomRadius, setRoomRadius] = useState(200);
  const [showSchematicArrows, setShowSchematicArrows] = useState(false);

  const [sliceEnabled, setSliceEnabled] = useState(false);
  const [sliceAxis, setSliceAxis] = useState<SliceAxis>('z');
  const [sliceMetric, setSliceMetric] = useState<SliceMetric>('temp');
  const [sliceFraction, setSliceFraction] = useState(0.45);
  const [probeEnabled, setProbeEnabled] = useState(false);
  const [probePoint, setProbePoint] = useState<Vec3>(getProbeLocations('horizontal')[0].point);

  const [visibleParts, setVisibleParts] = useState<Record<string, boolean>>(() => ({
    ...INITIAL_PARTS,
    sideMesh: false,
    sideFilter: false,
  }));
  const [visibleFlows, setVisibleFlows] = useState<Record<string, boolean>>(INITIAL_FLOWS);
  const [selectedPart, setSelectedPart] = useState<string | null>('gpu');
  const [activeReason, setActiveReason] = useState<string | null>('r-gpu');
  const [showReference, setShowReference] = useState(false);
  const [repoFiles, setRepoFiles] = useState<Array<{ relPath: string; sizeBytes: number }>>([]);
  const [detectedProfiles, setDetectedProfiles] = useState<ProfileDefinition[]>(() => getAllProfiles());
  const [profileSources, setProfileSources] = useState<Array<{ id: string; label: string; relPath: string; curveCount: number }>>([]);
  const [profileVersion, setProfileVersion] = useState(0);

  const activeProfiles = useMemo(
    () => (draftProfile ? [draftProfile, ...detectedProfiles] : detectedProfiles),
    [draftProfile, detectedProfiles],
  );
  useEffect(() => {
    if (draftProfile) registerProfiles([draftProfile]);
  }, [draftProfile]);

  const effectiveProfileId = draftProfile ? draftProfile.id : profileId;

  const inputs: SimulationInputs = useMemo(
    () => ({
      profileId: effectiveProfileId,
      ambientC,
      cpuWatts,
      gpuWatts,
      gpuZeroRpm,
      uncertainties,
      faults,
      manualFans,
    }),
    [effectiveProfileId, ambientC, cpuWatts, gpuWatts, gpuZeroRpm, uncertainties, faults, manualFans],
  );

  const benchmarkInputs: SimulationInputs = useMemo(
    () => ({
      profileId: effectiveProfileId,
      ambientC,
      cpuWatts,
      gpuWatts,
      gpuZeroRpm,
      uncertainties,
      faults,
    }),
    [effectiveProfileId, ambientC, cpuWatts, gpuWatts, gpuZeroRpm, uncertainties, faults],
  );

  const simulationSuspended = benchmarkOpen || autoTuneOpen || mainView === 'leaderboard';
  const { frame, error, remainingSec, reset, singleStep, toggleFastForward } = useCaseSimulation(
    inputs, vsMode ? profileIdB : null, paused, activeProfiles, profileVersion, simulationSuspended, profileId,
  );
  const metrics = frame?.a.metrics ?? null;
  const metricsB = frame?.b?.metrics ?? null;
  const field = frame?.a.field ?? null;
  const fieldB = frame?.b?.field ?? null;
  const applied = frame?.inputs ?? inputs;
  const profileDef = draftProfile ?? getProfile(profileId);
  const profileDefB = getProfile(profileIdB);
  const caseLayout: CaseLayoutId = profileDef.caseLayout ?? 'horizontal';
  const caseLayoutB: CaseLayoutId = profileDefB.caseLayout ?? 'horizontal';
  const hasBottomFans = Boolean(profileDef.controls.bottom);
  const hasBottomFansB = Boolean(profileDefB.controls.bottom);
  const radiatorDirection: RadiatorDirection = profileDef.radiatorDirection ?? 'intake';
  const radiatorDirectionB: RadiatorDirection = profileDefB.radiatorDirection ?? 'intake';
  const topDirection: FanDirection = profileDef.topDirection ?? 'exhaust';
  const topDirectionB: FanDirection = profileDefB.topDirection ?? 'exhaust';
  const bottomMod: BottomFanMod | undefined = profileDef.bottomMod;
  const bottomModB: BottomFanMod | undefined = profileDefB.bottomMod;
  const bottomSpacers = Boolean(profileDef.bottomSpacers);
  const bottomSpacersB = Boolean(profileDefB.bottomSpacers);
  const specs = useMemo(
    () => getCaseSpecs(caseLayout, hasBottomFans, profileDef.fanHardware, radiatorDirection, topDirection, bottomMod, bottomSpacers),
    [caseLayout, hasBottomFans, profileDef.fanHardware, radiatorDirection, topDirection, bottomMod, bottomSpacers],
  );
  const fanHardware = getProfile(applied.profileId).fanHardware;
  const prevLayoutRef = useRef<CaseLayoutId>(caseLayout);
  useEffect(() => {
    if (prevLayoutRef.current === caseLayout) return;
    prevLayoutRef.current = caseLayout;
    setProbePoint(getProbeLocations(caseLayout)[0].point);
    vpRef.current?.applyPreset('assembled');
  }, [caseLayout]);
  const inputsPending = paused && frame && JSON.stringify(inputs) !== JSON.stringify(applied);
  const [thermalHistory, setThermalHistory] = useState<ThermalSample[]>([]);
  const lastHistoryKeyRef = useRef<{ runId: number; lastTime: number }>({ runId: -1, lastTime: -1 });
  useEffect(() => {
    if (!frame) {
      lastHistoryKeyRef.current = { runId: -1, lastTime: -1 };
      setThermalHistory([]);
      return;
    }
    const m = frame.a.metrics;
    const nextSample: ThermalSample = {
      timeSec: m.simTimeSec,
      ambientC: frame.inputs.ambientC,
      cpu: m.physicalTemps.cpu,
      hotspot: m.physicalTemps.hotspot,
      coolant: m.coolantC,
      ssd: m.physicalTemps.ssd,
      caseAir: m.diagnostics.meanAirTempC,
      caseShell: m.diagnostics.caseShellTempC,
    };
    const prevKey = lastHistoryKeyRef.current;
    if (frame.runId !== prevKey.runId || m.simTimeSec < prevKey.lastTime) {
      lastHistoryKeyRef.current = { runId: frame.runId, lastTime: m.simTimeSec };
      setThermalHistory([nextSample]);
      return;
    }
    if (m.simTimeSec === prevKey.lastTime) return;
    lastHistoryKeyRef.current = { runId: frame.runId, lastTime: m.simTimeSec };
    setThermalHistory((prev) => {
      const updated = [...prev, nextSample];
      if (updated.length <= 240) return updated;
      return updated.filter((_, i) => i === 0 || i >= updated.length - 40 || i % 2 === 0);
    });
  }, [frame]);
  const sliceTex = useMemo(() => sliceEnabled && field ? extractAirSlice(field, sliceAxis, sliceFraction, sliceMetric) : null,
    [field, sliceEnabled, sliceAxis, sliceFraction, sliceMetric]);
  const sliceTexB = useMemo(() => sliceEnabled && fieldB ? extractAirSlice(fieldB, sliceAxis, sliceFraction, sliceMetric) : null,
    [fieldB, sliceEnabled, sliceAxis, sliceFraction, sliceMetric]);
  const sliceOverlayA = useMemo(
    () => ({ enabled: sliceEnabled, axis: sliceAxis, fraction: sliceFraction, metric: sliceMetric, texture: sliceTex }),
    [sliceEnabled, sliceAxis, sliceFraction, sliceMetric, sliceTex],
  );
  const sliceOverlayB = useMemo(
    () => ({ enabled: sliceEnabled, axis: sliceAxis, fraction: sliceFraction, metric: sliceMetric, texture: sliceTexB }),
    [sliceEnabled, sliceAxis, sliceFraction, sliceMetric, sliceTexB],
  );

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const res = await fetch('/api/benchmark-history');
      if (!res.ok) throw new Error('Failed to load benchmark history.');
      const data = (await res.json()) as { entries?: BenchmarkHistorySummary[] };
      if (Array.isArray(data.entries)) setHistoryEntries(data.entries);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Could not load benchmark history.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    const syncFromHash = () => {
      if (window.location.hash === '#leaderboard') setMainView('leaderboard');
      else if (window.location.hash === '' || window.location.hash === '#workbench') setMainView('workbench');
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const setView = useCallback((next: 'workbench' | 'leaderboard', focusProfileId?: ProfileId) => {
    setMainView(next);
    if (focusProfileId) setExpandedLeaderboardProfileId(focusProfileId);
    const targetHash = next === 'leaderboard' ? '#leaderboard' : '';
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash || window.location.pathname + window.location.search);
    }
  }, []);

  const leaderboardRows = useMemo(() => buildHistoryLeaderboard(historyEntries), [historyEntries]);
  const availableProfileIds = useMemo(() => new Set(detectedProfiles.map((p) => p.id)), [detectedProfiles]);

  const refreshProfiles = useCallback(async () => {
    try {
      const r = await fetch('/api/profiles');
      const data = r.ok ? await r.json() : null;
      if (data?.files) setRepoFiles(data.files);
      if (Array.isArray(data?.profileSources)) setProfileSources(data.profileSources);
      if (Array.isArray(data?.profiles) && data.profiles.length) {
        const prev = JSON.stringify(getAllProfiles());
        registerProfiles(data.profiles);
        const nextList = getAllProfiles().filter((p) => p.id !== DRAFT_PROFILE_ID);
        setDetectedProfiles(nextList);
        if (JSON.stringify(nextList) !== prev) setProfileVersion((v) => v + 1);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshProfiles();
  }, [refreshProfiles]);

  const handleChangeDraft = useCallback((next: ProfileDefinition) => {
    registerProfiles([next]);
    setDraftProfile(next);
  }, []);

  const selectBaseProfile = useCallback((nextId: ProfileId) => {
    setDraftProfile(null);
    setManualFans({});
    setSelectedRotorId(null);
    setProfileId(nextId);
  }, []);

  const handleWorkloadPreset = (nextPreset: WorkloadPresetId) => {
    const cfg = WORKLOAD_PRESETS[nextPreset];
    setPresetId(nextPreset);
    setCpuWatts(cfg.cpuWatts);
    setGpuWatts(cfg.gpuWatts);
  };

  const handleReasonClick = (item: (typeof REASONING_ITEMS)[number]) => {
    setActiveReason(item.id);
    setSelectedPart(item.focus);
    setShowSchematicArrows(true);
    setVisibleParts((prev) => ({ ...prev, [item.focus]: true }));
    setVisibleFlows((prev) => ({
      ...prev,
      ...Object.fromEntries(item.flows.map((f) => [f, true])),
    }));
    vpRef.current?.applyPreset(item.preset as CameraPresetKey);
  };

  const sidebarTabOrder = ['live', 'profile', 'tuning', 'inspect'] as const;
  const handleSidebarTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    let nextIndex = -1;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % sidebarTabOrder.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + sidebarTabOrder.length) % sidebarTabOrder.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = sidebarTabOrder.length - 1;
    if (nextIndex < 0) return;
    event.preventDefault();
    setSidebarTab(sidebarTabOrder[nextIndex]);
    document.getElementById(`wb-sidebar-tab-${sidebarTabOrder[nextIndex]}`)?.focus();
  };

  const panelsOpen = !(visibleParts.sideMesh || (radiatorDirection !== 'exhaust' && visibleParts.sideFilter));
  const flowSpeeds = useMemo(() => metrics ? getFlowSpeeds(metrics) : {}, [metrics]);
  const flowSpeedsB = useMemo(() => metricsB ? getFlowSpeeds(metricsB) : {}, [metricsB]);
  const livePerformance = useMemo(
    () => (metrics ? coolingPerformance(metrics, applied.ambientC) : null),
    [metrics, applied.ambientC],
  );
  const slicePosMm = slicePositionMm(sliceAxis, sliceFraction, gridBoundsForLayout(caseLayout));
  const dustPct = Math.round((uncertainties.dustBuildup ?? 0) * 100);
  const anyFaultActive = Object.values(faults).some(Boolean);
  const activeFaultCount = Object.values(faults).filter(Boolean).length;
  const tuningActiveCount = activeFaultCount + (dustPct > 0 ? 1 : 0);
  const uncertaintiesModified = AIRFLOW_CONTROLS.some(({ key }) => uncertainties[key] !== DEFAULT_UNCERTAINTIES[key]) || dustPct > 0;
  const allSensorsLost = Boolean(faults.loseCpuSensor && faults.loseGpuSensor && faults.loseSsdSensor && faults.loseDimmSensor);

  const selectedSpec = specs.components.find((c) => c.id === selectedPart) ?? null;
  const workload = WORKLOAD_PRESETS[presetId];
  const selectedPreset = cpuWatts === workload.cpuWatts && gpuWatts === workload.gpuWatts;
  const workloadPicker = (
    <select
      className="wb-select"
      aria-label="Workload preset"
      value={presetId}
      onChange={(e) => handleWorkloadPreset(e.target.value as WorkloadPresetId)}
    >
      {Object.entries(WORKLOAD_PRESETS).map(([id, cfg]) => (
        <option key={id} value={id}>{cfg.label}</option>
      ))}
    </select>
  );

  const manualRotorIds = useMemo(() => {
    const ids = new Set<string>(Object.keys(manualFans.rotors ?? {}));
    const ch = manualFans.channels ?? {};
    const prefixMap: Partial<Record<string, string[]>> = {
      radiator: ['side-0', 'side-1', 'side-2'],
      top: ['top-0', 'top-1'],
      bottom: ['bottom-0', 'bottom-1', 'bottom-2'],
      aerodeck: ['aerodeck-0', 'aerodeck-1', 'aerodeck-2'],
      gpu: ['gpu-0', 'gpu-1', 'gpu-2'],
      psu: ['psu-0'],
    };
    for (const key of Object.keys(ch)) {
      for (const id of prefixMap[key] ?? []) ids.add(id);
    }
    return [...ids];
  }, [manualFans]);

  const renderViewport = (second: boolean) => (
    <AirflowViewport
      ref={second ? undefined : vpRef}
      cameraRef={cameraRef}
      caseLayout={second ? caseLayoutB : caseLayout}
      hasBottomFans={second ? hasBottomFansB : hasBottomFans}
      radiatorDirection={second ? radiatorDirectionB : radiatorDirection}
      topDirection={second ? topDirectionB : topDirection}
      bottomMod={second ? bottomModB : bottomMod}
      bottomSpacers={second ? bottomSpacersB : bottomSpacers}
      handleKeyboard={!second}
      label={vsMode ? `Interactive 3D model for profile ${second ? 'B' : 'A'}` : undefined}
      visibleParts={visibleParts}
      visibleFlows={visibleFlows}
      showSchematicArrows={showSchematicArrows}
      showCfdParticles={showCfdParticles}
      paused={paused}
      suspended={simulationSuspended}
      selectedPart={selectedPart}
      onSelectPart={setSelectedPart}
      selectedRotorId={second ? null : selectedRotorId}
      onSelectRotor={second ? undefined : setSelectedRotorId}
      manualRotorIds={second ? undefined : manualRotorIds}
      onCameraFlagsChange={({ ortho: nextOrtho, xray: nextXray }) => {
        setOrtho(nextOrtho);
        setXray(nextXray);
      }}
      flowSpeeds={second ? flowSpeedsB : flowSpeeds}
      sliceOverlay={second ? sliceOverlayB : sliceOverlayA}
      smokeField={second ? fieldB : field}
      thermalView={thermalView}
      thermalMetrics={second ? metricsB : metrics}
      runId={frame?.runId ?? -1}
      probePoint={probeEnabled ? probePoint : null}
      roomRadius={roomRadius}
    />
  );

  const renderSliceLegend = (slice: SliceTextureData | null) => sliceEnabled && slice && (
    <div className="wb-slice-badge">
      <div>
        <strong>
          Slice {sliceAxis.toUpperCase()} = {slice.positionMm} mm
        </strong>{' '}
        ({sliceMetric === 'temp' ? 'Air Temp °C' : sliceMetric === 'speed' ? 'Airspeed m/s' : 'Static Pressure Pa'})
      </div>
      <div className="wb-scale-bar" style={{ background: scaleCss(FIELD_SCALES[sliceMetric]) }} />
      <div className="wb-slice-scale-ticks">
        <span>{slice.minVal}</span>
        <span>{((slice.minVal + slice.maxVal) / 2).toFixed(1)}</span>
        <span>{slice.maxVal}</span>
      </div>
    </div>
  );

  return (
    <div className={`wb-root${vsMode && mainView === 'workbench' ? ' wb-root-compare' : ''}${mainView === 'leaderboard' ? ' wb-root-leaderboard' : ''}`}>
      <a className="wb-skip-link" href="#wb-workspace">
        {mainView === 'leaderboard' ? 'Skip to FDS leaderboard' : 'Skip to 3D workspace'}
      </a>
      <header className="wb-masthead">
        <div className="wb-brand">
          <span className="wb-brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <div>
            <h1>Airflow Workbench</h1>
            <span>Lian Li B4-mATX Mesh · 3D CFD &amp; Fan Control Diagnostics</span>
          </div>
        </div>
        <nav className="wb-view-nav" aria-label="Main workspace view">
          <button
            type="button"
            className={`wb-view-tab ${mainView === 'workbench' ? 'active' : ''}`}
            aria-current={mainView === 'workbench' ? 'page' : undefined}
            onClick={() => setView('workbench')}
          >
            <CubeIcon size={14} />
            <span>3D Workbench</span>
          </button>
          <button
            type="button"
            className={`wb-view-tab ${mainView === 'leaderboard' ? 'active' : ''}`}
            aria-current={mainView === 'leaderboard' ? 'page' : undefined}
            onClick={() => setView('leaderboard')}
          >
            <TrophyIcon size={14} />
            <span>FDS Leaderboard</span>
            {leaderboardRows.length > 0 && (
              <span className="wb-view-count">{leaderboardRows.length}</span>
            )}
          </button>
        </nav>
        <div className="wb-header-actions">
          <BenchmarkDialog
            ref={benchmarkDialogRef}
            inputs={benchmarkInputs}
            profiles={activeProfiles}
            onOpenChange={setBenchmarkOpen}
            historyEntries={historyEntries}
            historyLoading={historyLoading}
            historyError={historyError}
            onRefreshHistory={fetchHistory}
            onOpenLeaderboard={() => setView('leaderboard')}
          />
          <AutoTuneDialog
            ref={autoTuneDialogRef}
            inputs={benchmarkInputs}
            profiles={activeProfiles}
            activeProfileId={effectiveProfileId}
            onOpenChange={setAutoTuneOpen}
            onApplyDraft={(tuned, options) => {
              const sourceId =
                options?.sourceProfileId &&
                options.sourceProfileId !== DRAFT_PROFILE_ID &&
                detectedProfiles.some((p) => p.id === options.sourceProfileId)
                  ? options.sourceProfileId
                  : undefined;
              if (sourceId && sourceId !== profileId) {
                setProfileId(sourceId);
              }
              const draft = cloneProfileAsDraft(tuned);
              draft.baseProfileId = sourceId ?? (tuned.baseProfileId ?? profileId);
              handleChangeDraft(draft);
              if (!options?.silent) {
                setSidebarTab('profile');
                if (options?.openSave) setTunerSaveTrigger((n) => n + 1);
              }
            }}
          />
          {mainView === 'workbench' && (
            <>
              <button className="wb-btn" disabled={Boolean(error)} onClick={toggleFastForward}>
                {remainingSec > 0 ? 'Cancel run' : 'Run +60 s'}
              </button>
              <button className={`wb-btn ${paused ? 'warn' : ''}`} onClick={() => setPaused((value) => !value)} aria-pressed={paused}>
                {paused ? 'Resume' : 'Pause'}
              </button>
              <button className="wb-btn wb-primary" onClick={() => setVsMode((value) => !value)} aria-pressed={vsMode}>
                <CompareIcon size={15} />
                <span>{vsMode ? 'Exit comparison' : 'Compare profiles'}</span>
              </button>
            </>
          )}
        </div>
      </header>
      <main
        id={mainView === 'leaderboard' ? 'wb-workspace' : undefined}
        tabIndex={-1}
        className="wb-leaderboard-page"
        hidden={mainView !== 'leaderboard'}
      >
        <FdsLeaderboard
          variant="page"
          entries={historyEntries}
          loading={historyLoading}
          error={historyError}
          activeProfileId={profileId}
          availableProfileIds={availableProfileIds}
          initialExpandedProfileId={expandedLeaderboardProfileId}
          onSelectProfile={(id) => {
            selectBaseProfile(id);
            setVsMode(false);
            setView('workbench');
          }}
          onCompareProfile={(id) => {
            setProfileIdB(id);
            setVsMode(true);
            setView('workbench');
          }}
          onOpenReport={(reportId) => benchmarkDialogRef.current?.openSavedReport(reportId)}
          onRunFdsBenchmark={() => benchmarkDialogRef.current?.openBenchmark({ suiteId: 'full' })}
          onRefresh={() => void fetchHistory()}
        />
      </main>
      <div
        id={mainView === 'workbench' ? 'wb-workspace' : undefined}
        role={mainView === 'workbench' ? 'main' : undefined}
        tabIndex={-1}
        className={`wb-stage${vsMode ? ' wb-stage-compare' : ''}`}
      >
        <div className="wb-toolbar">
          <div className="wb-btn-row">
            <select
              className="wb-select wb-toolbar-select"
              aria-label="Camera angle preset"
              value={cameraPreset}
              onChange={(e) => {
                const next = e.target.value as CameraPresetKey;
                setCameraPreset(next);
                vpRef.current?.applyPreset(next);
              }}
            >
              <option value="assembled">Assembled</option>
              <option value="room">Room view</option>
              <option value="bottomEdge">{caseLayout === 'verticalAerodeck' ? 'Front / AeroDeck' : 'Bottom fans'}</option>
              <option value="screen">Screen Cooling</option>
              <option value="sideIntake">Side Intake</option>
              <option value="interior">Interior Hoses</option>
              <option value="wiring">PSU Wiring</option>
            </select>
          </div>

          <div className="wb-btn-row">
            <button
              className={`wb-btn ${xray ? 'active' : ''}`}
              aria-pressed={xray}
              onClick={() => {
                setXray((v) => !v);
                vpRef.current?.toggleXray();
              }}
              title="Toggle X-Ray transparency (Z)"
            >
              X-Ray
            </button>
            <button
              className={`wb-btn ${ortho ? 'active' : ''}`}
              aria-pressed={ortho}
              onClick={() => {
                setOrtho((v) => !v);
                vpRef.current?.toggleOrtho();
              }}
              title="Toggle Orthographic / Perspective (Num 5)"
            >
              {ortho ? 'Ortho' : 'Persp'}
            </button>
            <button
              className={`wb-btn ${panelsOpen ? 'active' : ''}`}
              aria-pressed={panelsOpen}
              onClick={() =>
                setVisibleParts((prev) => ({
                  ...prev,
                  sideMesh: panelsOpen,
                  sideFilter: panelsOpen,
                  shell: panelsOpen,
                }))
              }
              title="Toggle outer panels to view smoke inside"
            >
              {panelsOpen ? 'Panels' : 'Open Case'}
            </button>
            <button
              className={`wb-btn ${showCfdParticles ? 'active' : ''}`}
              onClick={() => setShowCfdParticles((v) => !v)}
              aria-pressed={showCfdParticles}
            >
              Smoke
            </button>
            <button
              className={`wb-btn ${thermalView ? 'active' : ''}`}
              onClick={() => setThermalView((v) => !v)}
              aria-pressed={thermalView}
              title="Color 3D case panels and components by live temperature"
            >
              <ThermometerIcon size={13} />
              <span>Heat</span>
            </button>
            <button
              className={`wb-btn ${probeEnabled ? 'active' : ''}`}
              onClick={() => {
                setProbeEnabled((enabled) => {
                  if (!enabled) setSidebarTab('live');
                  return !enabled;
                });
              }}
              aria-pressed={probeEnabled}
              aria-controls={probeEnabled ? 'wb-probe-panel' : undefined}
            >
              Probe
            </button>
            <button
              className={`wb-btn ${sliceEnabled ? 'active' : ''}`}
              onClick={() => {
                setSliceEnabled((enabled) => {
                  if (!enabled) setSidebarTab('live');
                  return !enabled;
                });
              }}
              aria-pressed={sliceEnabled}
            >
              Slice
            </button>
            <button
              className={`wb-btn ${showSchematicArrows ? 'active' : ''}`}
              aria-pressed={showSchematicArrows}
              onClick={() => setShowSchematicArrows((v) => !v)}
            >
              Arrows
            </button>
            {showCfdParticles && <label className="wb-room-range">
              Radius
              <select className="wb-select" value={roomRadius} onChange={(event) => {
                const radius = Number(event.target.value);
                setRoomRadius(radius);
              }}>
                <option value={0}>Case only</option>
                {[100, 200, 300].map((radius) => <option value={radius} key={radius}>{radius} mm</option>)}
              </select>
            </label>}
          </div>
        </div>

        {vsMode && (
          <div className="wb-compare-context">
            <strong>{metrics ? metrics.simTimeSec.toFixed(2) + ' s' : 'Starting run'}</strong> · CPU {applied.cpuWatts + (applied.faults.burstActive ? 42 : 0)} W · GPU {applied.gpuWatts} W · Room {applied.ambientC} °C · Dust {Math.round((applied.uncertainties.dustBuildup ?? 0) * 100)}%
            <span>Drag either model to rotate both. Scroll to zoom.</span>
          </div>
        )}

        <div className="wb-models">
          <section className="wb-model" aria-label={vsMode ? 'Profile A model' : 'Case model'}>
            {vsMode && <div className="wb-model-label wb-vs-a">A · {getProfile(profileId).label}</div>}
            <div className="wb-model-view">
              {renderViewport(false)}
              {renderSliceLegend(sliceTex)}
              {selectedRotorId && (
                <ViewportFanQuickControl
                  rotorId={selectedRotorId}
                  caseLayout={caseLayout}
                  metrics={metrics}
                  manualFans={manualFans}
                  onChangeManualFans={setManualFans}
                  onClose={() => setSelectedRotorId(null)}
                  onTuneBank={(bank) => {
                    setTunerFocusControl(bank);
                    setSidebarTab('profile');
                  }}
                />
              )}
            </div>
          </section>
          {vsMode && (
            <section className="wb-model" aria-label="Profile B model">
              <div className="wb-model-label wb-vs-b">B · {getProfile(profileIdB).label}</div>
              <div className="wb-model-view">
                {renderViewport(true)}
                {renderSliceLegend(sliceTexB)}
              </div>
            </section>
          )}
        </div>

        {(showCfdParticles || thermalView) && <div className="wb-viewport-footer">
          {showCfdParticles && roomRadius > 0 && (
            <span className="wb-exterior-note">Room plumes estimated from vent flow · {roomRadius} mm</span>
          )}
          <div className="wb-legend-group">
            {thermalView && <ComponentHeatLegend />}
            {showCfdParticles && <TemperatureLegend />}
          </div>
        </div>}
      </div>

      <aside className="wb-sidebar">
        {vsMode && metrics && metricsB && <ProfileComparison
          a={metrics} b={metricsB} ambientC={applied.ambientC}
          labels={[getProfile(profileId).label, getProfile(profileIdB).label]}
        />}
        <div className="wb-card">
          <div className="wb-card-title" role="heading" aria-level={2}>
            <span>Profile &amp; Workload</span>
            <span className="wb-sim-clock">{metrics ? metrics.simTimeSec.toFixed(2) + ' s' : '—'}</span>
          </div>

          {vsMode ? (
            <div className="wb-vs-picker-grid">
              <div>
                <div className="wb-profile-tag wb-vs-a">PROFILE A</div>
                <select
                  className="wb-select"
                  aria-label="Profile A"
                  value={profileId}
                  onChange={(e) => selectBaseProfile(e.target.value as ProfileId)}
                >
                  {detectedProfiles.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>
              <span className="wb-vs-sep">VS</span>
              <div>
                <div className="wb-profile-tag wb-vs-b">PROFILE B</div>
                <select
                  className="wb-select"
                  aria-label="Profile B"
                  value={profileIdB}
                  onChange={(e) => setProfileIdB(e.target.value as ProfileId)}
                >
                  {detectedProfiles.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="wb-single-picker-grid">
              <select
                className="wb-select"
                aria-label="Profile"
                value={profileId}
                onChange={(e) => selectBaseProfile(e.target.value as ProfileId)}
              >
                {detectedProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              {workloadPicker}
            </div>
          )}
          {vsMode && <div className="wb-workload-select">{workloadPicker}</div>}

          <FdsStandingStrip
            rows={leaderboardRows}
            activeProfileId={profileId}
            loading={historyLoading}
            onOpenLeaderboard={(focusId) => setView('leaderboard', focusId)}
          />

          {selectedPreset && <p className="wb-workload-note">{workload.note}</p>}

          <div className="wb-slider-row">
            <label htmlFor="wb-cpu-slider">9800X3D CPU Heat</label>
            <span>{cpuWatts} W</span>
            <input
              id="wb-cpu-slider"
              type="range"
              aria-label="CPU heat (W)"
              min={15}
              max={165}
              step={1}
              value={cpuWatts}
              onChange={(e) => setCpuWatts(Number(e.target.value))}
            />
          </div>
          <div className="wb-slider-row">
            <label htmlFor="wb-gpu-slider">RX 9070 GRE Heat</label>
            <span>{gpuWatts} W</span>
            <input
              id="wb-gpu-slider"
              type="range"
              aria-label="GPU heat (W)"
              min={12}
              max={275}
              step={1}
              value={gpuWatts}
              onChange={(e) => setGpuWatts(Number(e.target.value))}
            />
          </div>
          <div className="wb-slider-row">
            <label htmlFor="wb-ambient-slider">Room Ambient</label>
            <span>{ambientC}°C</span>
            <input
              id="wb-ambient-slider"
              type="range"
              aria-label="Room temperature (°C)"
              {...ROOM_AMBIENT_RANGE}
              value={ambientC}
              onChange={(e) => setAmbientC(Number(e.target.value))}
            />
          </div>

          <div className="wb-simulation-controls">
            <label className="wb-check-label">
              <input type="checkbox" checked={gpuZeroRpm} onChange={(e) => setGpuZeroRpm(e.target.checked)} />
              Adrenalin Zero RPM
            </label>
            <div className="wb-simulation-actions">
              <button className="wb-btn" disabled={Boolean(error) || remainingSec > 0} onClick={singleStep} title="Advance 0.25 simulated seconds">
                Step
              </button>
              <button className="wb-btn" onClick={reset} title="Restart at room temperature">
                Reset
              </button>
            </div>
          </div>
          {error && <p role="alert" className="wb-simulation-status">{error}</p>}
          {!error && !metrics && <p role="status" className="wb-simulation-status">Preparing airflow model…</p>}
          {inputsPending && <p className="wb-simulation-status">Input changes apply on the next step.</p>}
          {remainingSec > 0 && <div className="wb-run-progress">
            <label htmlFor="wb-run-progress">Simulating · {Math.ceil(remainingSec)} s remaining</label>
            <progress id="wb-run-progress" value={60 - remainingSec} max={60} />
          </div>}
        </div>

        <div className="wb-sidebar-tabs" role="tablist" aria-label="Workbench sections">
          {sidebarTabOrder.map((tab, index) => (
            <button
              key={tab}
              id={`wb-sidebar-tab-${tab}`}
              type="button"
              role="tab"
              aria-selected={sidebarTab === tab}
              aria-controls="wb-sidebar-panel"
              tabIndex={sidebarTab === tab ? 0 : -1}
              className={`wb-sidebar-tab ${sidebarTab === tab ? 'active' : ''}`}
              onClick={() => setSidebarTab(tab)}
              onKeyDown={(event) => handleSidebarTabKeyDown(event, index)}
            >
              {tab === 'live' ? 'Live' : tab === 'profile' ? (
                <>
                  <span>Tune</span>
                  {draftProfile && <span className="wb-tab-badge">*</span>}
                </>
              ) : tab === 'tuning' ? (
                <>
                  <span>Faults &amp; CFD</span>
                  {tuningActiveCount > 0 && <span className="wb-tab-badge">{tuningActiveCount}</span>}
                </>
              ) : 'Inspect'}
            </button>
          ))}
        </div>

        <div className="wb-tab-panel" role="tabpanel" id="wb-sidebar-panel" aria-labelledby={`wb-sidebar-tab-${sidebarTab}`}>

        {sidebarTab === 'live' && sliceEnabled && (
          <section className="wb-card" aria-label="3D Slice Controls">
            <div className="wb-card-title" role="heading" aria-level={2}>
              <span>3D Field Slice</span>
              <span className="wb-sim-clock">{sliceAxis.toUpperCase()} = {slicePosMm} mm</span>
            </div>
            <div className="wb-slice-selects">
              <select className="wb-select" aria-label="Slice axis" value={sliceAxis} onChange={(e) => setSliceAxis(e.target.value as SliceAxis)}>
                <option value="z">Z-Plane (Depth)</option>
                <option value="x">X-Plane (Length)</option>
                <option value="y">Y-Plane (Height)</option>
              </select>
              <select className="wb-select" aria-label="Slice metric" value={sliceMetric} onChange={(e) => setSliceMetric(e.target.value as SliceMetric)}>
                <option value="temp">Air Temperature (°C)</option>
                <option value="speed">Airspeed (m/s)</option>
                <option value="pressure">Static Pressure (Pa)</option>
              </select>
            </div>
            <div className="wb-slider-row">
              <label htmlFor="wb-slice-pos-slider">Slice Position ({sliceAxis.toUpperCase()})</label>
              <span>{slicePosMm} mm</span>
              <input
                id="wb-slice-pos-slider"
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={sliceFraction}
                onChange={(e) => setSliceFraction(Number(e.target.value))}
              />
            </div>
          </section>
        )}

        {sidebarTab === 'live' && probeEnabled && (
          <TemperatureProbe point={probePoint} onPointChange={setProbePoint} a={field} b={fieldB} compare={vsMode} caseLayout={caseLayout} topDirection={topDirection} />
        )}

        {sidebarTab === 'live' && !vsMode && metrics && livePerformance && (
          <section className="wb-card wb-health-card" aria-labelledby="wb-health-heading">
            <div className="wb-card-title" role="heading" aria-level={2}>
              <span id="wb-health-heading">System Health &amp; Diagnostics</span>
              <span className="wb-health-score-wrap">
                <span className="wb-grade-badge" data-grade={livePerformance.grade}>{livePerformance.grade}</span>
                <strong className="wb-health-score" title={`${livePerformance.score.toFixed(5)} / 100`}>
                  {livePerformance.score.toFixed(2)} <small>/ 100</small>
                </strong>
              </span>
            </div>

            <div className="wb-subscore-list">
              {[
                ['Thermal protection', livePerformance.subScores.thermal, '#ffffff'],
                ['Heat-up soak', livePerformance.subScores.heatSoak, '#d4d4d4'],
                ['Acoustics & power', livePerformance.subScores.acousticPower, '#e5e5e5'],
                ['Airflow & dust', livePerformance.subScores.airflowDust, '#a3a3a3'],
                ['Control stability', livePerformance.subScores.stability, '#737373'],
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

            <div className="wb-kv-grid wb-diag-grid">
              <div className="wb-kv">
                <span>Noise</span>
                <strong>{metrics.diagnostics.noiseDba.toFixed(1)} dBA</strong>
              </div>
              <div className="wb-kv">
                <span>Dust ingress</span>
                <strong className={metrics.diagnostics.unfilteredIntakeCfm >= 0.8 ? 'wb-warn-text' : undefined}>
                  {metrics.diagnostics.dustIngressMgHr.toFixed(2)} mg/h
                  {metrics.diagnostics.unfilteredIntakeCfm >= 0.8 && <span className="wb-warn-tag">High</span>}
                </strong>
              </div>
              <div className="wb-kv">
                <span>Unfiltered air</span>
                <strong className={metrics.diagnostics.unfilteredIntakeCfm >= 0.8 ? 'wb-warn-text' : undefined}>
                  {metrics.diagnostics.unfilteredIntakeCfm.toFixed(1)} CFM
                  {metrics.diagnostics.unfilteredIntakeCfm >= 0.8 && <span className="wb-warn-tag">High</span>}
                </strong>
              </div>
              <div className="wb-kv">
                <span>Stagnant hot</span>
                <strong className={metrics.diagnostics.stagnantHotPct >= 6 ? 'wb-warn-text' : undefined}>
                  {metrics.diagnostics.stagnantHotPct.toFixed(1)}%
                  {metrics.diagnostics.stagnantHotPct >= 6 && <span className="wb-warn-tag">High</span>}
                </strong>
              </div>
              <div className="wb-kv">
                <span>GPU preheat</span>
                <strong>+{Math.max(0, metrics.diagnostics.gpuIntakeTempC - applied.ambientC).toFixed(1)} °C</strong>
              </div>
              <div className="wb-kv">
                <span>Case air soak</span>
                <strong>+{Math.max(0, metrics.diagnostics.caseAirRiseC).toFixed(1)} °C</strong>
              </div>
            </div>

            {livePerformance.issues.length > 0 ? (
              <ul className="wb-findings-list wb-live-issues" aria-label="Active cooling issues">
                {livePerformance.issues.map((issue) => (
                  <li key={issue.id} className="wb-finding-item" data-severity={issue.severity}>
                    <span className="wb-finding-icon">
                      {issue.severity === 'info' ? <InfoCircleIcon size={13} /> : <AlertTriangleIcon size={13} />}
                    </span>
                    <div>
                      <strong>{issue.label}</strong>
                      <span>{issue.detail}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="wb-rank-clean">
                <ShieldCheckIcon size={14} /> Balanced positive pressure, safe margins, and clean airflow.
              </div>
            )}
          </section>
        )}

        {sidebarTab === 'live' && metrics && <div className="wb-card">
          <div className="wb-card-title" role="heading" aria-level={2}>
            <span>Temperatures{vsMode ? ' · A' : ''}</span>
            <span className="wb-sim-clock">Coolant {metrics.coolantC.toFixed(1)}°C</span>
          </div>
          <div className="wb-kv-grid">
            <div className="wb-kv">
              <span>CPU Tctl</span>
              <strong className={applied.faults.loseCpuSensor ? 'wb-disadvantage' : undefined}>
                {metrics.physicalTemps.cpu.toFixed(1)}°C{applied.faults.loseCpuSensor ? ' (LOST)' : ''}
              </strong>
            </div>
            <div className="wb-kv">
              <span>GPU Hotspot</span>
              <strong className={applied.faults.loseGpuSensor || applied.faults.loseGpuHotspotOnly ? 'wb-disadvantage' : undefined}>
                {metrics.physicalTemps.hotspot.toFixed(1)}°C{applied.faults.loseGpuSensor || applied.faults.loseGpuHotspotOnly ? ' (LOST)' : ''}
              </strong>
            </div>
            <div className="wb-kv">
              <span>GPU Edge</span>
              <strong className={applied.faults.loseGpuSensor ? 'wb-disadvantage' : undefined}>
                {metrics.physicalTemps.edge.toFixed(1)}°C{applied.faults.loseGpuSensor ? ' (LOST)' : ''}
              </strong>
            </div>
            <div className="wb-kv">
              <span>GPU VRAM</span>
              <strong className={applied.faults.loseGpuSensor ? 'wb-disadvantage' : undefined}>
                {metrics.physicalTemps.vram.toFixed(1)}°C{applied.faults.loseGpuSensor ? ' (LOST)' : ''}
              </strong>
            </div>
            <div className="wb-kv">
              <span>SSD M2A_CPU</span>
              <strong className={applied.faults.loseSsdSensor ? 'wb-disadvantage' : undefined}>
                {metrics.physicalTemps.ssd.toFixed(1)}°C{applied.faults.loseSsdSensor ? ' (LOST)' : ''}
              </strong>
            </div>
            <div className="wb-kv">
              <span>DIMM A2 / B2</span>
              <strong className={applied.faults.loseDimmSensor ? 'wb-disadvantage' : undefined}>
                {metrics.physicalTemps.dimm1.toFixed(1)} / {metrics.physicalTemps.dimm3.toFixed(1)}°C{applied.faults.loseDimmSensor ? ' (LOST)' : ''}
              </strong>
            </div>
            <div className="wb-kv">
              <span>PSU Bay</span>
              <strong>{metrics.diagnostics.psuC.toFixed(1)}°C</strong>
            </div>
            <div className="wb-kv">
              <span>Case Air / Shell</span>
              <strong>{metrics.diagnostics.meanAirTempC.toFixed(1)} / {metrics.diagnostics.caseShellTempC.toFixed(1)}°C</strong>
            </div>
          </div>
          <details className="wb-thermal-impact wb-disclosure">
            <summary>Case-air warming &amp; thermal soak details</summary>
            <div className="wb-kv-grid">
              <div className="wb-kv">
                <span>Case Air Peak</span>
                <strong>{metrics.diagnostics.maxAirTempC.toFixed(1)} °C</strong>
              </div>
              <div className="wb-kv">
                <span>Heat Soak Rate</span>
                <strong>{metrics.heatBalance.storedW >= 0 ? '+' : ''}{metrics.heatBalance.storedW.toFixed(1)} W</strong>
              </div>
              <div className="wb-kv">
                <span>Radiator Air</span>
                <strong>+{Math.max(0, metrics.diagnostics.radAirAddedC).toFixed(1)} °C</strong>
              </div>
              <div className="wb-kv">
                <span>SSD / RAM Air</span>
                <strong>+{Math.max(0, metrics.diagnostics.ssdAirAddedC).toFixed(1)} / +{Math.max(0, metrics.diagnostics.dimmAirAddedC).toFixed(1)} °C</strong>
              </div>
            </div>
          </details>
        </div>}

        {sidebarTab === 'live' && metrics && <ThermalHistoryChart samples={thermalHistory} profileLabel={vsMode ? 'A' : undefined} />}

        {sidebarTab === 'live' && metrics && (
          <ManualFanControlCard
            metrics={metrics}
            metricsB={metricsB}
            vsMode={vsMode}
            caseLayout={caseLayout}
            fanHardware={fanHardware}
            manualFans={manualFans}
            onChangeManualFans={setManualFans}
            selectedRotorId={selectedRotorId}
            onSelectRotor={(id) => {
              setSelectedRotorId(id);
              vpRef.current?.focusRotor(id);
            }}
          />
        )}

        {sidebarTab === 'profile' && (
          <ProfileTunerPanel
            baseProfile={getProfile(profileId)}
            draftProfile={draftProfile}
            onChangeDraft={handleChangeDraft}
            onRevertDraft={() => setDraftProfile(null)}
            metrics={metrics}
            sourceRelPath={profileSources.find((s) => s.id === profileId)?.relPath}
            focusControl={tunerFocusControl}
            onOpenAutoTune={() => autoTuneDialogRef.current?.openAutoTune(effectiveProfileId)}
            openSaveTrigger={tunerSaveTrigger}
            onSaved={async ({ profile }) => {
              registerProfiles([profile]);
              await refreshProfiles();
              setDraftProfile(null);
              setProfileId(profile.id);
            }}
          />
        )}

        {sidebarTab === 'tuning' && (
          <>
            <div className="wb-card">
              <div className="wb-card-title" role="heading" aria-level={2}>
                <span className="wb-title-with-icon"><DustIcon size={13} /> Dust &amp; Airflow Uncertainties</span>
                {uncertaintiesModified && (
                  <button className="wb-btn" onClick={() => setUncertainties(DEFAULT_UNCERTAINTIES)}>
                    Reset
                  </button>
                )}
              </div>
              <div className="wb-slider-row">
                <label htmlFor="wb-dust-slider">Dust Buildup (Filters + Fin Fouling)</label>
                <span className={dustPct >= 50 ? 'wb-warn-text' : undefined}>
                  {dustPct}% {dustPct === 0 ? '(Clean)' : dustPct < 40 ? '(Light)' : dustPct < 75 ? '(Heavy)' : '(Clogged)'}
                </span>
                <input
                  id="wb-dust-slider"
                  type="range"
                  {...DUST_PERCENT_RANGE}
                  value={dustPct}
                  onChange={(e) => setUncertainties((u) => ({ ...u, dustBuildup: Number(e.target.value) / 100 }))}
                />
              </div>
              {AIRFLOW_CONTROLS.map(({ key, id, label, ...range }) => (
                <div className="wb-slider-row" key={key}>
                  <label htmlFor={`wb-${id}-slider`}>{label}</label>
                  <span>{uncertainties[key].toFixed(2)}×</span>
                  <input
                    id={`wb-${id}-slider`}
                    type="range"
                    {...range}
                    value={uncertainties[key]}
                    onChange={(e) => setUncertainties((u) => ({ ...u, [key]: Number(e.target.value) }))}
                  />
                </div>
              ))}
            </div>

            <div className="wb-card">
              <div className="wb-card-title" role="heading" aria-level={2}>
                <span className="wb-title-with-icon"><FaultIcon size={13} /> Fail Sensors &amp; Hardware Faults</span>
                {anyFaultActive && (
                  <button className="wb-btn" onClick={() => setFaults(DEFAULT_FAULTS)}>
                    Clear all
                  </button>
                )}
              </div>
              <div className="wb-fault-section-label">Fail Sensors</div>
              <div className="wb-fault-grid">
                {SENSOR_FAULT_CONTROLS.map(([k, label]) => (
                  <button
                    key={k}
                    className={`wb-btn danger ${faults[k] ? 'active' : ''}`}
                    aria-pressed={Boolean(faults[k])}
                    onClick={() => setFaults((prev) => ({ ...prev, [k]: !prev[k] }))}
                  >
                    {label}
                  </button>
                ))}
                <button
                  className={`wb-btn danger ${allSensorsLost ? 'active' : ''}`}
                  aria-pressed={allSensorsLost}
                  onClick={() =>
                    setFaults((prev) => ({
                      ...prev,
                      loseCpuSensor: !allSensorsLost,
                      loseGpuSensor: !allSensorsLost,
                      loseGpuHotspotOnly: false,
                      loseSsdSensor: !allSensorsLost,
                      loseDimmSensor: !allSensorsLost,
                    }))
                  }
                >
                  All Sensors Lost
                </button>
              </div>
              <div className="wb-fault-section-label">Hardware Stalls &amp; Transients</div>
              <div className="wb-fault-grid">
                {HARDWARE_FAULT_CONTROLS.map(([k, label]) => (
                  <button
                    key={k}
                    className={`wb-btn danger ${faults[k] ? 'active' : ''}`}
                    aria-pressed={Boolean(faults[k])}
                    onClick={() => setFaults((prev) => ({ ...prev, [k]: !prev[k] }))}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {sidebarTab === 'inspect' && (
          <>
            <div className="wb-card">
              <div className="wb-card-title" role="heading" aria-level={2}>
                <span>{caseLayout === 'verticalAerodeck' ? 'Vertical AeroDeck Reasoning' : fanHardware ? 'Stock Airflow Reasoning & Fixes' : 'Airflow Reasoning & Fixes'}</span>
              </div>
              {specs.reasoning.map((item) => (
                <button
                  key={item.id}
                  className={`wb-reason-card ${activeReason === item.id ? 'active' : ''}`}
                  onClick={() => handleReasonClick(item)}
                >
                  <div className="wb-reason-title">{item.title}</div>
                  <div className="wb-reason-flow">{item.flow}</div>
                  <div className="wb-reason-fix">{item.fix}</div>
                </button>
              ))}
            </div>

            <div className="wb-card">
              <div className="wb-card-title" role="heading" aria-level={2}>
                <span>{caseLayout === 'verticalAerodeck' ? 'Vertical Component Layers' : fanHardware ? 'Stock Component Layers' : 'Component Layers & Selection'}</span>
                <button
                  className="wb-btn"
                  onClick={() => setVisibleParts(Object.fromEntries(specs.components.map((c) => [c.id, true])))}
                >
                  Show All
                </button>
              </div>
              {selectedSpec && (
                <div className="wb-part-preview">
                  <div className="wb-part-preview-name">{selectedSpec.name}</div>
                  <div className="wb-part-preview-detail">{selectedSpec.detail}</div>
                </div>
              )}
              <div className="wb-layer-list">
                {specs.components.map((c) => (
                  <div key={c.id} className="wb-layer-item">
                    <input
                      type="checkbox"
                      aria-label={`Show ${c.name}`}
                      checked={Boolean(visibleParts[c.id])}
                      onChange={(e) => setVisibleParts((prev) => ({ ...prev, [c.id]: e.target.checked }))}
                    />
                    <span className="wb-dot" aria-hidden="true" style={{ background: c.color }} />
                    <button
                      type="button"
                      className={`wb-layer-name${selectedPart === c.id ? ' wb-layer-selected' : ''}`}
                      aria-current={selectedPart === c.id ? 'true' : undefined}
                      onClick={() => {
                        setSelectedPart(c.id);
                        vpRef.current?.focusPart(c.id);
                      }}
                    >
                      {c.name}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {metrics && <ModelChecks a={metrics} b={vsMode ? metricsB : null} layout={caseLayout} hasBottomFans={hasBottomFans} fanHardware={fanHardware} radiatorDirection={radiatorDirection} topDirection={topDirection} bottomMod={bottomMod} bottomSpacers={bottomSpacers} />}

            <details className="wb-card wb-disclosure">
              <summary>Build Reference &amp; Repo Files ({repoFiles.length})</summary>
              <div style={{ marginBottom: 8 }}>
                <button className="wb-btn" onClick={() => setShowReference((v) => !v)}>
                  {showReference ? 'Hide Ref Photo' : 'Show Ref Photo'}
                </button>
              </div>
              {showReference && (
                <img
                  src="/accuratepc3dview.png"
                  alt="Recovered Lian Li B4-mATX Mesh reference layout"
                  width={541}
                  height={677}
                  className="wb-ref-photo"
                />
              )}
              {profileSources.length > 0 && (
                <div className="wb-detected-profiles">
                  <div className="wb-detected-heading">Detected Fan Control Profiles</div>
                  {profileSources.map((src) => (
                    <div key={`${src.id}:${src.relPath}`} className="wb-detected-row">
                      <span>{src.label}</span>
                      <span>{src.relPath}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="wb-repo-list">
                {repoFiles.map((f) => (
                  <div key={f.relPath} className="wb-repo-row">
                    <span>{f.relPath}</span>
                    <span>{(f.sizeBytes / 1024).toFixed(1)} KB</span>
                  </div>
                ))}
              </div>
            </details>
          </>
        )}
        </div>
      </aside>
    </div>
  );
}
