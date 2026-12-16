import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BenchmarkResult, BenchmarkStage } from '@/lib/physics/benchmark';
import {
  BENCHMARK_SERIES_COLUMNS,
  createSeriesCollector,
  type BenchmarkStageSeries,
} from '@/lib/physics/benchmarkSeries';
import { BenchmarkTelemetryCharts } from './BenchmarkTelemetryCharts';

const stages: BenchmarkStage[] = [
  { workload: 'idle', seconds: 20, category: 'baseline', label: 'Warm idle', startsScenario: true },
  { workload: 'gaming', seconds: 30, category: 'gaming', label: 'Gaming' },
];

function series(): BenchmarkStageSeries {
  const s = createSeriesCollector();
  s.t = [5, 10];
  for (const col of BENCHMARK_SERIES_COLUMNS) s[col] = [10, 20];
  s.cpu = [55, 65];
  s.casePressurePa = [NaN, NaN];
  return s;
}

describe('BenchmarkTelemetryCharts', () => {
  it('renders charts, legend, playback controls and data table for recorded series', () => {
    const result = {
      profileId: 'stable',
      readings: [{ series: series() }, { series: series() }],
    } as unknown as BenchmarkResult;
    const html = renderToStaticMarkup(
      createElement(BenchmarkTelemetryCharts, { results: [result], stages, profiles: [] }),
    );
    expect(html).toContain('Fan &amp; pump speed');
    expect(html).toContain('Core temperatures');
    expect(html).toContain('Timeline position');
    expect(html).toContain('Play');
    expect(html).toContain('Data table');
    expect(html).toContain('GPU hotspot');
    expect(html).not.toContain('Legacy report:');
    expect(html).not.toContain('Case pressure');
  });

  it('renders legacy stage-summary notice when series are missing', () => {
    const legacyReading = {
      seconds: 20,
      cpuPeakC: 71.5,
      hotspotPeakC: 78.25,
      edgePeakC: 66.5,
      vramPeakC: 70.5,
      ssdPeakC: 49.5,
      dimmPeakC: 46.5,
      coolantPeakC: 41.5,
      caseAirPeakC: 33.5,
      caseShellPeakC: 30.5,
      psuPeakC: 34.5,
      noiseMeanDba: 33.5,
      bankDutyMean: { radiator: 24, top: 50, bottom: 18, aerodeck: 30, pump: 100 },
    };
    const result = {
      profileId: 'stable',
      readings: [legacyReading],
    } as unknown as BenchmarkResult;
    const html = renderToStaticMarkup(
      createElement(BenchmarkTelemetryCharts, {
        results: [result],
        stages: stages.slice(0, 1),
        profiles: [],
      }),
    );
    expect(html).toContain('Legacy report: no time series was recorded');
    expect(html).toContain('Fan &amp; pump speed');
    expect(html).toContain('Core temperatures');
    expect(html).not.toContain('Case pressure');
    expect(html).not.toContain('Dust ingress rate');
  });
});
