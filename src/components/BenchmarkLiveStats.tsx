import type { CFDMetrics } from '@/lib/physics/cfdSolver';
import { COOLING_BANKS, COOLING_TARGETS, coolingPerformance } from '@/lib/physics/coolingComparison';
import type { BenchmarkLiveSample } from '@/lib/physics/benchmark';
import { getProfile, type BuiltinProfileId, type ProfileId } from '@/lib/fanProfiles';
import { AlertTriangleIcon, ShieldCheckIcon } from './Icons';

export const BENCHMARK_PROFILE_LABELS: Record<BuiltinProfileId, string> = {
  profileAlpha: 'Beta.1 · alpha', alpha4: 'Alpha 4', alpha3: 'Alpha 3', main: 'Baseline',
  average: 'Average', basic: 'Basic', amateur: 'Amateur',
};

export function profileShortLabel(profileId: ProfileId): string {
  return (BENCHMARK_PROFILE_LABELS as Record<string, string | undefined>)[profileId] ?? getProfile(profileId).label;
}

type NumericRow = [label: string, precision: number, unit: string, read: (metrics: CFDMetrics) => number, lowerIsBetter?: boolean];
type DisplayRow = { label: string; values: string[]; lowest?: number[] };

const temperatureRows: NumericRow[] = [
  ...COOLING_TARGETS.map(([key, label]): NumericRow => [label, 1, '°C', (m) => m.physicalTemps[key], true]),
  ['Coolant', 1, '°C', (m) => m.coolantC, true],
];

const diagnosticRows: NumericRow[] = [
  ['Noise estimate', 1, 'dBA', (m) => m.diagnostics.noiseDba, true],
  ['Unfiltered intake', 1, 'CFM', (m) => m.diagnostics.unfilteredIntakeCfm, true],
  ['Internal dust rate', 2, 'mg/hr', (m) => m.diagnostics.dustIngressMgHr, true],
  ['Filter dust load', 2, 'mg/hr', (m) => m.diagnostics.filterLoadMgHr],
  ['Stagnant hot cells', 1, '%', (m) => m.diagnostics.stagnantHotPct, true],
  ['GPU intake air', 1, '°C', (m) => m.diagnostics.gpuIntakeTempC, true],
  ['Hose pocket air', 1, '°C', (m) => m.diagnostics.hosePocketTempC, true],
  ['Fan backflow', 2, 'CFM', (m) => m.diagnostics.backflowCfm, true],
  ['Front bypass', 0, '%', (m) => m.diagnostics.bypassPct, true],
  ['Airflow per watt', 1, 'CFM/W', (m) => m.diagnostics.cfmPerWatt],
];

const flowLabels: Record<keyof CFDMetrics['flowsCfm'], string> = {
  radiator: 'Side radiator', radiatorRear: 'Radiator rear', radiatorMid: 'Radiator middle', radiatorFront: 'Radiator front',
  bottom: 'Bottom intake', bottomBypass: 'Front bypass', top: 'Top exhaust', topRear: 'Rear top exhaust',
  topCenter: 'Center top exhaust', gpuScreenCooling: 'GPU screen cooling', gpuSideFins: 'GPU side fins',
  rearPassiveBleed: 'Rear passive flow', frontPassiveBleed: 'Front passive flow',
  netIntake: 'Total intake', netExhaust: 'Total exhaust', balanceErrorCfm: 'Flow imbalance',
};

const flowRows: NumericRow[] = [
  ...(Object.keys(flowLabels) as (keyof typeof flowLabels)[]).map((key): NumericRow =>
    [flowLabels[key], 1, 'CFM', (m) => m.flowsCfm[key]]),
  ['Mean case pressure', 2, 'Pa', (m) => m.pressuresPa.caseMean],
  ['GPU plenum', 2, 'Pa', (m) => m.pressuresPa.gpuPlenum],
  ['Top plenum', 2, 'Pa', (m) => m.pressuresPa.topPlenum],
  ['Hose pocket', 2, 'Pa', (m) => m.pressuresPa.hosePocket],
  ['Peak flow divergence', 2, 's⁻¹', (m) => m.maxDivergence],
];

const heatRows: NumericRow[] = [
  ['Heat input', 1, 'W', (m) => m.heatBalance.inputW],
  ['Heat through vents', 1, 'W', (m) => m.heatBalance.exhaustW],
  ['Heat through surfaces and PSU', 1, 'W', (m) => m.heatBalance.surfaceLossW],
  ['Heat stored per second', 1, 'W', (m) => m.heatBalance.storedW],
  ['Heat balance residual', 3, 'W', (m) => m.heatBalance.residualW],
];

function formatNumericRows(samples: BenchmarkLiveSample[], rows: NumericRow[]): DisplayRow[] {
  return rows.map(([label, precision, unit, read, lowerIsBetter]) => {
    const values = samples.map(({ metrics }) => read(metrics).toFixed(precision));
    const numeric = values.map(Number);
    const min = Math.min(...numeric);
    return {
      label,
      values: values.map((value) => `${value} ${unit}`),
      lowest: lowerIsBetter && min !== Math.max(...numeric)
        ? numeric.flatMap((value, index) => value === min ? [index] : [])
        : undefined,
    };
  });
}

function LiveTable({ title, samples, rows }: { title: string; samples: BenchmarkLiveSample[]; rows: DisplayRow[] }) {
  return (
    <div className="wb-benchmark-table-wrap" role="region" aria-label={title} tabIndex={0}>
      <table className="wb-benchmark-table wb-benchmark-live-table">
        <thead><tr><th scope="col">Reading</th>{samples.map(({ profileId }) => (
          <th scope="col" data-profile={profileId} key={profileId}>{profileShortLabel(profileId)}</th>
        ))}</tr></thead>
        <tbody>{rows.map(({ label, values, lowest }) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            {values.map((value, index) => (
              <td key={samples[index].profileId} className={lowest?.includes(index) ? 'wb-benchmark-coolest' : undefined}>
                {value}{lowest?.includes(index) && <span className="wb-benchmark-lowest">Best</span>}
              </td>
            ))}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function BenchmarkLiveStats({ samples, ambientC }: { samples: BenchmarkLiveSample[]; ambientC: number }) {
  const performance = samples.map(({ metrics }) => coolingPerformance(metrics, ambientC));
  return (
    <section className="wb-benchmark-live" aria-labelledby="wb-benchmark-live-heading">
      <h3 id="wb-benchmark-live-heading">Live profile telemetry</h3>
      <div className="wb-benchmark-ranks">
        {samples.map(({ profileId, metrics }, index) => {
          const current = performance[index];
          return (
            <div className="wb-benchmark-rank" key={profileId}>
              <div className="wb-rank-head">
                <strong data-profile={profileId}>{profileShortLabel(profileId)}</strong>
                <span className="wb-grade-badge" data-grade={current.grade}>{current.grade}</span>
              </div>
              <dl>
                <div><dt>Score</dt><dd>{current.score.toFixed(1)} / 100</dd></div>
                <div><dt>Noise / Power</dt><dd>{current.noiseDba.toFixed(1)} dBA · {current.powerW.toFixed(1)} W</dd></div>
                <div><dt>Unfiltered dust</dt><dd className={metrics.diagnostics.unfilteredIntakeCfm >= 0.8 ? 'wb-warn-text' : undefined}>
                  {metrics.diagnostics.unfilteredIntakeCfm.toFixed(1)} CFM · {metrics.diagnostics.dustIngressMgHr.toFixed(2)} mg/h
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
                <div className="wb-mini-bar"><span>Thm</span><div className="wb-bar-track"><div className="wb-bar-fill" style={{ width: `${current.subScores.thermal}%`, background: 'var(--accent)' }} /></div></div>
                <div className="wb-mini-bar"><span>Acu</span><div className="wb-bar-track"><div className="wb-bar-fill" style={{ width: `${current.subScores.acousticPower}%`, background: 'var(--ok)' }} /></div></div>
                <div className="wb-mini-bar"><span>Air</span><div className="wb-bar-track"><div className="wb-bar-fill" style={{ width: `${current.subScores.airflowDust}%`, background: 'var(--warn)' }} /></div></div>
                <div className="wb-mini-bar"><span>Stb</span><div className="wb-bar-track"><div className="wb-bar-fill" style={{ width: `${current.subScores.stability}%`, background: 'var(--profile-c)' }} /></div></div>
              </div>
            </div>
          );
        })}
      </div>
      <h4>Component temperatures</h4>
      <LiveTable title="Live temperatures" samples={samples} rows={formatNumericRows(samples, temperatureRows)} />
      <h4>Fan and pump speeds</h4>
      <LiveTable title="Live fan and pump speeds" samples={samples} rows={COOLING_BANKS.map(([key, label]) => ({
        label, values: samples.map(({ metrics }) => `${Math.round(metrics.rpms[key])} RPM · ${metrics.duties[key].toFixed(0)}%`),
      }))} />
      <details className="wb-benchmark-stage">
        <summary>Acoustics, dust &amp; thermal pockets</summary>
        <LiveTable title="Live acoustics and dust diagnostics" samples={samples} rows={formatNumericRows(samples, diagnosticRows)} />
      </details>
      <details className="wb-benchmark-stage">
        <summary>Airflow and pressure</summary>
        <LiveTable title="Live airflow and pressure" samples={samples} rows={formatNumericRows(samples, flowRows)} />
      </details>
      <details className="wb-benchmark-stage">
        <summary>Heat balance</summary>
        <LiveTable title="Live heat balance" samples={samples} rows={formatNumericRows(samples, heatRows)} />
      </details>
    </section>
  );
}
