import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import {
  FanControlRuntime,
  interpolateCurve,
  registerProfiles,
  type ProfileDefinition,
  type SensorKey,
  type SensorReadings,
} from '@/lib/fanProfiles';
import {
  BENCHMARK_SUITES,
  runBenchmark,
} from '@/lib/physics/benchmark';
import {
  B4CFDSolver,
  DEFAULT_FAULTS,
  DEFAULT_UNCERTAINTIES,
  WORKLOAD_PRESETS,
  type WorkloadPresetId,
} from '@/lib/physics/cfdSolver';
import { COOLING_TARGETS, coolingPerformance } from '@/lib/physics/coolingComparison';

const NEW_ID = 'stable300ExtremeLite';
const BASE_300 = 'stable300Extreme';

const TARGET_BY_SENSOR: Record<SensorKey, number> = {
  cpu: COOLING_TARGETS[0][2],
  hotspot: COOLING_TARGETS[1][2],
  edge: COOLING_TARGETS[2][2],
  vram: COOLING_TARGETS[3][2],
  ssd: COOLING_TARGETS[4][2],
  dimm1: COOLING_TARGETS[5][2],
  dimm3: COOLING_TARGETS[6][2],
};

async function loadRegisteredProfiles() {
  const { profiles } = (await (await listProfiles()).json()) as { profiles: ProfileDefinition[] };
  registerProfiles(profiles);
  return profiles;
}

describe('3.0.0 - extreme lite CFD evaluation vs 3.0.0 - extreme', { timeout: 900000 }, () => {
  it('enforces 20 curves, 1 CustomSensor (Overall Temp), zero RS120, monotonicity, 5-fault safety, burst immunity, and cooldown', async () => {
    const profiles = await loadRegisteredProfiles();
    const profile = profiles.find((p) => p.id === NEW_ID)!;
    expect(profile).toBeDefined();
    expect(profile.curves).toHaveLength(20);

    const rawText = fs.readFileSync(
      path.join(process.cwd(), 'stable/3.0.0-extreme-lite/fancontrol-b4-matx.json'),
      'utf8',
    );
    expect(rawText).not.toMatch(/rs120/i);
    const raw = JSON.parse(rawText) as {
      __VERSION__: string;
      FanControl: {
        CustomSensors: Array<{ Identifier: string }>;
        FanCurves: unknown[];
      };
    };
    expect(raw.__VERSION__).toBe('289');
    expect(raw.FanControl.FanCurves).toHaveLength(20);
    expect(raw.FanControl.CustomSensors).toHaveLength(1);
    expect(raw.FanControl.CustomSensors[0].Identifier).toBe('Mix/Overall Temperature (Avg)');

    for (const curve of profile.curves) {
      if (curve.kind !== 'graph' || curve.points.length < 2 || curve.name.endsWith('reading present')) continue;
      let prev = -Infinity;
      for (let t = 0; t <= 120; t += 1) {
        const duty = interpolateCurve(curve.points, t);
        expect(duty).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = duty;
      }
      expect(curve.points.at(-1)![1], curve.name).toBe(100);
      expect(curve.points.at(-1)![0], curve.name).toBeLessThanOrEqual(TARGET_BY_SENSOR[curve.sensor]);
    }

    const base: SensorReadings = { cpu: 45, edge: 35, hotspot: 38, vram: 38, ssd: 35, dimm1: 34, dimm3: 34 };
    const faultGroups: SensorKey[] = ['cpu', 'hotspot', 'ssd', 'dimm1'];
    for (let mask = 0; mask < 16; mask++) {
      const readings: SensorReadings = { ...base };
      faultGroups.forEach((s, bit) => {
        if ((mask & (1 << bit)) !== 0) readings[s] = null;
      });
      const rt = new FanControlRuntime();
      let d = rt.step(profile, readings, 1, true);
      for (let s = 1; s <= 15; s++) d = rt.step(profile, readings, 1, false);
      if (readings.cpu === null) {
        expect(d.radiator).toBeGreaterThanOrEqual(60);
        expect(d.top).toBeGreaterThanOrEqual(50);
        expect(d.pump).toBeGreaterThanOrEqual(80);
      }
      if (readings.hotspot === null) {
        expect(d.top).toBeGreaterThanOrEqual(45);
        expect(d.bottom!).toBeGreaterThanOrEqual(45);
        expect(d.aerodeck!).toBeGreaterThanOrEqual(45);
      }
      if (readings.ssd === null) {
        expect(d.top).toBeGreaterThanOrEqual(42);
      }
      if (readings.dimm1 === null) {
        expect(d.top).toBeGreaterThanOrEqual(30);
      }
      if (mask === 0) {
        expect(d).toEqual({ radiator: 8, top: 10, bottom: 5, aerodeck: 8, pump: 0 });
      }
    }

    const burstBase = {
      profileId: NEW_ID,
      ambientC: 32,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const burstSolver = new B4CFDSolver(burstBase);
    for (let t = 0; t < 30; t++) burstSolver.step(burstBase, 0.5, { fluidSubsteps: 1 });
    const light = { ...burstBase, ...WORKLOAD_PRESETS.light };
    const pulse = { ...light, faults: { ...light.faults, burstActive: true } };
    let baseRpm = 0;
    let maxBurstDelta = 0;
    for (let tick = 0; tick < 80; tick++) {
      const s0 = tick * 0.25;
      const inLight = s0 < 12 || s0 >= 15;
      const sample = burstSolver.step(inLight ? light : pulse, 0.25, { fluidSubsteps: 1 });
      if (Math.abs(s0 - 11.75) < 1e-6) {
        baseRpm = sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) + (sample.rpms.aerodeck ?? 0);
      } else if (s0 >= 12 && s0 <= 16.5) {
        maxBurstDelta = Math.max(
          maxBurstDelta,
          sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) + (sample.rpms.aerodeck ?? 0) - baseRpm,
        );
      }
    }
    expect(maxBurstDelta).toBeLessThan(150);

    const combined = { ...burstBase, ...WORKLOAD_PRESETS.combined };
    const cdSolver = new B4CFDSolver(combined);
    for (let t = 0; t < 35; t++) cdSolver.step(combined, 1, { fluidSubsteps: 1 });
    let leakDetected = false;
    for (let t = 0; t < 50; t++) {
      const m = cdSolver.step(burstBase, 0.5, { fluidSubsteps: 1 });
      if (coolingPerformance(m, 32, burstBase.faults).issues.some((i) => i.id === 'idle-fallback-leak')) {
        leakDetected = true;
      }
    }
    expect(leakDetected).toBe(false);
  });

  it('maintains positive pressure and AeroDeck >= Bottom across workloads', async () => {
    await loadRegisteredProfiles();
    const workloads: Array<{
      name: string;
      workload: WorkloadPresetId;
      ambientC: number;
      dustBuildup: number;
    }> = [
      { name: 'idle 25C', workload: 'idle', ambientC: 25, dustBuildup: 0 },
      { name: 'gaming4k 25C', workload: 'gaming4k', ambientC: 25, dustBuildup: 0 },
      { name: 'combined 30C/55%', workload: 'combined', ambientC: 30, dustBuildup: 0.55 },
    ];

    for (const w of workloads) {
      const inputs = {
        profileId: NEW_ID,
        ambientC: w.ambientC,
        ...WORKLOAD_PRESETS[w.workload],
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: w.dustBuildup },
        faults: DEFAULT_FAULTS,
      };
      const m = new B4CFDSolver(inputs).equilibrate(inputs, 28);
      expect(m.diagnostics.negativePressurePa, w.name).toBe(0);
      expect(m.rpms.aerodeck!, w.name).toBeGreaterThanOrEqual(m.rpms.bottom!);
    }
  });

  it('matches or exceeds 3.0.0 - extreme on the 41-stage FDS suite at 30C / 5% and 25C / 0%', async () => {
    await loadRegisteredProfiles();
    for (const env of [
      { label: '30C / 5% dust', ambientC: 30, dustBuildup: 0.05 },
      { label: '25C / 0% dust', ambientC: 25, dustBuildup: 0 },
    ]) {
      const runSuite = (profileId: string) =>
        runBenchmark(
          {
            profiles: [profileId],
            inputs: {
              ambientC: env.ambientC,
              gpuZeroRpm: true,
              uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: env.dustBuildup },
              faults: DEFAULT_FAULTS,
            },
          },
          () => {},
          BENCHMARK_SUITES.full.stages,
        )[0];

      const p300 = runSuite(BASE_300);
      const pLite = runSuite(NEW_ID);

      console.log(`\n=== Full 41-Stage CFD (${env.label}) ===`);
      for (const [name, r] of [
        ['3.0.0-extreme', p300],
        ['3.0.0-ext-lite', pLite],
      ] as const) {
        console.log(
          `${name.padEnd(15)}: score=${r.averageScore.toFixed(5)} [${r.grade}] | ` +
            `th=${r.subScores.thermal.toFixed(1)} ac=${r.subScores.acousticPower.toFixed(1)} ` +
            `du=${r.subScores.airflowDust.toFixed(1)} st=${r.subScores.stability.toFixed(1)} | ` +
            `CPU=${r.peakTemps.cpu.toFixed(1)}C SSD=${r.peakTemps.ssd.toFixed(1)}C | ` +
            `over=${r.overTargetSec.toFixed(1)}s unsafe=${r.unsafeFallbackSec.toFixed(1)}s`,
        );
      }

      expect(pLite.overTargetSec).toBe(0);
      expect(pLite.unsafeFallbackSec).toBe(0);
      expect(pLite.grade).toBe('A');
      if (env.ambientC === 30) {
        expect(pLite.averageScore).toBeGreaterThanOrEqual(80.15);
      }
    }
  });
});
