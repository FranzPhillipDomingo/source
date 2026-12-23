import { FanControl as mainConfig } from '../../main.json';
import { stableCurveShift as stable1002CurveShift } from '../../stable/1.0.0.2/environment.mjs';
import { stableLiteCurveShift as stable1002LiteCurveShift } from '../../stable/1.0.0.2-lite/environment.mjs';
import { aerodeck200CurveShift } from '../../stable/2.0.0-aerodeck/environment.mjs';
import { aerodeck200LiteCurveShift } from '../../stable/2.0.0-lite-aerodeck/environment.mjs';
import { aerodeck202LiteCurveShift } from '../../stable/2.0.2-lite-aerodeck/environment.mjs';
import { gen225OptCurveShift } from '../../test-profiles/2.2.5-gen2-opt/environment.mjs';
import { extreme250CurveShift } from '../../test-profiles/2.5.0-extreme/environment.mjs';
import { extreme275CurveShift } from '../../test-profiles/2.7.5-extreme/environment.mjs';
import { FanControl as basicConfig } from '../../profile-basic.json';
import { FanControl as averageConfig } from '../../profile-average.json';
import { FanControl as amateurConfig } from '../../profile-amateur.json';
import { GENERATED_PROFILES } from './profileRegistry.generated';
import { readFanHardware, type BottomFanMod, type CaseLayoutId, type FanDirection, type FanHardwareOverrides, type RadiatorDirection } from './fanHardware';

/** Ids of profiles embedded at build time from the release folders plus the root presets. */
export type BuiltinProfileId = string;
export type ProfileId = string;
export type SensorKey = 'cpu' | 'edge' | 'hotspot' | 'vram' | 'ssd' | 'dimm1' | 'dimm3';
export type ControlKey = 'radiator' | 'top' | 'bottom' | 'aerodeck' | 'pump';
export type RequiredControlKey = Exclude<ControlKey, 'bottom' | 'aerodeck'>;
export type CurvePoint = [number, number];

export const CONTROL_IDS: Record<ControlKey, string> = {
  radiator: '/lpc/it8696e/control/0',
  top: '/lpc/it8696e/control/1',
  bottom: '/lpc/it8696e/control/2',
  aerodeck: '/lpc/it8696e/control/3',
  pump: '/lpc/it8696e/control/4',
};
export const CONTROL_KEYS = Object.keys(CONTROL_IDS) as ControlKey[];
export const SENSOR_IDS: Record<string, SensorKey> = {
  '/amdcpu/0/temperature/2': 'cpu',
  'ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU': 'edge',
  'ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot': 'hotspot',
  'ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory': 'vram',
  '/nvme/0/temperature/0': 'ssd',
  '/memory/dimm/1/temperature/0': 'dimm1',
  '/memory/dimm/3/temperature/0': 'dimm3',
};
export const SENSOR_KEY_TO_ID: Record<SensorKey, string> = Object.fromEntries(
  Object.entries(SENSOR_IDS).map(([id, key]) => [key, id]),
) as Record<SensorKey, string>;

export interface GraphSpec {
  kind: 'graph';
  name: string;
  sensor: SensorKey;
  points: CurvePoint[];
  upDelay: number;
  downDelay: number;
  hystUp: number;
  hystDown: number;
  ignoreAtLimits: boolean;
}

export interface TriggerSpec {
  kind: 'trigger';
  name: string;
  sensor: SensorKey;
  loadTemp: number;
  idleTemp: number;
  loadSpeed: number;
  idleSpeed: number;
  upDelay: number;
  downDelay: number;
}

export interface FlatSpec {
  kind: 'flat';
  name: string;
  percent: number;
}

export interface MixSpec {
  kind: 'mix';
  name: string;
  operation: number;
  children: string[];
}

export type CurveSpec = GraphSpec | TriggerSpec | FlatSpec | MixSpec;

export interface ControlProfileSpec {
  curve: string;
  offset: number;
  minPercent: number;
  maxPercent: number;
  stepUp: number;
  stepDown: number;
  startPercent: number;
  stopPercent: number;
  manualControl?: boolean;
  manualValue?: number;
  forceApply?: boolean;
}

export interface ProfileDefinition {
  id: ProfileId;
  label: string;
  controls: Record<RequiredControlKey, ControlProfileSpec> & Partial<Record<'bottom' | 'aerodeck', ControlProfileSpec>>;
  curves: CurveSpec[];
  baseProfileId?: ProfileId;
  fanHardware?: FanHardwareOverrides;
  caseLayout?: CaseLayoutId;
  radiatorDirection?: RadiatorDirection;
  topDirection?: FanDirection;
  bottomMod?: BottomFanMod;
  bottomSpacers?: boolean;
  category?: ProfileCategory;
}

export interface NativeCurve {
  Name: string;
  IsHidden?: boolean;
  CommandMode?: number;
  MaximumTemperature?: number;
  MinimumTemperature?: number;
  MaximumCommand?: number;
  SelectedTempSource?: { Identifier: string } | null;
  Points?: string[];
  HysteresisConfig?: {
    ResponseTimeUp: number;
    ResponseTimeDown: number;
    HysteresisValueUp: number;
    HysteresisValueDown: number;
    IgnoreHysteresisAtLimits: boolean;
  };
  LoadFanSpeed?: number;
  LoadTemperature?: number;
  IdleFanSpeed?: number;
  IdleTemperature?: number;
  ResponseTimeConfig?: { ResponseTimeUp: number; ResponseTimeDown: number };
  Percent?: number;
  SelectedFanCurves?: { Name: string }[];
  SelectedMixFunction?: number;
}

export interface NativeControl {
  Identifier: string;
  Enable?: boolean;
  SelectedFanCurve?: { Name: string } | null;
  SelectedOffset: number;
  MinimumPercent: number;
  MaximumPercent: number;
  SelectedCommandStepUp: number;
  SelectedCommandStepDown: number;
  SelectedStart: number;
  SelectedStop: number;
  ManualControl?: boolean;
  ManualControlValue?: number;
  ForceApply?: boolean;
  Calibration?: unknown[];
}

export interface NativeFanControlConfig {
  Controls: NativeControl[];
  FanCurves: NativeCurve[];
}

function parseCurve(curve: NativeCurve): CurveSpec {
  const name = curve.Name;
  if (typeof curve.Percent === 'number') return { kind: 'flat', name, percent: curve.Percent };
  if (curve.SelectedFanCurves && typeof curve.SelectedMixFunction === 'number') {
    return { kind: 'mix', name, operation: curve.SelectedMixFunction, children: curve.SelectedFanCurves.map(({ Name }) => Name) };
  }
  const sensor = curve.SelectedTempSource && SENSOR_IDS[curve.SelectedTempSource.Identifier];
  if (!sensor) throw new Error('Unsupported temperature source for curve ' + name);
  const settings = curve.HysteresisConfig;
  if (curve.Points && settings) {
    const points: CurvePoint[] = curve.Points.map((line) => {
      const [temperature, duty] = line.split(',').map(Number);
      return [temperature, duty];
    });
    return {
      kind: 'graph', name, sensor, points,
      upDelay: settings.ResponseTimeUp, downDelay: settings.ResponseTimeDown,
      hystUp: settings.HysteresisValueUp, hystDown: settings.HysteresisValueDown,
      ignoreAtLimits: settings.IgnoreHysteresisAtLimits,
    };
  }
  if (curve.ResponseTimeConfig && curve.LoadTemperature !== undefined && curve.LoadFanSpeed !== undefined
    && curve.IdleTemperature !== undefined && curve.IdleFanSpeed !== undefined) {
    return {
      kind: 'trigger', name, sensor,
      loadTemp: curve.LoadTemperature, loadSpeed: curve.LoadFanSpeed,
      idleTemp: curve.IdleTemperature, idleSpeed: curve.IdleFanSpeed,
      upDelay: curve.ResponseTimeConfig.ResponseTimeUp, downDelay: curve.ResponseTimeConfig.ResponseTimeDown,
    };
  }
  throw new Error('Unsupported native curve ' + name);
}

export function loadProfile(
  id: ProfileId,
  label: string,
  config: NativeFanControlConfig,
  metadata?: Pick<ProfileDefinition, 'baseProfileId' | 'fanHardware' | 'caseLayout' | 'radiatorDirection' | 'topDirection' | 'bottomMod' | 'bottomSpacers' | 'category'>,
): ProfileDefinition {
  const ordered = new Map<string, CurveSpec>();
  const byName = new Map(config.FanCurves.map((curve) => [curve.Name, curve]));
  const visiting = new Set<string>();
  function visit(name: string) {
    if (ordered.has(name)) return;
    const entry = byName.get(name);
    if (!entry || visiting.has(name)) throw new Error('Invalid Fan Control curve dependency ' + name);
    visiting.add(name);
    const curve = parseCurve(entry);
    if (curve.kind === 'mix') curve.children.forEach(visit);
    ordered.set(name, curve);
    visiting.delete(name);
  }

  const controls = {} as ProfileDefinition['controls'];
  for (const key of CONTROL_KEYS) {
    const control = config.Controls.find((candidate) => candidate.Identifier === CONTROL_IDS[key]);
    if ((key === 'aerodeck' || key === 'bottom') && (!control?.SelectedFanCurve || control.Enable === false)) continue;
    if (!control?.SelectedFanCurve) throw new Error('Missing Fan Control header ' + key);
    const curve = control.SelectedFanCurve.Name;
    visit(curve);
    controls[key] = {
      curve, offset: control.SelectedOffset,
      minPercent: control.MinimumPercent, maxPercent: control.MaximumPercent,
      stepUp: control.SelectedCommandStepUp, stepDown: control.SelectedCommandStepDown,
      startPercent: control.SelectedStart, stopPercent: control.SelectedStop,
      ...(control.ManualControl ? { manualControl: true, manualValue: typeof control.ManualControlValue === 'number' ? control.ManualControlValue : 50 } : {}),
      ...(control.ForceApply ? { forceApply: true } : {}),
    };
  }
  if (!controls.bottom && !controls.aerodeck) throw new Error('Missing Fan Control header bottom');
  return { id, label, controls, curves: [...ordered.values()], ...metadata };
}

export const RPM_CALIBRATION: Record<ControlKey | 'gpu', CurvePoint[]> = {
  radiator: [[0, 0], [20, 425], [24, 507], [28, 581], [30, 627], [40, 841], [60, 1255], [80, 1671], [100, 2096]],
  top: [[0, 0], [20, 584], [24, 689], [27, 771], [28, 791], [40, 1077], [60, 1452], [80, 1758], [100, 2015]],
  bottom: [[0, 0], [15, 712], [18, 812], [21, 891], [35, 1316], [50, 1709], [70, 2250], [100, 2860]],
  aerodeck: [[0, 0], [5, 600], [10, 650], [20, 925], [30, 1170], [40, 1450], [50, 1720], [60, 1980], [70, 2250], [80, 2520], [90, 2775], [100, 3000]],
  pump: [[0, 1554], [75, 2744], [80, 2824], [85, 2922], [90, 3027], [95, 3125], [100, 3169]],
  gpu: [[0, 0], [1, 1062], [20, 1062], [30, 1489], [40, 1919], [50, 2240], [60, 2621], [70, 2935], [80, 3176], [90, 3448], [100, 3843]],
};

const installedGpuCurve: CurvePoint[] = [[45, 20], [65, 24], [77, 33], [86, 56], [95, 100]];

export const ADRENALIN_GPU_CURVE: Record<BuiltinProfileId, CurvePoint[]> = {
  main: [[45, 20], [65, 24], [78, 32], [88, 55], [96, 100]],
  alpha3: [[45, 20], [65, 24], [78, 32], [87, 55], [96, 100]],
  alpha4: installedGpuCurve,
  stable: installedGpuCurve,
  stableLite: installedGpuCurve,
  average: [[45, 20], [60, 25], [75, 45], [85, 70], [92, 100]],
  basic: [[40, 20], [60, 45], [75, 70], [88, 100]],
  amateur: [[50, 0], [65, 50], [75, 85], [85, 100]],
};

const AERODECK_SHIFT_FACTORS: Record<string, { room: number; dust: number }> = {
  'Vertical AeroDeck intake · GPU edge': { room: 0.2, dust: 3.5 },
  'Vertical AeroDeck intake · GPU hotspot': { room: 0.2, dust: 3.5 },
  'Vertical AeroDeck intake · GPU VRAM': { room: 0.2, dust: 3.5 },
};

function makeAerodeckShift(baseShift: (curveName: string, env: CoolingEnvironment) => number) {
  return (curveName: string, env: CoolingEnvironment) => {
    const base = baseShift(curveName, env);
    if (base !== 0) return base;
    const factor = AERODECK_SHIFT_FACTORS[curveName];
    if (!factor) return 0;
    const warmingC = Number.isFinite(env.ambientC) ? Math.max(0, Math.min(12, env.ambientC - 25)) : 0;
    const dust = Number.isFinite(env.dustBuildup) ? Math.max(0, Math.min(1, env.dustBuildup ?? 0)) : 0;
    return warmingC * factor.room + dust * factor.dust;
  };
}

type EnvironmentCurveShift = (curveName: string, environment: CoolingEnvironment) => number;

/** Pick a release's shift function from its generated environment.mjs namespace. */
function generatedCurveShift(environment: unknown): EnvironmentCurveShift | undefined {
  if (!environment || typeof environment !== 'object') return undefined;
  const exports = environment as Record<string, unknown>;
  const candidate = exports.default ?? Object.values(exports).find((value) => typeof value === 'function');
  return typeof candidate === 'function' ? candidate as EnvironmentCurveShift : undefined;
}

const ENVIRONMENT_CURVE_SHIFTS = new Map<ProfileId, EnvironmentCurveShift>([
  // Every release folder with environment.mjs registers itself automatically.
  ...GENERATED_PROFILES.flatMap(({ id, environment }) => {
    const shift = generatedCurveShift(environment);
    return shift ? [[id, shift] as const] : [];
  }),
  // The 1.1.0 releases reuse the helpers from 1.0.0.2; 1.1.0-aerodeck extends them for the AeroDeck intake.
  ['stable110', stable1002CurveShift],
  ['stable110Lite', stable1002LiteCurveShift],
  // Directional variants built by testing/*/build-profiles.mjs keep bespoke compensation.
  ['custom:test-profiles/2.2.5-gen2-opt/fancontrol-b4-matx.json', gen225OptCurveShift],
  ['custom:test-profiles/2.5.0-extreme/fancontrol-b4-matx.json', extreme250CurveShift],
  ['custom:test-profiles/2.5.0-extreme/fancontrol-b4-matx-cooling.json', extreme250CurveShift],
  ['custom:test-profiles/2.7.5-extreme/fancontrol-b4-matx-max-cooling.json', extreme275CurveShift],
  ['custom:test-profiles/2.0.2-lite-aerodeck-rad-exhaust/fancontrol-b4-matx.json', makeDirectionalShift(aerodeck202LiteCurveShift, 'exhaust')],
  ['custom:test-profiles/2.0.2-aerodeck-rad-exhaust-top-intake/fancontrol-b4-matx.json', makeDirectionalShift(aerodeck202LiteCurveShift, 'exhaust', 'intake')],
  ['custom:test-profiles/2.0.2-lite-aerodeck-rad-exhaust-top-intake/fancontrol-b4-matx.json', makeDirectionalShift(aerodeck202LiteCurveShift, 'exhaust', 'intake')],
  ['custom:test-profiles/2.0.0-aerodeck-all-intake/fancontrol-b4-matx.json', makeDirectionalShift(aerodeck200CurveShift, undefined, 'intake')],
  ['custom:test-profiles/2.0.0-lite-aerodeck-all-intake/fancontrol-b4-matx.json', makeDirectionalShift(aerodeck200LiteCurveShift, undefined, 'intake')],
  ['custom:test-profiles/2.0.0-aerodeck-gpu-louver/fancontrol-b4-matx.json', aerodeck200CurveShift],
  ['custom:test-profiles/1.1.0-aerodeck-no-bottom/fancontrol-b4-matx.json', makeAerodeckShift(stable1002CurveShift)],
  ['custom:test-profiles/1.1.0-lite-aerodeck-no-bottom/fancontrol-b4-matx.json', makeAerodeckShift(stable1002LiteCurveShift)],
]);

export type ProfileCategory =
  | 'Stable releases'
  | 'Fan swaps'
  | 'Beta releases'
  | 'Alpha releases'
  | 'Test profiles'
  | 'Baseline'
  | 'Curve presets'
  | 'Other profiles';

export const PROFILE_CATEGORIES: readonly ProfileCategory[] = [
  'Stable releases',
  'Fan swaps',
  'Beta releases',
  'Alpha releases',
  'Test profiles',
  'Baseline',
  'Curve presets',
  'Other profiles',
];

export function isProfileCategory(value: unknown): value is ProfileCategory {
  return typeof value === 'string' && (PROFILE_CATEGORIES as readonly string[]).includes(value);
}

/** Categorize a profile for benchmark grouping; canonical `stable` hardware builds stay in Stable releases. */
export function profileCategory({ id, label, fanHardware, category }: Pick<ProfileDefinition, 'id' | 'label' | 'fanHardware' | 'category'>): ProfileCategory {
  if (category) return category;
  if (/^test\d|^custom:test-profiles\//i.test(id)) return fanHardware ? 'Fan swaps' : 'Test profiles';
  if (/^stable/i.test(id) || /^custom:stable\//i.test(id)) return 'Stable releases';
  if (fanHardware) return 'Fan swaps';
  if (/^\d+\.\d+\.\d+-beta\b/i.test(label)) return 'Beta releases';
  if (/^\d+\.\d+\.\d+-alpha\b/i.test(label)) return 'Alpha releases';
  if (/^\d+\.\d+\.\d+(?:-lite)?(?:\s|$)/i.test(label)) return 'Stable releases';
  if (id === 'main') return 'Baseline';
  if (['average', 'basic', 'amateur'].includes(id)) return 'Curve presets';
  return 'Other profiles';
}

function makeDirectionalShift(
  baseShift: (curveName: string, env: CoolingEnvironment) => number,
  radiatorDirection?: FanDirection,
  topDirection?: FanDirection,
) {
  return (curveName: string, env: CoolingEnvironment) => {
    let normalized = curveName;
    if (radiatorDirection === 'exhaust') {
      normalized = normalized
        .replace(/^RS120 radiator exhaust · /, 'RS120 radiator intake · ')
        .replace(/^P12 Pro PST radiator exhaust · /, 'P12 Pro PST radiator intake · ')
        .replace(/^P12 Pro PST CO radiator exhaust · /, 'P12 Pro PST CO radiator intake · ');
    }
    if (topDirection === 'intake') {
      normalized = normalized
        .replace(/^B4 top intake · /, 'B4 top exhaust · ')
        .replace(/^Top intake · /, 'Top exhaust · ');
    }
    return baseShift(normalized, env);
  };
}

function resolveEnvironmentCurveShift(
  profile: Pick<ProfileDefinition, 'id' | 'baseProfileId' | 'radiatorDirection' | 'topDirection'> & Partial<Pick<ProfileDefinition, 'controls'>>,
) {
  const direct = ENVIRONMENT_CURVE_SHIFTS.get(profile.id);
  if (direct) return direct;
  let baseShift: EnvironmentCurveShift | undefined;
  let currentId = profile.baseProfileId;
  const visited = new Set<string>([profile.id]);
  for (let hop = 0; hop < 4 && currentId && !visited.has(currentId); hop++) {
    visited.add(currentId);
    baseShift = ENVIRONMENT_CURVE_SHIFTS.get(currentId);
    if (baseShift) break;
    const parent = runtimeProfiles.get(currentId) ?? (PROFILES as Record<string, ProfileDefinition | undefined>)[currentId];
    currentId = parent?.baseProfileId;
  }
  if (!baseShift) return undefined;
  const shift = profile.controls?.aerodeck ? makeAerodeckShift(baseShift) : baseShift;
  return profile.radiatorDirection === 'exhaust' || profile.topDirection === 'intake'
    ? makeDirectionalShift(shift, profile.radiatorDirection, profile.topDirection)
    : shift;
}

export function getEnvironmentCurveShift(
  profile: Pick<ProfileDefinition, 'id' | 'baseProfileId' | 'radiatorDirection' | 'topDirection'> & Partial<Pick<ProfileDefinition, 'controls'>>,
  curveName: string,
  environment: CoolingEnvironment,
): number {
  const shiftCurve = resolveEnvironmentCurveShift(profile);
  return shiftCurve ? shiftCurve(curveName, environment) : 0;
}

export function hasEnvironmentCompensation(profileId: ProfileId): boolean {
  const profile = runtimeProfiles.get(profileId);
  return Boolean(resolveEnvironmentCurveShift(profile ?? { id: profileId }));
}

/** Stable release version tuple (e.g. 2.0.2, 1.0.0.1); null for pre-releases and non-version labels. */
export function parseStableVersion(label: string): number[] | null {
  if (/^\d+\.\d+\.\d+-(alpha|beta)\b/i.test(label)) return null;
  const match = label.match(/^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  const version = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (match[4] !== undefined) version.push(Number(match[4]));
  return version;
}

function compareVersions(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function getBenchmarkProfileCategory(
  { id, label }: Pick<ProfileDefinition, 'id' | 'label'>,
  latestVersion: readonly number[] | null,
): string {
  const version = parseStableVersion(label);
  if (version) {
    return latestVersion && compareVersions(version, latestVersion) === 0
      ? `Latest (v${version.join('.')})`
      : `Version ${version.join('.')}`;
  }
  if (id === 'stable' || id === 'stableLite') return 'Stable releases';
  if (id === 'main') return 'Baseline';
  if (['average', 'basic', 'amateur'].includes(id)) return 'Curve presets';
  if (/^\d+\.\d+\.\d+-(alpha|beta)\b/i.test(label)) return 'Pre-release versions';
  return 'Other profiles';
}

export function buildBenchmarkProfileGroups(available: readonly ProfileDefinition[]) {
  const versions = new Map<string, number[]>();
  for (const profile of available) {
    const v = parseStableVersion(profile.label);
    if (v) versions.set(v.join('.'), v);
  }
  const sortedVersions = [...versions.values()].sort((a, b) => compareVersions(b, a));
  const latestVersion = sortedVersions[0] ?? null;
  const versionCategories = sortedVersions.map((v, index) =>
    index === 0 ? `Latest (v${v.join('.')})` : `Version ${v.join('.')}`,
  );
  const profileCategories = [
    ...versionCategories,
    'Stable releases',
    'Pre-release versions',
    'Baseline',
    'Curve presets',
    'Other profiles',
  ];
  const latestIds = latestVersion
    ? available
        .filter((p) => {
          const v = parseStableVersion(p.label);
          return v !== null && compareVersions(v, latestVersion) === 0;
        })
        .map((p) => p.id)
    : [];
  return { latestVersion, profileCategories, latestIds };
}

interface EmbeddedHardwareSidecar {
  baseProfileId?: string;
  layout?: CaseLayoutId;
  radiatorDirection?: RadiatorDirection;
  topDirection?: FanDirection;
  bottomMod?: BottomFanMod;
  bottomSpacers?: boolean;
  category?: ProfileCategory;
  fans?: unknown;
}

function embeddedMetadata(hardware: unknown): Pick<ProfileDefinition, 'baseProfileId' | 'fanHardware' | 'caseLayout' | 'radiatorDirection' | 'topDirection' | 'bottomMod' | 'bottomSpacers' | 'category'> | undefined {
  if (!hardware || typeof hardware !== 'object') return undefined;
  const sidecar = hardware as EmbeddedHardwareSidecar;
  if (sidecar.fans === undefined && sidecar.baseProfileId === undefined && sidecar.layout === undefined &&
    sidecar.radiatorDirection === undefined && sidecar.topDirection === undefined && sidecar.bottomMod === undefined &&
    sidecar.bottomSpacers === undefined && sidecar.category === undefined) return undefined;
  return {
    baseProfileId: sidecar.baseProfileId,
    fanHardware: sidecar.fans !== undefined ? readFanHardware(sidecar.fans) : undefined,
    caseLayout: sidecar.layout,
    radiatorDirection: sidecar.radiatorDirection,
    topDirection: sidecar.topDirection,
    bottomMod: sidecar.bottomMod,
    bottomSpacers: sidecar.bottomSpacers,
    category: sidecar.category,
  };
}

const LAZY_PROFILE_LOADERS: Array<[string, () => ProfileDefinition]> = [
  ...GENERATED_PROFILES.map(({ id, label, config, hardware }): [string, () => ProfileDefinition] => [
    id,
    () => loadProfile(id, label, config, embeddedMetadata(hardware)),
  ]),
  ['main', () => loadProfile('main', 'main.json (baseline)', mainConfig)],
  ['average', () => loadProfile('average', 'Intermediate Curve Profile', averageConfig)],
  ['basic', () => loadProfile('basic', 'Basic Curve Profile (BIOS linear)', basicConfig)],
  ['amateur', () => loadProfile('amateur', 'Amateur Curve Profile (Aggressive / Zero-RPM)', amateurConfig)],
];

/** Release folders embed automatically from profileRegistry.generated.ts; only the root presets stay explicit. */
export const PROFILES: Record<BuiltinProfileId, ProfileDefinition> = (() => {
  const registry: Record<BuiltinProfileId, ProfileDefinition> = {};
  const cache = new Map<string, ProfileDefinition>();
  for (const [id, loader] of LAZY_PROFILE_LOADERS) {
    Object.defineProperty(registry, id, {
      enumerable: true,
      configurable: true,
      get() {
        let profile = cache.get(id);
        if (!profile) {
          profile = loader();
          cache.set(id, profile);
        }
        return profile;
      },
    });
  }
  return registry;
})();

const runtimeProfiles = new Map<string, ProfileDefinition>();

/** Register parsed profiles discovered dynamically from `/api/profiles`. */
export function registerProfiles(profiles: readonly ProfileDefinition[]) {
  for (const profile of profiles) runtimeProfiles.set(profile.id, profile);
}

/** Evict transient Auto-Tune candidate profiles from worker memory between jobs. */
export function clearTransientProfiles() {
  for (const id of runtimeProfiles.keys()) {
    if (id.startsWith('autotune:')) runtimeProfiles.delete(id);
  }
}

/** Resolve a built-in or dynamically registered profile by ID. */
export function getProfile(id: ProfileId): ProfileDefinition {
  const found = runtimeProfiles.get(id) ?? (PROFILES as Record<string, ProfileDefinition | undefined>)[id];
  if (!found) throw new Error('Unknown Fan Control profile ' + id);
  return found;
}

/** Return ordered built-in profiles merged with any live-detected updates or additions. */
export function getAllProfiles(): ProfileDefinition[] {
  const ordered = (Object.keys(PROFILES) as BuiltinProfileId[]).map((id) => getProfile(id));
  const extras = [...runtimeProfiles.values()]
    .filter((profile) => !(profile.id in PROFILES))
    .sort((a, b) => a.label.localeCompare(b.label));
  return [...ordered, ...extras];
}

export function interpolateCurve(points: CurvePoint[], x: number): number {
  const idx = points.findIndex(([tx]) => tx >= x);
  if (idx === -1) return points[points.length - 1][1];
  if (idx === 0) return points[0][1];
  const [x0, y0] = points[idx - 1];
  const [x1, y1] = points[idx];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

export type SensorReadings = Record<SensorKey, number | null>;

interface CoolingEnvironment {
  ambientC: number;
  dustBuildup?: number;
}

interface GraphMemory {
  temperature: number;
  direction: number;
  since: number;
}
interface TriggerMemory {
  command: number;
  direction: number;
  since: number;
}

export type FanControlOutput = Record<RequiredControlKey, number> & Partial<Record<'bottom' | 'aerodeck', number>>;

export class FanControlRuntime {
  private readonly graphMem = new Map<string, GraphMemory>();
  private readonly trigMem = new Map<string, TriggerMemory>();
  private prevDuty: Record<ControlKey, number> = { radiator: 0, top: 0, bottom: 0, aerodeck: 0, pump: 75 };
  private time = 0;

  reset(initialDuty?: Partial<Record<ControlKey, number>>) {
    this.graphMem.clear();
    this.trigMem.clear();
    this.prevDuty = { radiator: 0, top: 0, bottom: 0, aerodeck: 0, pump: 75, ...initialDuty };
    this.time = 0;
  }

  clearCurveMemory() {
    this.graphMem.clear();
    this.trigMem.clear();
  }

  step(
    profile: ProfileDefinition,
    readings: SensorReadings,
    dtSeconds: number,
    steady = false,
    environment?: CoolingEnvironment,
  ): FanControlOutput {
    this.time += dtSeconds;
    const shiftCurve = resolveEnvironmentCurveShift(profile);
    const commands = new Map<string, number | null>();
    for (const curve of profile.curves) {
      let value: number | null;
      if (curve.kind === 'flat') {
        value = curve.percent;
      } else if (curve.kind === 'mix') {
        value = this.mix(curve, commands);
      } else {
        const key = profile.id + ':' + curve.name;
        const sensed = readings[curve.sensor];
        if (sensed === null || !Number.isFinite(sensed)) {
          this.graphMem.delete(key);
          this.trigMem.delete(key);
          value = null;
        } else if (curve.kind === 'graph') {
          const shift = environment && shiftCurve ? shiftCurve(curve.name, environment) : 0;
          value = this.graph(curve, key, sensed + shift, steady);
        } else {
          value = this.trigger(curve, key, sensed, steady);
        }
      }
      commands.set(curve.name, value);
    }

    const output = {} as FanControlOutput;
    const nextPrev = { ...this.prevDuty };
    for (const key of CONTROL_KEYS) {
      const control = profile.controls[key];
      if (!control) continue;
      const target = control.manualControl
        ? Math.max(0, Math.min(100, control.manualValue ?? 50))
        : Math.max(control.minPercent, Math.min(control.maxPercent, (commands.get(control.curve) ?? 0) + control.offset));
      const previous = this.prevDuty[key];
      const stopThreshold = control.stopPercent > 0 ? control.stopPercent : control.startPercent;
      const stopped = control.manualControl
        ? target <= 0
        : (previous === 0 ? target < control.startPercent : target < stopThreshold);
      const maxDown = control.stepDown * Math.max(1, dtSeconds);
      const maxUp = control.stepUp * Math.max(1, dtSeconds);
      const duty = stopped ? 0 : steady ? target : Math.max(previous - maxDown, Math.min(previous + maxUp, target));
      output[key] = duty;
      nextPrev[key] = duty;
    }
    this.prevDuty = nextPrev;
    return output;
  }

  private mix(curve: Extract<CurveSpec, { kind: 'mix' }>, commands: ReadonlyMap<string, number | null>) {
    const [first, ...rest] = curve.children.map((name) => commands.get(name) ?? null);
    const available = rest.filter((value) => value !== null);
    if (curve.operation === 4) {
      return first === null ? null : Math.max(0, first - available.reduce((sum, value) => sum + value, 0));
    }
    if (first !== null) available.push(first);
    if (!available.length) return null;
    if (curve.operation === 0) return Math.max(...available);
    if (curve.operation === 3) return Math.min(...available);
    throw new Error('Unsupported Fan Control mix operation ' + curve.operation);
  }

  private delayElapsed(memory: GraphMemory | TriggerMemory, direction: number, delay: number) {
    if (memory.direction !== direction) {
      memory.direction = direction;
      memory.since = this.time;
    }
    return this.time - memory.since + 1e-9 >= delay;
  }

  private graph(curve: GraphSpec, key: string, sensed: number, steady: boolean) {
    let memory = this.graphMem.get(key);
    if (!memory) {
      memory = { temperature: sensed, direction: 0, since: this.time };
      this.graphMem.set(key, memory);
    }
    const atLimit = curve.ignoreAtLimits &&
      (sensed <= curve.points[0][0] || sensed >= curve.points[curve.points.length - 1][0]);
    const diff = sensed - memory.temperature;
    const direction = Math.sign(diff);
    const pastHysteresis = direction !== 0 && Math.abs(diff) >= (direction > 0 ? curve.hystUp : curve.hystDown);
    if (steady || atLimit || (pastHysteresis && this.delayElapsed(memory, direction, direction > 0 ? curve.upDelay : curve.downDelay))) {
      memory.temperature = sensed;
      memory.direction = 0;
    } else if (!pastHysteresis) {
      memory.direction = 0;
    }
    return interpolateCurve(curve.points, memory.temperature);
  }

  private trigger(curve: TriggerSpec, key: string, sensed: number, steady: boolean) {
    let memory = this.trigMem.get(key);
    if (!memory) {
      memory = { command: curve.idleSpeed, direction: 0, since: this.time };
      this.trigMem.set(key, memory);
    }
    const direction = sensed >= curve.loadTemp ? 1 : sensed <= curve.idleTemp ? -1 : 0;
    const target = direction > 0 ? curve.loadSpeed : curve.idleSpeed;
    if (direction === 0 || target === memory.command) {
      memory.direction = 0;
    } else if (steady || this.delayElapsed(memory, direction, direction > 0 ? curve.upDelay : curve.downDelay)) {
      memory.command = target;
      memory.direction = 0;
    }
    return memory.command;
  }
}

export function getAdrenalinGpuCurve(profileId: ProfileId, baseProfileId?: ProfileId): CurvePoint[] {
  const visited = new Set<string>();
  let currentId: ProfileId | undefined = baseProfileId ?? profileId;
  for (let hop = 0; hop < 5 && currentId && !visited.has(currentId); hop++) {
    visited.add(currentId);
    const direct = (ADRENALIN_GPU_CURVE as Record<string, CurvePoint[] | undefined>)[currentId];
    if (direct) return direct;
    const def: ProfileDefinition | undefined =
      runtimeProfiles.get(currentId) ?? (PROFILES as Record<string, ProfileDefinition | undefined>)[currentId];
    currentId = def?.baseProfileId;
  }
  if (baseProfileId !== undefined) {
    const directProfile = (ADRENALIN_GPU_CURVE as Record<string, CurvePoint[] | undefined>)[profileId];
    if (directProfile) return directProfile;
  }
  return installedGpuCurve;
}

export function gpuCurveDuty(profileId: ProfileId, hotspotC: number, zeroRpm: boolean): number {
  if (zeroRpm && hotspotC < 50) return 0;
  return interpolateCurve(getAdrenalinGpuCurve(profileId), hotspotC);
}
