import type { CaseLayoutId } from './caseGeometry';
import { findFanModelKey } from './fanHardware';
import {
  CONTROL_IDS,
  CONTROL_KEYS,
  SENSOR_KEY_TO_ID,
  type ControlKey,
  type CurveSpec,
  type NativeControl,
  type NativeCurve,
  type ProfileCategory,
  type ProfileDefinition,
  type SensorKey,
} from './fanProfiles';

export const DRAFT_PROFILE_ID = 'draft:active';

export const SENSOR_OPTIONS: ReadonlyArray<{
  key: SensorKey;
  label: string;
  shortLabel: string;
  nativeId: string;
}> = [
  { key: 'cpu', label: 'CPU (Ryzen 9800X3D)', shortLabel: 'CPU', nativeId: SENSOR_KEY_TO_ID.cpu },
  { key: 'hotspot', label: 'GPU Hotspot (RX 9070 GRE)', shortLabel: 'GPU Hotspot', nativeId: SENSOR_KEY_TO_ID.hotspot },
  { key: 'edge', label: 'GPU Edge (RX 9070 GRE)', shortLabel: 'GPU Edge', nativeId: SENSOR_KEY_TO_ID.edge },
  { key: 'vram', label: 'GPU VRAM (GDDR6)', shortLabel: 'GPU VRAM', nativeId: SENSOR_KEY_TO_ID.vram },
  { key: 'ssd', label: 'SSD (9100 PRO M2A_CPU)', shortLabel: 'SSD', nativeId: SENSOR_KEY_TO_ID.ssd },
  { key: 'dimm1', label: 'RAM DIMM A2', shortLabel: 'DIMM A2', nativeId: SENSOR_KEY_TO_ID.dimm1 },
  { key: 'dimm3', label: 'RAM DIMM B2', shortLabel: 'DIMM B2', nativeId: SENSOR_KEY_TO_ID.dimm3 },
];

export const MIX_OPERATION_OPTIONS: ReadonlyArray<{
  value: number;
  label: string;
  description: string;
}> = [
  { value: 0, label: 'Max', description: 'Highest demand among selected curves' },
  { value: 3, label: 'Min', description: 'Lowest demand among selected curves' },
  { value: 4, label: 'Subtract', description: 'First curve minus sum of remaining curves' },
];

export type SaveChannel = 'testing' | 'stable' | 'beta' | 'alpha';

export const SAVE_CHANNEL_META: Record<
  SaveChannel,
  { dir: 'test-profiles' | 'stable' | 'beta' | 'alpha'; label: string; category: ProfileCategory; requireSemver: boolean }
> = {
  testing: { dir: 'test-profiles', label: 'Testing (test-profiles/)', category: 'Test profiles', requireSemver: false },
  stable: { dir: 'stable', label: 'Stable (stable/)', category: 'Stable releases', requireSemver: true },
  beta: { dir: 'beta', label: 'Beta (beta/)', category: 'Beta releases', requireSemver: false },
  alpha: { dir: 'alpha', label: 'Alpha (alpha/)', category: 'Alpha releases', requireSemver: false },
};

const SAFE_SLUG_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const STABLE_SEMVER_RE = /^\d+\.\d+\.\d+(?:\.\d+)?(?:-[a-zA-Z0-9][a-zA-Z0-9._-]*)?$/;

export function validateSaveSlug(channel: SaveChannel, slug: string): string | null {
  const trimmed = slug.trim();
  if (!trimmed) return 'Folder name is required.';
  if (trimmed.length > 64) return 'Folder name must be 64 characters or fewer.';
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    return 'Folder name cannot contain path separators or "..".';
  }
  if (!SAFE_SLUG_RE.test(trimmed)) {
    return 'Use only letters, numbers, dots, underscores, and hyphens (starting with a letter or digit).';
  }
  if (SAVE_CHANNEL_META[channel].requireSemver && !STABLE_SEMVER_RE.test(trimmed)) {
    return 'Stable releases must start with a version like 2.4.0 or 2.4.0-custom.';
  }
  return null;
}

export function suggestSaveSlug(channel: SaveChannel, sourceLabel: string): string {
  const clean = sourceLabel
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'custom';
  if (channel === 'stable') {
    const match = clean.match(/^(\d+\.\d+\.\d+(?:\.\d+)?)(?:-(.+))?$/);
    if (match) {
      const base = match[1];
      const suffix = match[2] ? `${match[2]}-tuned` : 'tuned';
      return `${base}-${suffix}`.slice(0, 64);
    }
    return '2.4.0-tuned';
  }
  if (channel === 'beta') return clean.includes('beta') ? `${clean}-tuned` : `0.1.0-beta-${clean}`.slice(0, 64);
  if (channel === 'alpha') return clean.includes('alpha') ? `${clean}-tuned` : `0.1.0-alpha-${clean}`.slice(0, 64);
  return `${clean}-tuned`.slice(0, 64);
}

export function cloneProfileAsDraft(source: ProfileDefinition): ProfileDefinition {
  return {
    ...structuredClone(source),
    id: DRAFT_PROFILE_ID,
    baseProfileId: source.id !== DRAFT_PROFILE_ID ? source.id : source.baseProfileId,
  };
}

const FALLBACK_CURVE_RE = /\b(reading present|telemetry fallback|fallback duty|Sensor Missing|Sensor Fallback|Any Sensor Reporting)\b/i;

export function isFallbackPlumbingCurve(curve: CurveSpec): boolean {
  return FALLBACK_CURVE_RE.test(curve.name);
}

export function collectControlCurveNames(profile: ProfileDefinition, key: ControlKey): Set<string> {
  const collected = new Set<string>();
  const control = profile.controls[key];
  if (!control) return collected;
  const byName = new Map(profile.curves.map((c) => [c.name, c]));
  const visit = (name: string) => {
    if (collected.has(name)) return;
    collected.add(name);
    const curve = byName.get(name);
    if (curve?.kind === 'mix') curve.children.forEach(visit);
  };
  visit(control.curve);
  return collected;
}

export function wouldCreateMixCycle(curves: readonly CurveSpec[], mixName: string, candidateChild: string): boolean {
  if (mixName === candidateChild) return true;
  const byName = new Map(curves.map((c) => [c.name, c]));
  const visited = new Set<string>();
  const stack = [candidateChild];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr === mixName) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    const curve = byName.get(curr);
    if (curve?.kind === 'mix') {
      for (const child of curve.children) stack.push(child);
    }
  }
  return false;
}

export function findCurveReferencers(profile: ProfileDefinition, curveName: string): string[] {
  const refs: string[] = [];
  for (const key of CONTROL_KEYS) {
    const ctrl = profile.controls[key];
    if (ctrl?.curve === curveName) refs.push(`Control: ${key}`);
  }
  for (const curve of profile.curves) {
    if (curve.kind === 'mix' && curve.children.includes(curveName)) {
      refs.push(`Mix: ${curve.name}`);
    }
  }
  return refs;
}

export function createDefaultCurve(kind: CurveSpec['kind'], name: string, existingCurves: readonly CurveSpec[] = []): CurveSpec {
  switch (kind) {
    case 'graph':
      return {
        kind: 'graph',
        name,
        sensor: 'cpu',
        points: [[30, 20], [60, 35], [75, 65], [88, 100]],
        upDelay: 2,
        downDelay: 4,
        hystUp: 1,
        hystDown: 1.5,
        ignoreAtLimits: false,
      };
    case 'trigger':
      return {
        kind: 'trigger',
        name,
        sensor: 'cpu',
        loadTemp: 80,
        loadSpeed: 85,
        idleTemp: 70,
        idleSpeed: 25,
        upDelay: 1,
        downDelay: 4,
      };
    case 'flat':
      return { kind: 'flat', name, percent: 40 };
    case 'mix': {
      const firstChild = existingCurves.find((c) => c.name !== name)?.name;
      return { kind: 'mix', name, operation: 0, children: firstChild ? [firstChild] : [] };
    }
  }
}

export function applyLayoutChange(profile: ProfileDefinition, nextLayout: CaseLayoutId): ProfileDefinition {
  const next = structuredClone(profile);
  next.caseLayout = nextLayout;
  if (nextLayout === 'verticalAerodeck') {
    if (!next.controls.aerodeck) {
      const curveName = 'Vertical AeroDeck intake';
      if (!next.curves.some((c) => c.name === curveName)) {
        next.curves.push({
          kind: 'graph',
          name: curveName,
          sensor: 'hotspot',
          points: [[30, 15], [60, 25], [78, 52], [90, 100]],
          upDelay: 1,
          downDelay: 4,
          hystUp: 0.5,
          hystDown: 1.5,
          ignoreAtLimits: false,
        });
      }
      const baseCtrl = next.controls.bottom ?? next.controls.radiator;
      next.controls.aerodeck = { ...baseCtrl, curve: curveName };
    }
  } else {
    delete next.controls.aerodeck;
    delete next.bottomMod;
    delete next.bottomSpacers;
    if (!next.controls.bottom) {
      const curveName = 'Bottom intake';
      if (!next.curves.some((c) => c.name === curveName)) {
        next.curves.push({
          kind: 'graph',
          name: curveName,
          sensor: 'hotspot',
          points: [[30, 18], [62, 26], [80, 55], [92, 100]],
          upDelay: 1,
          downDelay: 4,
          hystUp: 0.5,
          hystDown: 1.5,
          ignoreAtLimits: false,
        });
      }
      next.controls.bottom = { ...next.controls.radiator, curve: curveName };
    }
  }
  return next;
}

function orderCurvesTopologically(curves: readonly CurveSpec[]): CurveSpec[] {
  const byName = new Map(curves.map((c) => [c.name, c]));
  const ordered: CurveSpec[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();

  const visit = (name: string) => {
    if (visited.has(name) || visiting.has(name)) return;
    const curve = byName.get(name);
    if (!curve) return;
    visiting.add(name);
    if (curve.kind === 'mix') {
      for (const child of curve.children) visit(child);
    }
    visiting.delete(name);
    visited.add(name);
    ordered.push(curve);
  };

  for (const curve of curves) visit(curve.name);
  return ordered;
}

function serializeCurveToNative(curve: CurveSpec, existing?: NativeCurve): NativeCurve {
  const base = {
    Name: curve.name,
    IsHidden: existing?.IsHidden ?? false,
    CommandMode: existing?.CommandMode ?? 0,
  };
  switch (curve.kind) {
    case 'flat':
      return { ...base, Percent: curve.percent };
    case 'mix':
      return {
        ...base,
        SelectedFanCurves: curve.children.map((Name) => ({ Name })),
        SelectedMixFunction: curve.operation,
      };
    case 'graph':
      return {
        ...base,
        SelectedTempSource: { Identifier: SENSOR_KEY_TO_ID[curve.sensor] },
        Points: curve.points.map(([t, d]) => `${t},${d}`),
        MaximumTemperature: existing?.MaximumTemperature ?? 120,
        MinimumTemperature: existing?.MinimumTemperature ?? 0,
        MaximumCommand: existing?.MaximumCommand ?? 100,
        HysteresisConfig: {
          ResponseTimeUp: curve.upDelay,
          ResponseTimeDown: curve.downDelay,
          HysteresisValueUp: curve.hystUp,
          HysteresisValueDown: curve.hystDown,
          IgnoreHysteresisAtLimits: curve.ignoreAtLimits,
        },
      };
    case 'trigger':
      return {
        ...base,
        SelectedTempSource: { Identifier: SENSOR_KEY_TO_ID[curve.sensor] },
        LoadFanSpeed: curve.loadSpeed,
        LoadTemperature: curve.loadTemp,
        IdleFanSpeed: curve.idleSpeed,
        IdleTemperature: curve.idleTemp,
        ResponseTimeConfig: {
          ResponseTimeUp: curve.upDelay,
          ResponseTimeDown: curve.downDelay,
        },
      };
  }
}

export function applyProfileEditsToNativeConfig(
  templateDoc: Record<string, unknown>,
  profile: ProfileDefinition,
): Record<string, unknown> {
  const doc = structuredClone(templateDoc);
  const fc = (doc.FanControl ?? {}) as {
    Controls?: NativeControl[];
    FanCurves?: NativeCurve[];
    FanSensors?: Array<{ Identifier: string; IsHidden?: boolean }>;
  };

  const controls = Array.isArray(fc.Controls) ? [...fc.Controls] : [];
  for (const key of CONTROL_KEYS) {
    const id = CONTROL_IDS[key];
    const spec = profile.controls[key];
    const idx = controls.findIndex((c) => c.Identifier === id);
    const existing = idx >= 0 ? controls[idx] : undefined;
    if (!spec) {
      if (idx >= 0) {
        controls[idx] = { ...existing!, Enable: false, SelectedFanCurve: null };
      }
      continue;
    }
    const updated: NativeControl = {
      ...(existing ?? { Identifier: id }),
      Identifier: id,
      Enable: true,
      SelectedFanCurve: { Name: spec.curve },
      SelectedOffset: spec.offset,
      MinimumPercent: spec.minPercent,
      MaximumPercent: spec.maxPercent,
      SelectedCommandStepUp: spec.stepUp,
      SelectedCommandStepDown: spec.stepDown,
      SelectedStart: spec.startPercent,
      SelectedStop: spec.stopPercent,
      ManualControl: Boolean(spec.manualControl),
      ManualControlValue: spec.manualValue ?? existing?.ManualControlValue ?? 50,
      ForceApply: Boolean(spec.forceApply),
    };
    if (key === 'aerodeck') {
      const rec = updated as NativeControl & { IsHidden?: boolean; PairedFanSensor?: { Identifier: string } | null };
      rec.IsHidden = false;
      if (!rec.PairedFanSensor) rec.PairedFanSensor = { Identifier: '/lpc/it8696e/fan/3' };
      if (Array.isArray(fc.FanSensors)) {
        const sensor = fc.FanSensors.find((s) => s.Identifier === '/lpc/it8696e/fan/3');
        if (sensor) sensor.IsHidden = false;
      }
    }
    if (idx >= 0) controls[idx] = updated;
    else controls.push(updated);
  }
  fc.Controls = controls;

  const existingCurvesByName = new Map((fc.FanCurves ?? []).map((c) => [c.Name, c]));
  fc.FanCurves = orderCurvesTopologically(profile.curves).map((c) =>
    serializeCurveToNative(c, existingCurvesByName.get(c.name)),
  );
  doc.FanControl = fc;
  return doc;
}

export function buildHardwareSidecar(
  profile: ProfileDefinition,
  opts: { label: string; category: ProfileCategory; baseProfileId?: string },
): Record<string, unknown> {
  const out: Record<string, unknown> = {
    label: opts.label.trim(),
    ...(opts.baseProfileId && opts.baseProfileId !== DRAFT_PROFILE_ID ? { baseProfileId: opts.baseProfileId } : {}),
    ...(profile.caseLayout ? { layout: profile.caseLayout } : {}),
    ...(profile.radiatorDirection ? { radiatorDirection: profile.radiatorDirection } : {}),
    ...(profile.topDirection ? { topDirection: profile.topDirection } : {}),
    ...(profile.bottomMod ? { bottomMod: profile.bottomMod } : {}),
    ...(profile.bottomSpacers ? { bottomSpacers: true } : {}),
    category: opts.category,
  };
  if (profile.fanHardware && Object.keys(profile.fanHardware).length > 0) {
    const fans: Record<string, unknown> = {};
    for (const [bank, hw] of Object.entries(profile.fanHardware)) {
      if (!hw) continue;
      fans[bank] = findFanModelKey(hw) ?? hw;
    }
    if (Object.keys(fans).length > 0) out.fans = fans;
  }
  return out;
}
