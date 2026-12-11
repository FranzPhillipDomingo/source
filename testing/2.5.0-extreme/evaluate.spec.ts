import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import { DEFAULT_BANK_HARDWARE, readFanHardware } from '@/lib/fanHardware';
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
import { writeExtreme250Profile } from '../gen2-opt/build-profiles.mjs';
import { noiseFreePfpsScore, noiseFreeSuiteSummary } from '../gen2-opt/scorer';

const PROFILE_ID = 'custom:test-profiles/2.5.0-extreme/fancontrol-b4-matx.json';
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

describe('2.5.0 - extreme topology, 50/50 RPM split, all-100% curve ceilings, and CFD evaluation', { timeout: 900000 }, () => {
  it('generates identical 52-curve V287 bundles in testing/ and test-profiles/ with 50/50 RPM splits and 100% ceilings', () => {
    const written = writeExtreme250Profile();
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
    const bankHw = {
      radiator: DEFAULT_BANK_HARDWARE.radiator,
      top: fanHardware.top!,
      bottom: fanHardware.bottom!,
      aerodeck: fanHardware.aerodeck!,
    };
    const profile = loadProfile(PROFILE_ID, '2.5.0 - extreme', raw.FanControl, {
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
      let prev = -Infinity;
      for (let t = 0; t <= 120; t += 1) {
        const duty = interpolateCurve(curve.points, t);
        expect(duty).toBeGreaterThanOrEqual(prev - 1e-9);
        expect(duty).toBeGreaterThanOrEqual(0);
        expect(duty).toBeLessThanOrEqual(100);
        prev = duty;
      }
      if (!curve.name.endsWith('· reading present')) {
        const maxDuty = curve.points[curve.points.length - 1][1];
        const maxTemp = curve.points[curve.points.length - 1][0];
        expect(maxDuty, curve.name).toBe(100);
        if (curve.sensor === 'cpu') expect(maxTemp, curve.name).toBeLessThanOrEqual(95);
        if (curve.sensor === 'hotspot') expect(maxTemp, curve.name).toBeLessThanOrEqual(110);
        if (curve.sensor === 'edge' || curve.sensor === 'vram') expect(maxTemp, curve.name).toBeLessThanOrEqual(95);
        if (curve.sensor === 'ssd') expect(maxTemp, curve.name).toBeLessThanOrEqual(70);
        if (curve.sensor === 'dimm1' || curve.sensor === 'dimm3') expect(maxTemp, curve.name).toBeLessThanOrEqual(85);

        // Verify exact 50/50 RPM split across [T_start, T_max]
        const tStart = curve.points[1][0];
        const tMid = (tStart + maxTemp) / 2;
        const tQ3 = (tMid + maxTemp) / 2;
        if (curve.name.startsWith('Nautilus pump · ')) {
          expect(interpolateCurve(curve.points, tMid), curve.name).toBeCloseTo(50, 1);
        } else {
          const hw = curve.name.startsWith('RS120')
            ? bankHw.radiator
            : curve.name.startsWith('B4 top')
              ? bankHw.top
              : curve.name.startsWith('P12 Pro Reverse')
                ? bankHw.bottom
                : bankHw.aerodeck;
          const maxRpm = hw.rpmByPwm[hw.rpmByPwm.length - 1][1];
          const midFrac = interpolateCurve(hw.rpmByPwm, interpolateCurve(curve.points, tMid)) / maxRpm;
          const q3Frac = interpolateCurve(hw.rpmByPwm, interpolateCurve(curve.points, tQ3)) / maxRpm;
          expect(Math.abs(midFrac - 0.5), `${curve.name} mid=${(midFrac * 100).toFixed(2)}%`).toBeLessThanOrEqual(0.006);
          expect(Math.abs(q3Frac - 0.75), `${curve.name} q3=${(q3Frac * 100).toFixed(2)}%`).toBeLessThanOrEqual(0.006);
        }
      }
    }

    for (const curve of raw.FanControl.FanCurves) {
      if (curve.SelectedMixFunction === 4) {
        expect(curve.SelectedFanCurves).toHaveLength(2);
        expect(curve.SelectedFanCurves![0].Name).toMatch(/· fallback duty$/);
        expect(curve.SelectedFanCurves![1].Name).toMatch(/· reading present$/);
      }
      if (curve.Name.endsWith('· reading present')) {
        expect(curve.Points).toBeDefined();
        expect(curve.Points![0]).toBe('0,0');
        expect(curve.Points![1]).toBe('4,0');
        expect(curve.Points![2]).toMatch(/^12,\d+/);
        expect(curve.Points![3]).toMatch(/^120,\d+/);
      }
    }
  });

  it('passes all 128 telemetry-loss masks, 30 C idle floor, and pairwise series-intake lead', async () => {
    const profiles = await loadRegisteredProfiles();
    const profile = profiles.find((p) => p.id === PROFILE_ID)!;
    expect(profile).toBeDefined();

    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...IDLE_READINGS };
      ALL_SENSORS.forEach((sensor, bit) => {
        if ((mask & (1 << bit)) !== 0) readings[sensor] = null;
      });
      const out = new FanControlRuntime().step(profile, readings, 1, true);
      if (readings.cpu === null) {
        expect(out.radiator).toBe(100);
        expect(out.top).toBeGreaterThanOrEqual(50);
        expect(out.pump).toBe(100);
      }
      if (readings.edge === null || readings.hotspot === null || readings.vram === null) {
        expect(out.top).toBeGreaterThanOrEqual(45);
        expect(out.bottom!).toBeGreaterThanOrEqual(45);
        expect(out.aerodeck!).toBeGreaterThanOrEqual(50);
      }
      if (readings.ssd === null) {
        expect(out.top).toBeGreaterThanOrEqual(42);
        expect(out.bottom!).toBeGreaterThanOrEqual(28);
        expect(out.aerodeck!).toBeGreaterThanOrEqual(42);
      }
      if (readings.dimm1 === null || readings.dimm3 === null) {
        expect(out.top).toBeGreaterThanOrEqual(30);
      }
    }

    const warmIdle = new FanControlRuntime().step(profile, IDLE_READINGS, 1, true, { ambientC: 30, dustBuildup: 0 });
    expect(warmIdle).toEqual({ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 0 });

    const fanHardware = profile.fanHardware!;
    for (const env of [
      { ambientC: 25, dustBuildup: 0 },
      { ambientC: 30, dustBuildup: 0.05 },
      { ambientC: 30, dustBuildup: 0.55 },
      { ambientC: 35, dustBuildup: 0.55 },
    ]) {
      for (const sensor of ALL_SENSORS) {
        for (let t = 25; t <= 110; t += 2) {
          const out = new FanControlRuntime().step(profile, { ...IDLE_READINGS, [sensor]: t }, 1, true, env);
          const adRpm = interpolateCurve(fanHardware.aerodeck!.rpmByPwm, out.aerodeck!);
          const botRpm = interpolateCurve(fanHardware.bottom!.rpmByPwm, out.bottom!);
          if (out.aerodeck! < 99.9) {
            expect(adRpm - botRpm).toBeGreaterThanOrEqual(125);
          } else {
            expect(adRpm).toBeGreaterThanOrEqual(botRpm);
          }
        }
      }
    }
  });

  it('validates steady-state positive pressure, 100% extreme saturation, 32 C burst immunity, and zero idle-fallback-leak', async () => {
    await loadRegisteredProfiles();
    console.log('\n=== Steady State: 2.5.0 - extreme ===');
    for (const { workload, ambientC, dustBuildup, cpuWatts, gpuWatts } of STEADY_WORKLOADS) {
      const preset = WORKLOAD_PRESETS[workload];
      const inputs = {
        profileId: PROFILE_ID,
        ambientC,
        ...preset,
        ...(cpuWatts !== undefined ? { cpuWatts } : {}),
        ...(gpuWatts !== undefined ? { gpuWatts } : {}),
        gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup },
        faults: { ...DEFAULT_FAULTS },
      };
      const m = new B4CFDSolver(inputs).equilibrate(inputs, 28);
      const perf = coolingPerformance(m, ambientC, inputs.faults);
      const nf = noiseFreePfpsScore(perf);
      console.log(
        `${workload.padEnd(8)} (${ambientC}C,${Math.round(dustBuildup * 100)}%) | cpu=${m.physicalTemps.cpu.toFixed(1)} hs=${m.physicalTemps.hotspot.toFixed(1)} edge=${m.physicalTemps.edge.toFixed(1)} ssd=${m.physicalTemps.ssd.toFixed(1)} dimm=${m.physicalTemps.dimm1.toFixed(1)} | pMean=${m.pressuresPa.caseMean.toFixed(2)}Pa neg=${m.diagnostics.negativePressurePa.toFixed(2)} | pwm=${Math.round(m.duties.radiator)}/${Math.round(m.duties.top)}/${Math.round(m.duties.bottom!)}/${Math.round(m.duties.aerodeck!)}/p${Math.round(m.duties.pump)} | W=${perf.powerW.toFixed(1)} dBA=${m.diagnostics.noiseDba.toFixed(1)} af=${perf.subScores.airflowDust.toFixed(1)} NF=${nf.toFixed(1)}`,
      );
      if (ambientC >= 38) {
        expect(m.rpms.aerodeck!).toBeGreaterThanOrEqual(m.rpms.bottom!);
        expect(Math.round(m.duties.radiator)).toBe(100);
        expect(Math.round(m.duties.top)).toBe(100);
        expect(Math.round(m.duties.bottom!)).toBe(100);
        expect(Math.round(m.duties.aerodeck!)).toBe(100);
        expect(Math.round(m.duties.pump)).toBe(100);
      } else {
        expect(m.rpms.aerodeck!).toBeGreaterThan(m.rpms.bottom!);
      }
      if (workload === 'combined' && ambientC === 30) {
        expect(m.physicalTemps.cpu).toBeLessThan(90);
      }
      expect(m.pressuresPa.gpuPlenum).toBeGreaterThan(0);
      expect(m.diagnostics.negativePressurePa).toBe(0);
    }

    const warmIdle = {
      profileId: PROFILE_ID,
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
    expect(maxBurstDelta).toBeLessThan(150);
    expect(maxPumpDelta).toBeLessThan(50);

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
  ])('runs full 41-stage CFD benchmark head-to-head vs 2.3.0 - extreme and 2.2.0-gen2-opt ($ambientC C, dust=$dust)', async ({ ambientC, dust }) => {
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

    const r250 = runProfile(PROFILE_ID);
    const r230 = runProfile('stable230Extreme');
    const r220 = runProfile('stable220Gen2Opt');
    const nf250 = noiseFreeSuiteSummary(r250.res.readings, stages);
    const nf230 = noiseFreeSuiteSummary(r230.res.readings, stages);
    const nf220 = noiseFreeSuiteSummary(r220.res.readings, stages);

    const fmt = (tag: string, run: typeof r250, nf: typeof nf250) =>
      `${tag.padEnd(15)} | Raw=${run.res.averageScore.toFixed(2)} [${run.res.grade}] NF=${nf.weightedScore.toFixed(2)} | th=${run.res.subScores.thermal.toFixed(1)} soak=${run.res.subScores.heatSoak.toFixed(1)} ac=${run.res.subScores.acousticPower.toFixed(1)} af=${run.res.subScores.airflowDust.toFixed(1)} stab=${run.res.subScores.stability.toFixed(1)} W=${nf.meanPowerW.toFixed(2)} over=${run.res.overTargetSec.toFixed(1)}s negPa=${(run.res.maxNegativePressurePa ?? 0).toFixed(3)} dust=${run.res.dustIngressMg.toFixed(2)}mg | peaks cpu=${run.res.peakTemps.cpu.toFixed(1)} hs=${run.res.peakTemps.hotspot.toFixed(1)} edge=${run.res.peakTemps.edge.toFixed(1)} vram=${run.res.peakTemps.vram.toFixed(1)} ssd=${run.res.peakTemps.ssd.toFixed(1)} dimm=${run.res.peakTemps.dimm.toFixed(1)} air=${(run.res.peakTemps.caseAir ?? 0).toFixed(1)} shell=${(run.res.peakTemps.caseShell ?? 0).toFixed(1)} | maxPWM=${Math.round(run.maxD.radiator)}/${Math.round(run.maxD.top)}/${Math.round(run.maxD.bottom)}/${Math.round(run.maxD.aerodeck)}/p${Math.round(run.maxD.pump)}/g${Math.round(run.maxD.gpu)} | maxRPM=${Math.round(run.maxR.radiator)}/${Math.round(run.maxR.top)}/${Math.round(run.maxR.bottom)}/${Math.round(run.maxR.aerodeck)}/p${Math.round(run.maxR.pump)} | rev=${run.res.rpmReversals} jitter=${run.res.rpmJitterPerMin.toFixed(2)} burst=${Math.round(run.res.maxBurstWasteRpm ?? 0)} findings=${run.res.badFindings.map((f) => f.id).join(',')}`;

    console.log(`\n=== FULL 41-STAGE (${ambientC}C, dust=${dust}) ===`);
    console.log(fmt('2.5.0 - extreme', r250, nf250));
    console.log(fmt('2.3.0 - extreme', r230, nf230));
    console.log(fmt('2.2.0-gen2-opt', r220, nf220));

    expect(r250.res.unsafeFallbackSec).toBe(0);
    expect(r250.res.fanStallSec).toBe(0);
    expect(r250.res.maxNegativePressurePa ?? 0).toBe(0);
    expect(r250.res.seriesInterferenceSec ?? 0).toBe(0);
    expect(r250.res.overTargetSec).toBe(0);
    expect(r250.res.rpmJitterPerMin).toBeLessThan(1.8);
    expect(r250.res.grade).toBe('A');
    expect(r250.res.badFindings.some((f) => f.id === 'fan-hunting')).toBe(false);
    expect(r250.res.badFindings.some((f) => f.id === 'dust-ingress')).toBe(false);
    expect(r250.res.badFindings.some((f) => f.id === 'fan-backflow')).toBe(false);
    expect(r250.res.badFindings.some((f) => f.id === 'stagnant-hot')).toBe(false);

    if (ambientC === 25) {
      expect(r250.res.peakTemps.ssd).toBeLessThan(61);
      expect(r250.res.averageScore).toBeGreaterThan(r220.res.averageScore);
      expect(nf250.weightedScore).toBeGreaterThan(nf220.weightedScore);
    } else {
      expect(r250.res.peakTemps.ssd).toBeLessThan(65);
      expect(r250.maxD.radiator).toBeGreaterThanOrEqual(99.5);
      expect(r250.maxD.top).toBeGreaterThanOrEqual(99.5);
      expect(r250.maxD.bottom).toBeGreaterThanOrEqual(99.5);
      expect(r250.maxD.aerodeck).toBeGreaterThanOrEqual(99.5);
      expect(r250.maxD.pump).toBeGreaterThanOrEqual(99.5);
    }
  });
});
