'use client';

import React from 'react';

export interface ThermalSample {
  timeSec: number;
  ambientC: number;
  cpu: number;
  hotspot: number;
  coolant: number;
  ssd: number;
  caseAir: number;
  caseShell: number;
}

type SeriesKey = 'cpu' | 'hotspot' | 'coolant' | 'ssd' | 'caseAir' | 'caseShell';

const SERIES: ReadonlyArray<{ key: SeriesKey; label: string; color: string; dash?: string }> = [
  { key: 'cpu', label: 'CPU', color: '#ffffff' },
  { key: 'hotspot', label: 'GPU HS', color: '#f87171', dash: '5 2' },
  { key: 'coolant', label: 'Coolant', color: '#d4d4d4', dash: '1 2' },
  { key: 'ssd', label: 'SSD', color: '#fbbf24', dash: '6 3' },
  { key: 'caseAir', label: 'Case Air', color: '#a3a3a3', dash: '2 2' },
  { key: 'caseShell', label: 'Case Shell', color: '#737373', dash: '8 2 2 2' },
];

const CHART_W = 320;
const CHART_H = 112;
const PAD_L = 30;
const PAD_R = 8;
const PAD_T = 8;
const PAD_B = 18;

export function ThermalHistoryChart({ samples, profileLabel }: {
  samples: readonly ThermalSample[];
  profileLabel?: string;
}) {
  const latest = samples.at(-1);
  if (!latest) return null;

  const firstTime = samples[0].timeSec;
  const lastTime = latest.timeSec;
  const timeSpan = Math.max(1, lastTime - firstTime);

  let minC = latest.ambientC;
  let maxC = latest.ambientC + 5;
  for (const s of samples) {
    minC = Math.min(minC, s.ambientC, s.caseShell, s.caseAir, s.coolant, s.ssd, s.cpu, s.hotspot);
    maxC = Math.max(maxC, s.ambientC, s.caseShell, s.caseAir, s.coolant, s.ssd, s.cpu, s.hotspot);
  }
  const yMin = Math.floor(minC / 5) * 5;
  const yMax = Math.max(yMin + 10, Math.ceil(maxC / 5) * 5);
  const plotW = CHART_W - PAD_L - PAD_R;
  const plotH = CHART_H - PAD_T - PAD_B;
  const toX = (t: number) => PAD_L + ((t - firstTime) / timeSpan) * plotW;
  const toY = (c: number) => PAD_T + (1 - (c - yMin) / (yMax - yMin)) * plotH;
  const yMid = (yMin + yMax) / 2;
  const ambY = toY(latest.ambientC);

  return (
    <section className="wb-card" aria-labelledby="wb-history-heading">
      <div className="wb-card-title" role="heading" aria-level={2}>
        <span id="wb-history-heading">Heat-Up Over Time{profileLabel ? ` · ${profileLabel}` : ''}</span>
        <span className="wb-sim-clock">{firstTime.toFixed(0)}–{lastTime.toFixed(0)} s</span>
      </div>

      {samples.length < 2 ? (
        <p className="wb-workload-note">Collecting thermal soak samples…</p>
      ) : (
        <svg
          className="wb-thermal-chart"
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          role="img"
          aria-label={`Temperature trend from ${firstTime.toFixed(0)} to ${lastTime.toFixed(0)} seconds. Current: ${SERIES.map(({ key, label }) => `${label} ${latest[key].toFixed(1)} °C`).join(', ')}.`}
        >
          {[yMin, yMid, yMax].map((tick) => {
            const y = toY(tick);
            return (
              <g key={tick}>
                <line x1={PAD_L} y1={y} x2={CHART_W - PAD_R} y2={y} className="wb-chart-grid" />
                <text x={PAD_L - 4} y={y + 3} textAnchor="end" className="wb-chart-axis">{tick.toFixed(0)}°</text>
              </g>
            );
          })}
          <line
            x1={PAD_L}
            y1={ambY}
            x2={CHART_W - PAD_R}
            y2={ambY}
            className="wb-chart-ambient"
          />
          <text x={CHART_W - PAD_R} y={Math.max(PAD_T + 8, ambY - 3)} textAnchor="end" className="wb-chart-amb-label">
            Room {latest.ambientC.toFixed(0)}°
          </text>
          {SERIES.map(({ key, color, dash }) => {
            const pts = samples.map((s) => `${toX(s.timeSec).toFixed(1)},${toY(s[key]).toFixed(1)}`).join(' ');
            return (
              <polyline
                key={key}
                fill="none"
                stroke={color}
                strokeWidth="1.65"
                strokeDasharray={dash}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={pts}
              />
            );
          })}
          <text x={PAD_L} y={CHART_H - 3} className="wb-chart-axis">{firstTime.toFixed(0)}s</text>
          <text x={CHART_W - PAD_R} y={CHART_H - 3} textAnchor="end" className="wb-chart-axis">{lastTime.toFixed(0)}s</text>
        </svg>
      )}

      <div className="wb-chart-legend">
        {SERIES.map(({ key, label, color, dash }) => (
          <div key={key} className="wb-chart-legend-item">
            <svg className="wb-chart-swatch" width="16" height="8" viewBox="0 0 16 8" aria-hidden="true">
              <line x1="0" y1="4" x2="16" y2="4" stroke={color} strokeWidth="1.65" strokeDasharray={dash} strokeLinecap="round" />
            </svg>
            <span>{label}</span>
            <strong>{latest[key].toFixed(1)}°</strong>
          </div>
        ))}
      </div>

      {samples.length >= 2 && (
        <details className="wb-chart-data">
          <summary>Series summary</summary>
          <table className="wb-compare-table">
            <caption>Temperature summary (°C)</caption>
            <thead>
              <tr>
                <th scope="col">Series</th>
                <th scope="col">Latest</th>
                <th scope="col">Min</th>
                <th scope="col">Max</th>
              </tr>
            </thead>
            <tbody>
              {SERIES.map(({ key, label }) => {
                const values = samples.map((s) => s[key]);
                return (
                  <tr key={key}>
                    <th scope="row">{label}</th>
                    <td>{latest[key].toFixed(1)}</td>
                    <td>{Math.min(...values).toFixed(1)}</td>
                    <td>{Math.max(...values).toFixed(1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
