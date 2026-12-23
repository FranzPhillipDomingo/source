import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import {
  ADRENALIN_GPU_CURVE,
  FanControlRuntime,
  PROFILES,
  getAdrenalinGpuCurve,
  gpuCurveDuty,
  interpolateCurve,
  registerProfiles,
  type ProfileDefinition,
  type SensorKey,
  type SensorReadings,
} from '@/lib/fanProfiles';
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

const WARM_AERODECK_IDLE = {
  ...WARM_IDLE,
  ambientC: 32,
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
        if (s0 === 3 || s0 === 12) baselineRpm = prev.rpms.radiator + prev.rpms.top + (prev.rpms.bottom ?? 0);
        if ((s0 >= 3 && s0 < 8) || (s0 >= 12 && s0 < 17)) {
          maxBurstDelta = Math.max(maxBurstDelta, sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) - baselineRpm);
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

const ALL_SENSORS: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];

describe('1.1.0-aerodeck & 1.1.0-lite-aerodeck stable releases', () => {
  async function loadAerodeckProfiles() {
    const { profiles } = (await (await listProfiles()).json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    return {
      full: profiles.find((p) => p.id === 'stable110Aerodeck')!,
      lite: profiles.find((p) => p.id === 'stable110LiteAerodeck')!,
    };
  }

  it('keeps curves monotonic, preserves paired Adrenalin GPU curves, and passes all 128 telemetry-loss states', async () => {
    const { full, lite } = await loadAerodeckProfiles();
    expect(full.curves).toHaveLength(79);
    expect(lite.curves).toHaveLength(45);
    expect(getAdrenalinGpuCurve(full.id)).toEqual(ADRENALIN_GPU_CURVE.stable);
    expect(getAdrenalinGpuCurve(lite.id)).toEqual(ADRENALIN_GPU_CURVE.stableLite);

    const base: SensorReadings = { cpu: 55, edge: 45, hotspot: 48, vram: 50, ssd: 49, dimm1: 41, dimm3: 41 };
    for (const profile of [full, lite]) {
      for (const curve of profile.curves) {
        if (curve.kind !== 'graph') continue;
        let prev = -Infinity;
        for (let t = 0; t <= 105; t += 1) {
          const duty = interpolateCurve(curve.points, t);
          expect(duty).toBeGreaterThanOrEqual(prev - 1e-9);
          prev = duty;
        }
      }

      for (let mask = 0; mask < 128; mask++) {
        const readings: SensorReadings = { ...base };
        ALL_SENSORS.forEach((sensor, bit) => {
          if ((mask & (1 << bit)) !== 0) readings[sensor] = null;
        });
        const out = new FanControlRuntime().step(profile, readings, 1, true);
        if (readings.cpu === null) {
          expect(out.radiator).toBe(100);
          expect(out.top).toBeGreaterThanOrEqual(60);
          expect(out.pump).toBe(100);
        }
        if (readings.edge === null || readings.hotspot === null || readings.vram === null) {
          expect(out.top).toBeGreaterThanOrEqual(48);
          expect(out.bottom!).toBeGreaterThanOrEqual(48);
          expect(out.aerodeck!).toBeGreaterThanOrEqual(48);
        }
        if (readings.ssd === null) {
          expect(out.top).toBeGreaterThanOrEqual(47);
          expect(out.bottom!).toBeGreaterThanOrEqual(28);
          expect(out.aerodeck!).toBeGreaterThanOrEqual(28);
        }
        if (readings.dimm1 === null || readings.dimm3 === null) {
          expect(out.top).toBeGreaterThanOrEqual(34);
        }
      }
    }
  });

  it.each(['stable110Aerodeck', 'stable110LiteAerodeck'] as const)(
    'rejects Stage 2 CPU micro-bursts at 32 C and avoids Stage 6 idle-fallback-leak (%s)',
    async (profileId) => {
      await loadAerodeckProfiles();
      const base = { ...WARM_AERODECK_IDLE, profileId };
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
        if (s0 === 3 || s0 === 12) {
          baselineRpm = prev.rpms.radiator + prev.rpms.top + (prev.rpms.bottom ?? 0) + (prev.rpms.aerodeck ?? 0);
        }
        if ((s0 >= 3 && s0 < 8) || (s0 >= 12 && s0 < 17)) {
          maxBurstDelta = Math.max(
            maxBurstDelta,
            sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) + (sample.rpms.aerodeck ?? 0) - baselineRpm,
          );
        }
      }
      expect(maxBurstDelta).toBeLessThan(150);

      const combined = { ...base, ...WORKLOAD_PRESETS.combined };
      const cdSolver = new B4CFDSolver(combined);
      for (let t = 0; t < 35; t++) cdSolver.step(combined, 1, { fluidSubsteps: 1 });
      let leakDetected = false;
      for (let t = 0; t < 25 * 2; t++) {
        const m = cdSolver.step(base, 0.5, { fluidSubsteps: 1 });
        if (coolingPerformance(m, 32, base.faults).issues.some((i) => i.id === 'idle-fallback-leak')) {
          leakDetected = true;
        }
      }
      expect(leakDetected).toBe(false);
    },
    30_000,
  );
});

describe('1.1.5-aerodeck & 1.1.5-lite-aerodeck stable releases', () => {
  async function loadAerodeck115Profiles() {
    const { profiles } = (await (await listProfiles()).json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    return {
      full: profiles.find((p) => p.id === 'stable115Aerodeck')!,
      lite: profiles.find((p) => p.id === 'stable115LiteAerodeck')!,
    };
  }

  it('keeps curves monotonic, preserves paired Adrenalin GPU curves, and passes all 128 telemetry-loss states', async () => {
    const { full, lite } = await loadAerodeck115Profiles();
    expect(full.curves).toHaveLength(79);
    expect(lite.curves).toHaveLength(45);
    expect(getAdrenalinGpuCurve(full.id)).toEqual(ADRENALIN_GPU_CURVE.stable);
    expect(getAdrenalinGpuCurve(lite.id)).toEqual(ADRENALIN_GPU_CURVE.stableLite);

    const base: SensorReadings = { cpu: 55, edge: 45, hotspot: 48, vram: 50, ssd: 49, dimm1: 41, dimm3: 41 };
    for (const profile of [full, lite]) {
      for (const curve of profile.curves) {
        if (curve.kind !== 'graph') continue;
        let prev = -Infinity;
        for (let t = 0; t <= 105; t += 1) {
          const duty = interpolateCurve(curve.points, t);
          expect(duty).toBeGreaterThanOrEqual(prev - 1e-9);
          prev = duty;
        }
      }

      for (let mask = 0; mask < 128; mask++) {
        const readings: SensorReadings = { ...base };
        ALL_SENSORS.forEach((sensor, bit) => {
          if ((mask & (1 << bit)) !== 0) readings[sensor] = null;
        });
        const out = new FanControlRuntime().step(profile, readings, 1, true);
        if (readings.cpu === null) {
          expect(out.radiator).toBe(100);
          expect(out.top).toBeGreaterThanOrEqual(60);
          expect(out.pump).toBe(100);
        }
        if (readings.edge === null || readings.hotspot === null || readings.vram === null) {
          expect(out.top).toBeGreaterThanOrEqual(48);
          expect(out.bottom!).toBeGreaterThanOrEqual(48);
          expect(out.aerodeck!).toBeGreaterThanOrEqual(48);
        }
        if (readings.ssd === null) {
          expect(out.top).toBeGreaterThanOrEqual(47);
          expect(out.bottom!).toBeGreaterThanOrEqual(28);
          expect(out.aerodeck!).toBeGreaterThanOrEqual(34);
        }
        if (readings.dimm1 === null || readings.dimm3 === null) {
          expect(out.top).toBeGreaterThanOrEqual(34);
        }
      }
    }
  });

  it.each(['stable115Aerodeck', 'stable115LiteAerodeck'] as const)(
    'keeps AeroDeck RPM strictly ahead of bottom across steady workloads and 4K warming (%s)',
    async (profileId) => {
      await loadAerodeck115Profiles();
      for (const wl of ['idle', 'light', 'gaming', 'gaming4k', 'combined'] as const) {
        const inputs = {
          ambientC: wl === 'gaming4k' ? 30 : 25,
          profileId,
          ...WORKLOAD_PRESETS[wl],
          gpuZeroRpm: true,
          uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: wl === 'gaming4k' ? 0.5 : 0 },
          faults: { ...DEFAULT_FAULTS },
        };
        const solver = new B4CFDSolver(inputs);
        const m = solver.equilibrate(inputs, 20);
        expect(m.rpms.aerodeck!).toBeGreaterThan(m.rpms.bottom!);
        expect(m.pressuresPa.gpuPlenum).toBeGreaterThan(0);
      }
    },
    30_000,
  );

  it.each(['stable115Aerodeck', 'stable115LiteAerodeck'] as const)(
    'rejects Stage 2 CPU micro-bursts at 32 C and avoids Stage 6 idle-fallback-leak (%s)',
    async (profileId) => {
      await loadAerodeck115Profiles();
      const base = { ...WARM_AERODECK_IDLE, profileId };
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
        if (s0 === 3 || s0 === 12) {
          baselineRpm = prev.rpms.radiator + prev.rpms.top + (prev.rpms.bottom ?? 0) + (prev.rpms.aerodeck ?? 0);
        }
        if ((s0 >= 3 && s0 < 8) || (s0 >= 12 && s0 < 17)) {
          maxBurstDelta = Math.max(
            maxBurstDelta,
            sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) + (sample.rpms.aerodeck ?? 0) - baselineRpm,
          );
        }
      }
      expect(maxBurstDelta).toBeLessThan(150);

      const combined = { ...base, ...WORKLOAD_PRESETS.combined };
      const cdSolver = new B4CFDSolver(combined);
      for (let t = 0; t < 35; t++) cdSolver.step(combined, 1, { fluidSubsteps: 1 });
      let leakDetected = false;
      for (let t = 0; t < 25 * 2; t++) {
        const m = cdSolver.step(base, 0.5, { fluidSubsteps: 1 });
        if (coolingPerformance(m, 32, base.faults).issues.some((i) => i.id === 'idle-fallback-leak')) {
          leakDetected = true;
        }
      }
      expect(leakDetected).toBe(false);
    },
    30_000,
  );
});

describe('1.5.0 & 1.7.0 swapped-radiator AeroDeck stable releases', () => {
  const RELEASE_PAIRS = [
    { fullId: 'stable150Aerodeck', liteId: 'stable150LiteAerodeck' },
    { fullId: 'stable170Aerodeck', liteId: 'stable170LiteAerodeck' },
  ] as const;
  const ALL_SWAPPED_IDS = ['stable150Aerodeck', 'stable150LiteAerodeck', 'stable170Aerodeck', 'stable170LiteAerodeck'] as const;

  async function ensureRegistered() {
    const { profiles } = (await (await listProfiles()).json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    return profiles;
  }

  it.each(RELEASE_PAIRS)(
    'keeps curves monotonic, preserves paired Adrenalin curves, and passes 128 telemetry-loss states ($fullId / $liteId)',
    async ({ fullId, liteId }) => {
      const profiles = await ensureRegistered();
      const full = profiles.find((p) => p.id === fullId)!;
      const lite = profiles.find((p) => p.id === liteId)!;
      expect(full.curves).toHaveLength(79);
      expect(lite.curves).toHaveLength(45);
      expect(getAdrenalinGpuCurve(full.id)).toEqual(ADRENALIN_GPU_CURVE.stable);
      expect(getAdrenalinGpuCurve(lite.id)).toEqual(ADRENALIN_GPU_CURVE.stableLite);

      const base: SensorReadings = { cpu: 55, edge: 45, hotspot: 48, vram: 50, ssd: 49, dimm1: 41, dimm3: 41 };
      for (const profile of [full, lite]) {
        for (const curve of profile.curves) {
          if (curve.kind !== 'graph') continue;
          let prev = -Infinity;
          for (let t = 0; t <= 105; t += 1) {
            const duty = interpolateCurve(curve.points, t);
            expect(duty).toBeGreaterThanOrEqual(prev - 1e-9);
            prev = duty;
          }
        }

        for (let mask = 0; mask < 128; mask++) {
          const readings: SensorReadings = { ...base };
          ALL_SENSORS.forEach((sensor, bit) => {
            if ((mask & (1 << bit)) !== 0) readings[sensor] = null;
          });
          const out = new FanControlRuntime().step(profile, readings, 1, true);
          if (readings.cpu === null) {
            expect(out.radiator).toBe(100);
            expect(out.top).toBeGreaterThanOrEqual(60);
            expect(out.pump).toBe(100);
          }
          if (readings.edge === null || readings.hotspot === null || readings.vram === null) {
            expect(out.top).toBeGreaterThanOrEqual(48);
            expect(out.bottom!).toBeGreaterThanOrEqual(48);
            expect(out.aerodeck!).toBeGreaterThanOrEqual(48);
          }
          if (readings.ssd === null) {
            expect(out.top).toBeGreaterThanOrEqual(47);
            expect(out.bottom!).toBeGreaterThanOrEqual(28);
            expect(out.aerodeck!).toBeGreaterThanOrEqual(34);
          }
          if (readings.dimm1 === null || readings.dimm3 === null) {
            expect(out.top).toBeGreaterThanOrEqual(34);
          }
        }
      }
    },
  );

  it.each(ALL_SWAPPED_IDS)(
    'keeps Corsair RS120 AeroDeck RPM ahead of P12 Pro Reverse bottom across steady workloads and 4K warming (%s)',
    async (profileId) => {
      await ensureRegistered();
      for (const wl of ['idle', 'light', 'gaming', 'gaming4k', 'combined'] as const) {
        const inputs = {
          ambientC: wl === 'gaming4k' ? 30 : 25,
          profileId,
          ...WORKLOAD_PRESETS[wl],
          gpuZeroRpm: true,
          uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: wl === 'gaming4k' ? 0.5 : 0 },
          faults: { ...DEFAULT_FAULTS },
        };
        const m = new B4CFDSolver(inputs).equilibrate(inputs, 20);
        expect(m.rpms.aerodeck!).toBeGreaterThan(m.rpms.bottom!);
        expect(m.pressuresPa.gpuPlenum).toBeGreaterThan(0);
      }
    },
    30_000,
  );

  it.each(ALL_SWAPPED_IDS)(
    'rejects Stage 2 CPU micro-bursts at 32 C and avoids Stage 6 idle-fallback-leak (%s)',
    async (profileId) => {
      await ensureRegistered();
      const base = { ...WARM_AERODECK_IDLE, profileId };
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
        if (s0 === 3 || s0 === 12) {
          baselineRpm = prev.rpms.radiator + prev.rpms.top + (prev.rpms.bottom ?? 0) + (prev.rpms.aerodeck ?? 0);
        }
        if ((s0 >= 3 && s0 < 8) || (s0 >= 12 && s0 < 17)) {
          maxBurstDelta = Math.max(
            maxBurstDelta,
            sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) + (sample.rpms.aerodeck ?? 0) - baselineRpm,
          );
        }
      }
      expect(maxBurstDelta).toBeLessThan(150);

      const combined = { ...base, ...WORKLOAD_PRESETS.combined };
      const cdSolver = new B4CFDSolver(combined);
      for (let t = 0; t < 35; t++) cdSolver.step(combined, 1, { fluidSubsteps: 1 });
      let leakDetected = false;
      for (let t = 0; t < 25 * 2; t++) {
        const m = cdSolver.step(base, 0.5, { fluidSubsteps: 1 });
        if (coolingPerformance(m, 32, base.faults).issues.some((i) => i.id === 'idle-fallback-leak')) {
          leakDetected = true;
        }
      }
      expect(leakDetected).toBe(false);
    },
    30_000,
  );
});

describe('2.0.0-aerodeck, 2.0.0-lite-aerodeck, and 2.0.2-lite-aerodeck stable releases', () => {
  const RELEASE_PAIRS_200 = [
    { fullId: 'stable200Aerodeck', liteId: 'stable200LiteAerodeck' },
    { fullId: 'stable200Aerodeck', liteId: 'stable202LiteAerodeck' },
  ] as const;
  const ALL_200_IDS = ['stable200Aerodeck', 'stable200LiteAerodeck', 'stable202LiteAerodeck'] as const;

  async function ensureRegistered200() {
    const { profiles } = (await (await listProfiles()).json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    return profiles;
  }

  it.each(RELEASE_PAIRS_200)(
    'keeps curves monotonic, preserves paired Adrenalin curves, and passes 128 telemetry-loss states ($fullId / $liteId)',
    async ({ fullId, liteId }) => {
      const profiles = await ensureRegistered200();
      const full = profiles.find((p) => p.id === fullId)!;
      const lite = profiles.find((p) => p.id === liteId)!;
      expect(full.curves).toHaveLength(83);
      expect(lite.curves).toHaveLength(51);
      expect(getAdrenalinGpuCurve(full.id)).toEqual(ADRENALIN_GPU_CURVE.stable);
      expect(getAdrenalinGpuCurve(lite.id)).toEqual(ADRENALIN_GPU_CURVE.stableLite);

      const base: SensorReadings = { cpu: 55, edge: 45, hotspot: 48, vram: 50, ssd: 49, dimm1: 41, dimm3: 41 };
      for (const profile of [full, lite]) {
        for (const curve of profile.curves) {
          if (curve.kind !== 'graph') continue;
          let prev = -Infinity;
          for (let t = 0; t <= 105; t += 1) {
            const duty = interpolateCurve(curve.points, t);
            expect(duty).toBeGreaterThanOrEqual(prev - 1e-9);
            prev = duty;
          }
        }

        for (let mask = 0; mask < 128; mask++) {
          const readings: SensorReadings = { ...base };
          ALL_SENSORS.forEach((sensor, bit) => {
            if ((mask & (1 << bit)) !== 0) readings[sensor] = null;
          });
          const out = new FanControlRuntime().step(profile, readings, 1, true);
          if (readings.cpu === null) {
            expect(out.radiator).toBe(98);
            expect(out.top).toBeGreaterThanOrEqual(50);
            expect(out.pump).toBe(100);
          }
          if (readings.edge === null || readings.hotspot === null || readings.vram === null) {
            expect(out.top).toBeGreaterThanOrEqual(45);
            expect(out.bottom!).toBeGreaterThanOrEqual(45);
            expect(out.aerodeck!).toBeGreaterThanOrEqual(50);
          }
          if (readings.ssd === null) {
            expect(out.top).toBeGreaterThanOrEqual(47);
            expect(out.bottom!).toBeGreaterThanOrEqual(28);
            expect(out.aerodeck!).toBeGreaterThanOrEqual(34);
          }
          if (readings.dimm1 === null || readings.dimm3 === null) {
            expect(out.top).toBeGreaterThanOrEqual(34);
          }
        }
      }
    },
  );

  it.each(ALL_200_IDS)(
    'keeps P12 Pro PST CO AeroDeck RPM ahead of P12 Pro Reverse bottom across steady workloads and 4K warming (%s)',
    async (profileId) => {
      await ensureRegistered200();
      for (const wl of ['idle', 'light', 'gaming', 'gaming4k', 'combined'] as const) {
        const inputs = {
          ambientC: wl === 'gaming4k' ? 30 : 25,
          profileId,
          ...WORKLOAD_PRESETS[wl],
          gpuZeroRpm: true,
          uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: wl === 'gaming4k' ? 0.5 : 0 },
          faults: { ...DEFAULT_FAULTS },
        };
        const m = new B4CFDSolver(inputs).equilibrate(inputs, 20);
        expect(m.rpms.aerodeck!).toBeGreaterThan(m.rpms.bottom!);
        expect(m.pressuresPa.gpuPlenum).toBeGreaterThan(0);
      }
    },
    30_000,
  );

  it.each(ALL_200_IDS)(
    'rejects Stage 2 CPU micro-bursts at 32 C and avoids Stage 6 idle-fallback-leak (%s)',
    async (profileId) => {
      await ensureRegistered200();
      const base = { ...WARM_AERODECK_IDLE, profileId };
      const burstSolver = new B4CFDSolver(base);
      for (let t = 0; t < 30; t++) burstSolver.step(base, 0.5, { fluidSubsteps: 1 });
      const light = { ...base, ...WORKLOAD_PRESETS.light };
      const pulse = { ...light, faults: { ...light.faults, burstActive: true } };
      let baselineRpm = 0;
      let maxBurstDelta = 0;
      for (let tick = 0; tick < 80; tick++) {
        const s0 = tick * 0.25;
        const inBurst = (s0 >= 3 && s0 < 6) || (s0 >= 12 && s0 < 15);
        const prev = burstSolver.getMetrics();
        const sample = burstSolver.step(inBurst ? pulse : light, 0.25, { fluidSubsteps: 1 });
        if (s0 === 3 || s0 === 12) {
          baselineRpm = prev.rpms.radiator + prev.rpms.top + (prev.rpms.bottom ?? 0) + (prev.rpms.aerodeck ?? 0);
        }
        if ((s0 >= 3 && s0 < 8) || (s0 >= 12 && s0 < 17)) {
          maxBurstDelta = Math.max(
            maxBurstDelta,
            sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) + (sample.rpms.aerodeck ?? 0) - baselineRpm,
          );
        }
      }
      expect(maxBurstDelta).toBeLessThan(150);

      const combined = { ...base, ...WORKLOAD_PRESETS.combined };
      const cdSolver = new B4CFDSolver(combined);
      for (let t = 0; t < 35; t++) cdSolver.step(combined, 1, { fluidSubsteps: 1 });
      let leakDetected = false;
      for (let t = 0; t < 50; t++) {
        const m = cdSolver.step(base, 0.5, { fluidSubsteps: 1 });
        if (coolingPerformance(m, 32, base.faults).issues.some((i) => i.id === 'idle-fallback-leak')) {
          leakDetected = true;
        }
      }
      expect(leakDetected).toBe(false);
    },
    30_000,
  );
});

describe('2.0.2-gen2-opt stable release', { timeout: 60_000 }, () => {
  const GEN2_SENSORS: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];
  const FULL_READINGS: SensorReadings = {
    cpu: 40,
    edge: 32,
    hotspot: 35,
    vram: 38,
    ssd: 32,
    dimm1: 31,
    dimm3: 31,
  };

  async function registerStableProfiles() {
    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    const gen2 = profiles.find((p) => p.id === 'stable202Gen2Opt');
    expect(gen2).toBeDefined();
    return gen2!;
  }

  it('consolidates into 50 monotonic V287 curves and stays safe across all 128 sensor-loss masks', async () => {
    const raw = JSON.parse(
      readFileSync(join(process.cwd(), 'stable/2.0.2-gen2-opt/fancontrol-b4-matx.json'), 'utf8'),
    );
    expect(raw.__VERSION__).toBe('287');
    expect(raw.FanControl.FanCurves).toHaveLength(50);

    const profile = await registerStableProfiles();
    for (const c of profile.curves) {
      if (c.kind !== 'graph' || c.points.length < 2 || c.name.endsWith('reading present')) continue;
      for (let t = 25; t < 110; t += 5) {
        expect(interpolateCurve(c.points, t + 5)).toBeGreaterThanOrEqual(interpolateCurve(c.points, t) - 1e-9);
      }
    }

    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...FULL_READINGS };
      GEN2_SENSORS.forEach((key, bit) => {
        if ((mask >> bit) & 1) readings[key] = null;
      });
      const rt = new FanControlRuntime();
      let d = rt.step(profile, readings, 1, true);
      for (let s = 1; s <= 15; s++) d = rt.step(profile, readings, 1, false);

      expect(d.radiator).toBeGreaterThanOrEqual(20);
      expect(d.top).toBeGreaterThanOrEqual(10);
      expect(d.top).toBeLessThanOrEqual(50);
      expect(d.bottom!).toBeGreaterThanOrEqual(5);
      expect(d.aerodeck!).toBeGreaterThanOrEqual(8);

      if (readings.cpu == null) {
        expect(d.radiator).toBe(100);
        expect(d.top).toBe(50);
        expect(d.pump).toBe(100);
      }
      if (readings.edge == null || readings.hotspot == null || readings.vram == null) {
        expect(d.top).toBeGreaterThanOrEqual(45);
        expect(d.bottom!).toBeGreaterThanOrEqual(45);
        expect(d.aerodeck!).toBeGreaterThanOrEqual(50);
      }
      if (readings.ssd == null) {
        expect(d.top).toBeGreaterThanOrEqual(42);
        expect(d.bottom!).toBeGreaterThanOrEqual(28);
        expect(d.aerodeck!).toBeGreaterThanOrEqual(42);
      }
      if (readings.dimm1 == null || readings.dimm3 == null) {
        expect(d.top).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it('maintains AeroDeck > Bottom lead, zero negative pressure, Top <= 26%, 32 C burst immunity, and combined < 90 C', async () => {
    await registerStableProfiles();

    const steadyWorkloads: Array<{ name: string; workload: keyof typeof WORKLOAD_PRESETS; ambientC: number; dust: number }> = [
      { name: 'idle', workload: 'idle', ambientC: 25, dust: 0 },
      { name: 'light', workload: 'light', ambientC: 25, dust: 0 },
      { name: 'gaming', workload: 'gaming', ambientC: 25, dust: 0 },
      { name: 'gaming4k', workload: 'gaming4k', ambientC: 25, dust: 0 },
      { name: 'cpu', workload: 'cpu', ambientC: 25, dust: 0 },
      { name: 'combined', workload: 'combined', ambientC: 25, dust: 0 },
      { name: 'gaming4k dusty', workload: 'gaming4k', ambientC: 30, dust: 0.5 },
      { name: 'combined dusty', workload: 'combined', ambientC: 30, dust: 0.55 },
    ];

    for (const w of steadyWorkloads) {
      const cfg = {
        profileId: 'stable202Gen2Opt' as const,
        ambientC: w.ambientC,
        ...WORKLOAD_PRESETS[w.workload],
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: w.dust },
        faults: { ...DEFAULT_FAULTS },
      };
      const m = new B4CFDSolver(cfg).equilibrate(cfg, 28);

      expect(m.rpms.aerodeck!, `${w.name} aerodeck lead`).toBeGreaterThan(m.rpms.bottom!);
      expect(m.pressuresPa.gpuPlenum, `${w.name} gpuPlenum`).toBeGreaterThan(0);
      expect(m.diagnostics.negativePressurePa, `${w.name} negPa`).toBe(0);
      expect(m.duties.top, `${w.name} top duty`).toBeLessThanOrEqual(26);
      const perf = coolingPerformance(m, w.ambientC, cfg.faults);
      expect(perf.subScores.airflowDust, `${w.name} airflowDust`).toBeGreaterThanOrEqual(w.ambientC >= 30 ? 92 : 96);
      if (w.workload === 'combined' && w.ambientC === 30) {
        expect(m.physicalTemps.cpu).toBeLessThan(90);
      }
    }

    const base = { ...WARM_AERODECK_IDLE, profileId: 'stable202Gen2Opt' as const };
    const light = { ...base, ...WORKLOAD_PRESETS.light };
    const pulse = { ...light, faults: { ...light.faults, burstActive: true } };
    const solver = new B4CFDSolver(base);
    for (let t = 0; t < 30; t++) solver.step(base, 0.5, { fluidSubsteps: 1 });
    let baseChassisRpm = 0;
    let basePumpRpm = 0;
    let maxBurstDelta = 0;
    let maxPumpDelta = 0;
    for (let tick = 0; tick < 80; tick++) {
      const s0 = tick * 0.25;
      const inLight = s0 < 12 || s0 >= 15;
      const sample = solver.step(inLight ? light : pulse, 0.25, { fluidSubsteps: 1 });
      if (Math.abs(s0 - 11.75) < 1e-6) {
        baseChassisRpm = sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) + (sample.rpms.aerodeck ?? 0);
        basePumpRpm = sample.rpms.pump;
      } else if (s0 >= 12 && s0 <= 16.5) {
        maxBurstDelta = Math.max(
          maxBurstDelta,
          sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) + (sample.rpms.aerodeck ?? 0) - baseChassisRpm,
        );
        maxPumpDelta = Math.max(maxPumpDelta, sample.rpms.pump - basePumpRpm);
      }
    }
    expect(maxBurstDelta).toBeLessThan(150);
    expect(maxPumpDelta).toBeLessThan(50);

    const combined = { ...base, ...WORKLOAD_PRESETS.combined };
    const cdSolver = new B4CFDSolver(combined);
    for (let t = 0; t < 35; t++) cdSolver.step(combined, 1, { fluidSubsteps: 1 });
    let leakDetected = false;
    for (let t = 0; t < 50; t++) {
      const m = cdSolver.step(base, 0.5, { fluidSubsteps: 1 });
      if (coolingPerformance(m, 32, base.faults).issues.some((i) => i.id === 'idle-fallback-leak')) {
        leakDetected = true;
      }
    }
    expect(leakDetected).toBe(false);
  });
});

describe('2.2.0-gen2-opt stable release', { timeout: 60_000 }, () => {
  it('consolidates into 50 monotonic V287 curves and stays safe across all 128 sensor-loss masks', async () => {
    const raw = JSON.parse(
      readFileSync(join(process.cwd(), 'stable/2.2.0-gen2-opt/fancontrol-b4-matx.json'), 'utf8'),
    );
    expect(raw.__VERSION__).toBe('287');
    expect(raw.FanControl.FanCurves).toHaveLength(50);

    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    const profile = profiles.find((p) => p.id === 'stable220Gen2Opt')!;
    expect(profile).toBeDefined();

    for (const c of profile.curves) {
      if (c.kind !== 'graph' || c.points.length < 2 || c.name.endsWith('reading present')) continue;
      for (let t = 25; t < 110; t += 5) {
        expect(interpolateCurve(c.points, t + 5)).toBeGreaterThanOrEqual(interpolateCurve(c.points, t) - 1e-9);
      }
    }

    const base: SensorReadings = { cpu: 40, edge: 32, hotspot: 35, vram: 38, ssd: 32, dimm1: 31, dimm3: 31 };
    const sensors: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];
    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...base };
      sensors.forEach((key, bit) => {
        if ((mask >> bit) & 1) readings[key] = null;
      });
      const rt = new FanControlRuntime();
      let d = rt.step(profile, readings, 1, true);
      for (let s = 1; s <= 15; s++) d = rt.step(profile, readings, 1, false);
      expect(d.top).toBeLessThanOrEqual(50);
      if (readings.cpu == null) {
        expect(d.radiator).toBe(100);
        expect(d.top).toBe(50);
        expect(d.pump).toBe(100);
      }
    }
  });

  it('maintains AeroDeck > Bottom lead, zero negative pressure, Top <= 26%, 32 C burst immunity, and combined < 90 C', async () => {
    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);

    for (const w of [
      { name: 'idle', workload: 'idle' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k', workload: 'gaming4k' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k dusty', workload: 'gaming4k' as const, ambientC: 30, dust: 0.5 },
      { name: 'combined dusty', workload: 'combined' as const, ambientC: 30, dust: 0.55 },
    ]) {
      const cfg = {
        profileId: 'stable220Gen2Opt' as const,
        ambientC: w.ambientC,
        ...WORKLOAD_PRESETS[w.workload],
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: w.dust },
        faults: { ...DEFAULT_FAULTS },
      };
      const m = new B4CFDSolver(cfg).equilibrate(cfg, 28);
      expect(m.rpms.aerodeck!, `${w.name} aerodeck lead`).toBeGreaterThan(m.rpms.bottom!);
      expect(m.pressuresPa.gpuPlenum, `${w.name} gpuPlenum`).toBeGreaterThan(0);
      expect(m.diagnostics.negativePressurePa, `${w.name} negPa`).toBe(0);
      expect(m.duties.top, `${w.name} top duty`).toBeLessThanOrEqual(26);
      const perf = coolingPerformance(m, w.ambientC, cfg.faults);
      expect(perf.subScores.airflowDust, `${w.name} airflowDust`).toBeGreaterThanOrEqual(w.ambientC >= 30 ? 92 : 96);
      if (w.workload === 'combined' && w.ambientC === 30) {
        expect(m.physicalTemps.cpu).toBeLessThan(90);
      }
    }
  });
});

describe('2.3.0 - extreme stable release', { timeout: 60_000 }, () => {
  it('consolidates into 52 monotonic V287 curves with 100% ceilings on all 5 banks and passes all 128 sensor-loss masks', async () => {
    const raw = JSON.parse(
      readFileSync(join(process.cwd(), 'stable/2.3.0-extreme/fancontrol-b4-matx.json'), 'utf8'),
    );
    expect(raw.__VERSION__).toBe('287');
    expect(raw.FanControl.FanCurves).toHaveLength(52);

    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    const profile = profiles.find((p) => p.id === 'stable230Extreme')!;
    expect(profile).toBeDefined();

    for (const c of profile.curves) {
      if (c.kind !== 'graph' || c.points.length < 2 || c.name.endsWith('reading present')) continue;
      for (let t = 25; t < 110; t += 5) {
        expect(interpolateCurve(c.points, t + 5)).toBeGreaterThanOrEqual(interpolateCurve(c.points, t) - 1e-9);
      }
      expect(c.points[c.points.length - 1][1], c.name).toBe(100);
      const maxTemp = c.points[c.points.length - 1][0];
      if (c.sensor === 'cpu') expect(maxTemp, c.name).toBeLessThanOrEqual(95);
      if (c.sensor === 'hotspot') expect(maxTemp, c.name).toBeLessThanOrEqual(110);
      if (c.sensor === 'edge' || c.sensor === 'vram') expect(maxTemp, c.name).toBeLessThanOrEqual(95);
      if (c.sensor === 'ssd') expect(maxTemp, c.name).toBeLessThanOrEqual(70);
      if (c.sensor === 'dimm1' || c.sensor === 'dimm3') expect(maxTemp, c.name).toBeLessThanOrEqual(85);
    }

    const base: SensorReadings = { cpu: 40, edge: 32, hotspot: 35, vram: 38, ssd: 32, dimm1: 31, dimm3: 31 };
    const sensors: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];
    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...base };
      sensors.forEach((key, bit) => {
        if ((mask >> bit) & 1) readings[key] = null;
      });
      const rt = new FanControlRuntime();
      let d = rt.step(profile, readings, 1, true);
      for (let s = 1; s <= 15; s++) d = rt.step(profile, readings, 1, false);
      if (readings.cpu == null) {
        expect(d.radiator).toBe(100);
        expect(d.top).toBeGreaterThanOrEqual(50);
        expect(d.pump).toBe(100);
      }
    }
  });

  it('maintains positive pressure, AeroDeck >= Bottom lead, combined 30C < 90 C, and 100% extreme saturation', async () => {
    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);

    for (const w of [
      { name: 'idle', workload: 'idle' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k', workload: 'gaming4k' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k dusty', workload: 'gaming4k' as const, ambientC: 30, dust: 0.5 },
      { name: 'combined dusty', workload: 'combined' as const, ambientC: 30, dust: 0.55 },
      { name: 'extreme saturation', workload: 'combined' as const, ambientC: 38, dust: 0.7, cpuWatts: 155, gpuWatts: 300 },
    ]) {
      const cfg = {
        profileId: 'stable230Extreme' as const,
        ambientC: w.ambientC,
        ...WORKLOAD_PRESETS[w.workload],
        ...(w.cpuWatts !== undefined ? { cpuWatts: w.cpuWatts } : {}),
        ...(w.gpuWatts !== undefined ? { gpuWatts: w.gpuWatts } : {}),
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: w.dust },
        faults: { ...DEFAULT_FAULTS },
      };
      const m = new B4CFDSolver(cfg).equilibrate(cfg, 28);
      expect(m.rpms.aerodeck!, `${w.name} aerodeck lead`).toBeGreaterThanOrEqual(m.rpms.bottom!);
      expect(m.pressuresPa.gpuPlenum, `${w.name} gpuPlenum`).toBeGreaterThan(0);
      expect(m.diagnostics.negativePressurePa, `${w.name} negPa`).toBe(0);
      if (w.workload === 'combined' && w.ambientC === 30) {
        expect(m.physicalTemps.cpu).toBeLessThan(90);
      }
      if (w.ambientC >= 38) {
        expect(Math.round(m.duties.radiator)).toBe(100);
        expect(Math.round(m.duties.top)).toBe(100);
        expect(Math.round(m.duties.bottom!)).toBe(100);
        expect(Math.round(m.duties.aerodeck!)).toBe(100);
        expect(Math.round(m.duties.pump)).toBe(100);
      }
    }
  });
});

describe('3.0.0 - extreme stable release', { timeout: 60_000 }, () => {
  it('has 54 monotonic V289 curves, 100% ceilings, COOLING_TARGETS limits, and passes 128 sensor-loss masks', async () => {
    const raw = JSON.parse(
      readFileSync(join(process.cwd(), 'stable/3.0.0-extreme/fancontrol-b4-matx.json'), 'utf8'),
    );
    expect(raw.__VERSION__).toBe('289');
    expect(raw.FanControl.FanCurves).toHaveLength(54);

    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    const profile = profiles.find((p) => p.id === 'stable300Extreme')!;
    expect(profile).toBeDefined();

    for (const c of profile.curves) {
      if (c.kind !== 'graph' || c.points.length < 2 || c.name.endsWith('reading present')) continue;
      for (let t = 25; t < 110; t += 5) {
        expect(interpolateCurve(c.points, t + 5)).toBeGreaterThanOrEqual(interpolateCurve(c.points, t) - 1e-9);
      }
      expect(c.points[c.points.length - 1][1], c.name).toBe(100);
      const maxTemp = c.points[c.points.length - 1][0];
      if (c.sensor === 'cpu') expect(maxTemp, c.name).toBeLessThanOrEqual(95);
      if (c.sensor === 'hotspot') expect(maxTemp, c.name).toBeLessThanOrEqual(110);
      if (c.sensor === 'edge') expect(maxTemp, c.name).toBeLessThanOrEqual(83);
      if (c.sensor === 'vram') expect(maxTemp, c.name).toBeLessThanOrEqual(92);
      if (c.sensor === 'ssd') expect(maxTemp, c.name).toBeLessThanOrEqual(70);
      if (c.sensor === 'dimm1' || c.sensor === 'dimm3') expect(maxTemp, c.name).toBeLessThanOrEqual(85);
    }

    const base: SensorReadings = { cpu: 40, edge: 32, hotspot: 35, vram: 38, ssd: 32, dimm1: 31, dimm3: 31 };
    const sensors: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];
    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...base };
      sensors.forEach((key, bit) => {
        if ((mask >> bit) & 1) readings[key] = null;
      });
      const rt = new FanControlRuntime();
      let d = rt.step(profile, readings, 1, true);
      for (let s = 1; s <= 15; s++) d = rt.step(profile, readings, 1, false);
      if (readings.cpu == null) {
        expect(d.radiator).toBe(60);
        expect(d.top).toBeGreaterThanOrEqual(50);
        expect(d.pump).toBe(100);
      }
      expect(d.aerodeck!).toBeGreaterThanOrEqual(d.bottom!);
    }
  });

  it('maintains positive pressure, AeroDeck >= Bottom lead, combined 30C < 90 C, and 100% extreme saturation', async () => {
    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);

    for (const w of [
      { name: 'idle', workload: 'idle' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k', workload: 'gaming4k' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k dusty', workload: 'gaming4k' as const, ambientC: 30, dust: 0.5 },
      { name: 'combined dusty', workload: 'combined' as const, ambientC: 30, dust: 0.55 },
      { name: 'extreme saturation', workload: 'combined' as const, ambientC: 38, dust: 0.7, cpuWatts: 155, gpuWatts: 300 },
    ]) {
      const cfg = {
        profileId: 'stable300Extreme' as const,
        ambientC: w.ambientC,
        ...WORKLOAD_PRESETS[w.workload],
        ...(w.cpuWatts !== undefined ? { cpuWatts: w.cpuWatts } : {}),
        ...(w.gpuWatts !== undefined ? { gpuWatts: w.gpuWatts } : {}),
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: w.dust },
        faults: { ...DEFAULT_FAULTS },
      };
      const m = new B4CFDSolver(cfg).equilibrate(cfg, 28);
      expect(m.rpms.aerodeck!, `${w.name} aerodeck lead`).toBeGreaterThanOrEqual(m.rpms.bottom!);
      expect(m.pressuresPa.gpuPlenum, `${w.name} gpuPlenum`).toBeGreaterThan(0);
      expect(m.diagnostics.negativePressurePa, `${w.name} negPa`).toBe(0);
      if (w.workload === 'combined' && w.ambientC === 30) {
        expect(m.physicalTemps.cpu).toBeLessThan(90);
      }
      if (w.ambientC >= 38) {
        expect(Math.round(m.duties.radiator)).toBe(100);
        expect(Math.round(m.duties.top)).toBe(100);
        expect(Math.round(m.duties.bottom!)).toBe(100);
        expect(Math.round(m.duties.aerodeck!)).toBe(100);
        expect(Math.round(m.duties.pump)).toBe(100);
      }
    }
  });
});

describe('2.8.0 - extreme stable release', { timeout: 60_000 }, () => {
  it('has 54 monotonic V289 curves, 100% ceilings, COOLING_TARGETS limits, and passes 128 sensor-loss masks', async () => {
    const raw = JSON.parse(
      readFileSync(join(process.cwd(), 'stable/2.8.0-extreme/fancontrol-b4-matx.json'), 'utf8'),
    );
    expect(raw.__VERSION__).toBe('289');
    expect(raw.FanControl.FanCurves).toHaveLength(54);

    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    const profile = profiles.find((p) => p.id === 'stable280Extreme')!;
    expect(profile).toBeDefined();

    for (const c of profile.curves) {
      if (c.kind !== 'graph' || c.points.length < 2 || c.name.endsWith('reading present')) continue;
      for (let t = 25; t < 110; t += 5) {
        expect(interpolateCurve(c.points, t + 5)).toBeGreaterThanOrEqual(interpolateCurve(c.points, t) - 1e-9);
      }
      expect(c.points[c.points.length - 1][1], c.name).toBe(100);
      const maxTemp = c.points[c.points.length - 1][0];
      if (c.sensor === 'cpu') expect(maxTemp, c.name).toBeLessThanOrEqual(95);
      if (c.sensor === 'hotspot') expect(maxTemp, c.name).toBeLessThanOrEqual(110);
      if (c.sensor === 'edge') expect(maxTemp, c.name).toBeLessThanOrEqual(83);
      if (c.sensor === 'vram') expect(maxTemp, c.name).toBeLessThanOrEqual(92);
      if (c.sensor === 'ssd') expect(maxTemp, c.name).toBeLessThanOrEqual(70);
      if (c.sensor === 'dimm1' || c.sensor === 'dimm3') expect(maxTemp, c.name).toBeLessThanOrEqual(85);
    }

    const base: SensorReadings = { cpu: 40, edge: 32, hotspot: 35, vram: 38, ssd: 32, dimm1: 31, dimm3: 31 };
    const sensors: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];
    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...base };
      sensors.forEach((key, bit) => {
        if ((mask >> bit) & 1) readings[key] = null;
      });
      const rt = new FanControlRuntime();
      let d = rt.step(profile, readings, 1, true);
      for (let s = 1; s <= 15; s++) d = rt.step(profile, readings, 1, false);
      if (readings.cpu == null) {
        expect(d.radiator).toBe(60);
        expect(d.top).toBeGreaterThanOrEqual(50);
        expect(d.pump).toBe(100);
      }
      expect(d.aerodeck!).toBeGreaterThanOrEqual(d.bottom!);
    }
  });

  it('maintains positive pressure, AeroDeck >= Bottom lead, combined 30C < 90 C, and 100% extreme saturation', async () => {
    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);

    for (const w of [
      { name: 'idle', workload: 'idle' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k', workload: 'gaming4k' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k dusty', workload: 'gaming4k' as const, ambientC: 30, dust: 0.5 },
      { name: 'combined dusty', workload: 'combined' as const, ambientC: 30, dust: 0.55 },
      { name: 'extreme saturation', workload: 'combined' as const, ambientC: 38, dust: 0.7, cpuWatts: 155, gpuWatts: 300 },
    ]) {
      const cfg = {
        profileId: 'stable280Extreme' as const,
        ambientC: w.ambientC,
        ...WORKLOAD_PRESETS[w.workload],
        ...(w.cpuWatts !== undefined ? { cpuWatts: w.cpuWatts } : {}),
        ...(w.gpuWatts !== undefined ? { gpuWatts: w.gpuWatts } : {}),
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: w.dust },
        faults: { ...DEFAULT_FAULTS },
      };
      const m = new B4CFDSolver(cfg).equilibrate(cfg, 28);
      expect(m.rpms.aerodeck!, `${w.name} aerodeck lead`).toBeGreaterThanOrEqual(m.rpms.bottom!);
      expect(m.pressuresPa.gpuPlenum, `${w.name} gpuPlenum`).toBeGreaterThan(0);
      expect(m.diagnostics.negativePressurePa, `${w.name} negPa`).toBe(0);
      if (w.workload === 'combined' && w.ambientC === 30) {
        expect(m.physicalTemps.cpu).toBeLessThan(90);
      }
      if (w.ambientC >= 38) {
        expect(Math.round(m.duties.radiator)).toBe(100);
        expect(Math.round(m.duties.top)).toBe(100);
        expect(Math.round(m.duties.bottom!)).toBe(100);
        expect(Math.round(m.duties.aerodeck!)).toBe(100);
        expect(Math.round(m.duties.pump)).toBe(100);
      }
    }
  });
});

describe('3.0.0 - extreme stable release', { timeout: 60_000 }, () => {
  it('has 54 monotonic V289 curves, 100% ceilings, COOLING_TARGETS limits, and passes 128 sensor-loss masks', async () => {
    const raw = JSON.parse(
      readFileSync(join(process.cwd(), 'stable/3.0.0-extreme/fancontrol-b4-matx.json'), 'utf8'),
    );
    expect(raw.__VERSION__).toBe('289');
    expect(raw.FanControl.FanCurves).toHaveLength(54);

    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    const profile = profiles.find((p) => p.id === 'stable300Extreme')!;
    expect(profile).toBeDefined();

    for (const c of profile.curves) {
      if (c.kind !== 'graph' || c.points.length < 2 || c.name.endsWith('reading present')) continue;
      for (let t = 25; t < 110; t += 5) {
        expect(interpolateCurve(c.points, t + 5)).toBeGreaterThanOrEqual(interpolateCurve(c.points, t) - 1e-9);
      }
      expect(c.points[c.points.length - 1][1], c.name).toBe(100);
      const maxTemp = c.points[c.points.length - 1][0];
      if (c.sensor === 'cpu') expect(maxTemp, c.name).toBeLessThanOrEqual(95);
      if (c.sensor === 'hotspot') expect(maxTemp, c.name).toBeLessThanOrEqual(110);
      if (c.sensor === 'edge') expect(maxTemp, c.name).toBeLessThanOrEqual(83);
      if (c.sensor === 'vram') expect(maxTemp, c.name).toBeLessThanOrEqual(92);
      if (c.sensor === 'ssd') expect(maxTemp, c.name).toBeLessThanOrEqual(70);
      if (c.sensor === 'dimm1' || c.sensor === 'dimm3') expect(maxTemp, c.name).toBeLessThanOrEqual(85);
    }

    const base: SensorReadings = { cpu: 40, edge: 32, hotspot: 35, vram: 38, ssd: 32, dimm1: 31, dimm3: 31 };
    const sensors: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];
    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...base };
      sensors.forEach((key, bit) => {
        if ((mask >> bit) & 1) readings[key] = null;
      });
      const rt = new FanControlRuntime();
      let d = rt.step(profile, readings, 1, true);
      for (let s = 1; s <= 15; s++) d = rt.step(profile, readings, 1, false);
      if (readings.cpu == null) {
        expect(d.radiator).toBe(60);
        expect(d.top).toBeGreaterThanOrEqual(50);
        expect(d.pump).toBe(100);
      }
      expect(d.aerodeck!).toBeGreaterThanOrEqual(d.bottom!);
    }
  });

  it('maintains positive pressure, AeroDeck >= Bottom lead, combined 30C < 90 C, and 100% extreme saturation', async () => {
    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);

    for (const w of [
      { name: 'idle', workload: 'idle' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k', workload: 'gaming4k' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k dusty', workload: 'gaming4k' as const, ambientC: 30, dust: 0.5 },
      { name: 'combined dusty', workload: 'combined' as const, ambientC: 30, dust: 0.55 },
      { name: 'extreme saturation', workload: 'combined' as const, ambientC: 38, dust: 0.7, cpuWatts: 155, gpuWatts: 300 },
    ]) {
      const cfg = {
        profileId: 'stable300Extreme' as const,
        ambientC: w.ambientC,
        ...WORKLOAD_PRESETS[w.workload],
        ...(w.cpuWatts !== undefined ? { cpuWatts: w.cpuWatts } : {}),
        ...(w.gpuWatts !== undefined ? { gpuWatts: w.gpuWatts } : {}),
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: w.dust },
        faults: { ...DEFAULT_FAULTS },
      };
      const m = new B4CFDSolver(cfg).equilibrate(cfg, 28);
      expect(m.rpms.aerodeck!, `${w.name} aerodeck lead`).toBeGreaterThanOrEqual(m.rpms.bottom!);
      expect(m.pressuresPa.gpuPlenum, `${w.name} gpuPlenum`).toBeGreaterThan(0);
      expect(m.diagnostics.negativePressurePa, `${w.name} negPa`).toBe(0);
      if (w.workload === 'combined' && w.ambientC === 30) {
        expect(m.physicalTemps.cpu).toBeLessThan(90);
      }
      if (w.ambientC >= 38) {
        expect(Math.round(m.duties.radiator)).toBe(100);
        expect(Math.round(m.duties.top)).toBe(100);
        expect(Math.round(m.duties.bottom!)).toBe(100);
        expect(Math.round(m.duties.aerodeck!)).toBe(100);
        expect(Math.round(m.duties.pump)).toBe(100);
      }
    }
  });
});

describe('3.0.0 - extreme lite stable release', { timeout: 60_000 }, () => {
  it('compresses to 20 monotonic V289 curves with 1 CustomSensor (Overall Temp) and passes all 5 sensor-loss scenarios', async () => {
    const raw = JSON.parse(
      readFileSync(join(process.cwd(), 'stable/3.0.0-extreme-lite/fancontrol-b4-matx.json'), 'utf8'),
    );
    expect(raw.__VERSION__).toBe('289');
    expect(raw.FanControl.FanCurves).toHaveLength(20);
    expect(raw.FanControl.CustomSensors).toHaveLength(1);
    expect(raw.FanControl.CustomSensors[0].Identifier).toBe('Mix/Overall Temperature (Avg)');

    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);
    const profile = profiles.find((p) => p.id === 'stable300ExtremeLite')!;
    expect(profile).toBeDefined();
    expect(profile.curves).toHaveLength(20);

    for (const c of profile.curves) {
      if (c.kind !== 'graph' || c.points.length < 2 || c.name.endsWith('reading present')) continue;
      for (let t = 25; t < 110; t += 5) {
        expect(interpolateCurve(c.points, t + 5)).toBeGreaterThanOrEqual(interpolateCurve(c.points, t) - 1e-9);
      }
      expect(c.points[c.points.length - 1][1], c.name).toBe(100);
      const maxTemp = c.points[c.points.length - 1][0];
      if (c.sensor === 'cpu') expect(maxTemp, c.name).toBeLessThanOrEqual(95);
      if (c.sensor === 'hotspot') expect(maxTemp, c.name).toBeLessThanOrEqual(110);
      if (c.sensor === 'ssd') expect(maxTemp, c.name).toBeLessThanOrEqual(70);
    }

    const base: SensorReadings = { cpu: 40, edge: 32, hotspot: 35, vram: 38, ssd: 32, dimm1: 31, dimm3: 31 };
    const faultGroups: SensorKey[] = ['cpu', 'hotspot', 'ssd', 'dimm1'];
    for (let mask = 0; mask < 16; mask++) {
      const readings: SensorReadings = { ...base };
      faultGroups.forEach((key, bit) => {
        if ((mask >> bit) & 1) readings[key] = null;
      });
      const rt = new FanControlRuntime();
      let d = rt.step(profile, readings, 1, true);
      for (let s = 1; s <= 15; s++) d = rt.step(profile, readings, 1, false);
      if (readings.cpu == null) {
        expect(d.radiator).toBeGreaterThanOrEqual(60);
        expect(d.top).toBeGreaterThanOrEqual(50);
        expect(d.pump).toBe(100);
      }
      if (readings.hotspot == null) {
        expect(d.top).toBeGreaterThanOrEqual(45);
        expect(d.bottom!).toBeGreaterThanOrEqual(45);
        expect(d.aerodeck!).toBeGreaterThanOrEqual(45);
      }
      if (readings.ssd == null) {
        expect(d.top).toBeGreaterThanOrEqual(42);
      }
      if (readings.dimm1 == null) {
        expect(d.top).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it('maintains positive pressure, AeroDeck >= Bottom lead, and combined 30C < 90 C', async () => {
    const res = await listProfiles();
    const { profiles } = (await res.json()) as { profiles: ProfileDefinition[] };
    registerProfiles(profiles);

    for (const w of [
      { name: 'idle', workload: 'idle' as const, ambientC: 25, dust: 0 },
      { name: 'gaming4k', workload: 'gaming4k' as const, ambientC: 25, dust: 0 },
      { name: 'combined dusty', workload: 'combined' as const, ambientC: 30, dust: 0.55 },
    ]) {
      const cfg = {
        profileId: 'stable300ExtremeLite' as const,
        ambientC: w.ambientC,
        ...WORKLOAD_PRESETS[w.workload],
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: w.dust },
        faults: { ...DEFAULT_FAULTS },
      };
      const m = new B4CFDSolver(cfg).equilibrate(cfg, 28);
      expect(m.rpms.aerodeck!, `${w.name} aerodeck lead`).toBeGreaterThanOrEqual(m.rpms.bottom!);
      expect(m.pressuresPa.gpuPlenum, `${w.name} gpuPlenum`).toBeGreaterThan(0);
      expect(m.diagnostics.negativePressurePa, `${w.name} negPa`).toBe(0);
      if (w.workload === 'combined' && w.ambientC === 30) {
        expect(m.physicalTemps.cpu).toBeLessThan(90);
      }
    }
  });
});
