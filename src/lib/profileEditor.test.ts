import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readFanHardware } from './fanHardware';
import { PROFILES, loadProfile, type NativeFanControlConfig } from './fanProfiles';
import {
  applyLayoutChange,
  applyProfileEditsToNativeConfig,
  buildHardwareSidecar,
  cloneProfileAsDraft,
  createDefaultCurve,
  findCurveReferencers,
  validateSaveSlug,
  wouldCreateMixCycle,
} from './profileEditor';

describe('profileEditor helpers and native Fan Control JSON round-trip', () => {
  it('validates save slugs across testing, stable, beta, and alpha channels', () => {
    expect(validateSaveSlug('testing', 'my-custom-profile_1')).toBeNull();
    expect(validateSaveSlug('testing', '../evil')).not.toBeNull();
    expect(validateSaveSlug('testing', 'a/b')).not.toBeNull();
    expect(validateSaveSlug('stable', 'my-custom')).not.toBeNull();
    expect(validateSaveSlug('stable', '2.4.0-custom')).toBeNull();
    expect(validateSaveSlug('beta', '0.1.0-beta.4')).toBeNull();
    expect(validateSaveSlug('alpha', '0.1.0-alpha.5')).toBeNull();
  });

  it('detects mix curve cycles and curve referencers', () => {
    const draft = cloneProfileAsDraft(PROFILES.stable);
    const mix = createDefaultCurve('mix', 'Test Mix', draft.curves);
    const curves = [...draft.curves, mix];
    expect(wouldCreateMixCycle(curves, 'Test Mix', 'Test Mix')).toBe(true);
    expect(wouldCreateMixCycle(curves, 'Test Mix', draft.curves[0].name)).toBe(false);
    expect(findCurveReferencers(draft, draft.controls.radiator.curve)).toContain('Control: radiator');
  });

  it('switches layouts cleanly between horizontal and verticalAerodeck', () => {
    const vertical = applyLayoutChange(cloneProfileAsDraft(PROFILES.stable), 'verticalAerodeck');
    expect(vertical.caseLayout).toBe('verticalAerodeck');
    expect(vertical.controls.aerodeck).toBeDefined();

    const horizontal = applyLayoutChange(vertical, 'horizontal');
    expect(horizontal.caseLayout).toBe('horizontal');
    expect(horizontal.controls.aerodeck).toBeUndefined();
    expect(horizontal.controls.bottom).toBeDefined();
  });

  it('round-trips edited controls, curves, and hardware sidecar into native Fan Control JSON', () => {
    const raw = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'stable/2.3.0-extreme/fancontrol-b4-matx.json'), 'utf8'),
    ) as Record<string, unknown>;
    const draft = cloneProfileAsDraft(PROFILES.stable230Extreme);
    draft.controls.radiator.manualControl = true;
    draft.controls.radiator.manualValue = 67;
    draft.controls.radiator.minPercent = 25;
    draft.controls.top.offset = 5;

    const customGraph = createDefaultCurve('graph', 'Custom Graph Curve', draft.curves);
    draft.curves.push(customGraph);
    draft.controls.top.curve = customGraph.name;

    const patched = applyProfileEditsToNativeConfig(raw, draft) as {
      __VERSION__: string;
      FanControl: NativeFanControlConfig & {
        Controls: Array<{ Identifier: string; Calibration?: unknown[] }>;
        CustomSensors?: unknown[];
      };
    };

    expect(patched.__VERSION__).toBe('288');
    expect(patched.FanControl.CustomSensors?.length).toBeGreaterThan(0);
    const radCtrl = patched.FanControl.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0')!;
    expect(radCtrl.Calibration?.length).toBeGreaterThan(0);

    const sidecar = buildHardwareSidecar(draft, {
      label: '2.4.0 - custom',
      category: 'Test profiles',
      baseProfileId: 'stable230Extreme',
    });
    const reloaded = loadProfile('test-roundtrip', '2.4.0 - custom', patched.FanControl, {
      baseProfileId: 'stable230Extreme',
      fanHardware: sidecar.fans ? readFanHardware(sidecar.fans) : undefined,
      caseLayout: sidecar.layout as 'verticalAerodeck',
    });
    expect(reloaded.controls.radiator.manualControl).toBe(true);
    expect(reloaded.controls.radiator.manualValue).toBe(67);
    expect(reloaded.controls.radiator.minPercent).toBe(25);
    expect(reloaded.controls.top.offset).toBe(5);
    expect(reloaded.controls.top.curve).toBe('Custom Graph Curve');
  });
});
