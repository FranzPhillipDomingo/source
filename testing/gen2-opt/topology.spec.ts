import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readFanHardware } from '@/lib/fanHardware';
import {
  FanControlRuntime,
  interpolateCurve,
  loadProfile,
  type NativeFanControlConfig,
  type SensorKey,
  type SensorReadings,
} from '@/lib/fanProfiles';
import { gen220OptCurveShift } from '../../stable/2.2.0-gen2-opt/environment.mjs';
import { GEN2_220_OPT_CURVE_SETS, writeGen220OptProfile } from './build-profiles.mjs';

const ALL_SENSORS: SensorKey[] = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'];
const IDLE_READINGS: SensorReadings = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };

describe('2.2.0-gen2-opt topology, fault safety, and pairwise invariants', () => {
  it('generates valid consolidated V287 bundle and hardware sidecar with zero orphan curves', () => {
    const written = writeGen220OptProfile();
    expect(written.curves).toBeGreaterThanOrEqual(50);
    expect(written.curves).toBeLessThanOrEqual(51);

    const raw = JSON.parse(fs.readFileSync(written.outPath, 'utf8')) as {
      __VERSION__: string;
      FanControl: NativeFanControlConfig;
    };
    const sidecar = JSON.parse(fs.readFileSync(written.sidecarPath, 'utf8')) as {
      label: string;
      baseProfileId: string;
      layout: string;
      fans: Record<string, string>;
    };

    expect(raw.__VERSION__).toBe('287');
    expect(sidecar).toEqual({
      label: '2.2.0-gen2-opt',
      baseProfileId: 'stable110',
      layout: 'verticalAerodeck',
      fans: {
        top: 'lianLiB4StockSlim',
        bottom: 'arcticP12ProReverse',
        aerodeck: 'arcticP12ProPstCo',
      },
    });

    const fanHardware = readFanHardware(sidecar.fans);
    const profile = loadProfile('stable220Gen2Opt', sidecar.label, raw.FanControl, {
      baseProfileId: sidecar.baseProfileId,
      caseLayout: 'verticalAerodeck',
      fanHardware,
    });
    expect(profile.curves.length).toBe(raw.FanControl.FanCurves.length);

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

  it('passes all 128 telemetry-loss states, covers active hotspot/VRAM/DIMM3 spikes, and keeps 30 C idle at floor', () => {
    const outDir = path.resolve(process.cwd(), 'stable/2.2.0-gen2-opt');
    const raw = JSON.parse(fs.readFileSync(path.join(outDir, 'fancontrol-b4-matx.json'), 'utf8')) as {
      FanControl: NativeFanControlConfig;
    };
    const sidecar = JSON.parse(fs.readFileSync(path.join(outDir, 'fancontrol-b4-matx.hardware.json'), 'utf8')) as {
      label: string;
      baseProfileId: string;
      fans: Record<string, string>;
    };
    const fanHardware = readFanHardware(sidecar.fans);
    const profile = loadProfile('stable220Gen2Opt', sidecar.label, raw.FanControl, {
      baseProfileId: sidecar.baseProfileId,
      caseLayout: 'verticalAerodeck',
      fanHardware,
    });

    // Helper using gen220OptCurveShift directly on graph temperatures for deterministic unit checks
    const stepWithEnv = (readings: SensorReadings, env?: { ambientC: number; dustBuildup: number }) => {
      if (!env) return new FanControlRuntime().step(profile, readings, 1, true);
      const shiftedProfile = {
        ...profile,
        curves: profile.curves.map((c) => {
          if (c.kind !== 'graph') return c;
          const shift = gen220OptCurveShift(c.name, env);
          return shift === 0
            ? c
            : { ...c, points: c.points.map(([t, d]) => [t - shift, d] as [number, number]) };
        }),
      };
      return new FanControlRuntime().step(shiftedProfile, readings, 1, true);
    };

    for (let mask = 0; mask < 128; mask++) {
      const readings: SensorReadings = { ...IDLE_READINGS };
      ALL_SENSORS.forEach((sensor, bit) => {
        if ((mask & (1 << bit)) !== 0) readings[sensor] = null;
      });
      const out = stepWithEnv(readings);
      if (readings.cpu === null) {
        expect(out.radiator).toBeGreaterThanOrEqual(60);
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

    // Active sensor coverage (hotspot spike, VRAM spike, DIMM1 loss with warm DIMM3)
    const hotSpotOnly = stepWithEnv({ ...IDLE_READINGS, edge: 62, hotspot: 91, vram: 68 });
    expect(hotSpotOnly.aerodeck!).toBeGreaterThan(20);
    expect(hotSpotOnly.bottom!).toBeGreaterThan(15);

    const vramOnly = stepWithEnv({ ...IDLE_READINGS, edge: 62, hotspot: 72, vram: 89 });
    expect(vramOnly.aerodeck!).toBeGreaterThan(20);
    expect(vramOnly.bottom!).toBeGreaterThan(15);

    const dimm3WarmWithDimm1Lost = stepWithEnv({ ...IDLE_READINGS, dimm1: null, dimm3: 68 });
    expect(dimm3WarmWithDimm1Lost.top).toBeGreaterThanOrEqual(30);
    const dimm3WarmHealthy = stepWithEnv({ ...IDLE_READINGS, dimm1: 50, dimm3: 68 });
    expect(dimm3WarmHealthy.top).toBeGreaterThan(15);
    expect(dimm3WarmHealthy.top).toBeLessThanOrEqual(26);

    // 30 C clean idle must remain strictly at floor
    const warmIdle = stepWithEnv(IDLE_READINGS, { ambientC: 30, dustBuildup: 0 });
    expect(warmIdle).toEqual({ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 0 });

    // Pairwise AeroDeck > Bottom RPM lead and Top <= 26% across all single-sensor sweeps & env shifts
    expect(GEN2_220_OPT_CURVE_SETS).toBeDefined();
    for (const env of [
      { ambientC: 25, dustBuildup: 0 },
      { ambientC: 30, dustBuildup: 0.05 },
      { ambientC: 30, dustBuildup: 0.55 },
      { ambientC: 35, dustBuildup: 0.55 },
    ]) {
      for (const sensor of ALL_SENSORS) {
        for (let t = 25; t <= 105; t += 2) {
          const out = stepWithEnv({ ...IDLE_READINGS, [sensor]: t }, env);
          const adRpm = interpolateCurve(fanHardware.aerodeck!.rpmByPwm, out.aerodeck!);
          const botRpm = interpolateCurve(fanHardware.bottom!.rpmByPwm, out.bottom!);
          expect(adRpm).toBeGreaterThan(botRpm);
          expect(out.top).toBeLessThanOrEqual(26);
        }
      }
    }
  });
});
