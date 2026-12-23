import {
  DEFAULT_BANK_HARDWARE,
  FAN_BANK_COUNTS,
  ratedFanRpm,
  type BottomFanMod,
  type CaseLayoutId,
  type ChassisFanBank,
  type FanDirection,
  type RadiatorDirection,
} from '@/lib/fanHardware';
import {
  getAdrenalinGpuCurve,
  getProfile,
  type CurvePoint,
  type ProfileDefinition,
  type ProfileId,
} from '@/lib/fanProfiles';
import {
  BENCHMARK_SUITES,
  benchmarkStageEnvironment,
  partitionBenchmarkScenarios,
  rankBenchmark,
  stageLabel,
  summarizeScenarioScore,
  totalBenchmarkSeconds,
  TRANSITION_SECONDS,
  type BenchmarkReading,
  type BenchmarkResult,
  type BenchmarkSpeed,
  type BenchmarkStage,
  type BenchmarkSuiteId,
} from '@/lib/physics/benchmark';
import { WORKLOAD_PRESETS, type SimulationInputs } from '@/lib/physics/cfdSolver';
import {
  COOLING_SCORE_WEIGHTS,
  COOLING_TARGETS,
  IGNORE_EFFICIENCY_SCORE_WEIGHTS,
  SCORE_TIE_POINTS,
  type CoolingIssue,
  type ScoreGrade,
  type ScoreSubScores,
} from '@/lib/physics/coolingComparison';

/** Formats a numeric value using at least `minDecimals` and up to `maxDecimals` when peer values collide. */
export function formatPreciseMetric(
  value: number,
  peers?: readonly number[],
  minDecimals = 2,
  maxDecimals = 5,
): string {
  if (!Number.isFinite(value)) return '—';
  if (peers && peers.length > 1) {
    for (let decimals = minDecimals; decimals <= maxDecimals; decimals++) {
      const formatted = peers.map((v) => v.toFixed(decimals));
      const hasCollision = formatted.some((text, i) => formatted.indexOf(text) !== i);
      if (!hasCollision) return value.toFixed(decimals);
      // Stop expanding if peers are equal even at maxDecimals.
      if (decimals === maxDecimals) return value.toFixed(maxDecimals);
    }
  }
  return value.toFixed(minDecimals);
}

export interface BenchmarkHistoryFlaw {
  id: string;
  severity: CoolingIssue['severity'];
  category: CoolingIssue['category'];
  title: string;
  description: string;
}

export interface BenchmarkHistoryProfileConfig extends ProfileDefinition {
  gpuAdrenalinCurve: CurvePoint[];
}

function formatFlaws(issues: readonly CoolingIssue[]): BenchmarkHistoryFlaw[] {
  return issues.map(({ id, severity, category, label, detail }) => ({
    id,
    severity,
    category,
    title: label,
    description: detail,
  }));
}

export interface BenchmarkHistoryReport {
  version: 1;
  savedAt: string;
  title: string;
  suite: { id: BenchmarkSuiteId; label: string };
  speed: BenchmarkSpeed;
  wallTimeMs: number | null;
  reusedMatchingBenchmark: boolean;
  simulatedSeconds: number;
  workloadSwitchWindowSeconds: number;
  inputs: SimulationInputs;
  thermalTargetsC: Record<string, number>;
  scoreWeights: Record<keyof ScoreSubScores, number>;
  ignoreEfficiency?: boolean;
  winningProfiles: string[];
  profiles: Array<{
    rank: number;
    profileId: ProfileId;
    profile: string;
    scoredResults: {
      rank: number;
      grade: ScoreGrade;
      averageScore: number;
      exactAverageScore: string;
      subScores: BenchmarkResult['subScores'];
    };
    detectedFlawsAndRisks: BenchmarkHistoryFlaw[];
    diagnosticMetrics: Omit<BenchmarkResult, 'profileId' | 'averageScore' | 'grade' | 'subScores' | 'readings'>;
    stages: Array<{
      stageNumber: number;
      label: string;
      conditions: (typeof BENCHMARK_SUITES)['full']['stages'][number];
      environment: ReturnType<typeof benchmarkStageEnvironment>;
      workloadPower: (typeof WORKLOAD_PRESETS)['idle'];
      scoredResults: {
        score: number;
        exactScore: string;
        subScores: BenchmarkResult['readings'][number]['subScores'];
      };
      detectedFlawsAndRisks: BenchmarkHistoryFlaw[];
      telemetry: Omit<BenchmarkResult['readings'][number], 'score' | 'subScores' | 'series'>;
    }>;
  }>;
  profileDefinitions: Record<ProfileId, BenchmarkHistoryProfileConfig>;
  results: BenchmarkResult[];
}

export interface BenchmarkHistoryScenarioScore {
  id: string;
  label: string;
  score: number;
  grade: ScoreGrade;
}

export interface BenchmarkHistoryGamingTemps {
  cpuPeakC: number;
  hotspotPeakC: number;
  edgePeakC: number;
  vramPeakC: number;
  ssdPeakC: number;
}

export interface BenchmarkHistoryProfileStats {
  subScores: BenchmarkResult['subScores'];
  peakTemps: BenchmarkResult['peakTemps'];
  gamingTemps?: BenchmarkHistoryGamingTemps;
  noiseMeanDba: number;
  noisePeakDba: number;
  dustIngressMg: number;
  unfilteredIntakeCfmMean: number;
  overTargetSec: number;
  thermalViolationDegSec: number;
  lowMarginSec: number;
  efficiency: number | null;
  minHeadroomC: number;
  mostLimitedSensor: string;
  caseAirRiseMeanC: number;
  heatSoakClimbC: number;
  stagnantHotPctMean: number;
  recirculationMeanC: number;
  backflowCfmMean: number;
  rpmReversals: number;
  rpmJitterPerMin: number;
  unsafeFallbackSec: number;
  fanStallSec: number;
  flawCount: number;
  criticalFlawCount: number;
  flawTitles: string[];
  stageCount: number;
  scenarioScores?: BenchmarkHistoryScenarioScore[];
}

export const CORE_SYSTEM_HARDWARE = {
  chassis: 'Lian Li B4-mATX Mesh',
  cpu: 'AMD Ryzen 7 9800X3D',
  aio: 'Corsair Nautilus 360 RS (396×120×27 mm, 20 FPI)',
  gpu: 'Gigabyte RX 9070 GRE GAMING OC 12G (3× WINDFORCE)',
  motherboard: 'Gigabyte X870M AORUS ELITE WIFI7 (mATX)',
  memory: '2× Micron DDR5-6000 (A2 / B2)',
  storage: 'Samsung 9100 PRO 1 TB NVMe (M2A_CPU)',
  psu: 'Lian Li SP850 V2 (850 W SFX, 92 mm FDB)',
} as const;

export interface BenchmarkHistoryFanBankConfig {
  bank: ChassisFanBank | 'pump';
  label: string;
  count: number;
  direction: FanDirection | 'loop';
  modelName: string;
  maxRpm: number;
  minSpinPwm: number;
  maxCfm: number | null;
  maxPressureMmH2o: number | null;
  ratedPowerW: number;
  curveName: string;
  minPercent: number;
  maxPercent: number;
  startPercent: number;
  stopPercent: number;
  stepUp: number;
  stepDown: number;
  offset: number;
}

export interface BenchmarkHistoryHardwareConfig {
  caseModel: string;
  caseLayout: CaseLayoutId;
  orientationLabel: string;
  airflowTopology: string;
  radiatorDirection: RadiatorDirection;
  topDirection: FanDirection;
  hasBottomFans: boolean;
  hasAerodeckFans: boolean;
  bottomMod: BottomFanMod | null;
  bottomSpacers: boolean;
  totalChassisFans: number;
  totalRatedPowerW: number;
  curveCount: number;
  gpuAdrenalinCurve: CurvePoint[];
  mods: string[];
  banks: BenchmarkHistoryFanBankConfig[];
}

export interface BenchmarkRunMeta {
  savedAt: string;
  reportId?: string;
  suiteId: BenchmarkSuiteId;
  suiteLabel?: string;
  ambientC: number;
  dustPct: number;
  gpuZeroRpm?: boolean;
  speed?: BenchmarkSpeed;
  wallTimeMs?: number | null;
  simulatedSeconds?: number;
  reusedMatchingBenchmark?: boolean;
}

export interface BenchmarkSuiteRecord extends BenchmarkRunMeta {
  suiteLabel: string;
  score: number;
  grade: ScoreGrade;
  stats?: BenchmarkHistoryProfileStats;
  hardware?: BenchmarkHistoryHardwareConfig;
}

export interface BenchmarkHistoryProfileSummary {
  profileId: ProfileId;
  profile: string;
  score: number;
  grade: ScoreGrade;
  stats?: BenchmarkHistoryProfileStats;
  hardware?: BenchmarkHistoryHardwareConfig;
}

export interface BenchmarkHistorySummary {
  id: string;
  relPath: string;
  savedAt: string;
  suiteId: BenchmarkSuiteId;
  suiteLabel: string;
  speed: BenchmarkSpeed;
  wallTimeMs: number | null;
  simulatedSeconds?: number;
  gpuZeroRpm?: boolean;
  reusedMatchingBenchmark?: boolean;
  profileCount: number;
  winningProfiles: string[];
  winnerScore: number;
  winnerGrade: ScoreGrade;
  ambientC: number;
  dustPct: number;
  ignoreEfficiency?: boolean;
  profiles: BenchmarkHistoryProfileSummary[];
}

export type LeaderboardAchievementTier = 'crown' | 'merit';
export type LeaderboardAchievementCategory =
  | 'overall'
  | 'thermal'
  | 'acoustic'
  | 'dust'
  | 'efficiency'
  | 'stability'
  | 'fault';

export interface LeaderboardAchievement {
  id: string;
  label: string;
  detail: string;
  tier: LeaderboardAchievementTier;
  category: LeaderboardAchievementCategory;
}

export interface BenchmarkHistoryLeaderboardRow {
  rank: number;
  profileId: ProfileId;
  profile: string;
  bestScore: number;
  bestGrade: ScoreGrade;
  bestAt: string;
  bestReportId?: string;
  bestStats?: BenchmarkHistoryProfileStats;
  bestHardware?: BenchmarkHistoryHardwareConfig;
  bestRunMeta?: BenchmarkRunMeta;
  latestScore: number;
  latestGrade: ScoreGrade;
  latestAt: string;
  runs: number;
  totalSavedRuns: number;
  bestSuites: BenchmarkSuiteRecord[];
  bestOverallSuite: BenchmarkSuiteRecord | null;
  achievements: LeaderboardAchievement[];
}

/** Extracts a compact hardware & fan-control configuration summary from a profile definition. */
export function extractHardwareConfigFromProfile(
  profileDef: ProfileDefinition | BenchmarkHistoryProfileConfig,
): BenchmarkHistoryHardwareConfig {
  const caseLayout: CaseLayoutId = profileDef.caseLayout ?? 'horizontal';
  const radiatorDirection: RadiatorDirection = profileDef.radiatorDirection ?? 'intake';
  const topDirection: FanDirection = profileDef.topDirection ?? 'exhaust';
  const hasBottomFans = Boolean(profileDef.controls.bottom);
  const hasAerodeckFans = Boolean(profileDef.controls.aerodeck);
  const bottomMod: BottomFanMod | null = profileDef.bottomMod ?? null;
  const bottomSpacers = Boolean(profileDef.bottomSpacers);

  const orientationLabel =
    caseLayout === 'verticalAerodeck'
      ? 'Vertical Mode + 41.2 mm AeroDeck (52 mm rear feet)'
      : 'Horizontal Desktop (8 mm desk gap)';

  const banks: BenchmarkHistoryFanBankConfig[] = [];
  const addChassisBank = (
    bank: ChassisFanBank,
    label: string,
    direction: FanDirection,
  ) => {
    const ctrl = profileDef.controls[bank];
    if (!ctrl) return;
    const hw = profileDef.fanHardware?.[bank] ?? DEFAULT_BANK_HARDWARE[bank];
    const count = FAN_BANK_COUNTS[bank];
    banks.push({
      bank,
      label,
      count,
      direction,
      modelName: hw.name,
      maxRpm: ratedFanRpm(hw),
      minSpinPwm: hw.rpmByPwm[0]?.[0] ?? 0,
      maxCfm: hw.pressureByCfm.at(-1)?.[0] ?? null,
      maxPressureMmH2o: hw.pressureByCfm[0]?.[1] ?? null,
      ratedPowerW: Number((12 * count * hw.ratedCurrentA).toFixed(1)),
      curveName: ctrl.curve,
      minPercent: ctrl.minPercent,
      maxPercent: ctrl.maxPercent,
      startPercent: ctrl.startPercent,
      stopPercent: ctrl.stopPercent,
      stepUp: ctrl.stepUp,
      stepDown: ctrl.stepDown,
      offset: ctrl.offset,
    });
  };

  if (hasAerodeckFans) addChassisBank('aerodeck', 'Vertical AeroDeck', 'intake');
  if (hasBottomFans) {
    addChassisBank(
      'bottom',
      caseLayout === 'verticalAerodeck' ? 'Inner Front' : 'Bottom',
      'intake',
    );
  }
  addChassisBank('radiator', 'Side Radiator', radiatorDirection);
  addChassisBank(
    'top',
    caseLayout === 'verticalAerodeck' ? 'Back Tray' : 'Top Tray',
    topDirection,
  );

  const pumpCtrl = profileDef.controls.pump;
  banks.push({
    bank: 'pump',
    label: 'AIO Pump',
    count: 1,
    direction: 'loop',
    modelName: 'Corsair Nautilus 360 RS Pump',
    maxRpm: 3169,
    minSpinPwm: 0,
    maxCfm: null,
    maxPressureMmH2o: null,
    ratedPowerW: 5.0,
    curveName: pumpCtrl.curve,
    minPercent: pumpCtrl.minPercent,
    maxPercent: pumpCtrl.maxPercent,
    startPercent: pumpCtrl.startPercent,
    stopPercent: pumpCtrl.stopPercent,
    stepUp: pumpCtrl.stepUp,
    stepDown: pumpCtrl.stepDown,
    offset: pumpCtrl.offset,
  });

  const intakeParts: string[] = [];
  const exhaustParts: string[] = [];
  if (hasAerodeckFans) intakeParts.push('3× AeroDeck');
  if (hasBottomFans) intakeParts.push(caseLayout === 'verticalAerodeck' ? '3× Inner Front' : '3× Bottom');
  if (radiatorDirection === 'intake') intakeParts.push('3× Side Rad');
  else exhaustParts.push('3× Side Rad');
  if (topDirection === 'intake') intakeParts.push(caseLayout === 'verticalAerodeck' ? '2× Back' : '2× Top');
  else exhaustParts.push(caseLayout === 'verticalAerodeck' ? '2× Back' : '2× Top');

  const airflowTopology = `${intakeParts.join(' + ') || 'Passive'} intake → ${exhaustParts.join(' + ') || 'Passive'} exhaust`;

  const mods: string[] = [];
  if (caseLayout === 'verticalAerodeck') mods.push('41.2 mm Vertical AeroDeck');
  if (radiatorDirection === 'intake') mods.push('External 360×120 side dust filter');
  else mods.push('Side radiator reversed to exhaust');
  if (topDirection === 'intake') mods.push('Top/back slim fans reversed to intake');
  if (!hasBottomFans) mods.push('Inner front/bottom fans removed');
  if (bottomSpacers) mods.push('12 mm GPU-side fan spacers (lower/middle)');
  if (bottomMod === 'upperGpuLouver') mods.push('120 mm louvered GPU deflector (upper fan)');

  const totalChassisFans = banks
    .filter((b) => b.bank !== 'pump')
    .reduce((sum, b) => sum + b.count, 0);
  const totalRatedPowerW = Number(banks.reduce((sum, b) => sum + b.ratedPowerW, 0).toFixed(1));
  const gpuAdrenalinCurve =
    'gpuAdrenalinCurve' in profileDef
      ? profileDef.gpuAdrenalinCurve
      : getAdrenalinGpuCurve(profileDef.id, profileDef.baseProfileId);

  return {
    caseModel: CORE_SYSTEM_HARDWARE.chassis,
    caseLayout,
    orientationLabel,
    airflowTopology,
    radiatorDirection,
    topDirection,
    hasBottomFans,
    hasAerodeckFans,
    bottomMod,
    bottomSpacers,
    totalChassisFans,
    totalRatedPowerW,
    curveCount: profileDef.curves.length,
    gpuAdrenalinCurve,
    mods,
    banks,
  };
}

/** Computes tightest thermal margin from peak temps when older reports lack `minHeadroomC`. */
export function computeMinHeadroomFromPeaks(peakTemps: BenchmarkResult['peakTemps']): {
  minHeadroomC: number;
  mostLimitedSensor: string;
} {
  let minHeadroomC = Infinity;
  let mostLimitedSensor = 'CPU';
  for (const [key, label, target] of COOLING_TARGETS) {
    const temp = key === 'dimm1' || key === 'dimm3' ? peakTemps.dimm : peakTemps[key];
    if (!Number.isFinite(temp)) continue;
    const headroom = target - temp;
    if (headroom < minHeadroomC) {
      minHeadroomC = headroom;
      mostLimitedSensor = key === 'dimm1' || key === 'dimm3' ? 'DIMM' : label;
    }
  }
  return {
    minHeadroomC: Number.isFinite(minHeadroomC) ? minHeadroomC : 0,
    mostLimitedSensor,
  };
}

function extractGamingTemps(
  readings: readonly BenchmarkReading[],
  stages: readonly BenchmarkStage[],
): BenchmarkHistoryGamingTemps | undefined {
  if (readings.length !== stages.length || stages.length === 0) return undefined;
  let count = 0;
  let cpuPeakC = -Infinity;
  let hotspotPeakC = -Infinity;
  let edgePeakC = -Infinity;
  let vramPeakC = -Infinity;
  let ssdPeakC = -Infinity;

  for (let i = 0; i < stages.length; i++) {
    const stage = stages[i];
    if (stage.category !== 'gaming' || stage.ambientDeltaC || stage.dustBuildup) continue;
    const r = readings[i];
    if (!r) continue;
    count += 1;
    cpuPeakC = Math.max(cpuPeakC, r.cpuPeakC);
    hotspotPeakC = Math.max(hotspotPeakC, r.hotspotPeakC);
    edgePeakC = Math.max(edgePeakC, r.edgePeakC);
    vramPeakC = Math.max(vramPeakC, r.vramPeakC);
    ssdPeakC = Math.max(ssdPeakC, r.ssdPeakC);
  }

  if (count === 0) return undefined;
  return { cpuPeakC, hotspotPeakC, edgePeakC, vramPeakC, ssdPeakC };
}

function extractScenarioScores(
  readings: readonly BenchmarkReading[],
  stages: readonly BenchmarkStage[],
): BenchmarkHistoryScenarioScore[] | undefined {
  if (readings.length !== stages.length || stages.length === 0) return undefined;
  const scenarios = partitionBenchmarkScenarios(stages);
  if (scenarios.length < 2) return undefined;
  return scenarios.map((sc) => {
    const sum = summarizeScenarioScore(readings, stages, sc.indices);
    return {
      id: sc.id,
      label: sc.label,
      score: sum.score,
      grade: sum.grade,
    };
  });
}

/** Builds compact leaderboard stats from a live or saved `BenchmarkResult`. */
export function extractProfileStatsFromResult(
  result: BenchmarkResult,
  stages?: readonly BenchmarkStage[],
): BenchmarkHistoryProfileStats {
  const fallbackHeadroom = computeMinHeadroomFromPeaks(result.peakTemps);
  const resolvedStages = stages ?? [];
  const gamingTemps = extractGamingTemps(result.readings, resolvedStages);
  const scenarioScores = extractScenarioScores(result.readings, resolvedStages);
  const flawTitles = [...new Set(result.badFindings.map((f) => f.label))].slice(0, 6);

  return {
    subScores: result.subScores,
    peakTemps: result.peakTemps,
    ...(gamingTemps ? { gamingTemps } : {}),
    noiseMeanDba: result.noiseMeanDba,
    noisePeakDba: result.noisePeakDba,
    dustIngressMg: result.dustIngressMg,
    unfilteredIntakeCfmMean: result.unfilteredIntakeCfmMean,
    overTargetSec: result.overTargetSec,
    thermalViolationDegSec: result.thermalViolationDegSec,
    lowMarginSec: result.lowMarginSec,
    efficiency: result.efficiency,
    minHeadroomC: result.minHeadroomC ?? fallbackHeadroom.minHeadroomC,
    mostLimitedSensor: result.mostLimitedSensor ?? fallbackHeadroom.mostLimitedSensor,
    caseAirRiseMeanC: result.caseAirRiseMeanC ?? 0,
    heatSoakClimbC: result.heatSoakClimbC ?? 0,
    stagnantHotPctMean: result.stagnantHotPctMean,
    recirculationMeanC: result.recirculationMeanC,
    backflowCfmMean: result.backflowCfmMean,
    rpmReversals: result.rpmReversals,
    rpmJitterPerMin: result.rpmJitterPerMin,
    unsafeFallbackSec: result.unsafeFallbackSec,
    fanStallSec: result.fanStallSec,
    flawCount: result.badFindings.length,
    criticalFlawCount: result.badFindings.filter((f) => f.severity === 'critical').length,
    flawTitles,
    stageCount: result.readings.length || resolvedStages.length,
    ...(scenarioScores ? { scenarioScores } : {}),
  };
}

/** Leaderboard includes only Full diagnostic suite runs at 30 °C ambient and 5% dust. */
export function isHistoryLeaderboardEntry(
  entry: Pick<BenchmarkHistorySummary, 'suiteId' | 'ambientC' | 'dustPct' | 'ignoreEfficiency'>,
): boolean {
  return entry.suiteId === 'full' && entry.ambientC === 30 && entry.dustPct === 5 && !entry.ignoreEfficiency;
}

type LeaderboardRowDraft = Omit<BenchmarkHistoryLeaderboardRow, 'achievements'>;

/** Computes Crown (field-best) and Merit (threshold) achievements for ranked FDS profiles. */
export function computeLeaderboardAchievements(
  rows: readonly LeaderboardRowDraft[],
): Map<ProfileId, LeaderboardAchievement[]> {
  const byProfile = new Map<ProfileId, LeaderboardAchievement[]>();
  const add = (profileId: ProfileId, ach: LeaderboardAchievement) => {
    const list = byProfile.get(profileId);
    if (list) list.push(ach);
    else byProfile.set(profileId, [ach]);
  };

  for (const row of rows) {
    byProfile.set(row.profileId, []);
    if (row.rank === 1) {
      add(row.profileId, {
        id: 'overall-leader',
        label: 'Overall #1',
        detail: `Highest overall FDS score (${row.bestScore.toFixed(2)} / 100).`,
        tier: 'crown',
        category: 'overall',
      });
    }
  }

  const withStats = rows.filter((r): r is LeaderboardRowDraft & { bestStats: BenchmarkHistoryProfileStats } => Boolean(r.bestStats));
  if (withStats.length >= 2) {
    const minCpu = Math.min(...withStats.map((r) => r.bestStats.peakTemps.cpu));
    const minGpu = Math.min(...withStats.map((r) => r.bestStats.peakTemps.hotspot));
    const minNoise = Math.min(...withStats.map((r) => r.bestStats.noiseMeanDba));
    const minDust = Math.min(...withStats.map((r) => r.bestStats.dustIngressMg));
    const minOver = Math.min(...withStats.map((r) => r.bestStats.overTargetSec));
    const maxStab = Math.max(...withStats.map((r) => r.bestStats.subScores.stability));

    const effRows = withStats.filter((r) => r.bestStats.efficiency !== null);
    const maxEff = effRows.length ? Math.max(...effRows.map((r) => r.bestStats.efficiency ?? 0)) : null;

    const faultRows = withStats.filter((r) => r.bestStats.subScores.faultResilience !== null);
    const maxFault = faultRows.length ? Math.max(...faultRows.map((r) => r.bestStats.subScores.faultResilience ?? 0)) : null;

    const dustStressRows = withStats.filter((r) => r.bestStats.subScores.dustResilience !== null);
    const maxDustStress = dustStressRows.length ? Math.max(...dustStressRows.map((r) => r.bestStats.subScores.dustResilience ?? 0)) : null;

    for (const r of withStats) {
      const s = r.bestStats;
      if (Math.abs(s.peakTemps.cpu - minCpu) <= 0.15) {
        add(r.profileId, {
          id: 'coolest-cpu',
          label: 'Coolest CPU',
          detail: `Lowest peak CPU temperature in FDS (${s.peakTemps.cpu.toFixed(1)} °C).`,
          tier: 'crown',
          category: 'thermal',
        });
      }
      if (Math.abs(s.peakTemps.hotspot - minGpu) <= 0.15) {
        add(r.profileId, {
          id: 'coolest-gpu',
          label: 'Coolest GPU',
          detail: `Lowest peak GPU hotspot in FDS (${s.peakTemps.hotspot.toFixed(1)} °C).`,
          tier: 'crown',
          category: 'thermal',
        });
      }
      if (Math.abs(s.noiseMeanDba - minNoise) <= 0.15) {
        add(r.profileId, {
          id: 'quietest',
          label: 'Quietest',
          detail: `Lowest mean acoustic output (${s.noiseMeanDba.toFixed(1)} dBA).`,
          tier: 'crown',
          category: 'acoustic',
        });
      }
      if (Math.abs(s.dustIngressMg - minDust) <= 0.25) {
        add(r.profileId, {
          id: 'cleanest-dust',
          label: 'Cleanest Dust',
          detail: `Lowest total internal dust ingress (${s.dustIngressMg.toFixed(2)} mg).`,
          tier: 'crown',
          category: 'dust',
        });
      }
      if (maxEff !== null && s.efficiency !== null && Math.abs(s.efficiency - maxEff) <= 0.2) {
        add(r.profileId, {
          id: 'most-efficient',
          label: 'Best Efficiency',
          detail: `Highest heat-rejected per fan watt (${s.efficiency.toFixed(1)} J/J).`,
          tier: 'crown',
          category: 'efficiency',
        });
      }
      if (Math.abs(s.overTargetSec - minOver) <= 1.0) {
        add(r.profileId, {
          id: 'least-overrun',
          label: 'Least Overrun',
          detail: `Shortest time over thermal targets (${s.overTargetSec.toFixed(1)} s).`,
          tier: 'crown',
          category: 'thermal',
        });
      }
      if (maxFault !== null && s.subScores.faultResilience !== null && Math.abs(s.subScores.faultResilience - maxFault) <= 0.5) {
        add(r.profileId, {
          id: 'best-fault-guard',
          label: 'Best Fault Guard',
          detail: `Top fault & sensor-loss resilience (${s.subScores.faultResilience.toFixed(1)} / 100).`,
          tier: 'crown',
          category: 'fault',
        });
      }
      if (maxDustStress !== null && s.subScores.dustResilience !== null && Math.abs(s.subScores.dustResilience - maxDustStress) <= 0.5) {
        add(r.profileId, {
          id: 'best-dust-stress',
          label: 'Best Dust Stress',
          detail: `Highest score under dusty-filter stress (${s.subScores.dustResilience.toFixed(1)} / 100).`,
          tier: 'crown',
          category: 'dust',
        });
      }
      if (Math.abs(s.subScores.stability - maxStab) <= 0.3) {
        add(r.profileId, {
          id: 'most-stable',
          label: 'Most Stable',
          detail: `Highest control stability (${s.subScores.stability.toFixed(1)} / 100, ${s.rpmReversals} reversals).`,
          tier: 'crown',
          category: 'stability',
        });
      }
    }
  }

  for (const r of withStats) {
    const s = r.bestStats;
    const earned = new Set((byProfile.get(r.profileId) ?? []).map((a) => a.id));

    if (s.overTargetSec === 0 && !earned.has('least-overrun')) {
      add(r.profileId, {
        id: 'zero-overrun',
        label: 'Zero Overrun',
        detail: 'Never exceeded any thermal target across the entire FDS suite.',
        tier: 'merit',
        category: 'thermal',
      });
    } else if (s.overTargetSec > 0 && s.overTargetSec <= 65 && !earned.has('least-overrun')) {
      add(r.profileId, {
        id: 'low-overrun',
        label: 'Low Overrun',
        detail: `Kept thermal target overruns under 65 s (${s.overTargetSec.toFixed(1)} s total).`,
        tier: 'merit',
        category: 'thermal',
      });
    }

    if (s.noiseMeanDba <= 34.5 && !earned.has('quietest')) {
      add(r.profileId, {
        id: 'whisper-quiet',
        label: 'Whisper Quiet',
        detail: `Maintained <= 34.5 dBA mean noise (${s.noiseMeanDba.toFixed(1)} dBA).`,
        tier: 'merit',
        category: 'acoustic',
      });
    }

    if (s.subScores.airflowDust >= 97.5 && !earned.has('cleanest-dust')) {
      add(r.profileId, {
        id: 'clean-airflow',
        label: 'Clean Airflow',
        detail: `Airflow & dust hygiene score >= 97.5 (${s.subScores.airflowDust.toFixed(1)} / 100).`,
        tier: 'merit',
        category: 'dust',
      });
    }

    if (s.subScores.heatSoak >= 88.5) {
      add(r.profileId, {
        id: 'low-heat-soak',
        label: 'Low Heat Soak',
        detail: `Controlled case-air & coolant soak (${s.subScores.heatSoak.toFixed(1)} / 100).`,
        tier: 'merit',
        category: 'thermal',
      });
    }

    if (s.subScores.stability >= 98.5 && s.rpmReversals <= 4 && !earned.has('most-stable')) {
      add(r.profileId, {
        id: 'rock-solid-control',
        label: 'Rock-Solid Control',
        detail: `Stability >= 98.5 with minimal hunting (${s.rpmReversals} reversals).`,
        tier: 'merit',
        category: 'stability',
      });
    }

    if ((s.subScores.faultResilience ?? 0) >= 68 && s.unsafeFallbackSec === 0 && s.fanStallSec === 0 && !earned.has('best-fault-guard')) {
      add(r.profileId, {
        id: 'strong-fault-guard',
        label: 'Safe Fallbacks',
        detail: `Zero unsafe sensor fallbacks or unplanned stalls (${(s.subScores.faultResilience ?? 0).toFixed(1)} / 100).`,
        tier: 'merit',
        category: 'fault',
      });
    }
  }

  return byProfile;
}

/** Ranks profiles by best score across matching saved reports (latest score breaks ties). */
export function buildHistoryLeaderboard(
  entries: ReadonlyArray<
    Pick<BenchmarkHistorySummary, 'savedAt' | 'profiles' | 'suiteId' | 'ambientC' | 'dustPct'> &
      Partial<
        Pick<
          BenchmarkHistorySummary,
          'id' | 'suiteLabel' | 'speed' | 'wallTimeMs' | 'simulatedSeconds' | 'gpuZeroRpm' | 'reusedMatchingBenchmark'
        >
      >
  >,
): BenchmarkHistoryLeaderboardRow[] {
  const byProfile = new Map<ProfileId, LeaderboardRowDraft>();
  const suitesByProfile = new Map<ProfileId, Map<BenchmarkSuiteId, BenchmarkSuiteRecord>>();
  const totalRunsByProfile = new Map<ProfileId, number>();

  for (const entry of entries) {
    const resolvedSuiteLabel = entry.suiteLabel ?? BENCHMARK_SUITES[entry.suiteId]?.label ?? entry.suiteId;
    for (const { profileId, profile, score, grade, stats, hardware } of entry.profiles) {
      totalRunsByProfile.set(profileId, (totalRunsByProfile.get(profileId) ?? 0) + 1);
      let suiteMap = suitesByProfile.get(profileId);
      if (!suiteMap) {
        suiteMap = new Map();
        suitesByProfile.set(profileId, suiteMap);
      }
      const existingSuite = suiteMap.get(entry.suiteId);
      const isBetterSuite =
        !existingSuite ||
        score > existingSuite.score ||
        (Math.abs(score - existingSuite.score) < SCORE_TIE_POINTS &&
          (entry.savedAt >= existingSuite.savedAt || (!existingSuite.stats && Boolean(stats))));
      if (isBetterSuite) {
        suiteMap.set(entry.suiteId, {
          suiteId: entry.suiteId,
          suiteLabel: resolvedSuiteLabel,
          score,
          grade,
          savedAt: entry.savedAt,
          reportId: entry.id,
          ambientC: entry.ambientC,
          dustPct: entry.dustPct,
          gpuZeroRpm: entry.gpuZeroRpm,
          speed: entry.speed,
          wallTimeMs: entry.wallTimeMs,
          simulatedSeconds: entry.simulatedSeconds,
          reusedMatchingBenchmark: entry.reusedMatchingBenchmark,
          stats,
          hardware: hardware ?? existingSuite?.hardware,
        });
      }

      if (!isHistoryLeaderboardEntry(entry)) continue;
      const runMeta: BenchmarkRunMeta = {
        savedAt: entry.savedAt,
        reportId: entry.id,
        suiteId: entry.suiteId,
        suiteLabel: resolvedSuiteLabel,
        ambientC: entry.ambientC,
        dustPct: entry.dustPct,
        gpuZeroRpm: entry.gpuZeroRpm,
        speed: entry.speed,
        wallTimeMs: entry.wallTimeMs,
        simulatedSeconds: entry.simulatedSeconds,
        reusedMatchingBenchmark: entry.reusedMatchingBenchmark,
      };

      const row = byProfile.get(profileId);
      if (!row) {
        byProfile.set(profileId, {
          rank: 1,
          profileId,
          profile,
          bestScore: score,
          bestGrade: grade,
          bestAt: entry.savedAt,
          bestReportId: entry.id,
          bestStats: stats,
          bestHardware: hardware,
          bestRunMeta: runMeta,
          latestScore: score,
          latestGrade: grade,
          latestAt: entry.savedAt,
          runs: 1,
          totalSavedRuns: 1,
          bestSuites: [],
          bestOverallSuite: null,
        });
        continue;
      }
      row.profile = profile;
      row.runs += 1;
      const isBetterScore = score > row.bestScore;
      const isTieWithBetterData =
        Math.abs(score - row.bestScore) < SCORE_TIE_POINTS &&
        (entry.savedAt >= row.bestAt || (!row.bestStats && Boolean(stats)));
      if (isBetterScore || isTieWithBetterData) {
        row.bestScore = score;
        row.bestGrade = grade;
        row.bestAt = entry.savedAt;
        row.bestReportId = entry.id;
        if (stats) row.bestStats = stats;
        if (hardware) row.bestHardware = hardware;
        row.bestRunMeta = runMeta;
      } else if (!row.bestHardware && hardware) {
        row.bestHardware = hardware;
      }
      if (entry.savedAt >= row.latestAt) {
        row.latestAt = entry.savedAt;
        row.latestScore = score;
        row.latestGrade = grade;
      }
    }
  }

  const sorted = [...byProfile.values()].sort(
    (a, b) => b.bestScore - a.bestScore || b.latestScore - a.latestScore,
  );

  let currentRank = 1;
  const rankedDrafts = sorted.map((row, index) => {
    if (index > 0 && Math.abs(sorted[index - 1].bestScore - row.bestScore) >= SCORE_TIE_POINTS) {
      currentRank = index + 1;
    }
    const suiteList = [...(suitesByProfile.get(row.profileId)?.values() ?? [])].sort(
      (a, b) => b.score - a.score || b.savedAt.localeCompare(a.savedAt),
    );
    const bestOverallSuite = suiteList[0] ?? null;
    const fallbackHardware =
      row.bestHardware ?? bestOverallSuite?.hardware ?? suiteList.find((s) => s.hardware)?.hardware;
    return {
      ...row,
      rank: currentRank,
      totalSavedRuns: totalRunsByProfile.get(row.profileId) ?? row.runs,
      bestSuites: suiteList,
      bestOverallSuite,
      bestHardware: fallbackHardware,
    };
  });

  const achievementsMap = computeLeaderboardAchievements(rankedDrafts);
  return rankedDrafts.map((row) => ({
    ...row,
    achievements: achievementsMap.get(row.profileId) ?? [],
  }));
}

/** Builds a plain-text Markdown comparison table for 2–4 leaderboard profiles. */
export function buildLeaderboardComparisonMarkdown(
  rows: readonly BenchmarkHistoryLeaderboardRow[],
): string {
  if (rows.length === 0) return '';
  const headers = rows.map((r) => `#${r.rank} ${r.profile}`);
  const mdRow = (label: string, values: string[]) => `| ${label} | ${values.join(' | ')} |`;
  const sep = `| --- | ${rows.map(() => '---').join(' | ')} |`;

  const lines: string[] = [
    `# FDS Leaderboard Text-Stats Comparison (${rows.length} Profiles)`,
    '',
    mdRow('Metric', headers),
    sep,
    mdRow('FDS Score & Grade', rows.map((r) => `${r.bestScore.toFixed(2)} [${r.bestGrade}]`)),
    mdRow('FDS Recorded', rows.map((r) => r.bestAt)),
    mdRow('FDS / Total Runs', rows.map((r) => `${r.runs} / ${r.totalSavedRuns}`)),
    mdRow('Peak CPU / GPU HS', rows.map((r) => r.bestStats ? `${r.bestStats.peakTemps.cpu.toFixed(1)} / ${r.bestStats.peakTemps.hotspot.toFixed(1)} °C` : '—')),
    mdRow('Noise (Mean / Peak)', rows.map((r) => r.bestStats ? `${r.bestStats.noiseMeanDba.toFixed(1)} / ${r.bestStats.noisePeakDba.toFixed(1)} dBA` : '—')),
    mdRow('Dust / Over-Target', rows.map((r) => r.bestStats ? `${r.bestStats.dustIngressMg.toFixed(2)} mg / ${r.bestStats.overTargetSec.toFixed(1)} s` : '—')),
    mdRow('Efficiency', rows.map((r) => r.bestStats?.efficiency !== null && r.bestStats?.efficiency !== undefined ? `${r.bestStats.efficiency.toFixed(1)} J/J` : '—')),
    mdRow('Best Suite Overall', rows.map((r) => r.bestOverallSuite ? `${r.bestOverallSuite.suiteLabel}: ${r.bestOverallSuite.score.toFixed(2)} [${r.bestOverallSuite.grade}] (${r.bestOverallSuite.ambientC}°C/${r.bestOverallSuite.dustPct}%)` : '—')),
    mdRow('Orientation', rows.map((r) => r.bestHardware?.orientationLabel ?? '—')),
    mdRow('Airflow Topology', rows.map((r) => r.bestHardware?.airflowTopology ?? '—')),
    mdRow('Chassis Fans / Power', rows.map((r) => r.bestHardware ? `${r.bestHardware.totalChassisFans} fans · ${r.bestHardware.totalRatedPowerW.toFixed(1)} W` : '—')),
    mdRow('Achievements', rows.map((r) => r.achievements.length ? r.achievements.map((a) => a.label).join(', ') : 'None')),
  ];
  return lines.join('\n');
}

export interface LeaderboardChampionEntry {
  leader: BenchmarkHistoryLeaderboardRow;
  runnerUp: BenchmarkHistoryLeaderboardRow | null;
  value: number;
  runnerUpValue: number | null;
  tiedCount: number;
  fieldAverage: number;
}

export interface LeaderboardScenarioChampion extends LeaderboardChampionEntry {
  scenarioId: string;
  scenarioLabel: string;
  leaderGrade: ScoreGrade;
}

export function buildLeaderboardCategoryChampions(rows: readonly BenchmarkHistoryLeaderboardRow[]) {
  const withStats = rows.filter((r) => Boolean(r.bestStats));

  const pickRanked = (
    read: (s: BenchmarkHistoryProfileStats) => number | null | undefined,
    direction: 'min' | 'max',
    tieEpsilon: number,
    tieBreak?: (a: BenchmarkHistoryProfileStats, b: BenchmarkHistoryProfileStats) => number,
  ): LeaderboardChampionEntry | null => {
    const items: Array<{ row: BenchmarkHistoryLeaderboardRow; value: number }> = [];
    for (const row of withStats) {
      const value = read(row.bestStats!);
      if (typeof value === 'number' && Number.isFinite(value)) {
        items.push({ row, value });
      }
    }
    if (items.length === 0) return null;

    items.sort((a, b) => {
      const diff = direction === 'min' ? a.value - b.value : b.value - a.value;
      if (diff !== 0) return diff;
      if (tieBreak) {
        const tb = tieBreak(a.row.bestStats!, b.row.bestStats!);
        if (tb !== 0) return tb;
      }
      return a.row.rank - b.row.rank;
    });

    const bestValue = items[0].value;
    let tiedCount = 0;
    for (let i = 1; i < items.length; i++) {
      if (Math.abs(items[i].value - bestValue) <= tieEpsilon) tiedCount += 1;
    }
    const fieldAverage = items.reduce((sum, it) => sum + it.value, 0) / items.length;

    return {
      leader: items[0].row,
      runnerUp: items[1]?.row ?? null,
      value: bestValue,
      runnerUpValue: items[1]?.value ?? null,
      tiedCount,
      fieldAverage,
    };
  };

  const entries = {
    cpuPeak: pickRanked((s) => s.peakTemps.cpu, 'min', 0.05),
    gpuHotspot: pickRanked((s) => s.peakTemps.hotspot, 'min', 0.05),
    gpuEdge: pickRanked((s) => s.peakTemps.edge, 'min', 0.05),
    gpuVram: pickRanked((s) => s.peakTemps.vram, 'min', 0.05),
    coolant: pickRanked((s) => s.peakTemps.coolant, 'min', 0.05),
    ssd: pickRanked((s) => s.peakTemps.ssd, 'min', 0.05),
    dimm: pickRanked((s) => s.peakTemps.dimm, 'min', 0.05),
    caseAir: pickRanked((s) => s.peakTemps.caseAir, 'min', 0.05),
    psu: pickRanked((s) => s.peakTemps.psu, 'min', 0.05),
    thermalHeadroom: pickRanked((s) => s.minHeadroomC, 'max', 0.05),
    gamingCpu: pickRanked((s) => s.gamingTemps?.cpuPeakC, 'min', 0.05),
    gamingGpu: pickRanked((s) => s.gamingTemps?.hotspotPeakC, 'min', 0.05),
    quietestMean: pickRanked((s) => s.noiseMeanDba, 'min', 0.05),
    quietestPeak: pickRanked((s) => s.noisePeakDba, 'min', 0.05),
    cleanestDust: pickRanked((s) => s.dustIngressMg, 'min', 0.005),
    lowestUnfiltered: pickRanked((s) => s.unfilteredIntakeCfmMean, 'min', 0.05),
    mostEfficient: pickRanked((s) => s.efficiency, 'max', 0.05),
    leastOverrun: pickRanked((s) => s.overTargetSec, 'min', 0.05, (a, b) => a.thermalViolationDegSec - b.thermalViolationDegSec),
    bestThermalScore: pickRanked((s) => s.subScores.thermal, 'max', 0.05),
    bestHeatSoak: pickRanked((s) => s.subScores.heatSoak, 'max', 0.05),
    bestFaultGuard: pickRanked((s) => s.subScores.faultResilience, 'max', 0.05),
    bestDustStress: pickRanked((s) => s.subScores.dustResilience, 'max', 0.05),
    mostStable: pickRanked((s) => s.subScores.stability, 'max', 0.05, (a, b) => a.rpmReversals - b.rpmReversals),
  };

  const scenarioMap = new Map<string, string>();
  for (const row of withStats) {
    for (const sc of row.bestStats?.scenarioScores ?? []) {
      if (!scenarioMap.has(sc.id)) scenarioMap.set(sc.id, sc.label);
    }
  }
  const scenarios: LeaderboardScenarioChampion[] = [];
  for (const [scenarioId, scenarioLabel] of scenarioMap.entries()) {
    const ranked = pickRanked(
      (s) => s.scenarioScores?.find((sc) => sc.id === scenarioId)?.score,
      'max',
      0.05,
    );
    if (!ranked) continue;
    const leaderGrade = ranked.leader.bestStats!.scenarioScores!.find((sc) => sc.id === scenarioId)!.grade;
    scenarios.push({
      ...ranked,
      scenarioId,
      scenarioLabel,
      leaderGrade,
    });
  }

  const gradeCounts: Record<ScoreGrade, number> = { S: 0, A: 0, B: 0, C: 0, D: 0, F: 0 };
  for (const row of rows) {
    gradeCounts[row.bestGrade] = (gradeCounts[row.bestGrade] ?? 0) + 1;
  }

  const fieldSummary = {
    totalProfiles: rows.length,
    withStatsCount: withStats.length,
    gradeCounts,
    zeroOverrunCount: withStats.filter((r) => r.bestStats!.overTargetSec === 0).length,
    passingCount: rows.filter((r) => ['S', 'A', 'B', 'C'].includes(r.bestGrade)).length,
    averageScore: rows.length ? rows.reduce((sum, r) => sum + r.bestScore, 0) / rows.length : null,
  };

  return {
    overall: rows[0] ?? null,
    podium: rows.slice(0, 3),
    coolestCpu: entries.cpuPeak?.leader ?? null,
    coolestGpu: entries.gpuHotspot?.leader ?? null,
    quietest: entries.quietestMean?.leader ?? null,
    cleanestDust: entries.cleanestDust?.leader ?? null,
    mostEfficient: entries.mostEfficient?.leader ?? null,
    entries,
    scenarios,
    fieldSummary,
  };
}

export function buildBenchmarkReport({
  results,
  suiteId,
  inputs,
  speed,
  wallMs,
  fromCache,
  profileName,
  profiles,
  savedAt = new Date().toISOString(),
  stages: stagesOverride,
  ignoreEfficiency = false,
}: {
  results: BenchmarkResult[];
  suiteId: BenchmarkSuiteId;
  inputs: SimulationInputs;
  speed: BenchmarkSpeed;
  wallMs: number | null;
  fromCache: boolean;
  profileName: (id: ProfileId) => string;
  profiles?: readonly ProfileDefinition[] | Record<ProfileId, ProfileDefinition>;
  savedAt?: string;
  stages?: readonly BenchmarkStage[];
  ignoreEfficiency?: boolean;
}): BenchmarkHistoryReport {
  const { label: suiteLabel, stages: suiteStages } = BENCHMARK_SUITES[suiteId];
  // History entries can predate the current stage list; rebuild reports with their stored stages.
  const stages = stagesOverride ?? suiteStages;
  const ranked = rankBenchmark(results);
  const winning = ranked.filter((result) => result.rank === 1);
  const providedProfiles = new Map<ProfileId, ProfileDefinition>();
  if (Array.isArray(profiles)) {
    for (const def of profiles) providedProfiles.set(def.id, def);
  } else if (profiles) {
    for (const [id, def] of Object.entries(profiles)) providedProfiles.set(id, def);
  }
  const profileDefinitions: Record<ProfileId, BenchmarkHistoryProfileConfig> = {};
  for (const { profileId } of ranked) {
    let resolved: ProfileDefinition | undefined = providedProfiles.get(profileId);
    if (!resolved) {
      try {
        resolved = getProfile(profileId);
      } catch {
        resolved = undefined;
      }
    }
    if (!resolved) continue;
    profileDefinitions[profileId] = {
      ...resolved,
      gpuAdrenalinCurve: getAdrenalinGpuCurve(profileId, resolved.baseProfileId),
    };
  }

  return {
    version: 1,
    savedAt,
    title: 'Fan Control Benchmark Results',
    suite: { id: suiteId, label: suiteLabel },
    speed,
    wallTimeMs: wallMs,
    reusedMatchingBenchmark: fromCache,
    simulatedSeconds: totalBenchmarkSeconds(stages),
    workloadSwitchWindowSeconds: TRANSITION_SECONDS,
    inputs,
    thermalTargetsC: Object.fromEntries(COOLING_TARGETS.map(([, label, target]) => [label, target])),
    scoreWeights: ignoreEfficiency ? IGNORE_EFFICIENCY_SCORE_WEIGHTS : COOLING_SCORE_WEIGHTS,
    ...(ignoreEfficiency ? { ignoreEfficiency: true } : {}),
    winningProfiles: winning.map(({ profileId }) => profileName(profileId)),
    profiles: ranked.map(({ profileId, rank, averageScore, grade, subScores, readings, ...metrics }) => ({
      rank,
      profileId,
      profile: profileName(profileId),
      scoredResults: {
        rank,
        grade,
        averageScore,
        exactAverageScore: averageScore.toFixed(5),
        subScores,
      },
      detectedFlawsAndRisks: formatFlaws(metrics.badFindings),
      diagnosticMetrics: metrics,
      stages: readings.map(({ score, subScores: stageSubScores, series: _series, ...telemetry }, index) => {
        const stage = stages[index];
        return {
          stageNumber: index + 1,
          label: stageLabel(stage),
          conditions: stage,
          environment: benchmarkStageEnvironment(inputs, stage),
          workloadPower: WORKLOAD_PRESETS[stage.workload],
          scoredResults: {
            score,
            exactScore: score.toFixed(5),
            subScores: stageSubScores,
          },
          detectedFlawsAndRisks: formatFlaws(telemetry.issues),
          telemetry,
        };
      }),
    })),
    profileDefinitions,
    results,
  };
}

export function summarizeBenchmarkHistoryEntry(
  id: string,
  relPath: string,
  report: BenchmarkHistoryReport,
): BenchmarkHistorySummary {
  const top = report.profiles[0];
  const resultsById = new Map(report.results.map((r) => [r.profileId, r]));
  return {
    id,
    relPath,
    savedAt: report.savedAt,
    suiteId: report.suite.id,
    suiteLabel: report.suite.label,
    speed: report.speed,
    wallTimeMs: report.wallTimeMs,
    simulatedSeconds: report.simulatedSeconds,
    gpuZeroRpm: report.inputs.gpuZeroRpm,
    reusedMatchingBenchmark: report.reusedMatchingBenchmark,
    profileCount: report.profiles.length,
    winningProfiles: report.winningProfiles,
    winnerScore: top?.scoredResults.averageScore ?? 0,
    winnerGrade: top?.scoredResults.grade ?? 'F',
    ambientC: report.inputs.ambientC,
    dustPct: Math.round((report.inputs.uncertainties.dustBuildup ?? 0) * 100),
    ...(report.ignoreEfficiency ? { ignoreEfficiency: true } : {}),
    profiles: report.profiles.map((profileEntry) => {
      const { profileId, profile, scoredResults } = profileEntry;
      const stages = profileEntry.stages.map((s) => s.conditions);
      const rawResult = resultsById.get(profileId);
      let stats: BenchmarkHistoryProfileStats;
      if (rawResult) {
        stats = extractProfileStatsFromResult(rawResult, stages);
      } else {
        const m = profileEntry.diagnosticMetrics;
        const fallbackHeadroom = computeMinHeadroomFromPeaks(m.peakTemps);
        const readings = profileEntry.stages.map((s) => ({
          ...s.telemetry,
          score: s.scoredResults.score,
          subScores: s.scoredResults.subScores,
        }));
        const gamingTemps = extractGamingTemps(readings, stages);
        const scenarioScores = extractScenarioScores(readings, stages);
        const flaws = profileEntry.detectedFlawsAndRisks ?? [];
        stats = {
          subScores: scoredResults.subScores,
          peakTemps: m.peakTemps,
          ...(gamingTemps ? { gamingTemps } : {}),
          noiseMeanDba: m.noiseMeanDba,
          noisePeakDba: m.noisePeakDba,
          dustIngressMg: m.dustIngressMg,
          unfilteredIntakeCfmMean: m.unfilteredIntakeCfmMean,
          overTargetSec: m.overTargetSec,
          thermalViolationDegSec: m.thermalViolationDegSec,
          lowMarginSec: m.lowMarginSec,
          efficiency: m.efficiency,
          minHeadroomC: m.minHeadroomC ?? fallbackHeadroom.minHeadroomC,
          mostLimitedSensor: m.mostLimitedSensor ?? fallbackHeadroom.mostLimitedSensor,
          caseAirRiseMeanC: m.caseAirRiseMeanC ?? 0,
          heatSoakClimbC: m.heatSoakClimbC ?? 0,
          stagnantHotPctMean: m.stagnantHotPctMean,
          recirculationMeanC: m.recirculationMeanC,
          backflowCfmMean: m.backflowCfmMean,
          rpmReversals: m.rpmReversals,
          rpmJitterPerMin: m.rpmJitterPerMin,
          unsafeFallbackSec: m.unsafeFallbackSec,
          fanStallSec: m.fanStallSec,
          flawCount: flaws.length,
          criticalFlawCount: flaws.filter((f) => f.severity === 'critical').length,
          flawTitles: [...new Set(flaws.map((f) => f.title))].slice(0, 6),
          stageCount: profileEntry.stages.length,
          ...(scenarioScores ? { scenarioScores } : {}),
        };
      }
      let resolvedDef: BenchmarkHistoryProfileConfig | undefined = report.profileDefinitions?.[profileId];
      if (!resolvedDef) {
        try {
          const liveDef = getProfile(profileId);
          resolvedDef = {
            ...liveDef,
            gpuAdrenalinCurve: getAdrenalinGpuCurve(profileId, liveDef.baseProfileId),
          };
        } catch {
          resolvedDef = undefined;
        }
      }
      return {
        profileId,
        profile,
        score: scoredResults.averageScore,
        grade: scoredResults.grade,
        stats,
        ...(resolvedDef ? { hardware: extractHardwareConfigFromProfile(resolvedDef) } : {}),
      };
    }),
  };
}
