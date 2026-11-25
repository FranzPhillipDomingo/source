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
  it('enforces continuous proven idle floors across alpha3 and alpha4 without zero-coasting startPercent', () => {
    for (const pid of ['alpha3', 'alpha4'] as const) {
      const p = PROFILES[pid];
      expect(p.controls.radiator.startPercent).toBe(0);
      expect(p.controls.top.startPercent).toBe(0);
      expect(p.controls.bottom.startPercent).toBe(0);

      const rt = new FanControlRuntime();
      const idle: SensorReadings = { cpu: 52, edge: 44, hotspot: 48, vram: 50, ssd: 49, dimm1: 40, dimm3: 41 };
      const out = rt.step(p, idle, 1, true);
      expect(out.radiator).toBeCloseTo(24, 5);
      expect(out.top).toBeCloseTo(24, 5);
      expect(out.bottom).toBeCloseTo(18, 5);
      expect(out.pump).toBeCloseTo(75, 5);
    }
  });

  it('keeps alpha4 curves monotonically non-decreasing across all sensors', () => {
    const p = PROFILES.alpha4;
    for (const graph of p.curves) {
      if (graph.kind !== 'graph') continue;
      let prev = -Infinity;
      for (let t = 0; t <= 105; t += 1) {
        const v = interpolateCurve(graph.points, t);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = v;
      }
    }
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
    const p = PROFILES.alpha4;

    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...base };
      SENSORS.forEach((s, bit) => {
        if ((mask & (1 << bit)) !== 0) readings[s] = null;
      });
      const rt = new FanControlRuntime();
      const out = rt.step(p, readings, 1, true);

      if (readings.cpu === null) {
        expect(out.radiator).toBeGreaterThanOrEqual(70);
        expect(out.pump).toBeGreaterThanOrEqual(85);
      }
      if (readings.edge === null && readings.hotspot === null && readings.vram === null) {
        expect(out.bottom).toBeGreaterThanOrEqual(50);
      }
      if (mask === 127) {
        expect(out.radiator).toBeGreaterThanOrEqual(70);
        expect(out.top).toBeGreaterThanOrEqual(50);
        expect(out.bottom).toBeGreaterThanOrEqual(50);
        expect(out.pump).toBeGreaterThanOrEqual(85);
      }
    }
  });

  it('ignores 3-second CPU spikes below upDelay and latches emergency holds across hysteresis window', () => {
    const rt = new FanControlRuntime();
    rt.reset({ radiator: 24, top: 24, bottom: 18, pump: 75 });
    const idle: SensorReadings = { cpu: 55, edge: 45, hotspot: 48, vram: 50, ssd: 49, dimm1: 41, dimm3: 41 };
    for (let s = 0; s < 5; s++) rt.step(PROFILES.alpha4, idle, 1, false);

    // 3s 78C CPU burst (< 6s upDelay) must not jump radiator duty
    for (let s = 0; s < 3; s++) {
      const spikeOut = rt.step(PROFILES.alpha4, { ...idle, cpu: 78 }, 1, false);
      expect(spikeOut.radiator).toBe(24);
    }

    // Immediate emergency CPU hold at 90C trips 100% and latches at 87C until <= 85C + downDelay
    const emergency = rt.step(PROFILES.alpha4, { ...idle, cpu: 90 }, 1, false);
    expect(emergency.radiator).toBe(100);
    const stillLatched = rt.step(PROFILES.alpha4, { ...idle, cpu: 87 }, 1, false);
    expect(stillLatched.radiator).toBe(100);
  });

  it('matches Adrenalin curve & calibration RPM points accurately', () => {
    expect(ADRENALIN_GPU_CURVE.alpha4[2]).toEqual([77, 33]);
    expect(gpuCurveDuty('alpha4', 45, true)).toBe(0);
    expect(gpuCurveDuty('alpha4', 77, true)).toBeCloseTo(33, 5);
    expect(interpolateCurve(RPM_CALIBRATION.radiator, 24)).toBeCloseTo(507, 5);
    expect(interpolateCurve(RPM_CALIBRATION.bottom, 18)).toBeCloseTo(812, 5);
  });
});
