import { describe, expect, it } from 'vitest';
import { FanControlRuntime, PROFILES } from '@/lib/fanProfiles';
import {
  B4CFDSolver,
  DEFAULT_FAULTS,
  DEFAULT_UNCERTAINTIES,
  WORKLOAD_PRESETS,
} from '@/lib/physics/cfdSolver';
import { coolingPerformance } from '@/lib/physics/coolingComparison';
import { BENCHMARK_STAGES, BENCHMARK_SUITES, benchmarkSteps, rankBenchmark } from './benchmark';

const WARM_BASE = {
  ambientC: 35,
  profileId: 'beta3' as const,
  ...WORKLOAD_PRESETS.idle,
  gpuZeroRpm: true,
  uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: 0.1 },
  faults: { ...DEFAULT_FAULTS },
};

describe('0.1.0-beta.3 control and CFD improvements', () => {
  it('applies room-warming and dust pre-cooling without disturbing idle floors', () => {
    const rt = new FanControlRuntime();
    const beta3 = PROFILES.beta3;
    const clean = { ambientC: 25, dustBuildup: 0 };
    const hotDusty = { ambientC: 35, dustBuildup: 0.55 };

    const idleReadings = {
      cpu: 44, hotspot: 38, edge: 37, vram: 38, ssd: 40, dimm1: 39, dimm3: 39,
    };
    const idleClean = rt.step(beta3, idleReadings, 1, true, clean);
    const idleHot = rt.step(beta3, idleReadings, 1, true, hotDusty);
    expect(idleClean.radiator).toBe(28);
    expect(idleClean.top).toBe(18);
    expect(idleClean.bottom).toBe(20);
    expect(idleClean.pump).toBe(75);
    expect(idleHot.radiator).toBe(28);

    const loadReadings = {
      cpu: 68, hotspot: 76, edge: 64, vram: 66, ssd: 44, dimm1: 43, dimm3: 43,
    };
    const loadClean = rt.step(beta3, loadReadings, 1, true, clean);
    const loadHot = rt.step(beta3, loadReadings, 1, true, hotDusty);
    expect(loadHot.radiator).toBeGreaterThan(loadClean.radiator);
    expect(loadHot.pump).toBeGreaterThanOrEqual(loadClean.pump);
  });

  it('caps Top exhaust <= Radiator during CPU thermal load and CPU telemetry fallback', () => {
    const rt = new FanControlRuntime();
    const beta3 = PROFILES.beta3;
    const cpuHot = rt.step(
      beta3,
      { cpu: 92, hotspot: 45, edge: 42, vram: 42, ssd: 43, dimm1: 42, dimm3: 42 },
      1,
      true,
      { ambientC: 35, dustBuildup: 0.1 },
    );
    expect(cpuHot.radiator).toBe(100);
    expect(cpuHot.pump).toBe(100);
    expect(cpuHot.top).toBeLessThanOrEqual(60);
    expect(cpuHot.bottom).toBe(20);

    const cpuLost = rt.step(
      beta3,
      { cpu: null, hotspot: 42, edge: 40, vram: 40, ssd: 42, dimm1: 41, dimm3: 41 },
      1,
      true,
      { ambientC: 35, dustBuildup: 0.1 },
    );
    expect(cpuLost.radiator).toBe(100);
    expect(cpuLost.pump).toBe(100);
    expect(cpuLost.top).toBe(60);
  });

  it('eliminates Stage 2 burst overreaction and Stage 6 idle-fallback-leak at 35 C', () => {
    // 1. Warm idle -> Light desktop + 3 s +42 W CPU bursts (Stage 1 -> Stage 2)
    const burstSolver = new B4CFDSolver(WARM_BASE);
    for (let t = 0; t < 15 * 2; t++) {
      burstSolver.step(WARM_BASE, 0.5, { fluidSubsteps: 1 });
    }
    const light = { ...WARM_BASE, ...WORKLOAD_PRESETS.light };
    const burst = { ...light, faults: { ...light.faults, burstActive: true } };
    let baselineRpm = 0;
    let maxBurstDelta = 0;
    for (let tick = 0; tick < 20 * 4; tick++) {
      const s0 = tick * 0.25;
      const inBurst = (s0 >= 3 && s0 < 6) || (s0 >= 12 && s0 < 15);
      const prev = burstSolver.getMetrics();
      const sample = burstSolver.step(inBurst ? burst : light, 0.25, { fluidSubsteps: 1 });
      if (s0 === 3 || s0 === 12) {
        baselineRpm = prev.rpms.radiator + prev.rpms.top + (prev.rpms.bottom ?? 0);
      }
      if ((s0 >= 3 && s0 < 8) || (s0 >= 12 && s0 < 17)) {
        maxBurstDelta = Math.max(
          maxBurstDelta,
          sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) - baselineRpm,
        );
      }
    }
    expect(maxBurstDelta).toBeLessThan(150);

    // 2. Combined load -> Cooldown (Stage 5 -> Stage 6): shed exhaust & bottom cleanly without leak
    const combined = { ...WARM_BASE, ...WORKLOAD_PRESETS.combined };
    const cooldownSolver = new B4CFDSolver(combined);
    for (let t = 0; t < 35; t++) {
      cooldownSolver.step(combined, 1, { fluidSubsteps: 1 });
    }
    let leakDetected = false;
    for (let t = 0; t < 25 * 2; t++) {
      const m = cooldownSolver.step(WARM_BASE, 0.5, { fluidSubsteps: 1 });
      if (coolingPerformance(m, 35, WARM_BASE.faults).issues.some((i) => i.id === 'idle-fallback-leak')) {
        leakDetected = true;
      }
    }
    expect(leakDetected).toBe(false);
  }, 20_000);

  it.skipIf(!process.env.BETA3_BENCHMARK)('beats beta2 and all baseline profiles in Full diagnostic suite at 35 C', () => {
    const profiles = ['beta3', 'beta2', 'profileAlpha', 'alpha4', 'alpha3', 'main', 'average', 'basic', 'amateur'] as const;
    const steps = benchmarkSteps({
      inputs: WARM_BASE,
      profiles: [...profiles],
      suiteId: 'full',
    }, BENCHMARK_STAGES);
    let step = steps.next();
    while (!step.done) step = steps.next();
    const ranked = rankBenchmark(step.value);
    const beta3 = ranked.find((r) => r.profileId === 'beta3')!;
    const beta2 = ranked.find((r) => r.profileId === 'beta2')!;

    expect(ranked[0].profileId).toBe('beta3');
    expect(beta3.overTargetSec).toBeLessThan(beta2.overTargetSec);
    expect(beta3.averageScore).toBeGreaterThan(beta2.averageScore);
    expect(beta3.noiseMeanDba).toBeLessThan(beta2.noiseMeanDba);
    expect(beta3.dustIngressMg).toBeLessThan(beta2.dustIngressMg);
    expect(beta3.badFindings.some((i) => i.id === 'burst-overreaction')).toBe(false);
    expect(beta3.badFindings.some((i) => i.id === 'idle-fallback-leak')).toBe(false);
  });

  it.skipIf(!process.env.BETA3_BENCHMARK)('beats amateur and beta2 in Room warming and dust', () => {
    const steps = benchmarkSteps({
      inputs: {
        ambientC: 25,
        profileId: 'beta3',
        ...WORKLOAD_PRESETS.gaming4k,
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: 0 },
        faults: { ...DEFAULT_FAULTS },
      },
      profiles: ['beta3', 'beta2', 'amateur', 'alpha4'],
      suiteId: 'environment',
    }, BENCHMARK_SUITES.environment.stages);
    let step = steps.next();
    while (!step.done) step = steps.next();
    const ranked = rankBenchmark(step.value);
    expect(ranked[0].profileId).toBe('beta3');
  });
});
