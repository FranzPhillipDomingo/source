import { describe, expect, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import { readFanHardware } from '@/lib/fanHardware';
import { loadProfile, registerProfiles, type ProfileDefinition } from '@/lib/fanProfiles';
import {
  BENCHMARK_SUITES,
  computeBenchmarkScoreWeights,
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
import { GEN2_OPT_CURVE_SETS, buildGen2OptConfig } from './build-profiles.mjs';
import { noiseFreePfpsScore, noiseFreeSuiteSummary } from './scorer';

const STEADY_WORKLOADS: Array<{
  workload: WorkloadPresetId;
  ambientC: number;
  dustBuildup: number;
}> = [
  { workload: 'idle', ambientC: 25, dustBuildup: 0 },
  { workload: 'light', ambientC: 25, dustBuildup: 0 },
  { workload: 'valorant', ambientC: 25, dustBuildup: 0 },
  { workload: 'dota2', ambientC: 25, dustBuildup: 0 },
  { workload: 'tarkov', ambientC: 25, dustBuildup: 0 },
  { workload: 'gaming', ambientC: 25, dustBuildup: 0 },
  { workload: 'gaming4k', ambientC: 25, dustBuildup: 0 },
  { workload: 'cpu', ambientC: 25, dustBuildup: 0 },
  { workload: 'combined', ambientC: 25, dustBuildup: 0 },
  { workload: 'gaming4k', ambientC: 30, dustBuildup: 0.5 },
  { workload: 'combined', ambientC: 30, dustBuildup: 0.55 },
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

describe('evaluate 2.0.2-gen2-opt steady-state, burst/cooldown, and full CFD benchmarks', { timeout: 600000 }, () => {
  it('compares hysteresis-only (50 curves) vs post-load recovery (51 curves) on cooldown', async () => {
    const profiles = await loadRegisteredProfiles();
    const recConfig = buildGen2OptConfig(undefined, GEN2_OPT_CURVE_SETS, true);
    expect(recConfig.FanControl.FanCurves.length).toBe(51);
    const fanHardware = readFanHardware({
      top: 'lianLiB4StockSlim',
      bottom: 'arcticP12ProReverse',
      aerodeck: 'arcticP12ProPstCo',
    });
    const recDef = loadProfile('stable202Gen2OptRec', '2.0.2-gen2-opt-rec', recConfig.FanControl, {
      baseProfileId: 'stable110',
      caseLayout: 'verticalAerodeck',
      fanHardware,
    });
    registerProfiles([...profiles, recDef]);

    const runCooldown = (profileId: string) => {
      const baseInputs = {
        profileId,
        ambientC: 25,
        ...WORKLOAD_PRESETS.combined,
        gpuZeroRpm: true,
        uncertainties: DEFAULT_UNCERTAINTIES,
        faults: DEFAULT_FAULTS,
      };
      const solver = new B4CFDSolver(baseInputs);
      for (let t = 0; t < 35; t++) solver.step(baseInputs, 1, { fluidSubsteps: 2 });
      const idleInputs = { ...baseInputs, ...WORKLOAD_PRESETS.idle };
      let tail = solver.getMetrics();
      for (let t = 0; t < 30; t++) tail = solver.step(idleInputs, 1, { fluidSubsteps: 2 });
      return tail;
    };

    const optTail = runCooldown('stable202Gen2Opt');
    const recTail = runCooldown('stable202Gen2OptRec');
    registerProfiles(profiles);
    console.log(
      `Cooldown comparison (30s idle after combined): 50-curve cpuTail=${optTail.physicalTemps.cpu.toFixed(2)}C coolTail=${optTail.coolantC.toFixed(2)}C | 51-curve cpuTail=${recTail.physicalTemps.cpu.toFixed(2)}C coolTail=${recTail.coolantC.toFixed(2)}C`,
    );
    expect(optTail.coolantC).toBeLessThan(36);
    expect(Math.abs(optTail.coolantC - recTail.coolantC)).toBeLessThan(1.0);
  });

  it('validates steady-state series lead, positive pressure, Top <= 26%, 32 C burst immunity, and zero idle-fallback-leak', async () => {
    await loadRegisteredProfiles();
    console.log('\n=== Steady State: stable202Gen2Opt ===');
    for (const { workload, ambientC, dustBuildup } of STEADY_WORKLOADS) {
      const inputs = {
        profileId: 'stable202Gen2Opt',
        ambientC,
        ...WORKLOAD_PRESETS[workload],
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup },
        faults: { ...DEFAULT_FAULTS },
      };
      const m = new B4CFDSolver(inputs).equilibrate(inputs, 28);
      const perf = coolingPerformance(m, ambientC, inputs.faults);
      const nf = noiseFreePfpsScore(perf);
      console.log(
        `${workload.padEnd(8)} (${ambientC}C,${Math.round(dustBuildup * 100)}%) | cpu=${m.physicalTemps.cpu.toFixed(1)} hs=${m.physicalTemps.hotspot.toFixed(1)} edge=${m.physicalTemps.edge.toFixed(1)} ssd=${m.physicalTemps.ssd.toFixed(1)} dimm=${m.physicalTemps.dimm1.toFixed(1)} | pMean=${m.pressuresPa.caseMean.toFixed(2)}Pa neg=${m.diagnostics.negativePressurePa.toFixed(2)} unf=${m.diagnostics.unfilteredIntakeCfm.toFixed(1)} | CFM R=${m.flowsCfm.radiator.toFixed(1)} T=${m.flowsCfm.top.toFixed(1)} B=${m.flowsCfm.bottom!.toFixed(1)} AD=${m.flowsCfm.aerodeck!.toFixed(1)} | pwm=${Math.round(m.duties.radiator)}/${Math.round(m.duties.top)}/${Math.round(m.duties.bottom!)}/${Math.round(m.duties.aerodeck!)}/p${Math.round(m.duties.pump)} | W=${perf.powerW.toFixed(1)} dBA=${m.diagnostics.noiseDba.toFixed(1)} af=${perf.subScores.airflowDust.toFixed(1)} NF=${nf.toFixed(1)}`,
      );
      expect(m.rpms.aerodeck!).toBeGreaterThan(m.rpms.bottom!);
      expect(m.pressuresPa.gpuPlenum).toBeGreaterThan(0);
      expect(m.diagnostics.negativePressurePa).toBe(0);
      expect(m.duties.top).toBeLessThanOrEqual(26);
      if (dustBuildup === 0) {
        expect(perf.subScores.airflowDust).toBeGreaterThanOrEqual(96);
      } else {
        expect(perf.subScores.airflowDust).toBeGreaterThanOrEqual(92);
      }
      if (workload === 'combined' && ambientC === 30 && dustBuildup === 0.55) {
        expect(m.physicalTemps.cpu).toBeLessThan(90);
      }
    }

    // 32 C CPU burst rejection (chassis banks < 150 RPM AND pump stable across 3 s burst)
    const warmIdle = {
      profileId: 'stable202Gen2Opt',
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
    let baseChassisRpm = 0;
    let basePumpRpm = 0;
    let maxBurstDelta = 0;
    let maxPumpDelta = 0;
    for (let tick = 0; tick < 80; tick++) {
      const s0 = tick * 0.25;
      const inBurst = (s0 >= 3 && s0 < 6) || (s0 >= 12 && s0 < 15);
      const prev = burstSolver.getMetrics();
      const sample = burstSolver.step(inBurst ? pulse : light, 0.25, { fluidSubsteps: 1 });
      if (s0 === 3 || s0 === 12) {
        baseChassisRpm = prev.rpms.radiator + prev.rpms.top + (prev.rpms.bottom ?? 0) + (prev.rpms.aerodeck ?? 0);
        basePumpRpm = prev.rpms.pump;
      }
      if ((s0 >= 3 && s0 < 8) || (s0 >= 12 && s0 < 17)) {
        maxBurstDelta = Math.max(
          maxBurstDelta,
          sample.rpms.radiator + sample.rpms.top + (sample.rpms.bottom ?? 0) + (sample.rpms.aerodeck ?? 0) - baseChassisRpm,
        );
        maxPumpDelta = Math.max(maxPumpDelta, Math.abs(sample.rpms.pump - basePumpRpm));
      }
    }
    console.log(`stable202Gen2Opt 32C maxChassisBurstDelta=${maxBurstDelta.toFixed(1)} RPM, maxPumpDelta=${maxPumpDelta.toFixed(1)} RPM`);
    expect(maxBurstDelta).toBeLessThan(150);
    expect(maxPumpDelta).toBeLessThan(50);

    // Stage 6 post-combined idle-fallback-leak check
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
  });

  it.each([
    { ambientC: 25, dust: 0 },
    { ambientC: 30, dust: 0.05 },
  ])('beats 2.0.0-aerodeck & 2.0.2-lite-aerodeck on noise-free PFPS suite ($ambientC C, dust=$dust)', async ({ ambientC, dust }) => {
    await loadRegisteredProfiles();
    const profiles = ['stable220Gen2Opt', 'stable200Aerodeck', 'stable202LiteAerodeck'] as const;
    const results = runBenchmark(
      {
        inputs: {
          profileId: 'stable220Gen2Opt',
          ambientC,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: dust },
          faults: DEFAULT_FAULTS,
        },
        profiles: [...profiles],
        suiteId: 'full',
      },
      () => {},
      BENCHMARK_SUITES.full.stages,
    );

    const [gen2, r200, r202Lite] = results;
    const stages = BENCHMARK_SUITES.full.stages;
    const nfGen2 = noiseFreeSuiteSummary(gen2.readings, stages);
    const nf200 = noiseFreeSuiteSummary(r200.readings, stages);
    const nf202Lite = noiseFreeSuiteSummary(r202Lite.readings, stages);

    const suiteSummary = (res: typeof gen2) => {
      const out: Record<string, string> = {};
      for (const { id, start, count } of SUITE_RANGES) {
        const subStages = stages.slice(start, start + count);
        const reads = res.readings.slice(start, start + count);
        const w = computeBenchmarkScoreWeights(subStages);
        out[id] = reads.reduce((s, rd, idx) => s + rd.score * w[idx], 0).toFixed(2);
      }
      return out;
    };

    console.log(
      `\n=== FULL (${ambientC}C, dust=${dust}) ===` +
        `\n  2.0.2-gen2-opt:     NF=${nfGen2.weightedScore.toFixed(2)} (th=${nfGen2.thermal.toFixed(1)}, af=${nfGen2.airflowDust.toFixed(1)}, W=${nfGen2.meanPowerW.toFixed(2)}) | Raw=${gen2.averageScore.toFixed(2)} [${gen2.grade}] over=${gen2.overTargetSec.toFixed(1)}s ssdMax=${gen2.peakTemps.ssd.toFixed(1)}C cpuMax=${gen2.peakTemps.cpu.toFixed(1)}C negPa=${gen2.maxNegativePressurePa?.toFixed(2)} jitter=${gen2.rpmJitterPerMin.toFixed(2)}` +
        `\n  2.0.0-aerodeck:     NF=${nf200.weightedScore.toFixed(2)} (th=${nf200.thermal.toFixed(1)}, af=${nf200.airflowDust.toFixed(1)}, W=${nf200.meanPowerW.toFixed(2)}) | Raw=${r200.averageScore.toFixed(2)} [${r200.grade}] over=${r200.overTargetSec.toFixed(1)}s ssdMax=${r200.peakTemps.ssd.toFixed(1)}C cpuMax=${r200.peakTemps.cpu.toFixed(1)}C` +
        `\n  2.0.2-lite-aerodeck: NF=${nf202Lite.weightedScore.toFixed(2)} (th=${nf202Lite.thermal.toFixed(1)}, af=${nf202Lite.airflowDust.toFixed(1)}, W=${nf202Lite.meanPowerW.toFixed(2)}) | Raw=${r202Lite.averageScore.toFixed(2)} [${r202Lite.grade}] over=${r202Lite.overTargetSec.toFixed(1)}s ssdMax=${r202Lite.peakTemps.ssd.toFixed(1)}C cpuMax=${r202Lite.peakTemps.cpu.toFixed(1)}C`,
      '\n  gen2 raw suites:',
      suiteSummary(gen2),
    );

    expect(gen2.unsafeFallbackSec).toBe(0);
    expect(gen2.fanStallSec).toBe(0);
    expect(gen2.maxNegativePressurePa ?? 0).toBe(0);
    expect(gen2.rpmJitterPerMin).toBeLessThan(1.8);
    expect(gen2.badFindings.some((f) => f.id === 'fan-hunting')).toBe(false);
    expect(nfGen2.weightedScore).toBeGreaterThan(nf200.weightedScore);
    expect(nfGen2.weightedScore).toBeGreaterThan(nf202Lite.weightedScore);
    if (ambientC === 30) {
      expect(gen2.averageScore).toBeGreaterThan(r200.averageScore);
    }

    if (ambientC === 25) {
      const nonStage29OverSec = gen2.readings
        .filter((_, idx) => idx !== 29)
        .reduce((sum, r) => sum + r.overTargetSec, 0);
      expect(nonStage29OverSec).toBe(0);
      expect(gen2.overTargetSec).toBeLessThanOrEqual(r200.overTargetSec);
      expect(gen2.overTargetSec).toBeLessThanOrEqual(r202Lite.overTargetSec);
      expect(gen2.peakTemps.cpu).toBeLessThanOrEqual(Math.max(r200.peakTemps.cpu, 90.4));
      expect(gen2.peakTemps.ssd).toBeLessThan(61);
      expect(nfGen2.airflowDust).toBeGreaterThanOrEqual(96);
      expect(nfGen2.meanPowerW).toBeLessThanOrEqual(14);
    } else {
      // 30 C / 5% marathons (indices 18..25) must stay < 65 C SSD target
      const marathonSsdMax = Math.max(...gen2.readings.slice(18, 26).map((r) => r.ssdPeakC));
      expect(marathonSsdMax).toBeLessThan(65);
    }
  });
});
