import { describe, expect, it } from 'vitest';
import {
  ADRENALIN_GPU_CURVE,
  FanControlRuntime,
  PROFILES,
  RPM_CALIBRATION,
  SensorKey,
  SensorReadings,
  gpuCurveDuty,
  interpolateCurve,
} from './fanProfiles';

const SENSORS: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];

describe('FanControl curves and runtime logic', () => {
  it('enforces continuous proven idle floors across alpha3, alpha4, and beta.1 without zero-coasting startPercent', () => {
    for (const pid of ['alpha3', 'alpha4', 'profileAlpha'] as const) {
      const p = PROFILES[pid];
      expect(p.controls.radiator.startPercent).toBe(0);
      expect(p.controls.top.startPercent).toBe(0);
      expect(p.controls.bottom.startPercent).toBe(0);

      const rt = new FanControlRuntime();
      const idle: SensorReadings = { cpu: 42, edge: 42, hotspot: 45, vram: 45, ssd: 42, dimm1: 40, dimm3: 40 };
      const out = rt.step(p, idle, 1, true);
      expect(out.radiator).toBeCloseTo(24, 5);
      expect(out.top).toBeCloseTo(24, 5);
      expect(out.bottom).toBeCloseTo(18, 5);
      expect(out.pump).toBeCloseTo(75, 5);
    }
  });

  it('keeps alpha4 and profile alpha curves monotonically non-decreasing across all sensors', () => {
    for (const p of [PROFILES.alpha4, PROFILES.profileAlpha]) {
      for (const graph of p.curves) {
        if (graph.kind !== 'graph') continue;
        let prev = -Infinity;
        for (let t = 0; t <= 105; t += 1) {
          const v = interpolateCurve(graph.points, t);
          expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
          prev = v;
        }
      }
    }
  });

  it('balances warm-idle exhaust, quiet CPU bottom intake, GPU static pressure, and simultaneous top boost', () => {
    const idle = { cpu: 55, edge: 46, hotspot: 49, vram: 50, ssd: 49, dimm1: 44, dimm3: 44 };
    const profile = PROFILES.profileAlpha;
    const duty = (readings: Partial<SensorReadings>) => new FanControlRuntime().step(profile, { ...idle, ...readings }, 1, true);

    const warm = duty({});
    expect(warm.radiator).toBeCloseTo(28.857142857, 5);
    expect(warm.top).toBeCloseTo(30.7, 5);
    expect(warm.bottom).toBe(18);
    expect(warm.pump).toBe(75);

    const light = duty({ cpu: 62, edge: 51, hotspot: 58, vram: 56, ssd: 52, dimm1: 47, dimm3: 47 });
    expect(light.radiator).toBe(35);
    expect(light.top).toBeCloseTo(34.4375, 5);
    expect(light.bottom).toBeCloseTo(24.285714, 5);

    const render = duty({ cpu: 84 });
    expect(render.radiator).toBeCloseTo(77.666667, 5);
    expect(render.bottom).toBe(18);
    expect(render.pump).toBe(100);

    const gpu = { edge: 63, hotspot: 79, vram: 69 };
    const combined = duty({ ...gpu, cpu: 75 });
    expect(combined.top).toBeCloseTo(53.333333, 5);
    expect(combined.top).toBeGreaterThan(duty(gpu).top);
    expect(combined.top).toBeGreaterThan(duty({ cpu: 75 }).top);
    expect(combined.bottom).toBe(64);
    expect(combined.bottom).toBeCloseTo(duty(gpu).bottom);
    expect(duty({ cpu: 75, hotspot: null }).top).toBe(50);

    expect(duty({ ssd: 62 }).top).toBe(79);
    expect(duty({ ssd: 62 }).bottom).toBe(33);
    expect(duty({ dimm1: 66 }).top).toBe(78);
    expect(duty({ dimm3: 66 }).top).toBe(78);
  });

  it('keeps alpha4 quieter at 52C SSD / 76C CPU and leads top exhaust ahead of bottom intake during GPU heat', () => {
    const rt3 = new FanControlRuntime();
    const rt4 = new FanControlRuntime();
    const mildSsd: SensorReadings = { cpu: 55, edge: 48, hotspot: 52, vram: 52, ssd: 52, dimm1: 42, dimm3: 42 };
    expect(rt4.step(PROFILES.alpha4, mildSsd, 1, true).top).toBe(24);
    expect(rt3.step(PROFILES.alpha3, mildSsd, 1, true).top).toBeGreaterThan(24);

    // Hot GPU (81C hotspot): alpha4 top exhaust leads bottom intake to clear Screen Cooling plume
    const gpuHot: SensorReadings = { cpu: 64, edge: 71, hotspot: 81, vram: 74, ssd: 52, dimm1: 45, dimm3: 45 };
    const out4 = rt4.step(PROFILES.alpha4, gpuHot, 1, true);
    expect(out4.top).toBeGreaterThan(out4.bottom);
    expect(out4.radiator).toBeGreaterThanOrEqual(30);
  });

  it('matches the native-file warm-idle comparison and resolves baseline mixed fallback curves', () => {
    const idle: SensorReadings = { cpu: 55, edge: 46, hotspot: 49, vram: 50, ssd: 49, dimm1: 44.5, dimm3: 44.3 };
    const runtime = new FanControlRuntime();
    const baseline = runtime.step(PROFILES.main, idle, 1, true);
    expect(baseline.radiator).toBeCloseTo(32.5);
    expect(baseline.top).toBeCloseTo(35.8);
    expect(baseline.bottom).toBeCloseTo(21.78);
    expect(baseline.pump).toBe(75);
    const missing = runtime.step(PROFILES.main, { ...idle, edge: null, hotspot: null, vram: null }, 1, true);
    expect(missing.top).toBeGreaterThanOrEqual(50);
    expect(missing.bottom).toBeGreaterThanOrEqual(50);
  });

  it('passes all 128 telemetry loss states without dropping below safe minimums', () => {
    const base: SensorReadings = { cpu: 55, edge: 45, hotspot: 48, vram: 50, ssd: 49, dimm1: 41, dimm3: 41 };
    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...base };
      SENSORS.forEach((s, bit) => {
        if ((mask & (1 << bit)) !== 0) readings[s] = null;
      });
      for (const p of [PROFILES.alpha4, PROFILES.profileAlpha]) {
        const out = new FanControlRuntime().step(p, readings, 1, true);
        if (readings.cpu === null) {
          expect(out.radiator).toBeGreaterThanOrEqual(70);
          expect(out.top).toBeGreaterThanOrEqual(65);
          expect(out.pump).toBe(100);
        }
        if (readings.edge === null || readings.hotspot === null || readings.vram === null) {
          expect(out.top).toBeGreaterThanOrEqual(50);
          expect(out.bottom).toBeGreaterThanOrEqual(50);
        }
        if (readings.ssd === null) {
          expect(out.top).toBeGreaterThanOrEqual(47);
          expect(out.bottom).toBeGreaterThanOrEqual(28);
        }
        if (readings.dimm1 === null || readings.dimm3 === null) expect(out.top).toBeGreaterThanOrEqual(34);
      }
    }
  });

  it('ignores 3-second CPU spikes up to 86 C while catching harsh soak and emergency holds', () => {
    const rt = new FanControlRuntime();
    rt.reset({ radiator: 24, top: 24, bottom: 18, pump: 75 });
    const idle: SensorReadings = { cpu: 55, edge: 46, hotspot: 49, vram: 50, ssd: 49, dimm1: 44, dimm3: 44 };
    for (let s = 0; s < 5; s++) rt.step(PROFILES.profileAlpha, idle, 1, false);

    // 3s 78C CPU burst (< 4s upDelay) must not jump case fan duties
    for (let s = 0; s < 4; s++) {
      const spikeOut = rt.step(PROFILES.profileAlpha, { ...idle, cpu: 78 }, 1, false);
      expect(spikeOut.radiator).toBeCloseTo(28.857142857, 5);
      expect(spikeOut.top).toBeCloseTo(30.7, 5);
      expect(spikeOut.bottom).toBe(18);
    }

    // Immediate emergency CPU hold trips at 88 C (and 90 C) and latches at 87 C until <= 83.5 C + downDelay
    const emergency = rt.step(PROFILES.profileAlpha, { ...idle, cpu: 90 }, 1, false);
    expect(emergency.radiator).toBe(100);
    expect(emergency.top).toBe(100);
    const stillLatched = rt.step(PROFILES.profileAlpha, { ...idle, cpu: 87 }, 1, false);
    expect(stillLatched.radiator).toBe(100);

    // Harsh-filter soak above 86.4 C trips within 1 s
    const soakRt = new FanControlRuntime();
    soakRt.reset({ radiator: 24, top: 24, bottom: 18, pump: 75 });
    for (let s = 0; s < 5; s++) soakRt.step(PROFILES.profileAlpha, idle, 1, false);
    soakRt.step(PROFILES.profileAlpha, { ...idle, cpu: 87.2 }, 1, false);
    const soakTripped = soakRt.step(PROFILES.profileAlpha, { ...idle, cpu: 87.2 }, 1, false);
    expect(soakTripped.radiator).toBe(92);
    expect(soakTripped.top).toBe(88);
  });

  it('matches Adrenalin curve & calibration RPM points accurately', () => {
    expect(ADRENALIN_GPU_CURVE.alpha4[2]).toEqual([77, 33]);
    expect(gpuCurveDuty('alpha4', 45, true)).toBe(0);
    expect(gpuCurveDuty('alpha4', 77, true)).toBeCloseTo(33, 5);
    expect(interpolateCurve(RPM_CALIBRATION.radiator, 24)).toBeCloseTo(507, 5);
    expect(interpolateCurve(RPM_CALIBRATION.bottom, 18)).toBeCloseTo(812, 5);
  });

  it('honors Start/Stop % deadband cutoffs for zero-RPM chassis profiles and amateur', () => {
    const rt = new FanControlRuntime();
    rt.reset({ radiator: 0, top: 0, bottom: 0, pump: 100 });
    const idle: SensorReadings = { cpu: 45, edge: 42, hotspot: 46, vram: 45, ssd: 42, dimm1: 40, dimm3: 40 };
    const amateurIdle = rt.step(PROFILES.amateur, idle, 1, false);
    // Amateur sets SelectedStart 35 on radiator: low idle demand stalls radiator at 0%
    expect(amateurIdle.radiator).toBe(0);
    // Amateur's broken partial GPU fallback curve (Hotspot Sensor Present = 0% below 55 C) falsely drives top/bottom to 50% at idle
    expect(amateurIdle.top).toBe(50);

    // Clone profileAlpha with Start=35% / Stop=20% deadband on bottom intake to verify full start/stop hysteresis
    const gated = structuredClone(PROFILES.profileAlpha);
    gated.controls.bottom.startPercent = 35;
    gated.controls.bottom.stopPercent = 20;
    const rtGated = new FanControlRuntime();
    rtGated.reset({ radiator: 24, top: 24, bottom: 0, pump: 75 });

    // Target is 18% (< 35% startPercent): stays stalled at 0%
    expect(rtGated.step(gated, idle, 1, false).bottom).toBe(0);
    // Warm GPU pushes target >= 35%: spins up
    expect(rtGated.step(gated, { ...idle, hotspot: 72 }, 1, true).bottom).toBeGreaterThanOrEqual(35);
    // Target drops to ~29% (>= 20% stopPercent): stays spinning
    expect(rtGated.step(gated, { ...idle, edge: 54 }, 1, true).bottom).toBeGreaterThanOrEqual(20);
    // Target drops to 18% (< 20% stopPercent): cuts back to 0%
    expect(rtGated.step(gated, idle, 1, true).bottom).toBe(0);
  });
});
