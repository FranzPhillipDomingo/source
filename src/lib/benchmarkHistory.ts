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
  rankBenchmark,
  stageLabel,
  totalBenchmarkSeconds,
  TRANSITION_SECONDS,
  type BenchmarkResult,
  type BenchmarkSpeed,
  type BenchmarkSuiteId,
} from '@/lib/physics/benchmark';
import { WORKLOAD_PRESETS, type SimulationInputs } from '@/lib/physics/cfdSolver';
import { COOLING_SCORE_WEIGHTS, COOLING_TARGETS, type CoolingIssue, type ScoreGrade } from '@/lib/physics/coolingComparison';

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
  scoreWeights: typeof COOLING_SCORE_WEIGHTS;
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
      telemetry: Omit<BenchmarkResult['readings'][number], 'score' | 'subScores'>;
    }>;
  }>;
  profileDefinitions: Record<ProfileId, BenchmarkHistoryProfileConfig>;
  results: BenchmarkResult[];
}

export interface BenchmarkHistorySummary {
  id: string;
  relPath: string;
  savedAt: string;
  suiteId: BenchmarkSuiteId;
  suiteLabel: string;
  speed: BenchmarkSpeed;
  wallTimeMs: number | null;
  profileCount: number;
  winningProfiles: string[];
  winnerScore: number;
  winnerGrade: ScoreGrade;
  ambientC: number;
  dustPct: number;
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
}): BenchmarkHistoryReport {
  const { label: suiteLabel, stages } = BENCHMARK_SUITES[suiteId];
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
    scoreWeights: COOLING_SCORE_WEIGHTS,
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
      stages: readings.map(({ score, subScores: stageSubScores, ...telemetry }, index) => {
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
  return {
    id,
    relPath,
    savedAt: report.savedAt,
    suiteId: report.suite.id,
    suiteLabel: report.suite.label,
    speed: report.speed,
    wallTimeMs: report.wallTimeMs,
    profileCount: report.profiles.length,
    winningProfiles: report.winningProfiles,
    winnerScore: top?.scoredResults.averageScore ?? 0,
    winnerGrade: top?.scoredResults.grade ?? 'F',
    ambientC: report.inputs.ambientC,
    dustPct: Math.round((report.inputs.uncertainties.dustBuildup ?? 0) * 100),
  };
}
