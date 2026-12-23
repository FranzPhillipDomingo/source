import { describe, expect, it } from 'vitest';
import {
  BENCHMARK_STAGES,
  BENCHMARK_SUITES,
  DUST_STRESS_MIN_BUILDUP,
  ENVIRONMENT_BENCHMARK_STAGES,
  FULL_BENCHMARK_STAGES,
  benchmarkSteps,
  estimateStageSliceWork,
  hasSevereThermalOverrun,
  partitionBenchmarkScenarios,
  runBenchmark,
  STRESS_BENCHMARK_STAGES,
  summarizeBenchmarkProfile,
  summarizeScenarioScore,
  type BenchmarkProgress,
  type BenchmarkReading,
} from './benchmark';
import { AUTO_TUNE_SCREENING_STAGES } from './autoTune';
import { B4CFDSolver, DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES, WORKLOAD_PRESETS } from './cfdSolver';
import { coolingPerformance } from './coolingComparison';

describe('Full diagnostic suite scenario partitioning & summaries', () => {
  it('partitions the full suite into 7 named scenarios matching the 7 focused suites', () => {
    const scenarios = partitionBenchmarkScenarios(BENCHMARK_SUITES.full.stages);
    expect(scenarios).toHaveLength(7);
    expect(scenarios.map((s) => s.id)).toEqual([
      'standard',
      'sustained',
      'gaming1080p',
      'gamingMarathon',
      'gamingMarathon1080p',
      'environment',
      'stress',
    ]);
    expect(scenarios.reduce((sum, s) => sum + s.indices.length, 0)).toBe(BENCHMARK_SUITES.full.stages.length);
  });

  it('computes per-scenario scores and grades accurately', () => {
    const inputs = {
      profileId: 'stable',
      ambientC: 25,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const fastFull = BENCHMARK_SUITES.full.stages.map((stage) => ({
      ...stage,
      seconds: 0.25,
      simulatedSampleSeconds: undefined,
    }));
    const [result] = runBenchmark({ inputs, profiles: ['stable'] }, () => {}, fastFull);
    const scenarios = partitionBenchmarkScenarios(fastFull);
    expect(scenarios).toHaveLength(7);
    for (const sc of scenarios) {
      const summary = summarizeScenarioScore(result.readings, fastFull, sc.indices);
      expect(summary.score).toBeGreaterThan(0);
      expect(summary.score).toBeLessThanOrEqual(100);
      expect(['S', 'A', 'B', 'C', 'D', 'F']).toContain(summary.grade);
      expect(summary.totalSec).toBeCloseTo(sc.indices.length * 0.25, 6);
    }
  });

  it('evaluates severe thermal overrun thresholds consistently', () => {
    expect(hasSevereThermalOverrun({ overTargetSec: 0, thermalViolationDegSec: 0, overTargetFrac: 0, meanExcessC: 0 })).toBe(false);
    expect(hasSevereThermalOverrun({ overTargetSec: 2, thermalViolationDegSec: 0.5, overTargetFrac: 0.05, meanExcessC: 0.1 })).toBe(false);
    expect(hasSevereThermalOverrun({ overTargetSec: 12, thermalViolationDegSec: 18, overTargetFrac: 0.31, meanExcessC: 0.2 })).toBe(true);
    expect(hasSevereThermalOverrun({ overTargetSec: 4, thermalViolationDegSec: 8, overTargetFrac: 0.1, meanExcessC: 0.52 })).toBe(true);
  });

  it('covers DIMM sensor loss, intake/radiator/pump stalls, and post-stress cooldown in stress & full suites', () => {
    expect(STRESS_BENCHMARK_STAGES.some((s) => s.faults?.loseDimmSensor)).toBe(true);
    expect(STRESS_BENCHMARK_STAGES.some((s) => s.faults?.stallBottomFans)).toBe(true);
    expect(STRESS_BENCHMARK_STAGES.some((s) => s.faults?.stallRadiatorFans)).toBe(true);
    expect(STRESS_BENCHMARK_STAGES.some((s) => s.faults?.stallPump)).toBe(true);
    expect(STRESS_BENCHMARK_STAGES.at(-1)?.category).toBe('cooldown');

    const base = {
      profileId: 'stable',
      ambientC: 25,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    // Environment inside full must match standalone environment identically.
    const [standaloneEnv] = runBenchmark(
      { inputs: base, profiles: ['stable'] },
      () => {},
      BENCHMARK_SUITES.environment.stages.map((s) => ({ ...s, seconds: 0.25 })),
    );
    const fastFullStages = BENCHMARK_SUITES.full.stages.map((s) => ({ ...s, seconds: 0.25, simulatedSampleSeconds: undefined }));
    const [fastFull] = runBenchmark({ inputs: base, profiles: ['stable'] }, () => {}, fastFullStages);
    const envIndices = partitionBenchmarkScenarios(fastFullStages).find((sc) => sc.id === 'environment')!.indices;
    expect(fastFull.readings[envIndices[0]]).toEqual(standaloneEnv.readings[0]);
    expect(fastFull.minHeadroomC).toBeTypeOf('number');
    expect(fastFull.mostLimitedSensor).toBeTruthy();
    expect(fastFull.maxNegativePressurePa).toBeGreaterThanOrEqual(0);
    expect(fastFull.bypassPctMean).toBeGreaterThanOrEqual(0);
    expect(fastFull.maxBurstWasteRpm).toBeGreaterThanOrEqual(0);
  });

  it('keeps macro soak accurate without runaway oscillation, preserves sample-window jitter, and detects phantom idle ramps', { timeout: 30000 }, () => {
    const base = {
      profileId: 'stable',
      ambientC: 25,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const gIn = { ...base, ...WORKLOAD_PRESETS.gaming };
    const exact = new B4CFDSolver(base);
    const macro = new B4CFDSolver(base);
    for (let t = 0; t < 120; t++) {
      exact.step(t < 30 ? base : gIn, 1, { fluidSubsteps: t % 5 === 0 ? 2 : 0 });
      macro.step(t < 30 ? base : gIn, 1, { fluidSubsteps: t % 5 === 0 ? 2 : 0 });
    }
    for (let c = 0; c < 3; c++) {
      for (let t = 0; t < 120; t++) exact.step(gIn, 1, { fluidSubsteps: t % 10 === 0 ? 2 : 0 });
      macro.stepThermalMacro(gIn, 120, 2);
    }
    const em = exact.getMetrics();
    const mm = macro.getMetrics();
    expect(Math.abs(mm.coolantC - em.coolantC)).toBeLessThan(0.5);
    expect(Math.abs(mm.physicalTemps.cpu - em.physicalTemps.cpu)).toBeLessThan(0.5);
    expect(Math.abs(mm.physicalTemps.hotspot - em.physicalTemps.hotspot)).toBeLessThan(0.5);

    // Sample-window rpmJitterPerMin must not be diluted when stage.seconds >> simulatedSampleSeconds.
    const [shortStage] = runBenchmark({ inputs: base, profiles: ['amateur'] }, () => {}, [
      { workload: 'light', seconds: 20, simulatedSampleSeconds: 20 },
    ]);
    const [macroStage] = runBenchmark({ inputs: base, profiles: ['amateur'] }, () => {}, [
      { workload: 'light', seconds: 200, simulatedSampleSeconds: 20 },
    ]);
    expect(macroStage.readings[0].rpmJitterPerMin).toBeCloseTo(shortStage.readings[0].rpmJitterPerMin, 6);

    // Phantom idle ramp check must work at calibrated 25 C / 30 C idle temperatures (cpu ~ ambient + 29 C).
    const idleMetrics = new B4CFDSolver(base).step(base, 1, { steadyFan: true });
    const leakyPerf = coolingPerformance({
      ...idleMetrics,
      duties: { ...idleMetrics.duties, top: 45 },
    }, 25);
    expect(leakyPerf.issues.some((i) => i.id === 'idle-fallback-leak')).toBe(true);
  });

  it('produces identical results when splitting multi-scenario stages via stageRange and ranks heavy scenarios first', () => {
    const base = {
      profileId: 'stable',
      ambientC: 25,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const fastFull = BENCHMARK_SUITES.full.stages.map((stage) => ({
      ...stage,
      seconds: 0.25,
      simulatedSampleSeconds: undefined,
    }));
    const [expected] = runBenchmark({ inputs: base, profiles: ['stable'] }, () => {}, fastFull);
    const scenarios = partitionBenchmarkScenarios(fastFull);
    const assembledReadings: BenchmarkReading[] = new Array(fastFull.length);
    const stageIndicesSeen: number[] = [];

    for (const sc of scenarios) {
      const start = sc.indices[0];
      const end = sc.indices.at(-1)! + 1;
      const steps = benchmarkSteps(
        { inputs: base, profiles: ['stable'], stageRange: [start, end] },
        fastFull,
      );
      let firstElapsed: number | undefined;
      let step = steps.next();
      while (!step.done) {
        const progress = step.value as BenchmarkProgress | undefined;
        if (progress) {
          if (firstElapsed === undefined) firstElapsed = progress.elapsedSec;
          expect(progress.stage).toBeGreaterThanOrEqual(start);
          expect(progress.stage).toBeLessThan(end);
          expect(progress.stageCount).toBe(fastFull.length);
          stageIndicesSeen.push(progress.stage);
        }
        step = steps.next();
      }
      expect(firstElapsed).toBe(0);
      expect(step.value).toHaveLength(1);
      step.value[0].readings.forEach((reading, offset) => {
        assembledReadings[start + offset] = reading;
      });
    }

    const assembled = summarizeBenchmarkProfile('stable', assembledReadings, fastFull);
    expect(assembled).toEqual(expected);
    expect(new Set(stageIndicesSeen).size).toBe(fastFull.length);

    const fullScenarios = partitionBenchmarkScenarios(BENCHMARK_SUITES.full.stages);
    const works = fullScenarios.map((sc) => ({
      id: sc.id,
      work: estimateStageSliceWork(sc.indices.map((i) => BENCHMARK_SUITES.full.stages[i])),
    }));
    works.sort((a, b) => b.work - a.work);
    expect(works[0].id).toBe('gamingMarathon1080p');
    expect(works[0].work).toBeGreaterThanOrEqual(works[1].work);
    const sustainedWork = works.find((w) => w.id === 'sustained')?.work ?? Infinity;
    expect(sustainedWork).toBeLessThan(1500);
  });

  it('caps all FDS, environment, stress, and auto-tune dust-stress floors at 20% (0.20)', () => {
    expect(DUST_STRESS_MIN_BUILDUP).toBe(0.2);
    const stageLists = [
      FULL_BENCHMARK_STAGES,
      ENVIRONMENT_BENCHMARK_STAGES,
      STRESS_BENCHMARK_STAGES,
      BENCHMARK_STAGES,
      AUTO_TUNE_SCREENING_STAGES,
    ];
    for (const list of stageLists) {
      const dustStages = list.filter((s) => s.dustBuildup !== undefined);
      expect(dustStages.length).toBeGreaterThan(0);
      for (const s of dustStages) {
        expect(s.dustBuildup).toBe(0.2);
        expect(s.dustBuildup).toBeGreaterThanOrEqual(0.15);
        expect(s.dustBuildup).toBeLessThanOrEqual(0.2);
      }
    }
  });

  it('supports ignoreEfficiency scoring and custom thermalLimits in runBenchmark', () => {
    const base = {
      profileId: 'stable' as const,
      ambientC: 30,
      ...WORKLOAD_PRESETS.gaming,
      gpuZeroRpm: false,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const fastStages = [{ workload: 'gaming' as const, seconds: 6, category: 'gaming' as const }];
    const [std] = runBenchmark({ inputs: base, profiles: ['stable'] }, () => {}, fastStages);
    const [allRpm] = runBenchmark({ inputs: base, profiles: ['stable'], ignoreEfficiency: true }, () => {}, fastStages);
    expect(allRpm.averageScore).toBeGreaterThanOrEqual(std.averageScore);

    const [strict] = runBenchmark(
      { inputs: base, profiles: ['stable'], thermalLimits: { cpu: 50, coolant: 30 } },
      () => {},
      fastStages,
    );
    expect(strict.overTargetSec).toBeGreaterThan(0);
    expect(strict.minHeadroomC).toBeLessThan(0);
  });
});
