import { describe, expect, it } from 'vitest';
import {
  buildHistoryLeaderboard,
  buildLeaderboardCategoryChampions,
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

describe('buildLeaderboardCategoryChampions', () => {
  const baseStats = (overrides: Partial<BenchmarkHistoryProfileStats> = {}): BenchmarkHistoryProfileStats => ({
    subScores: {
      thermal: 72,
      heatSoak: 86,
      acousticPower: 60,
      airflowDust: 96,
      stability: 98,
      faultResilience: 70,
      dustResilience: 60,
    },
    peakTemps: {
      cpu: 93,
      hotspot: 86,
      edge: 70,
      vram: 72,
      ssd: 58,
      dimm: 48,
      coolant: 43,
      caseAir: 38,
      psu: 53,
    },
    noiseMeanDba: 36,
    noisePeakDba: 45,
    dustIngressMg: 33,
    unfilteredIntakeCfmMean: 6.0,
    overTargetSec: 10,
    thermalViolationDegSec: 15,
    lowMarginSec: 100,
    efficiency: 45,
    minHeadroomC: 2.0,
    mostLimitedSensor: 'CPU',
    caseAirRiseMeanC: 2.0,
    heatSoakClimbC: 2.0,
    stagnantHotPctMean: 0.2,
    recirculationMeanC: 1.5,
    backflowCfmMean: 0.05,
    rpmReversals: 3,
    rpmJitterPerMin: 0.02,
    unsafeFallbackSec: 0,
    fanStallSec: 0,
    flawCount: 2,
    criticalFlawCount: 0,
    flawTitles: [],
    stageCount: 41,
    ...overrides,
  });

  it('computes sensor, diagnostic, scenario champions, runner-up ties, and fieldSummary', () => {
    const rows = buildHistoryLeaderboard([
      {
        id: 'run.json',
        savedAt: '2026-12-17T00:00:00.000Z',
        suiteId: 'full',
        ambientC: 30,
        dustPct: 5,
        profiles: [
          {
            profileId: 'leader',
            profile: 'Overall Leader',
            score: 82,
            grade: 'A',
            stats: baseStats({
              overTargetSec: 0,
              thermalViolationDegSec: 0,
              subScores: { thermal: 72, heatSoak: 86, acousticPower: 64, airflowDust: 97, stability: 99, faultResilience: 78, dustResilience: 62 },
              scenarioScores: [
                { id: 'standard', label: 'Clean Sweep', score: 84, grade: 'A' },
                { id: 'stress', label: 'Fault Stress', score: 80, grade: 'A' },
              ],
            }),
          },
          {
            profileId: 'coolCpu',
            profile: 'Cool CPU Rig',
            score: 79,
            grade: 'B',
            stats: baseStats({
              peakTemps: { cpu: 90.5, hotspot: 85, edge: 69, vram: 71, ssd: 56, dimm: 44, coolant: 40.5, caseAir: 36.2, psu: 51.4 },
              gamingTemps: { cpuPeakC: 64.5, hotspotPeakC: 75, edgePeakC: 62, vramPeakC: 64, ssdPeakC: 48 },
              minHeadroomC: 4.5,
              overTargetSec: 0,
              thermalViolationDegSec: 2,
              subScores: { thermal: 74, heatSoak: 91, acousticPower: 58, airflowDust: 97, stability: 99, faultResilience: 70, dustResilience: 68 },
              rpmReversals: 1,
              scenarioScores: [
                { id: 'standard', label: 'Clean Sweep', score: 86, grade: 'A' },
                { id: 'stress', label: 'Fault Stress', score: 74, grade: 'B' },
              ],
            }),
          },
          {
            profileId: 'quietDust',
            profile: 'Quiet & Clean',
            score: 74,
            grade: 'C',
            stats: baseStats({
              peakTemps: { cpu: 94, hotspot: 81.2, edge: 65.8, vram: 67.5, ssd: 50.1, dimm: 46, coolant: 42, caseAir: 37, psu: 52 },
              gamingTemps: { cpuPeakC: 66, hotspotPeakC: 73.2, edgePeakC: 60, vramPeakC: 62, ssdPeakC: 47 },
              noiseMeanDba: 32.1,
              noisePeakDba: 41.4,
              dustIngressMg: 29.8,
              unfilteredIntakeCfmMean: 4.6,
              efficiency: 54.8,
              subScores: { thermal: 77, heatSoak: 88, acousticPower: 65, airflowDust: 98, stability: 97, faultResilience: 68, dustResilience: 64 },
            }),
          },
        ],
      },
    ]);

    const champs = buildLeaderboardCategoryChampions(rows);
    expect(champs.overall?.profileId).toBe('leader');
    expect(champs.podium.map((r) => r.profileId)).toEqual(['leader', 'coolCpu', 'quietDust']);

    // Backward-compatible shortcuts
    expect(champs.coolestCpu?.profileId).toBe('coolCpu');
    expect(champs.coolestGpu?.profileId).toBe('quietDust');
    expect(champs.quietest?.profileId).toBe('quietDust');
    expect(champs.cleanestDust?.profileId).toBe('quietDust');
    expect(champs.mostEfficient?.profileId).toBe('quietDust');

    // Rich entries + runner-up + fieldAverage
    expect(champs.entries.cpuPeak?.value).toBe(90.5);
    expect(champs.entries.cpuPeak?.runnerUp?.profileId).toBe('leader');
    expect(champs.entries.cpuPeak?.fieldAverage).toBeCloseTo((93 + 90.5 + 94) / 3, 4);
    expect(champs.entries.gamingCpu?.leader.profileId).toBe('coolCpu');
    expect(champs.entries.gamingGpu?.leader.profileId).toBe('quietDust');
    expect(champs.entries.ssd?.leader.profileId).toBe('quietDust');
    expect(champs.entries.dimm?.leader.profileId).toBe('coolCpu');
    expect(champs.entries.coolant?.leader.profileId).toBe('coolCpu');
    expect(champs.entries.caseAir?.leader.profileId).toBe('coolCpu');
    expect(champs.entries.psu?.leader.profileId).toBe('coolCpu');
    expect(champs.entries.thermalHeadroom?.leader.profileId).toBe('coolCpu');
    expect(champs.entries.quietestPeak?.leader.profileId).toBe('quietDust');
    expect(champs.entries.lowestUnfiltered?.leader.profileId).toBe('quietDust');
    expect(champs.entries.bestFaultGuard?.leader.profileId).toBe('leader');
    expect(champs.entries.bestDustStress?.leader.profileId).toBe('coolCpu');

    // Tie-breaking & tiedCount
    expect(champs.entries.leastOverrun?.leader.profileId).toBe('leader');
    expect(champs.entries.leastOverrun?.tiedCount).toBe(1);
    expect(champs.entries.mostStable?.leader.profileId).toBe('coolCpu');
    expect(champs.entries.mostStable?.tiedCount).toBe(1);

    // Scenarios
    expect(champs.scenarios).toHaveLength(2);
    expect(champs.scenarios[0]).toMatchObject({
      scenarioId: 'standard',
      scenarioLabel: 'Clean Sweep',
      leaderGrade: 'A',
      value: 86,
    });
    expect(champs.scenarios[0].leader.profileId).toBe('coolCpu');
    expect(champs.scenarios[1].leader.profileId).toBe('leader');

    // Field summary
    expect(champs.fieldSummary).toMatchObject({
      totalProfiles: 3,
      withStatsCount: 3,
      zeroOverrunCount: 2,
      passingCount: 3,
    });
    expect(champs.fieldSummary.gradeCounts).toEqual({ S: 0, A: 1, B: 1, C: 1, D: 0, F: 0 });
    expect(champs.fieldSummary.averageScore).toBeCloseTo((82 + 79 + 74) / 3, 4);
  });

  it('handles empty rows and omitted optional stats gracefully', () => {
    const empty = buildLeaderboardCategoryChampions([]);
    expect(empty.overall).toBeNull();
    expect(empty.podium).toEqual([]);
    expect(empty.entries.cpuPeak).toBeNull();
    expect(empty.scenarios).toEqual([]);
    expect(empty.fieldSummary.averageScore).toBeNull();

    const legacyRows = buildHistoryLeaderboard([
      {
        savedAt: '2026-12-01T00:00:00.000Z',
        suiteId: 'full',
        ambientC: 30,
        dustPct: 5,
        profiles: [{ profileId: 'legacy', profile: 'Legacy', score: 75, grade: 'B' }],
      },
    ]);
    const legacyChamps = buildLeaderboardCategoryChampions(legacyRows);
    expect(legacyChamps.overall?.profileId).toBe('legacy');
    expect(legacyChamps.entries.gamingCpu).toBeNull();
    expect(legacyChamps.entries.caseAir).toBeNull();
    expect(legacyChamps.entries.mostEfficient).toBeNull();
    expect(legacyChamps.scenarios).toEqual([]);
    expect(legacyChamps.fieldSummary.withStatsCount).toBe(0);
  });
});
