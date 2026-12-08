import { describe, expect, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import { registerProfiles, type ProfileDefinition } from '@/lib/fanProfiles';
import { BENCHMARK_SUITES, computeBenchmarkScoreWeights, runBenchmark, type BenchmarkSuiteId } from '@/lib/physics/benchmark';
import {
  B4CFDSolver,
  DEFAULT_FAULTS,
  DEFAULT_UNCERTAINTIES,
  WORKLOAD_PRESETS,
  type WorkloadPresetId,
} from '@/lib/physics/cfdSolver';
import { coolingPerformance } from '@/lib/physics/coolingComparison';

const ALL_INTAKE_IDS = [
  'custom:test-profiles/2.0.0-aerodeck-all-intake/fancontrol-b4-matx.json',
  'custom:test-profiles/2.0.0-lite-aerodeck-all-intake/fancontrol-b4-matx.json',
] as const;

const STEADY_WORKLOADS: Array<{ workload: WorkloadPresetId; ambientC: number; dustBuildup: number }> = [
  { workload: 'idle', ambientC: 25, dustBuildup: 0 },
  { workload: 'light', ambientC: 25, dustBuildup: 0 },
  { workload: 'valorant', ambientC: 25, dustBuildup: 0 },
  { workload: 'dota2', ambientC: 25, dustBuildup: 0 },
  { workload: 'tarkov', ambientC: 25, dustBuildup: 0 },
  { workload: 'gaming', ambientC: 25, dustBuildup: 0 },
  { workload: 'gaming4k', ambientC: 25, dustBuildup: 0 },
  { workload: 'gaming4k', ambientC: 30, dustBuildup: 0.5 },
  { workload: 'cpu', ambientC: 25, dustBuildup: 0 },
  { workload: 'combined', ambientC: 25, dustBuildup: 0 },
];

const SUITE_RANGES: Array<{ id: Exclude<BenchmarkSuiteId, 'full'>; start: number; count: number }> = [
  { id: 'standard', start: 0, count: 9 },
  { id: 'sustained', start: 9, count: 4 },
  { id: 'gaming1080p', start: 13, count: 5 },
  { id: 'gamingMarathon', start: 18, count: 3 },
  { id: 'gamingMarathon1080p', start: 21, count: 5 },
  { id: 'environment', start: 26, count: 4 },
  { id: 'stress', start: 30, count: 11 },
];

async function loadRegisteredProfiles() {
  const { profiles } = (await (await listProfiles()).json()) as { profiles: ProfileDefinition[] };
  registerProfiles(profiles);
  return profiles;
}

describe('evaluate 2.0.0-aerodeck-all-intake and 2.0.0-lite-aerodeck-all-intake', { timeout: 300000 }, () => {
  it.each(ALL_INTAKE_IDS)(
    'validates all-intake steady state, 32 C burst immunity, and zero idle-fallback-leak for %s',
    async (profileId) => {
      await loadRegisteredProfiles();
      for (const { workload, ambientC, dustBuildup } of STEADY_WORKLOADS) {
        const inputs = {
          profileId,
          ambientC,
          ...WORKLOAD_PRESETS[workload],
          gpuZeroRpm: true,
          uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup },
          faults: { ...DEFAULT_FAULTS },
        };
        const m = new B4CFDSolver(inputs).equilibrate(inputs, 28);
        expect(m.topDirection).toBe('intake');
        expect(m.flowsCfm.top).toBeGreaterThan(0);
        expect(m.rpms.aerodeck!).toBeGreaterThan(m.rpms.bottom!);
        expect(m.pressuresPa.gpuPlenum).toBeGreaterThan(0);
      }

      const warmIdle = {
        profileId,
        ambientC: 32,
        ...WORKLOAD_PRESETS.idle,
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES },
        faults: { ...DEFAULT_FAULTS },
      };
      const burstSolver = new B4CFDSolver(warmIdle);
      for (let t = 0; t < 30; t++) burstSolver.step(warmIdle, 0.5, { fluidSubsteps: 1 });
      const light = { ...warmIdle, ...WORKLOAD_PRESETS.light };
      const pulse = { ...light, faults: { ...light.faults, burstActive: true } };
      let baseRpm = 0;
      let maxBurstDelta = 0;
      for (let tick = 0; tick < 80; tick++) {
        const s0 = tick * 0.25;
        const inBurst = (s0 >= 3 && s0 < 6) || (s0 >= 12 && s0 < 15);
        const prev = burstSolver.getMetrics();
        const sample = burstSolver.step(inBurst ? pulse : light, 0.25, { fluidSubsteps: 1 });
        if (s0 === 3 || s0 === 12) {
          baseRpm = prev.rpms.radiator + prev.rpms.top + (prev.rpms.bottom ?? 0) + (prev.rpms.aerodeck ?? 0);
        }
        if ((s0 >= 3 && s0 < 8) || (s0 >= 12 && s0 < 17)) {
          maxBurstDelta = Math.max(
            maxBurstDelta,
            sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) + (sample.rpms.aerodeck ?? 0) - baseRpm,
          );
        }
      }
      expect(maxBurstDelta).toBeLessThan(150);

      const combined = { ...warmIdle, ...WORKLOAD_PRESETS.combined };
      const cdSolver = new B4CFDSolver(combined);
      for (let t = 0; t < 35; t++) cdSolver.step(combined, 1, { fluidSubsteps: 1 });
      let leakDetected = false;
      for (let t = 0; t < 50; t++) {
        const m = cdSolver.step(warmIdle, 0.5, { fluidSubsteps: 1 });
        if (coolingPerformance(m, 32, warmIdle.faults).issues.some((i) => i.id === 'idle-fallback-leak')) {
          leakDetected = true;
        }
      }
      expect(leakDetected).toBe(false);
    },
  );

  it.each(ALL_INTAKE_IDS)('meets full 25 C benchmark targets for %s', async (profileId) => {
    await loadRegisteredProfiles();
    const [fullRes] = runBenchmark(
      {
        inputs: {
          profileId,
          ambientC: 25,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: DEFAULT_UNCERTAINTIES,
          faults: DEFAULT_FAULTS,
        },
        profiles: [profileId],
        suiteId: 'full',
      },
      () => {},
      BENCHMARK_SUITES.full.stages,
    );

    const suiteScores: Record<string, number> = {};
    for (const { id, start, count } of SUITE_RANGES) {
      const stages = BENCHMARK_SUITES.full.stages.slice(start, start + count);
      const reads = fullRes.readings.slice(start, start + count);
      const weights = computeBenchmarkScoreWeights(stages);
      suiteScores[id] = reads.reduce((s, rd, idx) => s + rd.score * weights[idx], 0);
    }

    expect(fullRes.unsafeFallbackSec).toBe(0);
    expect(fullRes.fanStallSec).toBe(0);
    expect(fullRes.averageScore).toBeGreaterThan(79.0);
    expect(suiteScores.gamingMarathon).toBeGreaterThan(81.0);
    expect(suiteScores.gamingMarathon1080p).toBeGreaterThan(84.0);
    expect(suiteScores.gaming1080p).toBeGreaterThan(84.0);

    console.log(
      `\n=== BENCH ${profileId}: FULL=${fullRes.averageScore.toFixed(2)} [${fullRes.grade}] Over=${fullRes.overTargetSec.toFixed(1)}s Noise=${fullRes.noiseMeanDba.toFixed(1)}/${fullRes.noisePeakDba.toFixed(1)} dBA ===`,
      Object.fromEntries(Object.entries(suiteScores).map(([k, v]) => [k, v.toFixed(2)])),
    );
  });
});
