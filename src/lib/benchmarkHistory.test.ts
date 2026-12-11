import { describe, expect, it } from 'vitest';
import {
  buildHistoryLeaderboard,
  buildLeaderboardComparisonMarkdown,
  computeLeaderboardAchievements,
  extractHardwareConfigFromProfile,
  type BenchmarkHistoryProfileStats,
  type BenchmarkHistorySummary,
} from './benchmarkHistory';
import { getProfile } from './fanProfiles';

type Entry = Pick<BenchmarkHistorySummary, 'savedAt' | 'profiles' | 'suiteId' | 'ambientC' | 'dustPct'>;

function entry(
  savedAt: string,
  scores: Array<[string, number, 'S' | 'A' | 'B' | 'C' | 'D' | 'F']>,
  suiteId: BenchmarkHistorySummary['suiteId'] = 'full',
  ambientC = 30,
  dustPct = 5,
): Entry {
  return {
    savedAt,
    suiteId,
    ambientC,
    dustPct,
    profiles: scores.map(([profileId, score, grade]) => ({ profileId, profile: profileId, score, grade })),
  };
}

describe('buildHistoryLeaderboard', () => {
  it('ranks profiles by average score across saved reports and tracks best/latest runs', () => {
    const rows = buildHistoryLeaderboard([
      entry('2026-01-01T00:00:00.000Z', [['stable', 80, 'A'], ['amateur', 70, 'B']]),
      entry('2026-01-02T00:00:00.000Z', [['stable', 90, 'S'], ['amateur', 60, 'C'], ['beta3', 75, 'B']]),
      entry('2026-01-03T00:00:00.000Z', [['stable', 10, 'F'], ['beta3', 99, 'S']], 'gaming1080p'),
      entry('2026-01-04T00:00:00.000Z', [['stable', 5, 'F']], 'full', 30, 0),
      entry('2026-01-05T00:00:00.000Z', [['stable', 5, 'F']], 'full', 25, 5),
    ]);

    expect(rows.map((row) => row.profileId)).toEqual(['stable', 'beta3', 'amateur']);
    expect(rows[0]).toMatchObject({
      bestScore: 90,
      latestScore: 90,
      latestGrade: 'S',
      latestAt: '2026-01-02T00:00:00.000Z',
      runs: 2,
    });
    expect(rows[2]).toMatchObject({ bestScore: 70, latestScore: 60, latestGrade: 'C', runs: 2 });
  });

  it('breaks best-score ties with the most recent score', () => {
    const rows = buildHistoryLeaderboard([
      entry('2026-01-01T00:00:00.000Z', [['stable', 70, 'B'], ['amateur', 80, 'A']]),
      entry('2026-01-02T00:00:00.000Z', [['stable', 80, 'A'], ['amateur', 70, 'B']]),
    ]);

    expect(rows.map((row) => row.profileId)).toEqual(['stable', 'amateur']);
  });

  it('preserves bestStats from the highest-scoring run and awards crown & merit achievements', () => {
    const makeStats = (overrides: Partial<BenchmarkHistoryProfileStats>): BenchmarkHistoryProfileStats => ({
      subScores: {
        thermal: 70,
        heatSoak: 86,
        acousticPower: 55,
        airflowDust: 95,
        stability: 96,
        faultResilience: 60,
        dustResilience: 30,
      },
      peakTemps: {
        cpu: 94,
        hotspot: 88,
        edge: 72,
        vram: 74,
        ssd: 59,
        dimm: 49,
        coolant: 42,
      },
      noiseMeanDba: 36,
      noisePeakDba: 44,
      dustIngressMg: 40,
      unfilteredIntakeCfmMean: 6,
      overTargetSec: 80,
      thermalViolationDegSec: 120,
      lowMarginSec: 200,
      efficiency: 30,
      minHeadroomC: -4,
      mostLimitedSensor: 'CPU',
      caseAirRiseMeanC: 2,
      heatSoakClimbC: 2,
      stagnantHotPctMean: 0.2,
      recirculationMeanC: 1.5,
      backflowCfmMean: 0.05,
      rpmReversals: 2,
      rpmJitterPerMin: 0.02,
      unsafeFallbackSec: 0,
      fanStallSec: 0,
      flawCount: 2,
      criticalFlawCount: 0,
      flawTitles: [],
      stageCount: 41,
      ...overrides,
    });

    const rows = buildHistoryLeaderboard([
      {
        id: 'best-run.json',
        savedAt: '2026-01-01T00:00:00.000Z',
        suiteId: 'full',
        ambientC: 30,
        dustPct: 5,
        profiles: [
          {
            profileId: 'stable',
            profile: 'Stable',
            score: 80,
            grade: 'A',
            stats: makeStats({
              peakTemps: { cpu: 89, hotspot: 87, edge: 71, vram: 73, ssd: 58, dimm: 48, coolant: 41 },
              overTargetSec: 0,
              efficiency: 38,
            }),
          },
          {
            profileId: 'beta3',
            profile: 'Beta.3',
            score: 74,
            grade: 'B',
            stats: makeStats({
              noiseMeanDba: 32.5,
              dustIngressMg: 31,
            }),
          },
        ],
      },
      {
        id: 'worse-newer-run.json',
        savedAt: '2026-01-02T00:00:00.000Z',
        suiteId: 'full',
        ambientC: 30,
        dustPct: 5,
        profiles: [
          {
            profileId: 'stable',
            profile: 'Stable',
            score: 72,
            grade: 'C',
            stats: makeStats({
              peakTemps: { cpu: 96, hotspot: 92, edge: 76, vram: 78, ssd: 62, dimm: 52, coolant: 44 },
            }),
          },
        ],
      },
    ]);

    expect(rows[0].bestReportId).toBe('best-run.json');
    expect(rows[0].bestStats?.peakTemps.cpu).toBe(89);
    expect(rows[0].achievements.some((a) => a.id === 'overall-leader' && a.tier === 'crown')).toBe(true);
    expect(rows[0].achievements.some((a) => a.id === 'coolest-cpu' && a.tier === 'crown')).toBe(true);
    expect(rows[1].achievements.some((a) => a.id === 'quietest' && a.tier === 'crown')).toBe(true);
    expect(rows[1].achievements.some((a) => a.id === 'cleanest-dust' && a.tier === 'crown')).toBe(true);

    const singleMap = computeLeaderboardAchievements([rows[0]]);
    expect(singleMap.get('stable')?.some((a) => a.id === 'overall-leader')).toBe(true);
  });

  it('extracts hardware configuration, aggregates best suites across all suites, and builds comparison markdown', () => {
    const hwHorizontal = extractHardwareConfigFromProfile(getProfile('stable'));
    expect(hwHorizontal.caseLayout).toBe('horizontal');
    expect(hwHorizontal.totalChassisFans).toBe(8);
    expect(hwHorizontal.banks.some((b) => b.bank === 'radiator' && b.modelName === 'Corsair RS120')).toBe(true);

    const hwVertical = extractHardwareConfigFromProfile(getProfile('stable220Gen2Opt'));
    expect(hwVertical.caseLayout).toBe('verticalAerodeck');
    expect(hwVertical.totalChassisFans).toBe(11);
    expect(hwVertical.totalRatedPowerW).toBeGreaterThan(35);
    expect(hwVertical.gpuAdrenalinCurve.length).toBeGreaterThan(0);

    const rows = buildHistoryLeaderboard([
      {
        id: 'fds-1.json',
        savedAt: '2026-12-09T08:13:05.780Z',
        suiteId: 'full',
        suiteLabel: 'Full diagnostic suite',
        ambientC: 30,
        dustPct: 5,
        speed: 'instant',
        wallTimeMs: 36827,
        simulatedSeconds: 65065,
        gpuZeroRpm: true,
        profiles: [
          { profileId: 'stable220Gen2Opt', profile: '2.2.0-gen2-opt', score: 76.16, grade: 'A', hardware: hwVertical },
          { profileId: 'stable', profile: 'Stable', score: 73.5, grade: 'B', hardware: hwHorizontal },
        ],
      },
      {
        id: 'sustained-1.json',
        savedAt: '2026-12-09T09:00:00.000Z',
        suiteId: 'sustained',
        suiteLabel: 'Sustained thermal loads',
        ambientC: 25,
        dustPct: 0,
        profiles: [
          { profileId: 'stable220Gen2Opt', profile: '2.2.0-gen2-opt', score: 82.4, grade: 'A', hardware: hwVertical },
        ],
      },
    ]);

    expect(rows[0].bestHardware?.totalChassisFans).toBe(11);
    expect(rows[0].bestRunMeta?.wallTimeMs).toBe(36827);
    expect(rows[0].totalSavedRuns).toBe(2);
    expect(rows[0].bestSuites.map((s) => s.suiteId)).toEqual(['sustained', 'full']);
    expect(rows[0].bestOverallSuite?.suiteId).toBe('sustained');

    const md = buildLeaderboardComparisonMarkdown(rows);
    expect(md).toContain('2.2.0-gen2-opt');
    expect(md).toContain('Stable');
    expect(md).toContain('2026-12-09T08:13:05.780Z');
    expect(md).toContain('Sustained thermal loads');
    expect(md).toContain('11 fans');
  });
});
