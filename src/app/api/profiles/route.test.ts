import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FanControlRuntime,
  PROFILES,
  getBenchmarkProfileCategory,
  hasEnvironmentCompensation,
  profileCategory,
  type ProfileDefinition,
} from '@/lib/fanProfiles';
import { GET } from './route';

describe('GET /api/profiles', () => {
  it.each([
    ['1.1.0', 'stable110', 71],
    ['1.1.0-lite', 'stable110Lite', 39],
  ])('loads the %s Arctic fan swap and its inherited controls', async (version, baseId, curveCount) => {
    const { profiles } = (await (await GET()).json()) as { profiles: ProfileDefinition[] };
    const profile = profiles.find(({ id }) => id === `custom:test-profiles/${version}-arctic/fancontrol-b4-matx.json`)!;
    const base = profiles.find(({ id }) => id === baseId)!;
    expect(profile.baseProfileId).toBe(base.id);
    expect(base.fanHardware).toBeUndefined();
    expect(profile.curves).toHaveLength(curveCount);
    expect(profile.controls.pump).toEqual(base.controls.pump);
    expect(profile.controls.bottom).toEqual(base.controls.bottom);
    expect(profile.fanHardware?.top).toMatchObject({ name: 'ARCTIC P12 Slim PWM PST', ratedCurrentA: 0.12 });
    expect(profile.fanHardware?.radiator).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(profile.fanHardware?.bottom).toBeUndefined();

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const runtime = new FanControlRuntime();
    expect(runtime.step(profile, idle, 1, true)).toMatchObject({ radiator: 16, top: 24, pump: 75 });
    runtime.step(profile, { ...idle, cpu: 75 }, 1);
    for (let second = 0; second < 60; second++) {
      expect(runtime.step(profile, idle, 1).radiator).toBeGreaterThanOrEqual(24);
    }
    expect(runtime.step(profile, idle, 1).radiator).toBeLessThan(24);
    expect(runtime.step(profile, { ...idle, cpu: null }, 1, true)).toMatchObject({ radiator: 100, top: 74, pump: 100 });

    const load = { ...idle, cpu: 68, hotspot: 78 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0.55 });
    expect(dusty.radiator).toBeGreaterThan(clean.radiator);
  });

  it.each([
    ['stable110', '1.1.0'],
    ['stable110Lite', '1.1.0-lite'],
  ])('exposes %s with a timed radiator cooldown floor', async (id, label) => {
    const response = await GET();
    const body = (await response.json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    expect(body.profileSources.find((source) => source.id === id)?.relPath)
      .toBe(`stable/${label}/fancontrol-b4-matx.json`);
    const profile = body.profiles.find((candidate) => candidate.id === id);
    if (!profile) throw new Error(`Missing benchmark profile ${id}`);
    expect(profile.label).toBe(label);

    const runtime = new FanControlRuntime();
    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    expect(runtime.step(profile, idle, 1, true).radiator).toBe(28);
    runtime.step(profile, { ...idle, cpu: 75 }, 1);
    for (let second = 0; second < 60; second++) {
      expect(runtime.step(profile, idle, 1).radiator).toBeGreaterThanOrEqual(40);
    }
    expect(runtime.step(profile, idle, 1).radiator).toBeLessThan(40);
  });

  it.each([
    'stable1001', 'stable1001Lite', 'stable1002', 'stable1002Lite', 'stable110', 'stable110Lite',
  ])('applies independent room and dust compensation to the %s curves', async (id) => {
    const response = await GET();
    const { profiles } = (await response.json()) as { profiles: ProfileDefinition[] };
    const profile = profiles.find((candidate) => candidate.id === id);
    if (!profile) throw new Error(`Missing benchmark profile ${id}`);

    const readings = { cpu: 68, edge: 35, hotspot: 78, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const clean = new FanControlRuntime().step(profile, readings, 1, true, { ambientC: 25, dustBuildup: 0 });
    const warm = new FanControlRuntime().step(profile, readings, 1, true, { ambientC: 30, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, readings, 1, true, { ambientC: 25, dustBuildup: 0.55 });

    expect(clean.radiator).toBeCloseTo(59.2);
    expect(warm.radiator).toBeCloseTo(73.24);
    expect(dusty.radiator).toBeCloseTo(80.4);
    expect(clean.bottom).toBeCloseTo(22.1);
    expect(warm.bottom).toBeCloseTo(22.4);
    expect(dusty.bottom).toBeCloseTo(22.6775);
  });

  it('detects both beta releases, deeper documentation, and baseline configs', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      files: Array<{ relPath: string }>;
      profiles: Array<{ id: string; label: string; curves: unknown[] }>;
      profileSources: Array<{ id: string; relPath: string }>;
    };

    const ids = new Set(body.profiles.map((p) => p.id));
    expect(body.profileSources.find((s) => s.relPath === 'stable/1.0.0/fancontrol-b4-matx.json')?.id).toBe('stable');
    expect(body.profiles.find((p) => p.id === 'stable')).toEqual(PROFILES.stable);
    expect(body.profileSources.find((s) => s.relPath === 'stable/1.0.0-lite/fancontrol-b4-matx.json')?.id).toBe('stableLite');
    expect(body.profiles.find((p) => p.id === 'stableLite')).toEqual(PROFILES.stableLite);
    expect(body.profileSources.find((s) => s.relPath === 'beta/0.1.0-beta.3/fancontrol-b4-matx.json')?.id).toBe('beta3');
    expect(body.profiles.find((p) => p.id === 'beta3')).toEqual(PROFILES.beta3);
    expect(body.profileSources.find((s) => s.relPath === 'beta/0.1.0-beta.2/fancontrol-b4-matx.json')?.id).toBe('beta2');
    expect(body.profiles.find((p) => p.id === 'beta2')).toEqual(PROFILES.beta2);
    expect(ids.has('profileAlpha')).toBe(true);
    expect(ids.has('alpha4')).toBe(true);
    expect(ids.has('alpha3')).toBe(true);
    expect(ids.has('main')).toBe(true);
    expect(ids.has('average')).toBe(true);
    expect(ids.has('basic')).toBe(true);
    expect(ids.has('amateur')).toBe(true);
    expect(body.profiles.filter((p) => p.id.startsWith('custom:profile-')).length).toBe(0);
    expect(ids.has('average')).toBe(true);
    expect(ids.has('basic')).toBe(true);
    expect(ids.has('amateur')).toBe(true);

    const relPaths = new Set(body.files.map((f) => f.relPath));
    expect(relPaths.has('beta/0.1.0-beta.1/fancontrol-b4-matx.json')).toBe(true);
    expect(relPaths.has('beta/0.1.0-beta.1/README.md')).toBe(true);
    expect(relPaths.has('beta/0.1.0-beta.1/fans/positions/side-rear.md')).toBe(true);
    expect(relPaths.has('profile alpha.json')).toBe(true);

    const detectedBeta = body.profileSources.find((s) => s.relPath === 'beta/0.1.0-beta.1/fancontrol-b4-matx.json');
    expect(detectedBeta?.id).toBe('profileAlpha');
  });

  it.each([
    ['stable110Aerodeck', '1.1.0-aerodeck', 'stable110', 79],
    ['stable110LiteAerodeck', '1.1.0-lite-aerodeck', 'stable110Lite', 45],
  ])('loads %s (%s) as a canonical AeroDeck stable release with P12 Pro PST CO on the AeroDeck', async (id, label, baseId, curveCount) => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe(`stable/${label}/fancontrol-b4-matx.json`);
    expect(profiles.some((candidate) => candidate.id === `custom:test-profiles/${label}/fancontrol-b4-matx.json`)).toBe(false);

    const profile = profiles.find((candidate) => candidate.id === id)!;
    const base = profiles.find((candidate) => candidate.id === baseId)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe(label);
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(profile.baseProfileId).toBe(base.id);
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(curveCount);
    expect(profile.controls.aerodeck).toMatchObject({ minPercent: 10, maxPercent: 100 });
    expect(profile.fanHardware?.top).toMatchObject({ name: 'ARCTIC P12 Slim PWM PST', ratedCurrentA: 0.12 });
    expect(profile.fanHardware?.aerodeck).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(profile.fanHardware?.bottom).toBeUndefined();
    expect(profile.fanHardware?.radiator).toBeUndefined();
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const swap = profiles.find((candidate) => candidate.id === 'custom:test-profiles/1.1.0-arctic/fancontrol-b4-matx.json');
    if (swap) expect(profileCategory(swap)).toBe('Fan swaps');

    const rawConfig = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'stable', label, 'fancontrol-b4-matx.json'), 'utf8'),
    ) as {
      FanControl: {
        Controls: Array<{ Identifier: string; NickName: string; Enable: boolean; IsHidden: boolean; SelectedFanCurve: { Name: string } | null; PairedFanSensor: { Identifier: string } | null }>;
        FanSensors: Array<{ Identifier: string; NickName: string; IsHidden: boolean }>;
      };
    };
    expect(rawConfig.FanControl.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/3')).toMatchObject({
      NickName: 'Vertical AeroDeck Intake - ARCTIC P12 Pro PST CO',
      Enable: true,
      IsHidden: false,
      SelectedFanCurve: { Name: 'Vertical AeroDeck intake' },
      PairedFanSensor: { Identifier: '/lpc/it8696e/fan/3' },
    });
    expect(rawConfig.FanControl.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/3')).toMatchObject({
      NickName: 'Vertical AeroDeck 3x P12 Pro PST CO RPM',
      IsHidden: false,
    });

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const runtime = new FanControlRuntime();
    expect(runtime.step(profile, idle, 1, true)).toEqual({ radiator: 28, top: 13, bottom: 14, aerodeck: 10, pump: 75 });
    runtime.step(profile, { ...idle, cpu: 75 }, 1);
    for (let second = 0; second < 60; second++) {
      expect(runtime.step(profile, idle, 1).radiator).toBeGreaterThanOrEqual(40);
    }
    expect(runtime.step(profile, idle, 1).radiator).toBeLessThan(40);
    expect(runtime.step(profile, { ...idle, cpu: null }, 1, true)).toMatchObject({ radiator: 100, top: 60, pump: 100 });
    expect(runtime.step(profile, { ...idle, hotspot: null }, 1, true)).toMatchObject({ top: 48, bottom: 48, aerodeck: 48 });

    const load = { ...idle, cpu: 68, hotspot: 86 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.55 });
    expect(dusty.radiator).toBeGreaterThan(clean.radiator);
    expect(dusty.aerodeck!).toBeGreaterThan(clean.aerodeck!);
  });

  it.each([
    ['stable115Aerodeck', '1.1.5-aerodeck', 'stable110', 79],
    ['stable115LiteAerodeck', '1.1.5-lite-aerodeck', 'stable110Lite', 45],
  ])('loads %s (%s) with coordinated P12 Pro Reverse inner intake and P12 Pro PST CO AeroDeck', async (id, label, baseId, curveCount) => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe(`stable/${label}/fancontrol-b4-matx.json`);

    const profile = profiles.find((candidate) => candidate.id === id)!;
    const base = profiles.find((candidate) => candidate.id === baseId)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe(label);
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(profile.baseProfileId).toBe(base.id);
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(curveCount);
    expect(profile.controls.bottom).toMatchObject({ minPercent: 10, maxPercent: 100 });
    expect(profile.controls.aerodeck).toMatchObject({ minPercent: 13, maxPercent: 100 });
    expect(profile.fanHardware?.top).toMatchObject({ name: 'ARCTIC P12 Slim PWM PST', ratedCurrentA: 0.12 });
    expect(profile.fanHardware?.bottom).toMatchObject({ name: 'ARCTIC P12 Pro Reverse', ratedCurrentA: 0.4 });
    expect(profile.fanHardware?.aerodeck).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(profile.fanHardware?.radiator).toBeUndefined();
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const rawConfig = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'stable', label, 'fancontrol-b4-matx.json'), 'utf8'),
    ) as {
      FanControl: {
        Controls: Array<{ Identifier: string; NickName: string; Enable: boolean; IsHidden: boolean; MinimumPercent?: number; SelectedFanCurve: { Name: string } | null; PairedFanSensor: { Identifier: string } | null }>;
        FanSensors: Array<{ Identifier: string; NickName: string; IsHidden: boolean }>;
      };
    };
    expect(rawConfig.FanControl.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/2')).toMatchObject({
      NickName: 'Inner Front Intake - ARCTIC P12 Pro Reverse',
      Enable: true,
      IsHidden: false,
      MinimumPercent: 10,
    });
    expect(rawConfig.FanControl.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/3')).toMatchObject({
      NickName: 'Vertical AeroDeck Intake - ARCTIC P12 Pro PST CO',
      Enable: true,
      IsHidden: false,
      MinimumPercent: 13,
      SelectedFanCurve: { Name: 'Vertical AeroDeck intake' },
      PairedFanSensor: { Identifier: '/lpc/it8696e/fan/3' },
    });
    expect(rawConfig.FanControl.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/3')).toMatchObject({
      NickName: 'Vertical AeroDeck 3x P12 Pro PST CO RPM',
      IsHidden: false,
    });

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const runtime = new FanControlRuntime();
    expect(runtime.step(profile, idle, 1, true)).toEqual({ radiator: 28, top: 13, bottom: 10, aerodeck: 13, pump: 75 });
    runtime.step(profile, { ...idle, cpu: 75 }, 1);
    for (let second = 0; second < 60; second++) {
      expect(runtime.step(profile, idle, 1).radiator).toBeGreaterThanOrEqual(40);
    }
    expect(runtime.step(profile, idle, 1).radiator).toBeLessThan(40);
    expect(runtime.step(profile, { ...idle, cpu: null }, 1, true)).toMatchObject({ radiator: 100, top: 60, pump: 100 });
    expect(runtime.step(profile, { ...idle, hotspot: null }, 1, true)).toMatchObject({ top: 48, bottom: 48, aerodeck: 48 });
    expect(runtime.step(profile, { ...idle, ssd: null }, 1, true)).toMatchObject({ top: 47, bottom: 28, aerodeck: 34 });

    const load = { ...idle, cpu: 68, hotspot: 86 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.55 });
    expect(dusty.radiator).toBeGreaterThan(clean.radiator);
    expect(dusty.aerodeck!).toBeGreaterThan(clean.aerodeck!);
    expect(dusty.aerodeck! - clean.aerodeck!).toBeGreaterThan(dusty.bottom! - clean.bottom!);
  });

  it.each([
    { id: 'stable150Aerodeck', label: '1.5.0-aerodeck', baseId: 'stable110', curveCount: 79, minTop: 13, minBot: 8, minAd: 32, idleRad55: 10 + 2 * 30 / 31, cpuFallbackTop: 60, recoveryHoldSec: 45, recoveryDuty: 24 },
    { id: 'stable150LiteAerodeck', label: '1.5.0-lite-aerodeck', baseId: 'stable110Lite', curveCount: 45, minTop: 13, minBot: 8, minAd: 32, idleRad55: 13, cpuFallbackTop: 60, recoveryHoldSec: 45, recoveryDuty: 24 },
    { id: 'stable170Aerodeck', label: '1.7.0-aerodeck', baseId: 'stable110', curveCount: 79, minTop: 12, minBot: 6, minAd: 27, idleRad55: 10 + 30 / 31, cpuFallbackTop: 64, recoveryHoldSec: 30, recoveryDuty: 20 },
    { id: 'stable170LiteAerodeck', label: '1.7.0-lite-aerodeck', baseId: 'stable110Lite', curveCount: 45, minTop: 12, minBot: 6, minAd: 27, idleRad55: 12, cpuFallbackTop: 64, recoveryHoldSec: 30, recoveryDuty: 20 },
  ])('loads $id ($label) with swapped P12 Pro PST CO radiator and Corsair RS120 AeroDeck', async ({
    id, label, baseId, curveCount, minTop, minBot, minAd, idleRad55, cpuFallbackTop, recoveryHoldSec, recoveryDuty,
  }) => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe(`stable/${label}/fancontrol-b4-matx.json`);

    const profile = profiles.find((candidate) => candidate.id === id)!;
    const base = profiles.find((candidate) => candidate.id === baseId)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe(label);
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(profile.baseProfileId).toBe(base.id);
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(curveCount);
    expect(profile.controls.radiator).toMatchObject({ minPercent: 10, maxPercent: 100 });
    expect(profile.controls.top).toMatchObject({ minPercent: minTop, maxPercent: 100 });
    expect(profile.controls.bottom).toMatchObject({ minPercent: minBot, maxPercent: 100 });
    expect(profile.controls.aerodeck).toMatchObject({ minPercent: minAd, maxPercent: 100 });
    expect(profile.fanHardware?.radiator).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(profile.fanHardware?.top).toMatchObject({ name: 'ARCTIC P12 Slim PWM PST', ratedCurrentA: 0.12 });
    expect(profile.fanHardware?.bottom).toMatchObject({ name: 'ARCTIC P12 Pro Reverse', ratedCurrentA: 0.4 });
    expect(profile.fanHardware?.aerodeck).toMatchObject({ name: 'Corsair RS120', ratedCurrentA: 0.4 });
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const rawConfig = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'stable', label, 'fancontrol-b4-matx.json'), 'utf8'),
    ) as {
      FanControl: {
        Controls: Array<{ Identifier: string; NickName: string; Enable: boolean; IsHidden: boolean; MinimumPercent?: number; SelectedFanCurve: { Name: string } | null; PairedFanSensor: { Identifier: string } | null }>;
        FanSensors: Array<{ Identifier: string; NickName: string; IsHidden: boolean }>;
      };
    };
    expect(rawConfig.FanControl.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0')).toMatchObject({
      NickName: 'Side Intake - ARCTIC P12 Pro PST CO',
      Enable: true,
      MinimumPercent: 10,
    });
    expect(rawConfig.FanControl.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/3')).toMatchObject({
      NickName: 'Vertical AeroDeck Intake - Corsair RS120',
      Enable: true,
      IsHidden: false,
      MinimumPercent: minAd,
      SelectedFanCurve: { Name: 'Vertical AeroDeck intake' },
      PairedFanSensor: { Identifier: '/lpc/it8696e/fan/3' },
    });
    expect(rawConfig.FanControl.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/3')).toMatchObject({
      NickName: 'Vertical AeroDeck 3x Corsair RS120 RPM',
      IsHidden: false,
    });

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const runtime = new FanControlRuntime();
    const idleStep = runtime.step(profile, idle, 1, true);
    expect(idleStep).toMatchObject({ top: minTop, bottom: minBot, aerodeck: minAd, pump: 75 });
    expect(idleStep.radiator).toBeCloseTo(idleRad55, 5);
    runtime.step(profile, { ...idle, cpu: 75 }, 1);
    for (let second = 0; second < recoveryHoldSec; second++) {
      expect(runtime.step(profile, idle, 1).radiator).toBeGreaterThanOrEqual(recoveryDuty);
    }
    expect(runtime.step(profile, idle, 1).radiator).toBeLessThan(recoveryDuty);
    expect(runtime.step(profile, { ...idle, cpu: null }, 1, true)).toMatchObject({ radiator: 100, top: cpuFallbackTop, pump: 100 });
    expect(runtime.step(profile, { ...idle, hotspot: null }, 1, true)).toMatchObject({ top: 48, bottom: 48, aerodeck: 48 });
    expect(runtime.step(profile, { ...idle, ssd: null }, 1, true)).toMatchObject({ top: 47, bottom: 28, aerodeck: 34 });

    const load = { ...idle, cpu: 68, hotspot: 86 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.55 });
    expect(dusty.radiator).toBeGreaterThan(clean.radiator);
    expect(dusty.aerodeck!).toBeGreaterThan(clean.aerodeck!);
  });

  it.each([
    {
      id: 'stable200Aerodeck',
      label: '2.0.0-aerodeck',
      baseId: 'stable110',
      curveCount: 83,
      idleRad55: 20 + 8 * 10 / 25.5,
      idleTop55: 10 + 4 * 10 / 25.5,
      idleAd55: 8,
      minPump: 0,
      cpuFallbackRad: 98,
      adIdleLeadRpm: 130,
    },
    {
      id: 'stable200LiteAerodeck',
      label: '2.0.0-lite-aerodeck',
      baseId: 'stable110Lite',
      curveCount: 51,
      idleRad55: 20,
      idleTop55: 10,
      idleAd55: 8,
      minPump: 0,
      cpuFallbackRad: 98,
      adIdleLeadRpm: 130,
    },
    {
      id: 'stable202LiteAerodeck',
      label: '2.0.2-lite-aerodeck',
      baseId: 'stable110Lite',
      curveCount: 51,
      idleRad55: 20,
      idleTop55: 10,
      idleAd55: 8,
      minPump: 75,
      cpuFallbackRad: 98,
      adIdleLeadRpm: 130,
    },
  ])('loads $id ($label) with 2.0.0 stock RS120 radiator and ARCTIC P12 Pro PST CO AeroDeck', async ({
    id, label, baseId, curveCount, idleRad55, idleTop55, idleAd55, minPump, cpuFallbackRad, adIdleLeadRpm,
  }) => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe(`stable/${label}/fancontrol-b4-matx.json`);

    const profile = profiles.find((candidate) => candidate.id === id)!;
    const base = profiles.find((candidate) => candidate.id === baseId)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe(label);
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(profile.baseProfileId).toBe(base.id);
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(curveCount);
    expect(profile.controls.radiator).toMatchObject({ minPercent: 20, maxPercent: 100 });
    expect(profile.controls.top).toMatchObject({ minPercent: 10, maxPercent: 100 });
    expect(profile.controls.bottom).toMatchObject({ minPercent: 5, maxPercent: 100 });
    expect(profile.controls.aerodeck).toMatchObject({ minPercent: 8, maxPercent: 100 });
    expect(profile.controls.pump).toMatchObject({ minPercent: minPump, maxPercent: 100 });
    expect(profile.fanHardware?.top).toMatchObject({ name: 'Lian Li B4 stock 120×15 mm slim', ratedCurrentA: 0.18 });
    expect(profile.fanHardware?.bottom).toMatchObject({ name: 'ARCTIC P12 Pro Reverse', ratedCurrentA: 0.4 });
    expect(profile.fanHardware?.aerodeck).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(profile.fanHardware?.radiator).toBeUndefined();
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);
    expect(adIdleLeadRpm).toBeGreaterThan(100);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const coolIdle = { ...idle, cpu: 50, ssd: 25 };
    const runtime = new FanControlRuntime();
    const idleStep = runtime.step(profile, idle, 1, true);
    expect(idleStep).toMatchObject({ bottom: 5, pump: minPump });
    if (id === 'stable202LiteAerodeck') {
      expect(new FanControlRuntime().step(profile, { ...idle, cpu: 61 }, 1, true).pump).toBe(75);
      expect(new FanControlRuntime().step(profile, { ...idle, cpu: 70 }, 1, true).pump).toBe(100);
      expect(new FanControlRuntime().step(profile, idle, 1, true, { ambientC: 32, dustBuildup: 0 }).pump).toBe(75);
    }
    expect(idleStep.radiator).toBeCloseTo(idleRad55, 5);
    expect(idleStep.top).toBeCloseTo(idleTop55, 5);
    expect(idleStep.aerodeck!).toBeCloseTo(idleAd55, 5);
    runtime.step(profile, { ...coolIdle, cpu: 75 }, 1);
    for (let second = 0; second < 8; second++) {
      expect(runtime.step(profile, coolIdle, 1).radiator).toBeGreaterThanOrEqual(22);
    }
    expect(runtime.step(profile, { ...coolIdle, cpu: null }, 1, true)).toMatchObject({
      radiator: cpuFallbackRad, top: 50, pump: 100,
    });
    expect(runtime.step(profile, { ...idle, hotspot: null }, 1, true)).toMatchObject({ top: 45, bottom: 45, aerodeck: 50 });
    expect(runtime.step(profile, { ...idle, ssd: null }, 1, true)).toMatchObject({ top: 47, bottom: 28, aerodeck: 34 });

    const load = { ...idle, cpu: 68, hotspot: 86 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.55 });
    expect(dusty.radiator).toBeGreaterThan(clean.radiator);
    expect(dusty.aerodeck!).toBeGreaterThan(clean.aerodeck!);
    expect(dusty.aerodeck! - clean.aerodeck!).toBeGreaterThan(dusty.bottom! - clean.bottom!);
  });

  it('loads 2.0.2-lite-aerodeck-rad-exhaust under Test profiles with exhaust radiator metadata and compensation', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = 'custom:test-profiles/2.0.2-lite-aerodeck-rad-exhaust/fancontrol-b4-matx.json';
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe('test-profiles/2.0.2-lite-aerodeck-rad-exhaust/fancontrol-b4-matx.json');

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.0.2-lite-aerodeck (Rad Exhaust)');
    expect(profileCategory(profile)).toBe('Test profiles');
    expect(profile.baseProfileId).toBe('stable202LiteAerodeck');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.radiatorDirection).toBe('exhaust');
    expect(profile.controls.pump).toMatchObject({ minPercent: 75, maxPercent: 100 });
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const runtime = new FanControlRuntime();
    expect(runtime.step(profile, idle, 1, true)).toEqual({ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 75 });
    expect(runtime.step(profile, { ...idle, cpu: null }, 1, true)).toMatchObject({
      radiator: 74, top: 50, bottom: 58, aerodeck: 76, pump: 100,
    });
    expect(runtime.step(profile, { ...idle, hotspot: null }, 1, true)).toMatchObject({ top: 45, bottom: 45, aerodeck: 50 });

    const load = { ...idle, cpu: 72, hotspot: 82 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.55 });
    expect(dusty.radiator).toBeGreaterThan(clean.radiator);
    expect(dusty.aerodeck!).toBeGreaterThan(clean.aerodeck!);
  });

  it.each([
    {
      slug: '2.0.0-aerodeck-all-intake',
      label: '2.0.0-aerodeck (All Intake)',
      baseId: 'stable200Aerodeck',
      curveCount: 105,
      idleRad55: 20 + (10 / 24) * 2,
    },
    {
      slug: '2.0.0-lite-aerodeck-all-intake',
      label: '2.0.0-lite-aerodeck (All Intake)',
      baseId: 'stable200LiteAerodeck',
      curveCount: 73,
      idleRad55: 20 + (30 / 30.3) * 1,
    },
  ])('loads $slug under Test profiles with all-intake top metadata, fallbacks, and compensation', async ({
    slug, label, baseId, curveCount, idleRad55,
  }) => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = `custom:test-profiles/${slug}/fancontrol-b4-matx.json`;
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe(`test-profiles/${slug}/fancontrol-b4-matx.json`);

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe(label);
    expect(profileCategory(profile)).toBe('Test profiles');
    expect(profile.baseProfileId).toBe(baseId);
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.topDirection).toBe('intake');
    expect(profile.radiatorDirection).not.toBe('exhaust');
    expect(profile.curves).toHaveLength(curveCount);
    expect(profile.controls.top).toMatchObject({ minPercent: 12, maxPercent: 100 });
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const runtime = new FanControlRuntime();
    const idleStep = runtime.step(profile, idle, 1, true);
    expect(idleStep).toMatchObject({ top: 12, bottom: 5, aerodeck: 8, pump: 0 });
    expect(idleStep.radiator).toBeCloseTo(idleRad55, 5);

    expect(runtime.step(profile, { ...idle, cpu: null }, 1, true)).toMatchObject({
      radiator: 98, top: 50, pump: 100,
    });
    expect(runtime.step(profile, { ...idle, hotspot: null }, 1, true)).toMatchObject({
      radiator: 54, top: 45, bottom: 46, aerodeck: 54,
    });
    expect(runtime.step(profile, { ...idle, ssd: null }, 1, true)).toMatchObject({
      radiator: 64, top: 42, bottom: 36, aerodeck: 44,
    });
    expect(runtime.step(profile, { ...idle, dimm1: null }, 1, true)).toMatchObject({
      radiator: 56, top: 30, bottom: 20, aerodeck: 24,
    });

    const load = { ...idle, cpu: 72, hotspot: 82 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.55 });
    expect(dusty.radiator).toBeGreaterThan(clean.radiator);
    expect(dusty.top).toBeGreaterThan(clean.top);
    expect(dusty.aerodeck!).toBeGreaterThan(clean.aerodeck!);
  });

  it.each([
    {
      slug: '2.0.2-aerodeck-rad-exhaust-top-intake',
      label: '2.0.2-aerodeck (Rad Exhaust · Top Intake)',
      baseId: 'stable200Aerodeck',
      curveCount: 109,
      idleStep: { radiator: 20, top: 10, bottom: 8, aerodeck: 14, pump: 75 },
      ssdRadMin: 36,
      dimmRadMin: 28,
    },
    {
      slug: '2.0.2-lite-aerodeck-rad-exhaust-top-intake',
      label: '2.0.2-lite-aerodeck (Rad Exhaust · Top Intake)',
      baseId: 'stable202LiteAerodeck',
      curveCount: 78,
      idleStep: { radiator: 44, top: 10, bottom: 32, aerodeck: 45, pump: 75 },
      ssdRadMin: 44,
      dimmRadMin: 44,
    },
  ])('loads $slug under Test profiles with exhaust radiator + top intake metadata, fallbacks, and 2.0.2 compensation', async ({
    slug, label, baseId, curveCount, idleStep, ssdRadMin, dimmRadMin,
  }) => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = `custom:test-profiles/${slug}/fancontrol-b4-matx.json`;
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe(`test-profiles/${slug}/fancontrol-b4-matx.json`);

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe(label);
    expect(profileCategory(profile)).toBe('Test profiles');
    expect(profile.baseProfileId).toBe(baseId);
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.radiatorDirection).toBe('exhaust');
    expect(profile.topDirection).toBe('intake');
    expect(profile.curves).toHaveLength(curveCount);
    expect(profile.controls.top).toMatchObject({ minPercent: 10, maxPercent: 100 });
    expect(profile.controls.pump).toMatchObject({ minPercent: 75, maxPercent: 100 });
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const runtime = new FanControlRuntime();
    expect(runtime.step(profile, idle, 1, true)).toEqual(idleStep);

    expect(runtime.step(profile, { ...idle, cpu: null }, 1, true)).toMatchObject({
      radiator: 70, top: 50, bottom: 64, aerodeck: 82, pump: 100,
    });
    expect(runtime.step(profile, { ...idle, hotspot: null }, 1, true)).toMatchObject({
      radiator: 44, top: 45, bottom: 54, aerodeck: 64,
    });
    expect(runtime.step(profile, { ...idle, ssd: null }, 1, true)).toMatchObject({
      radiator: ssdRadMin, top: 42, bottom: 48, aerodeck: 60,
    });
    expect(runtime.step(profile, { ...idle, dimm1: null }, 1, true)).toMatchObject({
      radiator: dimmRadMin, top: 30, bottom: 36, aerodeck: 46,
    });

    const load = { ...idle, cpu: 72, hotspot: 86 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.55 });
    expect(dusty.radiator).toBeGreaterThan(clean.radiator);
    expect(dusty.top).toBeGreaterThan(clean.top);
    expect(dusty.aerodeck!).toBeGreaterThan(clean.aerodeck!);
  });

  it('loads 2.0.0-aerodeck-gpu-louver with upperGpuLouver mod metadata and identical 2.0.0 curves', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = 'custom:test-profiles/2.0.0-aerodeck-gpu-louver/fancontrol-b4-matx.json';
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe('test-profiles/2.0.0-aerodeck-gpu-louver/fancontrol-b4-matx.json');

    const base = profiles.find((candidate) => candidate.id === 'stable200Aerodeck')!;
    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.0.0-aerodeck (GPU Louver + Spacers)');
    expect(profileCategory(profile)).toBe('Test profiles');
    expect(profile.baseProfileId).toBe('stable200Aerodeck');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.bottomMod).toBe('upperGpuLouver');
    expect(profile.bottomSpacers).toBe(true);
    expect(profile.curves).toEqual(base.curves);
    expect(profile.controls).toEqual(base.controls);
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const load = { cpu: 72, edge: 68, hotspot: 82, vram: 72, ssd: 48, dimm1: 42, dimm3: 42 };
    expect(new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.5 }))
      .toEqual(new FanControlRuntime().step(base, load, 1, true, { ambientC: 30, dustBuildup: 0.5 }));
  });

  it('loads 2.0.2-gen2-opt as stable202Gen2Opt under Version 2.0.2 with independent gen2OptCurveShift compensation', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    expect(profileSources.find((source) => source.id === 'stable202Gen2Opt')?.relPath)
      .toBe('stable/2.0.2-gen2-opt/fancontrol-b4-matx.json');

    const profile = profiles.find((candidate) => candidate.id === 'stable202Gen2Opt')!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.0.2-gen2-opt');
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(getBenchmarkProfileCategory(profile, [2, 1, 0])).toBe('Version 2.0.2');
    expect(profile.baseProfileId).toBe('stable110');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.fanHardware?.top).toMatchObject({ name: 'Lian Li B4 stock 120×15 mm slim', ratedCurrentA: 0.18 });
    expect(profile.fanHardware?.bottom).toMatchObject({ name: 'ARCTIC P12 Pro Reverse', ratedCurrentA: 0.4 });
    expect(profile.fanHardware?.aerodeck).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const warmIdle = new FanControlRuntime().step(profile, idle, 1, true, { ambientC: 30, dustBuildup: 0 });
    expect(warmIdle).toEqual({ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 0 });

    const load = { ...idle, cpu: 72, hotspot: 84, edge: 68 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.55 });
    expect(dusty.radiator).toBeGreaterThan(clean.radiator);
    expect(dusty.aerodeck!).toBeGreaterThan(clean.aerodeck!);
    expect(dusty.aerodeck! - clean.aerodeck!).toBeGreaterThanOrEqual(dusty.bottom! - clean.bottom!);
  });

  it('loads 2.2.0-gen2-opt as stable220Gen2Opt under Latest (v2.2.0) with independent gen220OptCurveShift compensation', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    expect(profileSources.find((source) => source.id === 'stable220Gen2Opt')?.relPath)
      .toBe('stable/2.2.0-gen2-opt/fancontrol-b4-matx.json');

    const profile = profiles.find((candidate) => candidate.id === 'stable220Gen2Opt')!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.2.0-gen2-opt');
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(getBenchmarkProfileCategory(profile, [2, 2, 0])).toBe('Latest (v2.2.0)');
    expect(profile.baseProfileId).toBe('stable110');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.fanHardware?.top).toMatchObject({ name: 'Lian Li B4 stock 120×15 mm slim', ratedCurrentA: 0.18 });
    expect(profile.fanHardware?.bottom).toMatchObject({ name: 'ARCTIC P12 Pro Reverse', ratedCurrentA: 0.4 });
    expect(profile.fanHardware?.aerodeck).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    const warmIdle = new FanControlRuntime().step(profile, idle, 1, true, { ambientC: 30, dustBuildup: 0 });
    expect(warmIdle).toEqual({ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 0 });

    const load = { ...idle, cpu: 72, hotspot: 84, edge: 68 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const dusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.55 });
    expect(dusty.radiator).toBeGreaterThan(clean.radiator);
    expect(dusty.aerodeck!).toBeGreaterThan(clean.aerodeck!);
    expect(dusty.aerodeck! - clean.aerodeck!).toBeGreaterThanOrEqual(dusty.bottom! - clean.bottom!);
  });

  it('loads 2.2.5-gen2-opt under Test profiles with 100% active ceilings and gen225OptCurveShift compensation', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = 'custom:test-profiles/2.2.5-gen2-opt/fancontrol-b4-matx.json';
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe('test-profiles/2.2.5-gen2-opt/fancontrol-b4-matx.json');

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.2.5-gen2-opt');
    expect(profileCategory(profile)).toBe('Test profiles');
    expect(profile.baseProfileId).toBe('stable110');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(50);
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    expect(new FanControlRuntime().step(profile, idle, 1, true, { ambientC: 30, dustBuildup: 0 }))
      .toEqual({ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 0 });

    expect(new FanControlRuntime().step(profile, { ...idle, cpu: 95 }, 1, true))
      .toMatchObject({ radiator: 100, top: 100, pump: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, hotspot: 96 }, 1, true))
      .toMatchObject({ radiator: 100, top: 100, bottom: 95, aerodeck: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, ssd: 66 }, 1, true))
      .toMatchObject({ radiator: 100, top: 100, bottom: 95, aerodeck: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, dimm1: 71 }, 1, true).top).toBe(100);
    expect(new FanControlRuntime().step(profile, { ...idle, cpu: null }, 1, true))
      .toMatchObject({ radiator: 100, top: 100, pump: 100 });
  });

  it('loads 2.3.0 - extreme as stable230Extreme under Latest (v2.3.0) with extreme230CurveShift compensation', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    expect(profileSources.find((source) => source.id === 'stable230Extreme')?.relPath)
      .toBe('stable/2.3.0-extreme/fancontrol-b4-matx.json');
    expect(profiles.some((candidate) => candidate.id === 'custom:test-profiles/2.3.0-extreme/fancontrol-b4-matx.json'))
      .toBe(false);

    const profile = profiles.find((candidate) => candidate.id === 'stable230Extreme')!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.3.0 - extreme');
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(getBenchmarkProfileCategory(profile, [2, 3, 0])).toBe('Latest (v2.3.0)');
    expect(profile.baseProfileId).toBe('stable110');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(52);
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    expect(new FanControlRuntime().step(profile, idle, 1, true, { ambientC: 30, dustBuildup: 0 }))
      .toEqual({ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 0 });

    expect(new FanControlRuntime().step(profile, { ...idle, cpu: 95 }, 1, true))
      .toMatchObject({ radiator: 100, top: 100, bottom: 100, aerodeck: 100, pump: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, edge: 83 }, 1, true).top).toBe(100);
    expect(new FanControlRuntime().step(profile, { ...idle, edge: 94 }, 1, true))
      .toMatchObject({ top: 100, bottom: 100, aerodeck: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, hotspot: 108 }, 1, true))
      .toMatchObject({ radiator: 100, top: 100, bottom: 100, aerodeck: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, vram: 95 }, 1, true))
      .toMatchObject({ top: 100, bottom: 100, aerodeck: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, ssd: 70 }, 1, true))
      .toMatchObject({ radiator: 100, top: 100, bottom: 100, aerodeck: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, dimm1: 81 }, 1, true).top).toBe(100);
  });

  it('loads 2.6.0 - extreme as stable260Extreme under Latest (v2.6.0) with extreme260CurveShift compensation', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    expect(profileSources.find((source) => source.id === 'stable260Extreme')?.relPath)
      .toBe('stable/2.6.0-extreme/fancontrol-b4-matx.json');
    expect(profiles.some((candidate) => candidate.id === 'custom:test-profiles/2.6.0---extreme/fancontrol-b4-matx.json'))
      .toBe(false);
    expect(profiles.some((candidate) => candidate.id === 'custom:test-profiles/2.6.0-extreme/fancontrol-b4-matx.json'))
      .toBe(false);

    const profile = profiles.find((candidate) => candidate.id === 'stable260Extreme')!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.6.0 - extreme');
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(getBenchmarkProfileCategory(profile, [2, 6, 0])).toBe('Latest (v2.6.0)');
    expect(profile.baseProfileId).toBe('stable110');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(52);
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    expect(new FanControlRuntime().step(profile, idle, 1, true, { ambientC: 30, dustBuildup: 0 }))
      .toEqual({ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 0 });

    const load = { ...idle, cpu: 76, hotspot: 89 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const warmDusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.5 });
    expect(warmDusty.radiator).toBeGreaterThan(clean.radiator);
    expect(warmDusty.aerodeck).toBeGreaterThan(clean.aerodeck!);
  });

  it('loads 2.5.0 - extreme under Test profiles with 50/50 RPM-split 100% curves and extreme250CurveShift compensation', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = 'custom:test-profiles/2.5.0-extreme/fancontrol-b4-matx.json';
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe('test-profiles/2.5.0-extreme/fancontrol-b4-matx.json');

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.5.0 - extreme');
    expect(profileCategory(profile)).toBe('Test profiles');
    expect(profile.baseProfileId).toBe('stable110');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(52);
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    expect(new FanControlRuntime().step(profile, idle, 1, true, { ambientC: 30, dustBuildup: 0 }))
      .toEqual({ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 0 });

    // 100% active ceilings
    expect(new FanControlRuntime().step(profile, { ...idle, cpu: 95 }, 1, true))
      .toMatchObject({ radiator: 100, top: 100, bottom: 100, aerodeck: 100, pump: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, edge: 95 }, 1, true))
      .toMatchObject({ top: 100, bottom: 100, aerodeck: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, hotspot: 110 }, 1, true))
      .toMatchObject({ radiator: 100, top: 100, bottom: 100, aerodeck: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, vram: 95 }, 1, true))
      .toMatchObject({ top: 100, bottom: 100, aerodeck: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, ssd: 70 }, 1, true))
      .toMatchObject({ radiator: 100, top: 100, bottom: 100, aerodeck: 100 });
    expect(new FanControlRuntime().step(profile, { ...idle, dimm1: 85 }, 1, true).top).toBe(100);

    // 50% RPM midpoint spot-checks
    expect(new FanControlRuntime().step(profile, { ...idle, cpu: 87 }, 1, true).top).toBeCloseTo(37.2, 1);
    expect(new FanControlRuntime().step(profile, { ...idle, hotspot: 91 }, 1, true).bottom).toBeCloseTo(43.6, 1);
    expect(new FanControlRuntime().step(profile, { ...idle, hotspot: 89 }, 1, true).aerodeck).toBeCloseTo(41.9, 1);
  });

  it('loads 2.5.0 - extreme cooling under Test profiles with 100% max-cooling across all 5 banks and 128 fault masks', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = 'custom:test-profiles/2.5.0-extreme/fancontrol-b4-matx-cooling.json';
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe('test-profiles/2.5.0-extreme/fancontrol-b4-matx-cooling.json');

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.5.0 - extreme cooling');
    expect(profileCategory(profile)).toBe('Test profiles');
    expect(getBenchmarkProfileCategory(profile, [2, 5, 0])).toBe('Latest (v2.5.0)');
    expect(profile.baseProfileId).toBe('stable110');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(52);
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    expect(new FanControlRuntime().step(profile, idle, 1, true, { ambientC: 25, dustBuildup: 0 }))
      .toEqual({ radiator: 100, top: 100, bottom: 100, aerodeck: 100, pump: 100 });
    expect(new FanControlRuntime().step(profile, idle, 1, true, { ambientC: 30, dustBuildup: 0 }))
      .toEqual({ radiator: 100, top: 100, bottom: 100, aerodeck: 100, pump: 100 });

    const sensors = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'] as const;
    for (let mask = 0; mask < 128; mask++) {
      const readings = { ...idle } as Record<(typeof sensors)[number], number | null>;
      sensors.forEach((sensor, bit) => {
        if ((mask & (1 << bit)) !== 0) readings[sensor] = null;
      });
      expect(new FanControlRuntime().step(profile, readings, 1, true))
        .toEqual({ radiator: 100, top: 100, bottom: 100, aerodeck: 100, pump: 100 });
    }
  });

  it('detects 2.7.5 - extreme max cooling as a loadable Test profile', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = 'custom:test-profiles/2.7.5-extreme/fancontrol-b4-matx-max-cooling.json';
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe('test-profiles/2.7.5-extreme/fancontrol-b4-matx-max-cooling.json');

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.7.5 - extreme max cooling');
    expect(profileCategory(profile)).toBe('Test profiles');
    expect(getBenchmarkProfileCategory(profile, [2, 7, 5])).toBe('Latest (v2.7.5)');
    expect(profile.baseProfileId).toBe('stable270Extreme');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(54);
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);
  });

  it('loads 2.7.0 - extreme (P12 Pro PST Rad) as stable270ExtremeP12ProPst under Stable releases with <= 95 C CPU ceilings', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = 'stable270ExtremeP12ProPst';
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe('stable/2.7.0-extreme-p12-pro-pst/fancontrol-b4-matx.json');
    expect(profiles.some((p) => p.id === 'custom:test-profiles/2.7.0-extreme-p12-pro-pst/fancontrol-b4-matx.json')).toBe(false);

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.7.0 - extreme (P12 Pro PST Rad)');
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(profile.baseProfileId).toBe('stable270Extreme');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(52);
    expect(profile.controls.radiator).toMatchObject({ minPercent: 8, maxPercent: 100, stepDown: 5 });
    expect(profile.fanHardware?.radiator).toMatchObject({ name: 'ARCTIC P12 Pro PST', ratedCurrentA: 0.33 });
    expect(profile.fanHardware?.top).toMatchObject({ name: 'Lian Li B4 stock 120×15 mm slim', ratedCurrentA: 0.18 });
    expect(profile.fanHardware?.bottom).toMatchObject({ name: 'ARCTIC P12 Pro Reverse', ratedCurrentA: 0.4 });
    expect(profile.fanHardware?.aerodeck).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    for (const c of profile.curves) {
      if (c.kind === 'graph' && c.sensor === 'cpu' && !c.name.endsWith('reading present')) {
        expect(c.points.at(-1)![0], c.name).toBeLessThanOrEqual(95);
      }
    }

    const rawConfig = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'stable/2.7.0-extreme-p12-pro-pst/fancontrol-b4-matx.json'), 'utf8'),
    ) as { FanControl: { Controls: Array<{ Identifier: string; Calibration: unknown[] }> } };
    expect(rawConfig.FanControl.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0')?.Calibration).toEqual([]);

    const idle = { cpu: 55, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 };
    expect(new FanControlRuntime().step(profile, idle, 1, true, { ambientC: 25, dustBuildup: 0 }))
      .toEqual({ radiator: 8, top: 10, bottom: 5, aerodeck: 8, pump: 0 });
    expect(new FanControlRuntime().step(profile, { ...idle, cpu: 94 }, 1, true).radiator).toBe(100);
    const cpu95 = new FanControlRuntime().step(profile, { ...idle, cpu: 95 }, 1, true);
    expect(cpu95.radiator).toBeCloseTo(100, 5);
    expect(cpu95.top).toBeCloseTo(100, 5);
    expect(cpu95.bottom).toBeCloseTo(100, 5);
    expect(cpu95.aerodeck).toBeCloseTo(100, 5);
    expect(new FanControlRuntime().step(profile, { ...idle, hotspot: 106 }, 1, true).radiator).toBe(100);
    expect(new FanControlRuntime().step(profile, { ...idle, ssd: 69 }, 1, true).radiator).toBe(100);
    expect(new FanControlRuntime().step(profile, { ...idle, cpu: null }, 1, true)).toMatchObject({
      radiator: 100,
      top: 50,
      pump: 100,
    });

    const load = { ...idle, cpu: 82, hotspot: 86 };
    const clean = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 25, dustBuildup: 0 });
    const warmDusty = new FanControlRuntime().step(profile, load, 1, true, { ambientC: 30, dustBuildup: 0.5 });
    expect(warmDusty.radiator).toBeGreaterThan(clean.radiator);
  });

  it('loads 2.8.0 - extreme as stable280Extreme under Stable releases with zero RS120, 54 curves, and full COOLING_TARGETS', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = 'stable280Extreme';
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe('stable/2.8.0-extreme/fancontrol-b4-matx.json');

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('2.8.0 - extreme');
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(getBenchmarkProfileCategory(profile, [2, 8, 0])).toBe('Latest (v2.8.0)');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(54);
    expect(profile.fanHardware?.radiator).toMatchObject({ name: 'ARCTIC P12 Pro PST', ratedCurrentA: 0.33 });
    expect(profile.fanHardware?.top).toMatchObject({ name: 'Lian Li B4 stock 120×15 mm slim', ratedCurrentA: 0.18 });
    expect(profile.fanHardware?.bottom).toMatchObject({ name: 'ARCTIC P12 Pro Reverse', ratedCurrentA: 0.4 });
    expect(profile.fanHardware?.aerodeck).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const rawConfigText = fs.readFileSync(path.join(process.cwd(), 'stable/2.8.0-extreme/fancontrol-b4-matx.json'), 'utf8');
    const rawHwText = fs.readFileSync(path.join(process.cwd(), 'stable/2.8.0-extreme/fancontrol-b4-matx.hardware.json'), 'utf8');
    const rawEnvText = fs.readFileSync(path.join(process.cwd(), 'stable/2.8.0-extreme/environment.mjs'), 'utf8');
    expect(rawConfigText).not.toMatch(/rs120/i);
    expect(rawHwText).not.toMatch(/rs120/i);
    expect(rawEnvText).not.toMatch(/rs120/i);

    const rawConfig = JSON.parse(rawConfigText) as {
      FanControl: { Controls: Array<{ Identifier: string; Calibration: unknown[] }> };
    };
    const radCal = rawConfig.FanControl.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0')?.Calibration;
    expect(radCal).toHaveLength(12);
    expect(radCal?.at(-1)).toEqual([100, 3000, false]);

    const limits: Record<string, number> = { cpu: 95, hotspot: 110, edge: 83, vram: 92, ssd: 70, dimm1: 85, dimm3: 85 };
    for (const c of profile.curves) {
      if (c.kind === 'graph' && !c.name.endsWith('reading present')) {
        expect(c.points.at(-1)![1], c.name).toBe(100);
        expect(c.points.at(-1)![0], c.name).toBeLessThanOrEqual(limits[c.sensor]);
      }
    }

    const base = { cpu: 45, edge: 35, hotspot: 38, vram: 38, ssd: 35, dimm1: 34, dimm3: 34 };
    const sensors = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'] as const;
    for (let mask = 0; mask < 128; mask++) {
      const readings: Record<(typeof sensors)[number], number | null> = { ...base };
      sensors.forEach((s, bit) => {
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
  });

  it('loads 3.0.0 - extreme as stable300Extreme under Latest (v3.0.0) with zero RS120, 54 curves, and full COOLING_TARGETS', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = 'stable300Extreme';
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe('stable/3.0.0-extreme/fancontrol-b4-matx.json');

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('3.0.0 - extreme');
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(getBenchmarkProfileCategory(profile, [3, 0, 0])).toBe('Latest (v3.0.0)');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(54);
    expect(profile.fanHardware?.radiator).toMatchObject({ name: 'ARCTIC P12 Pro PST', ratedCurrentA: 0.33 });
    expect(profile.fanHardware?.top).toMatchObject({ name: 'Lian Li B4 stock 120×15 mm slim', ratedCurrentA: 0.18 });
    expect(profile.fanHardware?.bottom).toMatchObject({ name: 'ARCTIC P12 Pro Reverse', ratedCurrentA: 0.4 });
    expect(profile.fanHardware?.aerodeck).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const rawConfigText = fs.readFileSync(path.join(process.cwd(), 'stable/3.0.0-extreme/fancontrol-b4-matx.json'), 'utf8');
    const rawHwText = fs.readFileSync(path.join(process.cwd(), 'stable/3.0.0-extreme/fancontrol-b4-matx.hardware.json'), 'utf8');
    const rawEnvText = fs.readFileSync(path.join(process.cwd(), 'stable/3.0.0-extreme/environment.mjs'), 'utf8');
    expect(rawConfigText).not.toMatch(/rs120/i);
    expect(rawHwText).not.toMatch(/rs120/i);
    expect(rawEnvText).not.toMatch(/rs120/i);

    const rawConfig = JSON.parse(rawConfigText) as {
      FanControl: { Controls: Array<{ Identifier: string; Calibration: unknown[] }> };
    };
    const radCal = rawConfig.FanControl.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0')?.Calibration;
    expect(radCal).toHaveLength(12);
    expect(radCal?.at(-1)).toEqual([100, 3000, false]);

    const limits: Record<string, number> = { cpu: 95, hotspot: 110, edge: 83, vram: 92, ssd: 70, dimm1: 85, dimm3: 85 };
    for (const c of profile.curves) {
      if (c.kind === 'graph' && !c.name.endsWith('reading present')) {
        expect(c.points.at(-1)![1], c.name).toBe(100);
        expect(c.points.at(-1)![0], c.name).toBeLessThanOrEqual(limits[c.sensor]);
      }
    }

    const base = { cpu: 45, edge: 35, hotspot: 38, vram: 38, ssd: 35, dimm1: 34, dimm3: 34 };
    const sensors = ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'] as const;
    for (let mask = 0; mask < 128; mask++) {
      const readings: Record<(typeof sensors)[number], number | null> = { ...base };
      sensors.forEach((s, bit) => {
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
        expect(d.aerodeck!).toBeGreaterThanOrEqual(48);
      }
    }
  });

  it('loads 3.0.0 - extreme lite as stable300ExtremeLite under Latest (v3.0.0) with 20 curves, Overall Temperature only, and all 5 sensor-loss fallbacks', async () => {
    const { profiles, profileSources } = (await (await GET()).json()) as {
      profiles: ProfileDefinition[];
      profileSources: Array<{ id: string; relPath: string }>;
    };
    const id = 'stable300ExtremeLite';
    expect(profileSources.find((source) => source.id === id)?.relPath)
      .toBe('stable/3.0.0-extreme-lite/fancontrol-b4-matx.json');

    const profile = profiles.find((candidate) => candidate.id === id)!;
    expect(profile).toBeDefined();
    expect(profile.label).toBe('3.0.0 - extreme lite');
    expect(profileCategory(profile)).toBe('Stable releases');
    expect(getBenchmarkProfileCategory(profile, [3, 0, 0])).toBe('Latest (v3.0.0)');
    expect(profile.caseLayout).toBe('verticalAerodeck');
    expect(profile.curves).toHaveLength(20);
    expect(profile.fanHardware?.radiator).toMatchObject({ name: 'ARCTIC P12 Pro PST', ratedCurrentA: 0.33 });
    expect(profile.fanHardware?.top).toMatchObject({ name: 'Lian Li B4 stock 120×15 mm slim', ratedCurrentA: 0.18 });
    expect(profile.fanHardware?.bottom).toMatchObject({ name: 'ARCTIC P12 Pro Reverse', ratedCurrentA: 0.4 });
    expect(profile.fanHardware?.aerodeck).toMatchObject({ name: 'ARCTIC P12 Pro PST CO', ratedCurrentA: 0.33 });
    expect(hasEnvironmentCompensation(profile.id)).toBe(true);

    const rawConfigText = fs.readFileSync(path.join(process.cwd(), 'stable/3.0.0-extreme-lite/fancontrol-b4-matx.json'), 'utf8');
    const rawHwText = fs.readFileSync(path.join(process.cwd(), 'stable/3.0.0-extreme-lite/fancontrol-b4-matx.hardware.json'), 'utf8');
    const rawEnvText = fs.readFileSync(path.join(process.cwd(), 'stable/3.0.0-extreme-lite/environment.mjs'), 'utf8');
    expect(rawConfigText).not.toMatch(/rs120/i);
    expect(rawHwText).not.toMatch(/rs120/i);
    expect(rawEnvText).not.toMatch(/rs120/i);

    const rawConfig = JSON.parse(rawConfigText) as {
      __VERSION__: string;
      FanControl: {
        Controls: Array<{ Identifier: string; Calibration: unknown[] }>;
        CustomSensors: Array<{ Identifier: string; IsHidden: boolean }>;
        FanCurves: unknown[];
      };
    };
    expect(rawConfig.__VERSION__).toBe('289');
    expect(rawConfig.FanControl.FanCurves).toHaveLength(20);
    expect(rawConfig.FanControl.CustomSensors).toHaveLength(1);
    expect(rawConfig.FanControl.CustomSensors[0]).toMatchObject({
      Identifier: 'Mix/Overall Temperature (Avg)',
      IsHidden: false,
    });
    const radCal = rawConfig.FanControl.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0')?.Calibration;
    expect(radCal).toHaveLength(12);
    expect(radCal?.at(-1)).toEqual([100, 3000, false]);

    const base = { cpu: 45, edge: 35, hotspot: 38, vram: 38, ssd: 35, dimm1: 34, dimm3: 34 };
    expect(new FanControlRuntime().step(profile, base, 1, true))
      .toEqual({ radiator: 8, top: 10, bottom: 5, aerodeck: 8, pump: 0 });
    expect(new FanControlRuntime().step(profile, { ...base, cpu: null }, 1, true))
      .toMatchObject({ radiator: 60, top: 60, pump: 100 });
    expect(new FanControlRuntime().step(profile, { ...base, edge: null, hotspot: null, vram: null }, 1, true))
      .toMatchObject({ top: 45, bottom: 45, aerodeck: 45 });
    expect(new FanControlRuntime().step(profile, { ...base, hotspot: null }, 1, true))
      .toMatchObject({ top: 45, bottom: 45, aerodeck: 45 });
    expect(new FanControlRuntime().step(profile, { ...base, ssd: null }, 1, true).top).toBe(45);
    expect(new FanControlRuntime().step(profile, { ...base, dimm1: null, dimm3: null }, 1, true).top).toBe(55);
  });
});
