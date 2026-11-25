import type { CFDMetrics } from '@/lib/physics/cfdSolver';

type MetricRow = [label: string, a: number, b: number];

function ComparisonTable({ title, unit, precision, rows, direction }: {
  title: string;
  unit: string;
  precision: number;
  rows: MetricRow[];
  direction?: [lower: string, higher: string];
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
          const amount = Math.abs(difference).toFixed(precision);
          const change = difference === 0
            ? 'Same'
            : direction
              ? `${amount} ${direction[difference < 0 ? 0 : 1]}`
              : `${difference < 0 ? '−' : '+'}${amount}`;
          return (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{displayA}</td>
              <td>{displayB}</td>
              <td className="wb-compare-change">{change}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function ProfileComparison({ a, b }: { a: CFDMetrics; b: CFDMetrics }) {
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
      <h2 className="wb-card-title" id="wb-compare-heading">Simulated differences</h2>
      <p>Independent runs share the same room-temperature start, workload, case settings and clock. Each run feeds its own simulated sensor readings into the selected Fan Control profile.</p>
      <ComparisonTable title="Temperatures" unit="°C" precision={1} rows={temperatures} direction={['cooler', 'warmer']} />
      <ComparisonTable
        title="Fan and pump speeds"
        unit="RPM"
        precision={0}
        rows={fans.map(([key, label]) => [label, a.rpms[key], b.rpms[key]])}
        direction={['slower', 'faster']}
      />
      <details>
        <summary>Fan duty, airflow and pressure</summary>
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
