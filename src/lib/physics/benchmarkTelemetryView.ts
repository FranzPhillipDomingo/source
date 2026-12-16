import type { ProfileDefinition, ProfileId } from '@/lib/fanProfiles';
import { stageLabel, type BenchmarkResult, type BenchmarkStage, type BenchmarkStageCategory } from './benchmark';
import {
  BENCHMARK_SERIES_COLUMNS,
  buildLegacyStageSeries,
  resolveLegacyFanCurves,
  type BenchmarkSeriesColumn,
  type LegacyFanCurves,
} from './benchmarkSeries';

export type TelemetryTimelinePoint = { t: number } & Record<BenchmarkSeriesColumn, number>;

export interface TelemetryTimelineStage {
  index: number;
  label: string;
  startSec: number;
  endSec: number;
  category?: BenchmarkStageCategory;
  legacy: boolean;
}

export interface TelemetryTimeline {
  points: TelemetryTimelinePoint[];
  stages: TelemetryTimelineStage[];
  legacy: boolean;
  durationSec: number;
  availableColumns: BenchmarkSeriesColumn[];
}

export function buildTelemetryTimeline(
  profileId: ProfileId,
  results: readonly BenchmarkResult[],
  stages: readonly BenchmarkStage[],
  scenarioIndices: readonly number[],
  selectedStageIndex?: number | null,
  fanProfile?: Pick<ProfileDefinition, 'fanHardware'> | undefined,
): TelemetryTimeline | null {
  const result = results.find((r) => r.profileId === profileId);
  if (!result) return null;
  const rawIndices = selectedStageIndex !== null && selectedStageIndex !== undefined
    ? [selectedStageIndex]
    : scenarioIndices;
  const indices = rawIndices.filter((i) => i >= 0 && i < stages.length);
  if (indices.length === 0) return null;

  let curves: LegacyFanCurves | undefined;
  const points: TelemetryTimelinePoint[] = [];
  const stageInfo: TelemetryTimelineStage[] = [];
  let offset = 0;
  let legacy = false;

  for (const index of indices) {
    const stage = stages[index];
    const reading = result.readings[index];
    if (!stage || !reading) continue;
    const stageLegacy = !reading.series;
    if (stageLegacy) legacy = true;
    const series = reading.series ?? buildLegacyStageSeries(
      { ...reading, seconds: stage.seconds },
      (curves ??= resolveLegacyFanCurves(fanProfile)),
    );
    for (let j = 0; j < series.t.length; j++) {
      const point = { t: offset + series.t[j] } as TelemetryTimelinePoint;
      for (const col of BENCHMARK_SERIES_COLUMNS) {
        point[col] = series[col][j] ?? NaN;
      }
      points.push(point);
    }
    const endSec = offset + stage.seconds;
    stageInfo.push({
      index,
      label: stageLabel(stage),
      startSec: offset,
      endSec,
      category: stage.category,
      legacy: stageLegacy,
    });
    offset = endSec;
  }

  if (points.length === 0) return null;
  const availableColumns = BENCHMARK_SERIES_COLUMNS.filter((col) =>
    points.every((p) => Number.isFinite(p[col])),
  );
  return { points, stages: stageInfo, legacy, durationSec: offset, availableColumns };
}

export function nearestTimelineIndex(points: ReadonlyArray<{ t: number }>, timeSec: number): number {
  if (points.length === 0) return 0;
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < points.length; i++) {
    const distance = Math.abs(points[i].t - timeSec);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  return best;
}
