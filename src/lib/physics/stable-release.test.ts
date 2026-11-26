import { describe, expect, it } from 'vitest';
import { ADRENALIN_GPU_CURVE, FanControlRuntime, PROFILES, gpuCurveDuty } from '@/lib/fanProfiles';
import {
  B4CFDSolver,
  DEFAULT_FAULTS,
  DEFAULT_UNCERTAINTIES,
  WORKLOAD_PRESETS,
} from '@/lib/physics/cfdSolver';
import { coolingPerformance } from '@/lib/physics/coolingComparison';

const WARM_IDLE = {
  ambientC: 35,
  profileId: 'stable' as const,
  ...WORKLOAD_PRESETS.idle,
  gpuZeroRpm: true,
  uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: 0 },
  faults: { ...DEFAULT_FAULTS },
};

describe('1.0.0 Stable & 1.0.0-lite releases', () => {
  it('distills stableLite to a compact <= 40-curve topology without losing Adrenalin or fallback coupling', () => {
    expect(PROFILES.stable.curves.length).toBe(70);
    expect(PROFILES.stableLite.curves.length).toBeLessThanOrEqual(40);
    expect(PROFILES.stableLite.curves.length).toBe(38);
    expect(ADRENALIN_GPU_CURVE.stable).toEqual([[45, 20], [65, 24], [77, 33], [86, 56], [95, 100]]);
    expect(ADRENALIN_GPU_CURVE.stableLite).toEqual(ADRENALIN_GPU_CURVE.stable);
    expect(gpuCurveDuty('stable', 77, true)).toBeCloseTo(33, 5);
    expect(gpuCurveDuty('stableLite', 86, true)).toBeCloseTo(56, 5);
  });

  it('keeps Top exhaust <= Radiator and positive pressure under CPU heat and faults for both stable and lite', () => {
    for (const prof of [PROFILES.stable, PROFILES.stableLite]) {
      const rt = new FanControlRuntime();
      const hotCpu = rt.step(
        prof,
        { cpu: 92, hotspot: 45, edge: 42, vram: 42, ssd: 43, dimm1: 42, dimm3: 42 },
        1,
        true,
        { ambientC: 35, dustBuildup: 0 },
      );
      expect(hotCpu.radiator).toBe(100);
      expect(hotCpu.pump).toBe(100);
      expect(hotCpu.top).toBeLessThanOrEqual(60);
      expect(hotCpu.bottom).toBe(20);
    }
  });

  it.each(['stable', 'stableLite'] as const)(
    'rejects Stage 2 CPU micro-bursts and avoids Stage 6 idle-fallback-leak (%s)',
    (profileId) => {
      const base = { ...WARM_IDLE, profileId };
      const burstSolver = new B4CFDSolver(base);
      for (let t = 0; t < 15 * 2; t++) {
        burstSolver.step(base, 0.5, { fluidSubsteps: 1 });
      }
      const light = { ...base, ...WORKLOAD_PRESETS.light };
      const pulse = { ...light, faults: { ...light.faults, burstActive: true } };
      let baselineRpm = 0;
      let maxBurstDelta = 0;
      for (let tick = 0; tick < 20 * 4; tick++) {
        const s0 = tick * 0.25;
        const inBurst = (s0 >= 3 && s0 < 6) || (s0 >= 12 && s0 < 15);
        const prev = burstSolver.getMetrics();
        const sample = burstSolver.step(inBurst ? pulse : light, 0.25, { fluidSubsteps: 1 });
        if (s0 === 3 || s0 === 12) baselineRpm = prev.rpms.radiator + prev.rpms.top + prev.rpms.bottom;
        if ((s0 >= 3 && s0 < 8) || (s0 >= 12 && s0 < 17)) {
          maxBurstDelta = Math.max(maxBurstDelta, sample.rpms.radiator + sample.rpms.top + sample.rpms.bottom - baselineRpm);
        }
      }
      expect(maxBurstDelta).toBeLessThan(150);

      const combined = { ...base, ...WORKLOAD_PRESETS.combined };
      const cdSolver = new B4CFDSolver(combined);
      for (let t = 0; t < 35; t++) cdSolver.step(combined, 1, { fluidSubsteps: 1 });
      let leakDetected = false;
      for (let t = 0; t < 25 * 2; t++) {
        const m = cdSolver.step(base, 0.5, { fluidSubsteps: 1 });
        if (coolingPerformance(m, 35, base.faults).issues.some((i) => i.id === 'idle-fallback-leak')) {
          leakDetected = true;
        }
      }
      expect(leakDetected).toBe(false);
    },
    30_000,
  );
});
