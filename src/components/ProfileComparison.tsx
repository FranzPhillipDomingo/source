import type { CFDMetrics } from '@/lib/physics/cfdSolver';
import { COOLING_BANKS, COOLING_TARGETS, coolingPerformance, preferredProfile, SCORE_TIE_POINTS } from '@/lib/physics/coolingComparison';

type MetricRow = [label: string, a: number, b: number];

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
  return (
    <section className="wb-card wb-compare-results" aria-labelledby="wb-compare-heading">
      <div className="wb-verdict" data-winner={best ?? 'tie'}>
        <div className="wb-verdict-status">
          <h2 id="wb-compare-heading">Overall best</h2>
          <span>{!ready ? 'Gathering data' : changing ? 'Provisional' : 'Balanced score'}</span>
        </div>
        <strong>{!ready ? 'Waiting for airflow data' : best ? `${best} · ${labels[best === 'A' ? 0 : 1]}` : 'Tie'}</strong>
        <p>{!ready ? 'Ranking starts after 5 simulated seconds.' : changing
          ? 'Temperatures are still changing. Run +60 s for a longer comparison.'
          : best ? 'Under the current workload and room conditions.' : `The runs are within ${SCORE_TIE_POINTS} points.`}</p>
      </div>
      <div className="wb-score-grid">
        {([first, second] as const).map((result, index) => {
          const side = index === 0 ? 'A' : 'B';
          return <div className="wb-score" data-profile={side} key={side}>
            <div className="wb-score-name"><span>Profile {side}</span><strong>{ready ? result.score.toFixed(1) : '—'} <small>/ 100</small></strong></div>
            <div className="wb-score-track" aria-hidden="true"><div style={{ width: ready ? `${result.score}%` : '0%' }} /></div>
            <div className="wb-score-stat"><strong>{ready && result.wattsPerWatt !== null ? result.wattsPerWatt.toFixed(1) : '—'}</strong> W heat / W cooling</div>
            <div className="wb-score-stat">{result.powerW.toFixed(1)} W cooling power est.</div>
            {ready && <div className={`wb-score-stat ${result.overTarget.length ? 'wb-disadvantage' : ''}`}>
              {result.overTarget.length ? `Over target · ${result.overTarget.join(', ')}`
                : `${result.headroomC.toFixed(1)} °C headroom · ${result.mostLimited}`}
            </div>}
          </div>;
        })}
      </div>
      {ready && efficiencyA !== undefined && efficiencyB !== undefined && (
        <div className="wb-efficiency-lead">Efficiency lead · <strong>{efficiencyA === efficiencyB ? 'Tie'
          : `Profile ${Number(efficiencyA) > Number(efficiencyB) ? 'A' : 'B'}`}</strong></div>
      )}
      <details className="wb-score-method">
        <summary>How efficiency and rank are calculated</summary>
        <p>Efficiency divides heat released through vents and surfaces by estimated fan and pump power. The power model scales each bank’s assumed full-speed draw by 0.18 × RPM fraction + 0.82 × RPM fraction³.</p>
        <p>Score starts at 100 and deducts 70 times the highest fraction of the room-to-target temperature rise, plus 30 times the fraction of full-speed cooling power. Scores are bounded to 0–100. A profile within all targets ranks first. If both exceed targets, the smaller relative overshoot takes precedence.</p>
        <p>Cooling targets. {COOLING_TARGETS.map(([, name, limit]) => `${name} ${limit} °C`).join(' · ')}.</p>
        <p>Full-speed draw assumptions. {COOLING_BANKS.map(([, name, , watts]) => `${name} ${watts} W`).join(' · ')}.</p>
      </details>
      <details>
        <summary>Temperatures, fan speeds and airflow</summary>
        <ComparisonTable title="Temperatures" unit="°C" precision={1} rows={temperatures} direction={['cooler', 'warmer']} better="lower" />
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
        <ComparisonTable title="Pressure" unit="Pa" precision={1} rows={[
          ['Mean case pressure', a.pressuresPa.caseMean, b.pressuresPa.caseMean],
        ]} />
      </details>
    </section>
  );
}
