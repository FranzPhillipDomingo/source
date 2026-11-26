import type { CFDMetrics } from '@/lib/physics/cfdSolver';
import {
  COOLING_BANKS,
  COOLING_TARGETS,
  coolingPerformance,
  preferredProfile,
  SCORE_TIE_POINTS,
  type CoolingIssue,
} from '@/lib/physics/coolingComparison';
import { AlertTriangleIcon, InfoCircleIcon, ShieldCheckIcon } from './Icons';

type MetricRow = [label: string, a: number, b: number];

function IssueIcon({ severity }: { severity: CoolingIssue['severity'] }) {
  if (severity === 'critical' || severity === 'warn') return <AlertTriangleIcon size={13} />;
  return <InfoCircleIcon size={13} />;
}

function ComparisonTable({ title, unit, precision, rows, direction, better }: {
  title: string;
  unit: string;
  precision: number;
  rows: MetricRow[];
  direction?: [lower: string, higher: string];
  better?: 'lower' | 'higher';
}) {
  return (
    <table className="wb-compare-table">
      <caption>{title} ({unit})</caption>
      <thead>
        <tr>
          <th scope="col">Reading</th>
          <th scope="col" className="wb-vs-a">A</th>
          <th scope="col" className="wb-vs-b">B</th>
          <th scope="col">B vs A</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, a, b]) => {
          const displayA = a.toFixed(precision);
          const displayB = b.toFixed(precision);
          const difference = Number(displayB) - Number(displayA);
          const favored = better && difference !== 0
            ? ((difference < 0) === (better === 'lower') ? 'B' : 'A')
            : null;
          const amount = Math.abs(difference).toFixed(precision);
          const change = difference === 0
            ? 'Same'
            : direction
              ? `${amount} ${direction[difference < 0 ? 0 : 1]}`
              : `${difference < 0 ? '−' : '+'}${amount}`;
          return (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td className={favored === 'A' ? 'wb-advantage' : undefined}>{displayA}</td>
              <td className={favored === 'B' ? 'wb-advantage' : undefined}>{displayB}</td>
              <td className={`wb-compare-change ${favored === 'B' ? 'wb-advantage' : favored === 'A' ? 'wb-disadvantage' : difference !== 0 ? 'wb-directional' : ''}`}>{change}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ProfileComparison({ a, b, ambientC, labels }: { a: CFDMetrics; b: CFDMetrics; ambientC: number; labels: [string, string] }) {
  const first = coolingPerformance(a, ambientC);
  const second = coolingPerformance(b, ambientC);
  const ready = a.simTimeSec >= 5 && b.simTimeSec >= 5;
  const best = ready ? preferredProfile(first, second) : null;
  const changing = first.changing || second.changing;
  const efficiencyA = first.wattsPerWatt?.toFixed(1);
  const efficiencyB = second.wattsPerWatt?.toFixed(1);

  const temperatures: MetricRow[] = [
    ['CPU', a.physicalTemps.cpu, b.physicalTemps.cpu],
    ['GPU hotspot', a.physicalTemps.hotspot, b.physicalTemps.hotspot],
    ['GPU edge', a.physicalTemps.edge, b.physicalTemps.edge],
    ['GPU memory', a.physicalTemps.vram, b.physicalTemps.vram],
    ['SSD', a.physicalTemps.ssd, b.physicalTemps.ssd],
    ['RAM average', (a.physicalTemps.dimm1 + a.physicalTemps.dimm3) / 2, (b.physicalTemps.dimm1 + b.physicalTemps.dimm3) / 2],
    ['Coolant', a.coolantC, b.coolantC],
  ];
  const fans = [
    ['radiator', 'Side radiator'],
    ['top', 'Top exhaust'],
    ['bottom', 'Bottom intake'],
    ['gpu', 'GPU fans'],
    ['pump', 'AIO pump'],
  ] as const;
  const airflow: MetricRow[] = [
    ['Side radiator', a.flowsCfm.radiator, b.flowsCfm.radiator],
    ['Top exhaust', a.flowsCfm.top, b.flowsCfm.top],
    ['Bottom intake', a.flowsCfm.bottom, b.flowsCfm.bottom],
  ];
  const diagnostics: MetricRow[] = [
    ['Noise estimate (dBA)', a.diagnostics.noiseDba, b.diagnostics.noiseDba],
    ['Unfiltered intake (CFM)', a.diagnostics.unfilteredIntakeCfm, b.diagnostics.unfilteredIntakeCfm],
    ['Internal dust rate (mg/hr)', a.diagnostics.dustIngressMgHr, b.diagnostics.dustIngressMgHr],
    ['Stagnant hot cells (%)', a.diagnostics.stagnantHotPct, b.diagnostics.stagnantHotPct],
    ['GPU intake air (°C)', a.diagnostics.gpuIntakeTempC, b.diagnostics.gpuIntakeTempC],
    ['Fan backflow (CFM)', a.diagnostics.backflowCfm, b.diagnostics.backflowCfm],
    ['Bottom front bypass (%)', a.diagnostics.bypassPct, b.diagnostics.bypassPct],
  ];

  const subScoreMeta: Array<[keyof typeof first.subScores, string]> = [
    ['thermal', 'Thermal'],
    ['acousticPower', 'Noise & W'],
    ['airflowDust', 'Air & Dust'],
    ['stability', 'Stability'],
  ];

  return (
    <section className="wb-card wb-compare-results" aria-labelledby="wb-compare-heading">
      <div className="wb-verdict" data-winner={best ?? 'tie'}>
        <div className="wb-verdict-status">
          <h2 id="wb-compare-heading">Overall best</h2>
          <span>{!ready ? 'Gathering data' : changing ? 'Provisional' : 'Multi-axis score'}</span>
        </div>
        <strong>{!ready ? 'Waiting for airflow data' : best ? `${best} · ${labels[best === 'A' ? 0 : 1]}` : 'Tie'}</strong>
        <p>{!ready ? 'Ranking starts after 5 simulated seconds.' : changing
          ? 'Temperatures are still changing. Run +60 s for a steady comparison.'
          : best ? 'Balances thermals, noise/power, dust hygiene, and fault stability.' : `Profiles are within ${SCORE_TIE_POINTS} points.`}</p>
      </div>

      <div className="wb-score-grid">
        {([
          { perf: first, metrics: a, side: 'A' },
          { perf: second, metrics: b, side: 'B' },
        ] as const).map(({ perf: result, metrics: m, side }) => (
          <div className="wb-score" data-profile={side} key={side}>
            <div className="wb-score-name">
              <span>Profile {side}</span>
              <span className="wb-score-right">
                {ready && <span className="wb-grade-badge" data-grade={result.grade}>{result.grade}</span>}
                <strong>{ready ? result.score.toFixed(1) : '—'} <small>/ 100</small></strong>
              </span>
            </div>
            <div className="wb-score-track" aria-hidden="true"><div style={{ width: ready ? `${result.score}%` : '0%' }} /></div>
            {ready && (
              <div className="wb-subscore-list">
                {subScoreMeta.map(([key, label]) => (
                  <div className="wb-subscore-row" key={key}>
                    <span>{label}</span>
                    <div className="wb-subscore-bar"><div style={{ width: `${result.subScores[key]}%` }} /></div>
                    <span>{result.subScores[key].toFixed(0)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="wb-score-stat"><strong>{result.noiseDba.toFixed(1)} dBA</strong> · {result.powerW.toFixed(1)} W cooling</div>
            <div className="wb-score-stat">
              <strong>{ready && result.wattsPerWatt !== null ? result.wattsPerWatt.toFixed(1) : '—'}</strong> W/W · Dust {m.diagnostics.dustIngressMgHr.toFixed(2)} mg/h
            </div>
            {ready && (
              <div className={`wb-score-stat wb-inline-status ${result.overTarget.length ? 'wb-disadvantage' : 'wb-advantage'}`}>
                {result.overTarget.length
                  ? <><AlertTriangleIcon size={13} /> Over · {result.overTarget.join(', ')}</>
                  : <><ShieldCheckIcon size={13} /> {result.headroomC.toFixed(1)} °C · {result.mostLimited}</>}
              </div>
            )}
          </div>
        ))}
      </div>

      {ready && (first.issues.length > 0 || second.issues.length > 0) && (
        <div className="wb-compare-issues">
          <div className="wb-card-title"><span>Detected issues</span></div>
          {([
            { label: 'A', issues: first.issues },
            { label: 'B', issues: second.issues },
          ]).map(({ label, issues }) => issues.length > 0 && (
            <div key={label} className="wb-issue-group">
              <strong className={label === 'A' ? 'wb-vs-a' : 'wb-vs-b'}>Profile {label}</strong>
              <ul>
                {issues.map((issue) => (
                  <li key={issue.id} data-severity={issue.severity}>
                    <IssueIcon severity={issue.severity} />
                    <span>{issue.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {ready && efficiencyA !== undefined && efficiencyB !== undefined && (
        <div className="wb-efficiency-lead">Efficiency lead · <strong>{efficiencyA === efficiencyB ? 'Tie'
          : `Profile ${Number(efficiencyA) > Number(efficiencyB) ? 'A' : 'B'}`}</strong></div>
      )}
      <details className="wb-score-method">
        <summary>How scoring and penalties work</summary>
        <p><strong>Overall score (0–100)</strong> weights Thermal Protection (42%), Acoustics &amp; Power (24%), Airflow &amp; Dust Hygiene (20%), and Stability &amp; Fault Readiness (14%).</p>
        <p><strong>Penalties</strong> deduct for worst + RMS multi-sensor heat, hot coolant, tight &lt; 4 °C margins, thermal target overshoots (capped ≤ 48), fan dBA and power, negative-pressure unfiltered dust ingress, GPU hot-air recirculation, stagnant hot cells, fan backflow, stalled banks, and unsafe sensor fallbacks.</p>
        <p>Cooling targets: {COOLING_TARGETS.map(([, name, limit]) => `${name} ${limit} °C`).join(' · ')}.</p>
        <p>Full-speed bank draw: {COOLING_BANKS.map(([, name, , watts]) => `${name} ${watts} W`).join(' · ')}.</p>
      </details>
      <details>
        <summary>Temperatures, acoustics, dust &amp; airflow</summary>
        <ComparisonTable title="Temperatures" unit="°C" precision={1} rows={temperatures} direction={['cooler', 'warmer']} better="lower" />
        <ComparisonTable title="Acoustics, dust & air quality" unit="mixed" precision={1} rows={diagnostics} better="lower" />
        <ComparisonTable
          title="Fan and pump speeds"
          unit="RPM"
          precision={0}
          rows={fans.map(([key, label]) => [label, a.rpms[key], b.rpms[key]])}
          direction={['slower', 'faster']}
        />
        <ComparisonTable title="Cooling power" unit="W" precision={1} rows={[
          ['Heat released', first.rejectedW, second.rejectedW],
          ['Fan and pump estimate', first.powerW, second.powerW],
        ]} />
        <ComparisonTable
          title="Fan and pump duty"
          unit="%"
          precision={1}
          rows={fans.map(([key, label]) => [label, a.duties[key], b.duties[key]])}
        />
        <ComparisonTable title="Airflow" unit="CFM" precision={1} rows={airflow} />
        <ComparisonTable title="Pressure" unit="Pa" precision={2} rows={[
          ['Mean case pressure', a.pressuresPa.caseMean, b.pressuresPa.caseMean],
          ['Negative suction', a.diagnostics.negativePressurePa, b.diagnostics.negativePressurePa],
        ]} />
      </details>
    </section>
  );
}
