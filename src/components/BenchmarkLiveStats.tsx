import { memo, useMemo, useState } from 'react';
import { formatPreciseMetric } from '@/lib/benchmarkHistory';
import type { CFDMetrics, SimulationInputs } from '@/lib/physics/cfdSolver';
import { COOLING_BANKS, COOLING_TARGETS, coolingPerformance } from '@/lib/physics/coolingComparison';
import { benchmarkStageEnvironment, partitionBenchmarkScenarios, stageLabel, type BenchmarkProgress, type BenchmarkScenarioGroup, type BenchmarkStage } from '@/lib/physics/benchmark';
import type { BenchmarkProfileTelemetry } from '@/lib/physics/benchmarkQueue';
import { getProfile, type BuiltinProfileId, type ProfileId } from '@/lib/fanProfiles';
import { AlertTriangleIcon, ShieldCheckIcon } from './Icons';

export const BENCHMARK_PROFILE_LABELS: Record<BuiltinProfileId, string> = {
  stable: 'Stable', stableLite: 'Stable Lite', stable202Gen2Opt: '2.0.2-gen2-opt', stable220Gen2Opt: '2.2.0-gen2-opt', stable230Extreme: '2.3.0 - extreme',
  beta3: 'Beta.3', beta2: 'Beta.2', profileAlpha: 'Beta.1 · alpha', alpha4: 'Alpha 4', alpha3: 'Alpha 3', main: 'Baseline',
  average: 'Intermediate', basic: 'Basic', amateur: 'Amateur',
};

export function profileShortLabel(profileId: ProfileId): string {
  try {
    return (BENCHMARK_PROFILE_LABELS as Record<string, string | undefined>)[profileId] ?? getProfile(profileId).label;
  } catch {
    return profileId;
  }
}

type NumericRow = [label: string, precision: number, unit: string, read: (metrics: CFDMetrics) => number, lowerIsBetter?: boolean];
type DisplayRow = { label: string; values: string[]; lowest?: number[] };
type TelemetryColumn = {
  key: string;
  profileId: ProfileId;
  status: BenchmarkProfileTelemetry['status'];
  snapshot: BenchmarkProgress | undefined;
  nodeLabel: string | null;
  metrics: CFDMetrics | undefined;
  stage: BenchmarkStage | undefined;
  current: LiveCooling | null;
};
type LiveCooling = ReturnType<typeof coolingPerformance>;

const temperatureRows: NumericRow[] = [
  ...COOLING_TARGETS.map(([key, label]): NumericRow => [label, 1, '°C', (m) => m.physicalTemps[key], true]),
  ['Coolant', 1, '°C', (m) => m.coolantC, true],
  ['PSU bay', 1, '°C', (m) => m.diagnostics.psuC, true],
  ['Case air (mean)', 1, '°C', (m) => m.diagnostics.meanAirTempC, true],
  ['Case air (max)', 1, '°C', (m) => m.diagnostics.maxAirTempC, true],
  ['Case shell (est.)', 1, '°C', (m) => m.diagnostics.caseShellTempC, true],
];

const diagnosticRows: NumericRow[] = [
  ['Noise estimate', 1, 'dBA', (m) => m.diagnostics.noiseDba, true],
  ['Unfiltered intake', 1, 'CFM', (m) => m.diagnostics.unfilteredIntakeCfm, true],
  ['Internal dust rate', 2, 'mg/hr', (m) => m.diagnostics.dustIngressMgHr, true],
  ['Filter dust load', 2, 'mg/hr', (m) => m.diagnostics.filterLoadMgHr],
  ['Stagnant hot cells', 1, '%', (m) => m.diagnostics.stagnantHotPct, true],
  ['Case air rise', 1, '°C', (m) => m.diagnostics.caseAirRiseC, true],
  ['Thermal soak rate', 2, '°C/min', (m) => m.diagnostics.soakRateCPerMin, true],
  ['GPU intake air', 1, '°C', (m) => m.diagnostics.gpuIntakeTempC, true],
  ['Radiator air rise', 1, '°C', (m) => m.diagnostics.radAirAddedC, true],
  ['SSD / RAM air rise', 1, '°C', (m) => Math.max(m.diagnostics.ssdAirAddedC, m.diagnostics.dimmAirAddedC), true],
  ['Hose pocket air', 1, '°C', (m) => m.diagnostics.hosePocketTempC, true],
  ['Fan backflow', 2, 'CFM', (m) => m.diagnostics.backflowCfm, true],
  ['Front bypass', 0, '%', (m) => m.diagnostics.bypassPct, true],
  ['Airflow per watt', 1, 'CFM/W', (m) => m.diagnostics.cfmPerWatt],
];

const flowLabels: Record<keyof CFDMetrics['flowsCfm'], string> = {
  radiator: 'Side radiator', radiatorRear: 'Radiator rear', radiatorMid: 'Radiator middle', radiatorFront: 'Radiator front',
  bottom: 'Bottom intake', bottomBypass: 'Front bypass', aerodeck: 'Vertical AeroDeck',
  top: 'Top / back fans', topRear: 'Rear top/back',
  topCenter: 'Center top/back', gpuScreenCooling: 'GPU screen cooling', gpuSideFins: 'GPU side fins',
  rearPassiveBleed: 'Rear passive flow', frontPassiveBleed: 'Front passive flow',
  netIntake: 'Total intake', netExhaust: 'Total exhaust', balanceErrorCfm: 'Flow imbalance',
};

const baseFlowKeys = (Object.keys(flowLabels) as (keyof typeof flowLabels)[]).filter((key) => key !== 'aerodeck' && key !== 'bottom');
const baseFlowRows: NumericRow[] = [
  ...baseFlowKeys.map((key): NumericRow => [flowLabels[key], 1, 'CFM', (m) => m.flowsCfm[key] ?? 0]),
  ['Mean case pressure', 2, 'Pa', (m) => m.pressuresPa.caseMean],
  ['GPU plenum', 2, 'Pa', (m) => m.pressuresPa.gpuPlenum],
  ['Top plenum', 2, 'Pa', (m) => m.pressuresPa.topPlenum],
  ['Hose pocket', 2, 'Pa', (m) => m.pressuresPa.hosePocket],
  ['Peak flow divergence', 2, 's⁻¹', (m) => m.maxDivergence],
];
const bottomFlowRow: NumericRow = [flowLabels.bottom, 1, 'CFM', (m) => m.flowsCfm.bottom ?? NaN];
const aerodeckFlowRow: NumericRow = [flowLabels.aerodeck, 1, 'CFM', (m) => m.flowsCfm.aerodeck ?? NaN];

const heatRows: NumericRow[] = [
  ['Heat input', 1, 'W', (m) => m.heatBalance.inputW],
  ['Heat through vents', 1, 'W', (m) => m.heatBalance.exhaustW],
  ['Heat through surfaces and PSU', 1, 'W', (m) => m.heatBalance.surfaceLossW],
  ['Heat stored per second', 1, 'W', (m) => m.heatBalance.storedW],
  ['Heat balance residual', 3, 'W', (m) => m.heatBalance.residualW],
];

function formatNumericRows(columns: TelemetryColumn[], rows: NumericRow[], compare: boolean): DisplayRow[] {
  return rows.map(([label, precision, unit, read, lowerIsBetter]) => {
    const values = columns.map(({ metrics }) => {
      if (!metrics) return null;
      const val = read(metrics);
      return Number.isFinite(val) ? val.toFixed(precision) : null;
    });
    const numeric = compare && lowerIsBetter && values.every((v) => v !== null) ? values.map(Number) : [];
    const min = Math.min(...numeric);
    return {
      label,
      values: values.map((value) => value === null ? '—' : `${value} ${unit}`),
      lowest: numeric.length > 1 && min !== Math.max(...numeric)
        ? numeric.flatMap((value, index) => value === min ? [index] : [])
        : undefined,
    };
  });
}

function LiveTable({ title, columns, rows }: { title: string; columns: TelemetryColumn[]; rows: DisplayRow[] }) {
  return (
    <div className="wb-benchmark-table-wrap" role="region" aria-label={title} tabIndex={0}>
      <table className="wb-benchmark-table wb-benchmark-live-table">
        <thead><tr><th scope="col">Reading</th>{columns.map(({ key, profileId, nodeLabel }) => (
          <th scope="col" data-profile={profileId} key={key}>
            {profileShortLabel(profileId)}
            {nodeLabel && <span className="wb-node-label">{nodeLabel}</span>}
          </th>
        ))}</tr></thead>
        <tbody>{rows.map(({ label, values, lowest }) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            {values.map((value, index) => (
              <td key={columns[index].key} className={lowest?.includes(index) ? 'wb-benchmark-coolest' : undefined}>
                {value}{lowest?.includes(index) && <span className="wb-benchmark-lowest">Best</span>}
              </td>
            ))}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

const ProfileTelemetryCard = memo(function ProfileTelemetryCard({
  profileId, status, snapshot, metrics, stage, current, peerScores, nodeLabel,
}: Omit<TelemetryColumn, 'key'> & { peerScores: number[] }) {
  const stageStatus = snapshot && stage
    ? `${stageLabel(stage)} · ${snapshot.stageElapsedSec.toFixed(0)}/${stage.seconds} s`
    : null;
  const statusLabel = {
    queued: 'Queued',
    running: stageStatus ?? 'Waiting for telemetry',
    complete: stageStatus ? `Completed · ${stageStatus}` : 'Completed',
  }[status];

  return (
    <div className="wb-benchmark-rank">
      <div className="wb-rank-head">
        <strong data-profile={profileId}>
          {profileShortLabel(profileId)}
          {nodeLabel && <span className="wb-node-label">{nodeLabel}</span>}
        </strong>
        {current && <span className="wb-grade-badge" data-grade={current.grade} aria-label={`Grade ${current.grade}`}>{current.grade}</span>}
      </div>
      <div className="wb-live-profile-status">{statusLabel}</div>
      {metrics && current && (
        <>
          <dl>
            <div><dt>Score</dt><dd title={`${current.score.toFixed(5)} / 100`}>{formatPreciseMetric(current.score, peerScores, 2, 5)} / 100</dd></div>
            <div><dt>Noise / Power</dt><dd>{current.noiseDba.toFixed(1)} dBA · {current.powerW.toFixed(1)} W</dd></div>
            <div><dt>Unfiltered dust</dt><dd className={metrics.diagnostics.unfilteredIntakeCfm >= 0.8 ? 'wb-warn-text' : undefined}>
              {metrics.diagnostics.unfilteredIntakeCfm.toFixed(1)} CFM · {metrics.diagnostics.dustIngressMgHr.toFixed(2)} mg/h
              {metrics.diagnostics.unfilteredIntakeCfm >= 0.8 && <span className="wb-warn-tag">High</span>}
            </dd></div>
            <div><dt>Thermal target</dt><dd className={current.overTarget.length ? 'wb-disadvantage' : 'wb-advantage'}>
              <span className="wb-inline-status">
                {current.overTarget.length
                  ? <><AlertTriangleIcon size={13} /> Over · {current.overTarget.join(', ')}</>
                  : <><ShieldCheckIcon size={13} /> Safe ({current.headroomC.toFixed(1)} °C)</>}
              </span>
            </dd></div>
          </dl>
          <div className="wb-mini-bars" aria-label="Live sub-scores">
            <div className="wb-mini-bar"><span>Thm</span><div className="wb-bar-track"><div className="wb-bar-fill" style={{ width: `${current.subScores.thermal}%`, background: '#ffffff' }} /></div></div>
            <div className="wb-mini-bar"><span>Soak</span><div className="wb-bar-track"><div className="wb-bar-fill" style={{ width: `${current.subScores.heatSoak}%`, background: '#d4d4d4' }} /></div></div>
            <div className="wb-mini-bar"><span>Acu</span><div className="wb-bar-track"><div className="wb-bar-fill" style={{ width: `${current.subScores.acousticPower}%`, background: '#e5e5e5' }} /></div></div>
            <div className="wb-mini-bar"><span>Air</span><div className="wb-bar-track"><div className="wb-bar-fill" style={{ width: `${current.subScores.airflowDust}%`, background: '#a3a3a3' }} /></div></div>
            <div className="wb-mini-bar"><span>Stb</span><div className="wb-bar-track"><div className="wb-bar-fill" style={{ width: `${current.subScores.stability}%`, background: '#737373' }} /></div></div>
          </div>
        </>
      )}
    </div>
  );
});

export const BenchmarkLiveStats = memo(function BenchmarkLiveStats({ profiles, stages, inputs, activeNodes, ignoreEfficiency }: {
  profiles: BenchmarkProfileTelemetry[];
  stages: readonly BenchmarkStage[];
  inputs: SimulationInputs;
  activeNodes: readonly BenchmarkProgress[];
  ignoreEfficiency?: boolean;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const scenarios = useMemo(() => partitionBenchmarkScenarios(stages), [stages]);
  const nodesByProfile = new Map<ProfileId, BenchmarkProgress[]>();
  for (const node of activeNodes) {
    const list = nodesByProfile.get(node.profileId);
    if (list) list.push(node);
    else nodesByProfile.set(node.profileId, [node]);
  }
  const columnFor = (
    profileId: ProfileId,
    status: BenchmarkProfileTelemetry['status'],
    snapshot: BenchmarkProgress | undefined,
    scenario?: BenchmarkScenarioGroup,
  ): TelemetryColumn => {
    const stage = snapshot ? stages[snapshot.stage] : undefined;
    const metrics = snapshot?.samples[0]?.metrics;
    const current = metrics && stage
      ? coolingPerformance(
          metrics,
          benchmarkStageEnvironment(inputs, stage).ambientC,
          { ...inputs.faults, ...stage.faults },
          ignoreEfficiency ? { ignoreEfficiency: true } : undefined,
        )
      : null;
    return {
      key: `${profileId}:${scenario?.id ?? 'direct'}`,
      profileId,
      status,
      snapshot,
      nodeLabel: scenario?.label ?? null,
      metrics,
      stage,
      current,
    };
  };
  // Full-suite scenarios of one profile run as separate workers, so each active node gets its own live column.
  const columns = profiles.flatMap((profile) => {
    const nodes = nodesByProfile.get(profile.profileId);
    if (!nodes?.length) return [columnFor(profile.profileId, profile.status, profile.snapshot)];
    return [...nodes]
      .sort((a, b) => a.stage - b.stage)
      .map((node) => columnFor(profile.profileId, 'running', node, scenarios.length > 1
        ? scenarios.find((scenario) => scenario.indices.includes(node.stage))
        : undefined));
  });
  const reference = columns[0]?.snapshot;
  // Each worker can reach a different workload. Comparisons require the same workload and sample time.
  const compare = Boolean(reference && columns.length > 1 && columns.every(({ metrics, snapshot }) =>
    metrics && snapshot?.stage === reference.stage && snapshot.stageElapsedSec === reference.stageElapsedSec));
  const liveScores = columns.flatMap(({ current }) => current ? [current.score] : []);
  const hasBottom = columns.some(({ metrics }) => metrics?.rpms.bottom !== undefined || metrics?.flowsCfm.bottom !== undefined);
  const hasAerodeck = columns.some(({ metrics }) => metrics?.rpms.aerodeck !== undefined || metrics?.flowsCfm.aerodeck !== undefined);
  const fanRows = [
    ...COOLING_BANKS.filter(([key]) => key !== 'bottom' || hasBottom).map(([key, label]) => ({
      label,
      values: columns.map(({ metrics }) => {
        if (!metrics) return '—';
        const rpm = metrics.rpms[key];
        const duty = metrics.duties[key];
        return rpm !== undefined && duty !== undefined ? `${Math.round(rpm)} RPM · ${duty.toFixed(0)}%` : '—';
      }),
    })),
    ...(hasAerodeck ? [{
      label: 'Vertical AeroDeck',
      values: columns.map(({ metrics }) => metrics?.rpms.aerodeck !== undefined
        ? `${Math.round(metrics.rpms.aerodeck)} RPM · ${(metrics.duties.aerodeck ?? 0).toFixed(0)}%`
        : '—'),
    }] : []),
  ];
  const flowRows = [
    ...(hasAerodeck ? [aerodeckFlowRow] : []),
    ...(hasBottom ? [bottomFlowRow] : []),
    ...baseFlowRows,
  ];

  return (
    <section className="wb-benchmark-live" aria-labelledby="wb-benchmark-live-heading">
      <h3 id="wb-benchmark-live-heading">Live telemetry</h3>
      <div className="wb-benchmark-ranks">
        {columns.map(({ key, ...column }) => (
          <ProfileTelemetryCard
            key={key}
            {...column}
            peerScores={liveScores}
          />
        ))}
      </div>
      <h4>Component temperatures</h4>
      <LiveTable title="Live temperatures" columns={columns} rows={formatNumericRows(columns, temperatureRows, compare)} />
      <h4>Fan &amp; pump speeds</h4>
      <LiveTable title="Live fan and pump speeds" columns={columns} rows={fanRows} />
      <details
        open={showDetails}
        onToggle={(e) => setShowDetails(e.currentTarget.open)}
        className="wb-setup-block wb-disclosure"
        style={{ marginTop: 10 }}
      >
        <summary>Detailed CFD acoustics, airflow &amp; heat balance</summary>
        {showDetails && (
          <>
            <h4>Acoustics, dust &amp; thermal pockets</h4>
            <LiveTable title="Live acoustics and dust diagnostics" columns={columns} rows={formatNumericRows(columns, diagnosticRows, compare)} />
            <h4>Airflow &amp; pressure</h4>
            <LiveTable title="Live airflow and pressure" columns={columns} rows={formatNumericRows(columns, flowRows, compare)} />
            <h4>Heat balance</h4>
            <LiveTable title="Live heat balance" columns={columns} rows={formatNumericRows(columns, heatRows, compare)} />
          </>
        )}
      </details>
    </section>
  );
}, (previous, next) =>
  previous.inputs === next.inputs && previous.stages === next.stages &&
  previous.activeNodes === next.activeNodes &&
  previous.profiles.length === next.profiles.length &&
  previous.profiles.every((profile, index) => {
    const nextProfile = next.profiles[index];
    return profile.profileId === nextProfile.profileId &&
      profile.status === nextProfile.status && profile.snapshot === nextProfile.snapshot;
  }));
