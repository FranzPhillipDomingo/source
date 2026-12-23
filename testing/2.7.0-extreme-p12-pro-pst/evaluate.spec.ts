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
  type BenchmarkSuiteId,
} from '@/lib/physics/benchmark';
import {
  B4CFDSolver,
  DEFAULT_FAULTS,
  DEFAULT_UNCERTAINTIES,
  WORKLOAD_PRESETS,
  type WorkloadPresetId,
} from '@/lib/physics/cfdSolver';
import { coolingPerformance } from '@/lib/physics/coolingComparison';

const NEW_ID = 'stable270ExtremeP12ProPst';
const BASE_ID = 'stable270Extreme';
const ALL_SENSORS: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];

async function loadRegisteredProfiles() {
  const { profiles } = (await (await listProfiles()).json()) as { profiles: ProfileDefinition[] };
  registerProfiles(profiles);
  return profiles;
}

describe('2.7.0 - extreme (P12 Pro PST Rad) CFD evaluation vs 2.7.0 - extreme', { timeout: 900000 }, () => {
  it('passes monotonicity, 128-mask telemetry-loss safety, 32 C micro-burst immunity, and post-load cooldown', async () => {
    const profiles = await loadRegisteredProfiles();
    const profile = profiles.find((p) => p.id === NEW_ID)!;
    expect(profile).toBeDefined();

    for (const curve of profile.curves) {
      if (curve.kind !== 'graph' || curve.points.length < 2 || curve.name.endsWith('reading present')) continue;
      let prev = -Infinity;
      for (let t = 0; t <= 120; t += 1) {
        const duty = interpolateCurve(curve.points, t);
        expect(duty).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = duty;
      }
      if (curve.sensor === 'cpu') {
        expect(curve.points.at(-1)![0], curve.name).toBeLessThanOrEqual(95);
      }
    }

    const cpuCheckBase: SensorReadings = { cpu: 45, edge: 35, hotspot: 38, vram: 38, ssd: 35, dimm1: 34, dimm3: 34 };
    expect(new FanControlRuntime().step(profile, { ...cpuCheckBase, cpu: 94 }, 1, true).radiator).toBe(100);
    const cpu95 = new FanControlRuntime().step(profile, { ...cpuCheckBase, cpu: 95 }, 1, true);
    expect(cpu95.radiator).toBeCloseTo(100, 5);
    expect(cpu95.top).toBeCloseTo(100, 5);
    expect(cpu95.bottom).toBeCloseTo(100, 5);
    expect(cpu95.aerodeck).toBeCloseTo(100, 5);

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
        expect(d.radiator).toBe(100);
        expect(d.top).toBeGreaterThanOrEqual(50);
        expect(d.pump).toBe(100);
      }
      if (readings.edge === null || readings.hotspot === null || readings.vram === null) {
        expect(d.top).toBeGreaterThanOrEqual(45);
        expect(d.bottom!).toBeGreaterThanOrEqual(45);
        expect(d.aerodeck!).toBeGreaterThanOrEqual(50);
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

  it('compares steady-state workloads against 2.7.0 - extreme', async () => {
    await loadRegisteredProfiles();
    const workloads: Array<{ workload: WorkloadPresetId; ambientC: number; dustBuildup: number }> = [
      { workload: 'idle', ambientC: 25, dustBuildup: 0 },
      { workload: 'light', ambientC: 25, dustBuildup: 0 },
      { workload: 'gaming', ambientC: 25, dustBuildup: 0 },
      { workload: 'gaming4k', ambientC: 25, dustBuildup: 0 },
      { workload: 'cpu', ambientC: 25, dustBuildup: 0 },
      { workload: 'combined', ambientC: 25, dustBuildup: 0 },
      { workload: 'gaming4k', ambientC: 30, dustBuildup: 0.5 },
      { workload: 'combined', ambientC: 30, dustBuildup: 0.55 },
      { workload: 'combined', ambientC: 35, dustBuildup: 0.55 },
    ];

    console.log('\n=== Steady-State: 2.7.0-extreme vs 2.7.0-extreme (P12 Pro PST Rad) ===');
    for (const w of workloads) {
      const run = (profileId: string) => {
        const inputs = {
          profileId,
          ambientC: w.ambientC,
          ...WORKLOAD_PRESETS[w.workload],
          gpuZeroRpm: true,
          uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: w.dustBuildup },
          faults: DEFAULT_FAULTS,
        };
        const m = new B4CFDSolver(inputs).equilibrate(inputs, 28);
        const perf = coolingPerformance(m, w.ambientC, inputs.faults);
        return { m, perf };
      };
      const base = run(BASE_ID);
      const next = run(NEW_ID);
      console.log(
        `${w.workload.padEnd(8)} (${w.ambientC}C,${Math.round(w.dustBuildup * 100)}%) | ` +
        `CPU: ${base.m.physicalTemps.cpu.toFixed(1)}->${next.m.physicalTemps.cpu.toFixed(1)}C | ` +
        `RadCFM: ${base.m.flowsCfm.radiator.toFixed(1)}->${next.m.flowsCfm.radiator.toFixed(1)} | ` +
        `dBA: ${base.m.diagnostics.noiseDba.toFixed(1)}->${next.m.diagnostics.noiseDba.toFixed(1)} | ` +
        `W: ${base.perf.powerW.toFixed(1)}->${next.perf.powerW.toFixed(1)} | ` +
        `Score: ${base.perf.score.toFixed(1)}->${next.perf.score.toFixed(1)}`,
      );
      expect(next.m.diagnostics.negativePressurePa).toBe(0);
      expect(next.m.rpms.aerodeck!).toBeGreaterThanOrEqual(next.m.rpms.bottom!);
    }
  });

  it('compares full 41-stage CFD benchmark at 30C / 5% dust and 25C / 0% dust', async () => {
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
      const next = runSuite(NEW_ID);
      console.log(`\n=== Full 41-Stage CFD (${env.label}) ===`);
      console.log(
        `2.7.0-extreme: score=${base.averageScore.toFixed(2)} [${base.grade}] | ` +
        `th=${base.subScores.thermal.toFixed(1)} ac=${base.subScores.acousticPower.toFixed(1)} ` +
        `du=${base.subScores.airflowDust.toFixed(1)} st=${base.subScores.stability.toFixed(1)} | ` +
        `CPU=${base.peakTemps.cpu.toFixed(1)}C cool=${base.peakTemps.coolant.toFixed(1)}C ` +
        `hs=${base.peakTemps.hotspot.toFixed(1)}C ssd=${base.peakTemps.ssd.toFixed(1)}C | ` +
        `dBA=${base.noiseMeanDba.toFixed(1)}/${base.noisePeakDba.toFixed(1)} | over=${base.overTargetSec.toFixed(1)}s`,
      );
      console.log(
        `P12 Pro PST  : score=${next.averageScore.toFixed(2)} [${next.grade}] | ` +
        `th=${next.subScores.thermal.toFixed(1)} ac=${next.subScores.acousticPower.toFixed(1)} ` +
        `du=${next.subScores.airflowDust.toFixed(1)} st=${next.subScores.stability.toFixed(1)} | ` +
        `CPU=${next.peakTemps.cpu.toFixed(1)}C cool=${next.peakTemps.coolant.toFixed(1)}C ` +
        `hs=${next.peakTemps.hotspot.toFixed(1)}C ssd=${next.peakTemps.ssd.toFixed(1)}C | ` +
        `dBA=${next.noiseMeanDba.toFixed(1)}/${next.noisePeakDba.toFixed(1)} | over=${next.overTargetSec.toFixed(1)}s`,
      );
      expect(next.overTargetSec).toBe(0);
      expect(next.unsafeFallbackSec).toBe(0);
      expect(next.fanStallSec).toBe(0);
    }
  });
});
