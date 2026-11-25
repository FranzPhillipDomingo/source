'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AirflowViewport,
  AirflowViewportHandle,
  CameraPresetKey,
  CameraState,
} from '@/components/AirflowViewport';
import { ProfileComparison } from '@/components/ProfileComparison';
import { BenchmarkDialog } from '@/components/BenchmarkDialog';
import { PROBE_LOCATIONS, TemperatureLegend, TemperatureProbe } from '@/components/TemperatureProbe';
import { useCaseSimulation } from '@/components/useCaseSimulation';
import {
  AlertTriangleIcon,
  CompareIcon,
  DustIcon,
  FaultIcon,
  InfoCircleIcon,
  ShieldCheckIcon,
} from '@/components/Icons';
import { CASE_CENTER, COMPONENT_SPECS, DESK_GAP_MM, FLOW_SPECS, REASONING_ITEMS, Vec3 } from '@/lib/caseGeometry';
import { getAllProfiles, getProfile, registerProfiles, ProfileDefinition, ProfileId } from '@/lib/fanProfiles';
import { extractAirSlice, slicePositionMm, SliceAxis, SliceMetric, SliceTextureData } from '@/lib/physics/airflowField';
import { coolingPerformance } from '@/lib/physics/coolingComparison';
import { FIELD_SCALES, scaleCss } from '@/lib/physics/fieldColors';
import {
  CFDMetrics,
  DEFAULT_FAULTS,
  DEFAULT_UNCERTAINTIES,
  GRID_NX,
  GRID_NY,
  GRID_NZ,
  PhysicsUncertainties,
  SimulationFaults,
  SimulationInputs,
  WORKLOAD_PRESETS,
  WorkloadPresetId,
} from '@/lib/physics/cfdSolver';

const INITIAL_PARTS: Record<string, boolean> = Object.fromEntries(
  COMPONENT_SPECS.map((c) => [c.id, true]),
);
const INITIAL_FLOWS: Record<string, boolean> = Object.fromEntries(
  FLOW_SPECS.map((f) => [f.id, true]),
);

function getFlowSpeeds(metrics: CFDMetrics): Record<string, number> {
  const f = metrics.flowsCfm;
  return {
    side: Math.max(0.25, f.radiator / 35),
    bottom: Math.max(0.25, f.bottom / 38),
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

function ModelChecks({ a, b }: { a: CFDMetrics; b: CFDMetrics | null }) {
  return (
    <details className="wb-card wb-model-checks">
      <summary>Model, acoustics &amp; conservation checks</summary>
      <p>{GRID_NX} × {GRID_NY} × {GRID_NZ} grid at 10 mm. Airflow relaxes around the current fan speeds using pressure, porous resistance and buoyancy. The heat balance includes CPU and GPU power, board power and PSU losses.</p>
      <p>Fan RPM uses recorded duty calibration. Dust buildup increases external side filter drag, floor filter drag, passive mesh obstruction, and radiator/GPU fin fouling.</p>
      <p>The tabletop leaves a modeled {DESK_GAP_MM} mm gap under the case. Sideways flow through this gap adds resistance to the bottom intake.</p>
      <p>The case is modeled at 400 mm long, with 55 mm between the rightmost bottom fan and the front wall.</p>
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

  const [profileId, setProfileId] = useState<ProfileId>('profileAlpha');
  const [presetId, setPresetId] = useState<WorkloadPresetId>('gaming');
  const [cpuWatts, setCpuWatts] = useState<number>(WORKLOAD_PRESETS.gaming.cpuWatts);
  const [gpuWatts, setGpuWatts] = useState<number>(WORKLOAD_PRESETS.gaming.gpuWatts);
  const [ambientC, setAmbientC] = useState<number>(25);
  const [gpuZeroRpm, setGpuZeroRpm] = useState<boolean>(true);
  const [uncertainties, setUncertainties] = useState<PhysicsUncertainties>(DEFAULT_UNCERTAINTIES);
  const [faults, setFaults] = useState<SimulationFaults>(DEFAULT_FAULTS);

  const [paused, setPaused] = useState(false);
  const [benchmarkOpen, setBenchmarkOpen] = useState(false);
  const [xray, setXray] = useState(false);
  const [ortho, setOrtho] = useState(false);
  const [showCfdParticles, setShowCfdParticles] = useState(true);
  const [roomRadius, setRoomRadius] = useState(200);
  const [showSchematicArrows, setShowSchematicArrows] = useState(false);

  const [sliceEnabled, setSliceEnabled] = useState(false);
  const [sliceAxis, setSliceAxis] = useState<SliceAxis>('z');
  const [sliceMetric, setSliceMetric] = useState<SliceMetric>('temp');
  const [sliceFraction, setSliceFraction] = useState(0.45);
  const [probeEnabled, setProbeEnabled] = useState(false);
  const [probePoint, setProbePoint] = useState<Vec3>(PROBE_LOCATIONS[0].point);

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

  const inputs: SimulationInputs = useMemo(
    () => ({
      profileId,
      ambientC,
      cpuWatts,
      gpuWatts,
      gpuZeroRpm,
      uncertainties,
      faults,
    }),
    [profileId, ambientC, cpuWatts, gpuWatts, gpuZeroRpm, uncertainties, faults],
  );

  const { frame, error, remainingSec, reset, singleStep, toggleFastForward } = useCaseSimulation(
    inputs, vsMode ? profileIdB : null, paused || benchmarkOpen, detectedProfiles, profileVersion,
  );
  const metrics = frame?.a.metrics ?? null;
  const metricsB = frame?.b?.metrics ?? null;
  const field = frame?.a.field ?? null;
  const fieldB = frame?.b?.field ?? null;
  const applied = frame?.inputs ?? inputs;
  const inputsPending = paused && frame && JSON.stringify(inputs) !== JSON.stringify(applied);
  const sliceTex = useMemo(() => sliceEnabled && field ? extractAirSlice(field, sliceAxis, sliceFraction, sliceMetric) : null,
    [field, sliceEnabled, sliceAxis, sliceFraction, sliceMetric]);
  const sliceTexB = useMemo(() => sliceEnabled && fieldB ? extractAirSlice(fieldB, sliceAxis, sliceFraction, sliceMetric) : null,
    [fieldB, sliceEnabled, sliceAxis, sliceFraction, sliceMetric]);

  useEffect(() => {
    fetch('/api/profiles')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.files) setRepoFiles(data.files);
        if (Array.isArray(data?.profileSources)) setProfileSources(data.profileSources);
        if (Array.isArray(data?.profiles) && data.profiles.length) {
          const prev = JSON.stringify(getAllProfiles());
          registerProfiles(data.profiles);
          const nextList = getAllProfiles();
          setDetectedProfiles(nextList);
          if (JSON.stringify(nextList) !== prev) setProfileVersion((v) => v + 1);
        }
      })
      .catch(() => {});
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

  const panelsOpen = !(visibleParts.sideMesh || visibleParts.sideFilter);
  const flowSpeeds = useMemo(() => metrics ? getFlowSpeeds(metrics) : {}, [metrics]);
  const flowSpeedsB = useMemo(() => metricsB ? getFlowSpeeds(metricsB) : {}, [metricsB]);
  const livePerformance = useMemo(
    () => (metrics ? coolingPerformance(metrics, applied.ambientC) : null),
    [metrics, applied.ambientC],
  );
  const slicePosMm = slicePositionMm(sliceAxis, sliceFraction);
  const dustPct = Math.round((uncertainties.dustBuildup ?? 0) * 100);
  const anyFaultActive = Object.values(faults).some(Boolean);
  const allSensorsLost = Boolean(faults.loseCpuSensor && faults.loseGpuSensor && faults.loseSsdSensor && faults.loseDimmSensor);

  const selectedSpec = COMPONENT_SPECS.find((c) => c.id === selectedPart) ?? null;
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

  const renderViewport = (second: boolean) => (
    <AirflowViewport
      ref={second ? undefined : vpRef}
      cameraRef={cameraRef}
      handleKeyboard={!second}
      label={vsMode ? `Interactive 3D model for profile ${second ? 'B' : 'A'}` : undefined}
      visibleParts={visibleParts}
      visibleFlows={visibleFlows}
      showSchematicArrows={showSchematicArrows}
      showCfdParticles={showCfdParticles}
      paused={paused || benchmarkOpen}
      selectedPart={selectedPart}
      onSelectPart={setSelectedPart}
      onCameraFlagsChange={({ ortho: nextOrtho, xray: nextXray }) => {
        setOrtho(nextOrtho);
        setXray(nextXray);
      }}
      flowSpeeds={second ? flowSpeedsB : flowSpeeds}
      sliceOverlay={{
        enabled: sliceEnabled,
        axis: sliceAxis,
        fraction: sliceFraction,
        metric: sliceMetric,
        texture: second ? sliceTexB : sliceTex,
      }}
      smokeField={second ? fieldB : field}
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
    <div className={`wb-root${vsMode ? ' wb-root-compare' : ''}`}>
      <header className="wb-masthead">
        <div className="wb-brand">
          <span className="wb-brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <div>
            <h1>Airflow Workbench</h1>
            <span>Lian Li B4-mATX Mesh · 3D CFD &amp; Fan Control Diagnostics</span>
          </div>
        </div>
        <div className="wb-header-actions">
          <BenchmarkDialog
            inputs={inputs}
            profiles={detectedProfiles}
            onOpenChange={setBenchmarkOpen}
            onDustChange={(dust) => setUncertainties((u) => ({ ...u, dustBuildup: dust }))}
          />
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
        </div>
      </header>
      <div className={`wb-stage${vsMode ? ' wb-stage-compare' : ''}`}>
        <div className="wb-toolbar">
          <div className="wb-btn-row">
            {(
              [
                ['room', 'Room view'],
                ['assembled', 'Assembled'],
                ['bottomEdge', 'Bottom fans'],
                ['screen', 'Screen Cooling'],
                ['sideIntake', 'Side Intake'],
                ['interior', 'Interior Hoses'],
                ['wiring', 'PSU Wiring'],
              ] as Array<[CameraPresetKey, string]>
            ).map(([k, label]) => (
              <button key={k} className="wb-btn" onClick={() => vpRef.current?.applyPreset(k)}>
                {label}
              </button>
            ))}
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
              X-Ray (Z)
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
              {panelsOpen ? 'Show Panels' : 'Open Interior'}
            </button>
            <button
              className={`wb-btn ${showCfdParticles ? 'active' : ''}`}
              onClick={() => setShowCfdParticles((v) => !v)}
              aria-pressed={showCfdParticles}
            >
              CFD Smoke
            </button>
            <button
              className={`wb-btn ${probeEnabled ? 'active' : ''}`}
              onClick={() => setProbeEnabled((enabled) => !enabled)}
              aria-pressed={probeEnabled}
              aria-controls={probeEnabled ? 'wb-probe-panel' : undefined}
            >
              Probe
            </button>
            <button
              className={`wb-btn ${sliceEnabled ? 'active' : ''}`}
              onClick={() => setSliceEnabled((enabled) => !enabled)}
              aria-pressed={sliceEnabled}
            >
              3D Slice
            </button>
            <button
              className={`wb-btn ${showSchematicArrows ? 'active' : ''}`}
              aria-pressed={showSchematicArrows}
              onClick={() => setShowSchematicArrows((v) => !v)}
            >
              Arrows
            </button>
            {showCfdParticles && <label className="wb-room-range">
              Air radius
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

        {showCfdParticles && <div className="wb-viewport-footer">
          {roomRadius > 0 && <span className="wb-exterior-note">Room plumes estimated from vent flow · {roomRadius} mm</span>}
          <TemperatureLegend />
        </div>}
      </div>

      <aside className="wb-sidebar">
        {vsMode && metrics && metricsB && <ProfileComparison
          a={metrics} b={metricsB} ambientC={applied.ambientC}
          labels={[getProfile(profileId).label, getProfile(profileIdB).label]}
        />}
        <div className="wb-card">
          <div className="wb-card-title">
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
                  onChange={(e) => setProfileId(e.target.value as ProfileId)}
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
                onChange={(e) => setProfileId(e.target.value as ProfileId)}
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
              min={18}
              max={35}
              step={0.5}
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

        {probeEnabled && <TemperatureProbe point={probePoint} onPointChange={setProbePoint} a={field} b={fieldB} compare={vsMode} />}

        {!vsMode && metrics && livePerformance && (
          <section className="wb-card wb-health-card" aria-labelledby="wb-health-heading">
            <div className="wb-card-title">
              <span id="wb-health-heading">System Health &amp; Diagnostics</span>
              <span className="wb-health-score-wrap">
                <span className="wb-grade-badge" data-grade={livePerformance.grade}>{livePerformance.grade}</span>
                <strong className="wb-health-score">{livePerformance.score.toFixed(1)} <small>/ 100</small></strong>
              </span>
            </div>

            <div className="wb-subscore-list">
              {[
                ['Thermal protection', livePerformance.subScores.thermal, 'var(--accent)'],
                ['Acoustics & power', livePerformance.subScores.acousticPower, 'var(--ok)'],
                ['Airflow & dust', livePerformance.subScores.airflowDust, 'var(--warn)'],
                ['Control stability', livePerformance.subScores.stability, 'var(--profile-c)'],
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
                </strong>
              </div>
              <div className="wb-kv">
                <span>Unfiltered air</span>
                <strong className={metrics.diagnostics.unfilteredIntakeCfm >= 0.8 ? 'wb-warn-text' : undefined}>
                  {metrics.diagnostics.unfilteredIntakeCfm.toFixed(1)} CFM
                </strong>
              </div>
              <div className="wb-kv">
                <span>Stagnant hot</span>
                <strong className={metrics.diagnostics.stagnantHotPct >= 6 ? 'wb-warn-text' : undefined}>
                  {metrics.diagnostics.stagnantHotPct.toFixed(1)}%
                </strong>
              </div>
              <div className="wb-kv">
                <span>GPU preheat</span>
                <strong>+{Math.max(0, metrics.diagnostics.gpuIntakeTempC - applied.ambientC).toFixed(1)} °C</strong>
              </div>
              <div className="wb-kv">
                <span>Backflow</span>
                <strong>{metrics.diagnostics.backflowCfm.toFixed(2)} CFM</strong>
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

        {metrics && <div className="wb-card">
          <div className="wb-card-title">
            <span>Component temperatures{vsMode ? ' · A' : ''}</span>
            <span>Coolant {metrics.coolantC.toFixed(1)}°C</span>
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
          </div>
        </div>}

        {metrics && <div className="wb-card">
          <div className="wb-card-title">
            <span>Fans &amp; resolved airflow{vsMode ? ' · A' : ''}</span>
            <span>Static ΔP / CFM</span>
          </div>

          {[
            {
              label: 'Radiator · 3× RS120',
              duty: metrics.duties.radiator,
              dutyB: metricsB?.duties.radiator,
              rpm: metrics.rpms.radiator,
              sub: `${metrics.flowsCfm.radiator.toFixed(1)} CFM (R ${metrics.flowsCfm.radiatorRear.toFixed(1)} · M ${metrics.flowsCfm.radiatorMid.toFixed(1)} · F ${metrics.flowsCfm.radiatorFront.toFixed(1)})`,
              color: '#62d9f7',
            },
            {
              label: 'Top · 2× 15mm slim',
              duty: metrics.duties.top,
              dutyB: metricsB?.duties.top,
              rpm: metrics.rpms.top,
              sub: `${metrics.flowsCfm.top.toFixed(1)} CFM (Rear ${metrics.flowsCfm.topRear.toFixed(1)} vs Center ${metrics.flowsCfm.topCenter.toFixed(1)})`,
              color: '#ffb16c',
            },
            {
              label: 'Bottom · 3× P12 Pro Rev',
              duty: metrics.duties.bottom,
              dutyB: metricsB?.duties.bottom,
              rpm: metrics.rpms.bottom,
              sub: `${metrics.flowsCfm.bottom.toFixed(1)} CFM (Front bypass ${metrics.flowsCfm.bottomBypass.toFixed(1)} CFM)`,
              color: '#8aeac3',
            },
            {
              label: 'GPU · 3× WINDFORCE',
              duty: metrics.duties.gpu,
              dutyB: metricsB?.duties.gpu,
              rpm: metrics.rpms.gpu,
              sub: `Screen Cooling ${metrics.flowsCfm.gpuScreenCooling.toFixed(1)} · Side fins ${metrics.flowsCfm.gpuSideFins.toFixed(1)} CFM`,
              color: '#ff8879',
            },
            {
              label: 'Pump · Nautilus 360',
              duty: metrics.duties.pump,
              dutyB: metricsB?.duties.pump,
              rpm: metrics.rpms.pump,
              sub: `Hose pocket ΔP ${metrics.pressuresPa.hosePocket.toFixed(1)} Pa · GPU ΔP ${metrics.pressuresPa.gpuPlenum.toFixed(1)} Pa`,
              color: '#c5abf7',
            },
          ].map((row) => (
            <div key={row.label} className="wb-fan-card">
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
            </div>
          ))}
        </div>}

        {metrics && <ModelChecks a={metrics} b={vsMode ? metricsB : null} />}

        <div className="wb-card">
          <div className="wb-card-title">
            <span className="wb-title-with-icon"><FaultIcon size={13} /> Fail Sensors &amp; Hardware Faults</span>
            {anyFaultActive && (
              <button className="wb-btn" onClick={() => setFaults(DEFAULT_FAULTS)}>
                Clear all
              </button>
            )}
          </div>
          <div className="wb-fault-section-label">Fail Sensors</div>
          <div className="wb-fault-grid">
            {(
              [
                ['loseCpuSensor', 'CPU Lost'],
                ['loseGpuSensor', 'GPU All Lost'],
                ['loseGpuHotspotOnly', 'GPU Hotspot Lost'],
                ['loseSsdSensor', 'SSD Lost'],
                ['loseDimmSensor', 'DIMM Lost'],
              ] as Array<[keyof SimulationFaults, string]>
            ).map(([k, label]) => (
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
            {(
              [
                ['stallTopFans', 'Stall Top Slims'],
                ['stallBottomFans', 'Stall Bottoms'],
                ['stallRadiatorFans', 'Stall Radiator'],
                ['stallPump', 'Stall Pump'],
                ['burstActive', 'CPU Burst (+42W)'],
              ] as Array<[keyof SimulationFaults, string]>
            ).map(([k, label]) => (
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

        <div className="wb-card">
          <div className="wb-card-title">
            <span className="wb-title-with-icon"><DustIcon size={13} /> Dust Buildup, 3D Slice &amp; Drag</span>
          </div>
          <div className="wb-slider-row">
            <label htmlFor="wb-dust-slider">Dust Buildup (Filters + Fin Fouling)</label>
            <span className={dustPct >= 50 ? 'wb-warn-text' : undefined}>
              {dustPct}% {dustPct === 0 ? '(Clean)' : dustPct < 40 ? '(Light)' : dustPct < 75 ? '(Heavy)' : '(Clogged)'}
            </span>
            <input
              id="wb-dust-slider"
              type="range"
              min={0}
              max={100}
              step={5}
              value={dustPct}
              onChange={(e) => setUncertainties((u) => ({ ...u, dustBuildup: Number(e.target.value) / 100 }))}
            />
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
          <div className="wb-slider-row">
            <label htmlFor="wb-hose-slider">S-Fold Hose Obstruction</label>
            <span>{uncertainties.hoseObstruction.toFixed(2)}×</span>
            <input
              id="wb-hose-slider"
              type="range"
              min={0.3}
              max={2.0}
              step={0.05}
              value={uncertainties.hoseObstruction}
              onChange={(e) => setUncertainties((u) => ({ ...u, hoseObstruction: Number(e.target.value) }))}
            />
          </div>
          <div className="wb-slider-row">
            <label htmlFor="wb-filter-slider">External Filter Drag</label>
            <span>{uncertainties.filterDrag.toFixed(2)}×</span>
            <input
              id="wb-filter-slider"
              type="range"
              min={0.3}
              max={2.2}
              step={0.05}
              value={uncertainties.filterDrag}
              onChange={(e) => setUncertainties((u) => ({ ...u, filterDrag: Number(e.target.value) }))}
            />
          </div>
          <div className="wb-slider-row">
            <label htmlFor="wb-gpu-res-slider">GPU Fin Outlet Resistance</label>
            <span>{uncertainties.gpuRecirculation.toFixed(2)}×</span>
            <input
              id="wb-gpu-res-slider"
              type="range"
              min={0.2}
              max={2.0}
              step={0.05}
              value={uncertainties.gpuRecirculation}
              onChange={(e) => setUncertainties((u) => ({ ...u, gpuRecirculation: Number(e.target.value) }))}
            />
          </div>
          <div className="wb-slider-row">
            <label htmlFor="wb-mesh-slider">Passive Mesh Porosity</label>
            <span>{uncertainties.meshPorosity.toFixed(2)}×</span>
            <input
              id="wb-mesh-slider"
              type="range"
              min={0.3}
              max={1.8}
              step={0.05}
              value={uncertainties.meshPorosity}
              onChange={(e) => setUncertainties((u) => ({ ...u, meshPorosity: Number(e.target.value) }))}
            />
          </div>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <span>Airflow Reasoning &amp; Fixes</span>
          </div>
          {REASONING_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`wb-reason-card ${activeReason === item.id ? 'active' : ''}`}
              style={{ borderLeftColor: item.color }}
              onClick={() => handleReasonClick(item)}
            >
              <div className="wb-reason-title">{item.title}</div>
              <div className="wb-reason-flow">{item.flow}</div>
              <div className="wb-reason-fix">{item.fix}</div>
            </button>
          ))}
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <span>Component Layers &amp; Selection</span>
            <button className="wb-btn" onClick={() => setVisibleParts(INITIAL_PARTS)}>
              Show All
            </button>
          </div>
          {selectedSpec && (
            <div className="wb-part-preview">
              <div className="wb-part-preview-name" style={{ color: selectedSpec.color }}>{selectedSpec.name}</div>
              <div className="wb-part-preview-detail">{selectedSpec.detail}</div>
            </div>
          )}
          <div className="wb-layer-list">
            {COMPONENT_SPECS.map((c) => (
              <label key={c.id} className="wb-layer-item">
                <input
                  type="checkbox"
                  checked={Boolean(visibleParts[c.id])}
                  onChange={(e) => setVisibleParts((prev) => ({ ...prev, [c.id]: e.target.checked }))}
                />
                <span className="wb-dot" style={{ background: c.color }} />
                <span
                  className={selectedPart === c.id ? 'wb-layer-selected' : undefined}
                  onClick={() => {
                    setSelectedPart(c.id);
                    vpRef.current?.focusPart(c.id);
                  }}
                >
                  {c.name}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="wb-card">
          <div className="wb-card-title">
            <span>Build Reference &amp; Repo Files</span>
            <button className="wb-btn" onClick={() => setShowReference((v) => !v)}>
              {showReference ? 'Hide Ref Photo' : 'Show Ref Photo'}
            </button>
          </div>
          {showReference && (
            <img
              src="/accuratepc3dview.png"
              alt="Recovered Lian Li B4-mATX Mesh reference layout"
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
        </div>
      </aside>
    </div>
  );
}
