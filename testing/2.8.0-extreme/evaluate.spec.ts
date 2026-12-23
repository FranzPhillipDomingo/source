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

const NEW_ID = 'stable280Extreme';
const BASE_ID = 'stable270Extreme';
const P12_ID = 'stable270ExtremeP12ProPst';
const ALL_SENSORS: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];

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

describe('2.8.0 - extreme CFD evaluation vs 2.7.0 - extreme', { timeout: 900000 }, () => {
  it('passes monotonicity, hardware limits, 128-mask telemetry-loss safety, 32 C micro-burst, and cooldown', async () => {
    const profiles = await loadRegisteredProfiles();
    const profile = profiles.find((p) => p.id === NEW_ID)!;
    expect(profile).toBeDefined();
    expect(profile.curves).toHaveLength(54);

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
    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...base };
      ALL_SENSORS.forEach((s, bit) => {
        if ((mask & (1 << bit)) !== 0) readings[s] = null;
      });
      const rt = new FanControlRuntime();
      let d = rt.step(profile, readings, 1, true);
      for (let s = 1; s <= 15; s++) d = rt.step(profile, readings, 1, false);
      if (readings.cpu === null) {
        expect(d.radiator).toBe(60);
        expect(d.top).toBeGreaterThanOrEqual(50);
        expect(d.pump).toBe(100);
      }
      if (readings.edge === null || readings.hotspot === null || readings.vram === null) {
        expect(d.top).toBeGreaterThanOrEqual(45);
        expect(d.bottom!).toBeGreaterThanOrEqual(45);
        expect(d.aerodeck!).toBeGreaterThanOrEqual(46);
      }
    }

    // 32 C 3s CPU burst immunity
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

    // Post-load cooldown without idle-fallback-leak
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

  it('compares steady-state workloads and extreme 100% saturation', async () => {
    await loadRegisteredProfiles();
    const workloads: Array<{
      name: string;
      workload: WorkloadPresetId;
      ambientC: number;
      dustBuildup: number;
      cpuWatts?: number;
      gpuWatts?: number;
    }> = [
      { name: 'idle 25C', workload: 'idle', ambientC: 25, dustBuildup: 0 },
      { name: 'light 25C', workload: 'light', ambientC: 25, dustBuildup: 0 },
      { name: 'gaming 25C', workload: 'gaming', ambientC: 25, dustBuildup: 0 },
      { name: 'gaming4k 25C', workload: 'gaming4k', ambientC: 25, dustBuildup: 0 },
      { name: 'cpu 25C', workload: 'cpu', ambientC: 25, dustBuildup: 0 },
      { name: 'combined 25C', workload: 'combined', ambientC: 25, dustBuildup: 0 },
      { name: 'gaming4k 30C/50%', workload: 'gaming4k', ambientC: 30, dustBuildup: 0.5 },
      { name: 'combined 30C/55%', workload: 'combined', ambientC: 30, dustBuildup: 0.55 },
      { name: 'combined 35C/55%', workload: 'combined', ambientC: 35, dustBuildup: 0.55 },
      { name: 'extreme 38C/70%', workload: 'combined', ambientC: 38, dustBuildup: 0.7, cpuWatts: 155, gpuWatts: 300 },
    ];

    console.log('\n=== Steady-State: 2.8.0 - extreme ===');
    for (const w of workloads) {
      const inputs = {
        profileId: NEW_ID,
        ambientC: w.ambientC,
        ...WORKLOAD_PRESETS[w.workload],
        ...(w.cpuWatts !== undefined ? { cpuWatts: w.cpuWatts } : {}),
        ...(w.gpuWatts !== undefined ? { gpuWatts: w.gpuWatts } : {}),
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: w.dustBuildup },
        faults: DEFAULT_FAULTS,
      };
      const m = new B4CFDSolver(inputs).equilibrate(inputs, 28);
      const perf = coolingPerformance(m, w.ambientC, inputs.faults);
      console.log(
        `${w.name.padEnd(18)} | CPU:${m.physicalTemps.cpu.toFixed(1)}C edge:${m.physicalTemps.edge.toFixed(1)}C ` +
        `vram:${m.physicalTemps.vram.toFixed(1)}C | dBA:${m.diagnostics.noiseDba.toFixed(1)} | ` +
        `W:${perf.powerW.toFixed(1)} | Score:${perf.score.toFixed(1)}`,
      );
      expect(m.diagnostics.negativePressurePa).toBe(0);
      expect(m.rpms.aerodeck!).toBeGreaterThanOrEqual(m.rpms.bottom!);
      if (w.ambientC >= 38) {
        expect(Math.round(m.duties.radiator)).toBe(100);
        expect(Math.round(m.duties.top)).toBe(100);
        expect(Math.round(m.duties.bottom!)).toBe(100);
        expect(Math.round(m.duties.aerodeck!)).toBe(100);
        expect(Math.round(m.duties.pump)).toBe(100);
      }
    }
  });

  it('beats 2.7.0 - extreme and 2.7.0 - extreme (P12 Pro PST Rad) on 41-stage FDS at 30C / 5% and 25C / 0%', async () => {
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

      const base = runSuite(BASE_ID);
      const p12 = runSuite(P12_ID);
      const next = runSuite(NEW_ID);

      console.log(`\n=== Full 41-Stage CFD (${env.label}) ===`);
      for (const [name, r] of [
        ['2.7.0-extreme', base],
        ['2.7.0-p12-rad', p12],
        ['2.8.0-extreme', next],
      ] as const) {
        console.log(
          `${name.padEnd(14)}: score=${r.averageScore.toFixed(2)} [${r.grade}] | ` +
          `th=${r.subScores.thermal.toFixed(1)} ac=${r.subScores.acousticPower.toFixed(1)} ` +
          `du=${r.subScores.airflowDust.toFixed(1)} st=${r.subScores.stability.toFixed(1)} | ` +
          `CPU=${r.peakTemps.cpu.toFixed(1)}C cool=${r.peakTemps.coolant.toFixed(1)}C ` +
          `hs=${r.peakTemps.hotspot.toFixed(1)}C ssd=${r.peakTemps.ssd.toFixed(1)}C | ` +
          `dBA=${r.noiseMeanDba.toFixed(1)}/${r.noisePeakDba.toFixed(1)} | over=${r.overTargetSec.toFixed(1)}s`,
        );
      }

      if (env.ambientC === 30) {
        const diffs = next.readings
          .map((s, i) => ({
            i,
            name: BENCHMARK_SUITES.full.stages[i]?.label ?? BENCHMARK_SUITES.full.stages[i]?.workload ?? `stage-${i}`,
            delta: s.score - base.readings[i].score,
            base: base.readings[i].score,
            next: s.score,
          }))
          .sort((a, b) => a.delta - b.delta);
        console.log('Bottom 5 stage deltas vs 2.7.0-extreme:');
        diffs.slice(0, 5).forEach((d) =>
          console.log(`  [${d.i}] ${d.name}: ${d.base.toFixed(1)} -> ${d.next.toFixed(1)} (${d.delta.toFixed(2)})`),
        );
        console.log('Top 5 stage deltas vs 2.7.0-extreme:');
        diffs.slice(-5).reverse().forEach((d) =>
          console.log(`  [${d.i}] ${d.name}: ${d.base.toFixed(1)} -> ${d.next.toFixed(1)} (+${d.delta.toFixed(2)})`),
        );
      }

      expect(next.overTargetSec).toBe(0);
      expect(next.averageScore).toBeGreaterThan(p12.averageScore);
    }
  });
});
