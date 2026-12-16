import { describe, expect, it } from 'vitest';
import type { BenchmarkResult, BenchmarkStage } from './benchmark';
import {
  BENCHMARK_SERIES_COLUMNS,
  createSeriesCollector,
  type BenchmarkStageSeries,
} from './benchmarkSeries';
import { buildTelemetryTimeline, nearestTimelineIndex } from './benchmarkTelemetryView';

function seriesWith(t: [number, number], cpu: [number, number]): BenchmarkStageSeries {
  const s = createSeriesCollector();
  s.t = [...t];
  for (const col of BENCHMARK_SERIES_COLUMNS) s[col] = [10, 20];
  s.cpu = [...cpu];
  s.casePressurePa = [NaN, NaN];
  return s;
}

function legacyReading() {
  return {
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
}

const stages: BenchmarkStage[] = [
  { workload: 'idle', seconds: 20, category: 'baseline', label: 'Warm idle' },
  { workload: 'gaming', seconds: 30, category: 'gaming', label: 'Gaming' },
];

describe('benchmarkTelemetryView', () => {
  it('concatenates stage series on a scenario timeline', () => {
    const result = {
      profileId: 'stable',
      readings: [{ series: seriesWith([5, 10], [50, 55]) }, { series: seriesWith([5, 10], [60, 65]) }],
    } as unknown as BenchmarkResult;
    const timeline = buildTelemetryTimeline('stable', [result], stages, [0, 1]);
    expect(timeline).not.toBeNull();
    expect(timeline!.points.map((p) => p.t)).toEqual([5, 10, 25, 30]);
    expect(timeline!.points.map((p) => p.cpu)).toEqual([50, 55, 60, 65]);
    expect(timeline!.stages.map((s) => ({ index: s.index, startSec: s.startSec, endSec: s.endSec, legacy: s.legacy }))).toEqual([
      { index: 0, startSec: 0, endSec: 20, legacy: false },
      { index: 1, startSec: 20, endSec: 50, legacy: false },
    ]);
    expect(timeline!.durationSec).toBe(50);
    expect(timeline!.legacy).toBe(false);
    expect(timeline!.availableColumns).toContain('cpu');
    expect(timeline!.availableColumns).not.toContain('casePressurePa');
  });

  it('renders a single selected stage relative to stage start', () => {
    const result = {
      profileId: 'stable',
      readings: [{ series: seriesWith([5, 10], [50, 55]) }, { series: seriesWith([5, 10], [60, 65]) }],
    } as unknown as BenchmarkResult;
    const timeline = buildTelemetryTimeline('stable', [result], stages, [0, 1], 1);
    expect(timeline).not.toBeNull();
    expect(timeline!.points.map((p) => p.t)).toEqual([5, 10]);
    expect(timeline!.stages).toHaveLength(1);
    expect(timeline!.stages[0]).toMatchObject({ index: 1, startSec: 0, endSec: 30 });
    expect(timeline!.durationSec).toBe(30);
  });

  it('falls back to stage-level legacy estimates when series is missing', () => {
    const result = {
      profileId: 'stable',
      readings: [{ ...legacyReading() }],
    } as unknown as BenchmarkResult;
    const timeline = buildTelemetryTimeline('stable', [result], stages.slice(0, 1), [0]);
    expect(timeline).not.toBeNull();
    expect(timeline!.legacy).toBe(true);
    expect(timeline!.points).toHaveLength(1);
    expect(timeline!.stages[0].legacy).toBe(true);
    expect(timeline!.points[0].t).toBe(10);
    expect(timeline!.points[0].cpu).toBe(71.5);
    expect(Number.isFinite(timeline!.points[0].rpmRadiator)).toBe(true);
    expect(timeline!.availableColumns).toContain('cpu');
    expect(timeline!.availableColumns).toContain('rpmRadiator');
    expect(timeline!.availableColumns).not.toContain('unfilteredCfm');
  });

  it('returns null for missing profile or empty indices and finds nearest index', () => {
    const result = { profileId: 'stable', readings: [] } as unknown as BenchmarkResult;
    expect(buildTelemetryTimeline('other', [result], stages, [0])).toBeNull();
    expect(buildTelemetryTimeline('stable', [result], stages, [])).toBeNull();
    const points = [{ t: 0 }, { t: 5 }, { t: 10 }, { t: 30 }];
    expect(nearestTimelineIndex(points, -5)).toBe(0);
    expect(nearestTimelineIndex(points, 12)).toBe(2);
    expect(nearestTimelineIndex(points, 99)).toBe(3);
  });
});
