import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import { readFanHardware } from '@/lib/fanHardware';
import {
  FanControlRuntime,
  interpolateCurve,
  loadProfile,
  registerProfiles,
  type NativeFanControlConfig,
  type ProfileDefinition,
  type SensorKey,
  type SensorReadings,
} from '@/lib/fanProfiles';
import {
  BENCHMARK_SUITES,
  benchmarkSteps,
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
import { writeExtreme250CoolingProfile } from '../gen2-opt/build-profiles.mjs';
import { noiseFreePfpsScore, noiseFreeSuiteSummary } from '../gen2-opt/scorer';

const PROFILE_ID = 'custom:test-profiles/2.5.0-extreme/fancontrol-b4-matx-cooling.json';
const EXTREME_250_ID = 'custom:test-profiles/2.5.0-extreme/fancontrol-b4-matx.json';
const ALL_SENSORS: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];
const IDLE_READINGS: SensorReadings = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };

const STEADY_WORKLOADS: Array<{
  workload: WorkloadPresetId;
  ambientC: number;
  dustBuildup: number;
  cpuWatts?: number;
  gpuWatts?: number;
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
  { workload: 'combined', ambientC: 38, dustBuildup: 0.7, cpuWatts: 155, gpuWatts: 300 },
];

async function loadRegisteredProfiles() {
  const { profiles } = (await (await listProfiles()).json()) as { profiles: ProfileDefinition[] };
  registerProfiles(profiles);
  return profiles;
}

describe('2.5.0 - extreme cooling topology, all-100% max-cooling curves, and CFD evaluation', { timeout: 900000 }, () => {
  it('generates identical 52-curve V287 bundles in testing/ and test-profiles/ with 100% curves', () => {
    const written = writeExtreme250CoolingProfile();
    expect(written.curves).toBe(52);

    const testingJson = fs.readFileSync(written.testing.outPath, 'utf8');
    const testProfileJson = fs.readFileSync(written.testProfile.outPath, 'utf8');
    expect(testingJson).toBe(testProfileJson);

    const raw = JSON.parse(testingJson) as {
      __VERSION__: string;
      FanControl: NativeFanControlConfig;
    };
    expect(raw.__VERSION__).toBe('287');

    const fanHardware = readFanHardware({
      top: 'lianLiB4StockSlim',
      bottom: 'arcticP12ProReverse',
      aerodeck: 'arcticP12ProPstCo',
    });
    const profile = loadProfile(PROFILE_ID, '2.5.0 - extreme cooling', raw.FanControl, {
      baseProfileId: 'stable110',
      caseLayout: 'verticalAerodeck',
      category: 'Test profiles',
      fanHardware,
    });
    expect(profile.curves.length).toBe(52);

    const topMix = profile.curves.find((c) => c.kind === 'mix' && c.name === 'B4 top exhaust');
    expect(topMix?.kind).toBe('mix');
    if (topMix?.kind === 'mix') {
      for (const expected of [
        'B4 top exhaust · CPU',
        'B4 top exhaust · GPU edge',
        'B4 top exhaust · GPU hotspot',
        'B4 top exhaust · GPU VRAM',
        'B4 top exhaust · SSD',
        'B4 top exhaust · DIMM 1',
        'B4 top exhaust · DIMM 3',
      ]) {
        expect(topMix.children).toContain(expected);
      }
    }

    for (const curve of profile.curves) {
      if (curve.kind !== 'graph') continue;
      if (!curve.name.endsWith('· reading present')) {
        for (let t = 0; t <= 120; t += 1) {
          expect(interpolateCurve(curve.points, t), `${curve.name} @ ${t}C`).toBe(100);
        }
        const maxTemp = curve.points[curve.points.length - 1][0];
        if (curve.sensor === 'cpu') expect(maxTemp, curve.name).toBeLessThanOrEqual(95);
        if (curve.sensor === 'hotspot') expect(maxTemp, curve.name).toBeLessThanOrEqual(110);
        if (curve.sensor === 'edge' || curve.sensor === 'vram') expect(maxTemp, curve.name).toBeLessThanOrEqual(95);
        if (curve.sensor === 'ssd') expect(maxTemp, curve.name).toBeLessThanOrEqual(70);
        if (curve.sensor === 'dimm1' || curve.sensor === 'dimm3') expect(maxTemp, curve.name).toBeLessThanOrEqual(85);
      }
    }

    for (const curve of raw.FanControl.FanCurves) {
      if (curve.SelectedMixFunction === 4) {
        expect(curve.SelectedFanCurves).toHaveLength(2);
        expect(curve.SelectedFanCurves![0].Name).toMatch(/· fallback duty$/);
        expect(curve.SelectedFanCurves![1].Name).toMatch(/· reading present$/);
      }
      if (curve.Name.endsWith('· reading present')) {
        expect(curve.Points).toEqual(['0,0', '4,0', '12,100', '120,100']);
      }
    }
  });

  it('passes all 128 telemetry-loss masks and holds 3,000 RPM series parity across all environments', async () => {
    const profiles = await loadRegisteredProfiles();
    const profile = profiles.find((p) => p.id === PROFILE_ID)!;
    expect(profile).toBeDefined();

    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...IDLE_READINGS };
      ALL_SENSORS.forEach((sensor, bit) => {
        if ((mask & (1 << bit)) !== 0) readings[sensor] = null;
      });
      const out = new FanControlRuntime().step(profile, readings, 1, true);
      expect(out).toEqual({ radiator: 100, top: 100, bottom: 100, aerodeck: 100, pump: 100 });
    }

    const fanHardware = profile.fanHardware!;
    for (const env of [
      { ambientC: 25, dustBuildup: 0 },
      { ambientC: 30, dustBuildup: 0.05 },
      { ambientC: 30, dustBuildup: 0.55 },
      { ambientC: 35, dustBuildup: 0.55 },
    ]) {
      for (const sensor of ALL_SENSORS) {
        for (let t = 25; t <= 110; t += 5) {
          const out = new FanControlRuntime().step(profile, { ...IDLE_READINGS, [sensor]: t }, 1, true, env);
          expect(out).toEqual({ radiator: 100, top: 100, bottom: 100, aerodeck: 100, pump: 100 });
          const adRpm = interpolateCurve(fanHardware.aerodeck!.rpmByPwm, out.aerodeck!);
          const botRpm = interpolateCurve(fanHardware.bottom!.rpmByPwm, out.bottom!);
          expect(adRpm).toBe(3000);
          expect(botRpm).toBe(3000);
          expect(adRpm).toBeGreaterThanOrEqual(botRpm);
        }
      }
    }
  });

  it('runs 12 steady-state workloads head-to-head vs 2.5.0 - extreme with strictly cooler temperatures', async () => {
    await loadRegisteredProfiles();
    console.log('\n=== Steady State: 2.5.0 - extreme cooling vs 2.5.0 - extreme ===');
    for (const { workload, ambientC, dustBuildup, cpuWatts, gpuWatts } of STEADY_WORKLOADS) {
      const preset = WORKLOAD_PRESETS[workload];
      const baseInputs = {
        ambientC,
        ...preset,
        ...(cpuWatts !== undefined ? { cpuWatts } : {}),
        ...(gpuWatts !== undefined ? { gpuWatts } : {}),
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup },
        faults: { ...DEFAULT_FAULTS },
      };
      const coolInputs = { ...baseInputs, profileId: PROFILE_ID };
      const extInputs = { ...baseInputs, profileId: EXTREME_250_ID };
      const mc = new B4CFDSolver(coolInputs).equilibrate(coolInputs, 28);
      const me = new B4CFDSolver(extInputs).equilibrate(extInputs, 28);
      const perf = coolingPerformance(mc, ambientC, coolInputs.faults);
      const nf = noiseFreePfpsScore(perf);
      console.log(
        `${workload.padEnd(8)} (${ambientC}C,${Math.round(dustBuildup * 100)}%) | cpu=${mc.physicalTemps.cpu.toFixed(2)}(vs ${me.physicalTemps.cpu.toFixed(2)}) hs=${mc.physicalTemps.hotspot.toFixed(2)}(vs ${me.physicalTemps.hotspot.toFixed(2)}) edge=${mc.physicalTemps.edge.toFixed(2)} vram=${mc.physicalTemps.vram.toFixed(2)} ssd=${mc.physicalTemps.ssd.toFixed(2)} dimm=${mc.physicalTemps.dimm1.toFixed(2)} loop=${mc.coolantC.toFixed(2)} air=${mc.diagnostics.meanAirTempC.toFixed(2)} | pMean=${mc.pressuresPa.caseMean.toFixed(2)}Pa neg=${mc.diagnostics.negativePressurePa.toFixed(2)} | pwm=${Math.round(mc.duties.radiator)}/${Math.round(mc.duties.top)}/${Math.round(mc.duties.bottom!)}/${Math.round(mc.duties.aerodeck!)}/p${Math.round(mc.duties.pump)} | W=${perf.powerW.toFixed(1)} dBA=${mc.diagnostics.noiseDba.toFixed(1)} NF=${nf.toFixed(1)}`,
      );

      expect(Math.round(mc.duties.radiator)).toBe(100);
      expect(Math.round(mc.duties.top)).toBe(100);
      expect(Math.round(mc.duties.bottom!)).toBe(100);
      expect(Math.round(mc.duties.aerodeck!)).toBe(100);
      expect(Math.round(mc.duties.pump)).toBe(100);
      expect(mc.rpms.aerodeck!).toBeGreaterThanOrEqual(mc.rpms.bottom!);
      expect(mc.pressuresPa.gpuPlenum).toBeGreaterThan(0);
      expect(mc.diagnostics.negativePressurePa).toBe(0);

      expect(mc.physicalTemps.cpu).toBeLessThanOrEqual(me.physicalTemps.cpu + 0.05);
      expect(mc.physicalTemps.hotspot).toBeLessThanOrEqual(me.physicalTemps.hotspot + 0.05);
      if (workload === 'combined' && ambientC === 30) {
        expect(mc.physicalTemps.cpu).toBeLessThan(88);
      }
      if (workload === 'gaming' || workload === 'gaming4k' || (workload === 'combined' && ambientC < 38)) {
        expect(mc.physicalTemps.hotspot).toBeLessThan(me.physicalTemps.hotspot);
      }
    }
  });

  it.each([
    { ambientC: 25, dust: 0 },
    { ambientC: 30, dust: 0.05 },
  ])('runs full 41-stage CFD benchmark head-to-head vs 2.5.0 - extreme ($ambientC C, dust=$dust)', async ({ ambientC, dust }) => {
    await loadRegisteredProfiles();
    const stages = BENCHMARK_SUITES.full.stages;
    const suiteId: BenchmarkSuiteId = 'full';

    const runProfile = (profileId: string) => {
      const maxD = { radiator: 0, top: 0, bottom: 0, aerodeck: 0, pump: 0, gpu: 0 };
      const maxR = { radiator: 0, top: 0, bottom: 0, aerodeck: 0, pump: 0, gpu: 0 };
      const gen = benchmarkSteps(
        {
          inputs: {
            profileId,
            ambientC,
            cpuWatts: 76,
            gpuWatts: 235,
            gpuZeroRpm: true,
            uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: dust },
            faults: DEFAULT_FAULTS,
          },
          profiles: [profileId],
          suiteId,
        },
        stages,
      );
      let st;
      while (!(st = gen.next()).done) {
        const p = st.value;
        if (p && p.samples && p.samples.length && stages[p.stage].category !== 'sensorFault') {
          const m = p.samples[0].metrics;
          for (const k of ['radiator', 'top', 'bottom', 'aerodeck', 'pump', 'gpu'] as const) {
            maxD[k] = Math.max(maxD[k], m.duties[k] ?? 0);
            maxR[k] = Math.max(maxR[k], m.rpms[k] ?? 0);
          }
        }
      }
      return { res: st.value[0], maxD, maxR };
    };

    const rCool = runProfile(PROFILE_ID);
    const r250 = runProfile(EXTREME_250_ID);
    const nfCool = noiseFreeSuiteSummary(rCool.res.readings, stages);
    const nf250 = noiseFreeSuiteSummary(r250.res.readings, stages);

    const fmt = (tag: string, run: typeof rCool, nf: typeof nfCool) =>
      `${tag.padEnd(23)} | Raw=${run.res.averageScore.toFixed(2)} [${run.res.grade}] NF=${nf.weightedScore.toFixed(2)} | th=${run.res.subScores.thermal.toFixed(1)} soak=${run.res.subScores.heatSoak.toFixed(1)} ac=${run.res.subScores.acousticPower.toFixed(1)} af=${run.res.subScores.airflowDust.toFixed(1)} stab=${run.res.subScores.stability.toFixed(1)} W=${nf.meanPowerW.toFixed(2)} over=${run.res.overTargetSec.toFixed(1)}s negPa=${(run.res.maxNegativePressurePa ?? 0).toFixed(3)} dust=${run.res.dustIngressMg.toFixed(2)}mg | peaks cpu=${run.res.peakTemps.cpu.toFixed(1)} hs=${run.res.peakTemps.hotspot.toFixed(1)} edge=${run.res.peakTemps.edge.toFixed(1)} vram=${run.res.peakTemps.vram.toFixed(1)} ssd=${run.res.peakTemps.ssd.toFixed(1)} dimm=${run.res.peakTemps.dimm.toFixed(1)} cool=${run.res.peakTemps.coolant.toFixed(1)} air=${(run.res.peakTemps.caseAir ?? 0).toFixed(1)} shell=${(run.res.peakTemps.caseShell ?? 0).toFixed(1)} | maxPWM=${Math.round(run.maxD.radiator)}/${Math.round(run.maxD.top)}/${Math.round(run.maxD.bottom)}/${Math.round(run.maxD.aerodeck)}/p${Math.round(run.maxD.pump)}/g${Math.round(run.maxD.gpu)} | maxRPM=${Math.round(run.maxR.radiator)}/${Math.round(run.maxR.top)}/${Math.round(run.maxR.bottom)}/${Math.round(run.maxR.aerodeck)}/p${Math.round(run.maxR.pump)} | rev=${run.res.rpmReversals} jitter=${run.res.rpmJitterPerMin.toFixed(2)} findings=${run.res.badFindings.map((f) => f.id).join(',')}`;

    console.log(`\n=== FULL 41-STAGE (${ambientC}C, dust=${dust}) ===`);
    console.log(fmt('2.5.0 - extreme cooling', rCool, nfCool));
    console.log(fmt('2.5.0 - extreme', r250, nf250));

    expect(rCool.res.unsafeFallbackSec).toBe(0);
    expect(rCool.res.fanStallSec).toBe(0);
    expect(rCool.res.seriesInterferenceSec ?? 0).toBe(0);
    expect(rCool.res.overTargetSec).toBe(0);
    expect(rCool.res.rpmJitterPerMin).toBeLessThan(1.8);

    for (const forbidden of [
      'over-target',
      'unsafe-fallback',
      'stalled-banks',
      'fan-hunting',
      'stagnant-hot',
      'series-fan-interference',
    ]) {
      expect(rCool.res.badFindings.some((f) => f.id === forbidden), forbidden).toBe(false);
    }

    rCool.res.readings.forEach((reading, idx) => {
      if (stages[idx].category !== 'hardwareFault') {
        expect(reading.maxNegativePressurePa, `stage ${idx} negPa`).toBe(0);
        expect(reading.backflowCfmMean, `stage ${idx} backflow`).toBeLessThan(1.5);
      }
    });

    expect(rCool.res.subScores.thermal).toBeGreaterThan(r250.res.subScores.thermal);
    expect(rCool.res.subScores.heatSoak).toBeGreaterThan(r250.res.subScores.heatSoak);

    expect(rCool.res.peakTemps.cpu).toBeLessThan(r250.res.peakTemps.cpu);
    expect(rCool.res.peakTemps.hotspot).toBeLessThan(r250.res.peakTemps.hotspot);
    expect(rCool.res.peakTemps.edge).toBeLessThan(r250.res.peakTemps.edge);
    expect(rCool.res.peakTemps.vram).toBeLessThan(r250.res.peakTemps.vram);
    expect(rCool.res.peakTemps.ssd).toBeLessThan(r250.res.peakTemps.ssd);
    expect(rCool.res.peakTemps.dimm).toBeLessThan(r250.res.peakTemps.dimm);
    expect(rCool.res.peakTemps.coolant).toBeLessThan(r250.res.peakTemps.coolant);
    expect(rCool.res.peakTemps.caseAir!).toBeLessThan(r250.res.peakTemps.caseAir!);
    expect(rCool.res.peakTemps.caseShell!).toBeLessThan(r250.res.peakTemps.caseShell!);

    expect(rCool.maxD.radiator).toBe(100);
    expect(rCool.maxD.top).toBe(100);
    expect(rCool.maxD.bottom).toBe(100);
    expect(rCool.maxD.aerodeck).toBe(100);
    expect(rCool.maxD.pump).toBe(100);
  });
});
