import { clamp } from '@/lib/caseGeometry';
import {
  computeBenchmarkScoreWeights,
  type BenchmarkReading,
  type BenchmarkStage,
} from '@/lib/physics/benchmark';
import { COOLING_BANKS, type CoolingPerformance } from '@/lib/physics/coolingComparison';

const FULL_SPEED_W = COOLING_BANKS.reduce((sum, [, , , watts]) => sum + watts, 0);

export function noiseFreePfpsScore(perf: CoolingPerformance): number {
  const powerEff = 100 * (1 - clamp(perf.powerW / FULL_SPEED_W, 0, 1));
  const directNoiseDed = clamp(Math.max(0, perf.noiseDba - 39.5) * 1.8, 0, 12);
  const nonNoiseDirectDed = Math.max(0, perf.penalties.directDeductions - directNoiseDed);
  return clamp(
    0.35 * perf.subScores.thermal +
      0.12 * perf.subScores.heatSoak +
      0.24 * perf.subScores.airflowDust +
      0.14 * perf.subScores.stability +
      0.15 * powerEff -
      nonNoiseDirectDed,
    0,
    100,
  );
}

export function noiseFreeReadingScore(r: BenchmarkReading, s: BenchmarkStage): number {
  const meanPowerW = r.coolingJ / Math.max(1e-6, s.seconds);
  const powerEff = 100 * (1 - clamp(meanPowerW / FULL_SPEED_W, 0, 1));
  const overFrac = r.overTargetSec / Math.max(1e-6, s.seconds);
  const meanExcessC = r.thermalViolationDegSec / Math.max(1e-6, s.seconds);
  const severityGate = clamp(meanExcessC / 0.35, 0, 1);
  const stageThermalDed = r.overTargetSec > 0 ? clamp(overFrac * 18 * severityGate + meanExcessC * 12, 0, 60) : 0;
  const faultCeiling = r.unsafeFallbackSec > 0 || r.fanStallSec > 5 ? 35 : 100;
  const dustSuctionApprox = clamp(r.maxNegativePressurePa * 8, 0, 12);
  return Math.min(
    faultCeiling,
    clamp(
      0.35 * r.subScores.thermal +
        0.12 * r.subScores.heatSoak +
        0.24 * r.subScores.airflowDust +
        0.14 * r.subScores.stability +
        0.15 * powerEff -
        stageThermalDed -
        dustSuctionApprox,
      0,
      100,
    ),
  );
}

export function noiseFreeSuiteSummary(readings: readonly BenchmarkReading[], stages: readonly BenchmarkStage[]) {
  const weights = computeBenchmarkScoreWeights(stages);
  const totalSec = stages.reduce((sum, s) => sum + s.seconds, 0);
  const totalCoolingJ = readings.reduce((sum, r) => sum + r.coolingJ, 0);
  const meanPowerW = totalCoolingJ / Math.max(1e-6, totalSec);
  const weightedScore = readings.reduce((sum, r, i) => sum + noiseFreeReadingScore(r, stages[i]) * weights[i], 0);
  const airflowDust = readings.reduce((sum, r, i) => sum + r.subScores.airflowDust * weights[i], 0);
  const thermal = readings.reduce((sum, r, i) => sum + r.subScores.thermal * weights[i], 0);
  return { weightedScore, meanPowerW, airflowDust, thermal };
}
