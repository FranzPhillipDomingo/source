import {
  CHASSIS_FAN_BANKS,
  DEFAULT_BANK_HARDWARE,
  ratedFanRpm,
  type ChassisFanBank,
} from '@/lib/fanHardware';
import {
  CONTROL_KEYS,
  getAdrenalinGpuCurve,
  getEnvironmentCurveShift,
  hasEnvironmentCompensation,
  interpolateCurve,
  type ControlKey,
  type ControlProfileSpec,
  type CurvePoint,
  type CurveSpec,
  type FlatSpec,
  type GraphSpec,
  type MixSpec,
  type ProfileDefinition,
  type SensorKey,
  type TriggerSpec,
} from '@/lib/fanProfiles';
import {
  MIX_OPERATION_OPTIONS,
  SENSOR_OPTIONS,
  collectControlCurveNames,
  isFallbackPlumbingCurve,
} from '@/lib/profileEditor';
import { estimateBankRpm } from '@/lib/physics/autoTune';
import { COOLING_TARGETS } from '@/lib/physics/coolingComparison';

export const CONTROL_LABELS: Record<ControlKey, string> = {
  radiator: 'Radiator Fans',
  top: 'Top / Back Exhaust',
  bottom: 'Bottom / Inner Front',
  aerodeck: 'Vertical AeroDeck',
  pump: 'AIO Pump',
};

export const CONTROL_SHORT_LABELS: Record<ControlKey, string> = {
  radiator: 'Rad',
  top: 'Top',
  bottom: 'Bottom',
  aerodeck: 'AeroDeck',
  pump: 'Pump',
};

export const SENSOR_LABEL_BY_KEY: Record<SensorKey, string> = Object.fromEntries(
  SENSOR_OPTIONS.map((opt) => [opt.key, opt.shortLabel]),
) as Record<SensorKey, string>;

export const SENSOR_LIMIT_BY_KEY: Record<SensorKey, number> = {
  cpu: COOLING_TARGETS[0][2],
  hotspot: COOLING_TARGETS[1][2],
  edge: COOLING_TARGETS[2][2],
  vram: COOLING_TARGETS[3][2],
  ssd: COOLING_TARGETS[4][2],
  dimm1: COOLING_TARGETS[5][2],
  dimm3: COOLING_TARGETS[6][2],
};

export function mixOperationLabel(op: number): string {
  return MIX_OPERATION_OPTIONS.find((opt) => opt.value === op)?.label ?? `Op ${op}`;
}

export type DiffStatus = 'unchanged' | 'changed' | 'added' | 'removed' | 'kind-changed';

export interface FieldDiff<T = string | number | boolean> {
  key: string;
  label: string;
  a: T | null;
  b: T | null;
  changed: boolean;
  delta?: number;
  unit?: string;
}

export interface HardwareMetaDiff {
  rows: FieldDiff<string>[];
  gpuCurveA: CurvePoint[];
  gpuCurveB: CurvePoint[];
  gpuCurveChanged: boolean;
  changedCount: number;
}

export interface ControlDiffEntry {
  bank: ControlKey;
  label: string;
  shortLabel: string;
  status: 'unchanged' | 'changed' | 'added' | 'removed' | 'disabled-both';
  a: ControlProfileSpec | null;
  b: ControlProfileSpec | null;
  fields: FieldDiff<string | number | boolean>[];
  changedSummary: string[];
}

export interface GraphPointComparisonRow {
  tempC: number;
  dutyA: number | null;
  dutyB: number | null;
  deltaDuty: number | null;
  isKnotA: boolean;
  isKnotB: boolean;
  rpmA: number | null;
  rpmB: number | null;
}

export interface GraphDiffBand {
  polarity: 'higher' | 'lower';
  points: CurvePoint[];
}

export interface GraphCurveComparison {
  sensorChanged: boolean;
  pointsChanged: boolean;
  dynamicsChanged: boolean;
  dynamics: FieldDiff<number | boolean>[];
  knotRows: GraphPointComparisonRow[];
  diffBands: GraphDiffBand[];
  maxAbsDutyDiff: number;
  maxSignedDutyDiff: number;
  maxDiffTempC: number | null;
  meanDutyDiff: number;
  minT: number;
  maxT: number;
}

export interface TriggerCurveComparison {
  fields: FieldDiff<string | number>[];
}

export interface FlatCurveComparison {
  percentA: number | null;
  percentB: number | null;
  deltaPercent: number | null;
}

export interface MixCurveComparison {
  operationA: number | null;
  operationB: number | null;
  operationLabelA: string | null;
  operationLabelB: string | null;
  operationChanged: boolean;
  sharedChildren: string[];
  addedChildren: string[];
  removedChildren: string[];
  orderChanged: boolean;
}

export interface CurveDiffItem {
  name: string;
  status: DiffStatus;
  kind: CurveSpec['kind'];
  kindA: CurveSpec['kind'] | null;
  kindB: CurveSpec['kind'] | null;
  a: CurveSpec | null;
  b: CurveSpec | null;
  banks: ControlKey[];
  banksA: ControlKey[];
  banksB: ControlKey[];
  isFallback: boolean;
  primarySensor: SensorKey | null;
  summaryText: string;
  graphDiff?: GraphCurveComparison;
  triggerDiff?: TriggerCurveComparison;
  flatDiff?: FlatCurveComparison;
  mixDiff?: MixCurveComparison;
}

export interface ProfileDiffFilter {
  diffMode: 'all' | 'changed' | 'unchanged';
  bank: 'all' | ControlKey | 'unassigned';
  kind: 'all' | CurveSpec['kind'];
  includeFallbacks: boolean;
  search: string;
  sortBy: 'changed-first' | 'largest-delta' | 'profile-order' | 'name';
}

export interface ProfileComparisonSummary {
  totalCurves: number;
  changedCurves: number;
  addedCurves: number;
  removedCurves: number;
  kindChangedCurves: number;
  unchangedCurves: number;
  fallbackCurveCount: number;
  changedFallbackCount: number;
  countsByKind: Record<CurveSpec['kind'], number>;
  changedControls: number;
  totalActiveControls: number;
  hardwareChanges: number;
  totalDifferences: number;
  areIdentical: boolean;
  largestGraphShift: { name: string; maxSignedDelta: number; tempC: number | null } | null;
  narrativeLines: string[];
}

export interface ProfileComparisonModel {
  labelA: string;
  labelB: string;
  profileA: ProfileDefinition;
  profileB: ProfileDefinition;
  hardware: HardwareMetaDiff;
  controls: ControlDiffEntry[];
  curves: CurveDiffItem[];
  summary: ProfileComparisonSummary;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function pointsEqual(a: readonly CurvePoint[], b: readonly CurvePoint[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i][0] - b[i][0]) > 1e-6 || Math.abs(a[i][1] - b[i][1]) > 1e-6) {
      return false;
    }
  }
  return true;
}

export function comparePointCurves(
  pointsA: readonly CurvePoint[] | null,
  pointsB: readonly CurvePoint[] | null,
): {
  knotRows: Array<{
    tempC: number;
    dutyA: number | null;
    dutyB: number | null;
    deltaDuty: number | null;
    isKnotA: boolean;
    isKnotB: boolean;
  }>;
  diffBands: GraphDiffBand[];
  maxAbsDutyDiff: number;
  maxSignedDutyDiff: number;
  maxDiffTempC: number | null;
  meanDutyDiff: number;
  minT: number;
  maxT: number;
} {
  const ptsA = pointsA ? [...pointsA].sort((x, y) => x[0] - y[0]) : [];
  const ptsB = pointsB ? [...pointsB].sort((x, y) => x[0] - y[0]) : [];
  const knotSetA = new Set(ptsA.map(([t]) => t));
  const knotSetB = new Set(ptsB.map(([t]) => t));
  const temps = [...new Set([...ptsA.map(([t]) => t), ...ptsB.map(([t]) => t)])].sort((x, y) => x - y);

  if (temps.length === 0) {
    return {
      knotRows: [],
      diffBands: [],
      maxAbsDutyDiff: 0,
      maxSignedDutyDiff: 0,
      maxDiffTempC: null,
      meanDutyDiff: 0,
      minT: 20,
      maxT: 100,
    };
  }

  const knotRows = temps.map((tempC) => {
    const dutyA = ptsA.length > 0 ? round1(interpolateCurve(ptsA, tempC)) : null;
    const dutyB = ptsB.length > 0 ? round1(interpolateCurve(ptsB, tempC)) : null;
    const deltaDuty = dutyA !== null && dutyB !== null ? round1(dutyB - dutyA) : null;
    return {
      tempC,
      dutyA,
      dutyB,
      deltaDuty,
      isKnotA: knotSetA.has(tempC),
      isKnotB: knotSetB.has(tempC),
    };
  });

  const minT = temps[0];
  const maxT = temps[temps.length - 1];
  const diffBands: GraphDiffBand[] = [];
  let maxAbsDutyDiff = 0;
  let maxSignedDutyDiff = 0;
  let maxDiffTempC: number | null = null;
  let meanDutyDiff = 0;

  if (ptsA.length > 0 && ptsB.length > 0) {
    // Exact extrema of piecewise-linear difference occur at union knots.
    for (const row of knotRows) {
      if (row.deltaDuty === null) continue;
      const absD = Math.abs(row.deltaDuty);
      if (absD > maxAbsDutyDiff) {
        maxAbsDutyDiff = absD;
        maxSignedDutyDiff = row.deltaDuty;
        maxDiffTempC = row.tempC;
      }
    }

    const totalSpan = maxT - minT;
    if (totalSpan > 1e-6 && temps.length >= 2) {
      let area = 0;
      for (let i = 0; i < temps.length - 1; i++) {
        const t0 = temps[i];
        const t1 = temps[i + 1];
        const a0 = interpolateCurve(ptsA, t0);
        const a1 = interpolateCurve(ptsA, t1);
        const b0 = interpolateCurve(ptsB, t0);
        const b1 = interpolateCurve(ptsB, t1);
        const d0 = b0 - a0;
        const d1 = b1 - a1;
        area += 0.5 * (d0 + d1) * (t1 - t0);

        if (Math.abs(d0) < 1e-6 && Math.abs(d1) < 1e-6) continue;

        if (d0 * d1 < 0) {
          // Strict sign flip: split at exact crossing temperature tc.
          const frac = -d0 / (d1 - d0);
          const tc = t0 + (t1 - t0) * frac;
          const yc = a0 + (a1 - a0) * frac;
          diffBands.push({
            polarity: d0 > 0 ? 'higher' : 'lower',
            points: [
              [t0, b0],
              [tc, yc],
              [tc, yc],
              [t0, a0],
            ],
          });
          diffBands.push({
            polarity: d1 > 0 ? 'higher' : 'lower',
            points: [
              [tc, yc],
              [t1, b1],
              [t1, a1],
              [tc, yc],
            ],
          });
        } else {
          const midDelta = 0.5 * (d0 + d1);
          diffBands.push({
            polarity: midDelta > 0 ? 'higher' : 'lower',
            points: [
              [t0, b0],
              [t1, b1],
              [t1, a1],
              [t0, a0],
            ],
          });
        }
      }
      meanDutyDiff = round1(area / totalSpan);
    } else if (knotRows.length > 0) {
      const valid = knotRows.filter((r) => r.deltaDuty !== null);
      if (valid.length > 0) {
        meanDutyDiff = round1(valid.reduce((acc, r) => acc + (r.deltaDuty ?? 0), 0) / valid.length);
      }
    }
  }

  return {
    knotRows,
    diffBands,
    maxAbsDutyDiff: round1(maxAbsDutyDiff),
    maxSignedDutyDiff: round1(maxSignedDutyDiff),
    maxDiffTempC,
    meanDutyDiff,
    minT,
    maxT,
  };
}

function compareGraphCurves(
  a: GraphSpec | null,
  b: GraphSpec | null,
  banks: readonly ControlKey[],
  profileA: ProfileDefinition,
  profileB: ProfileDefinition,
): GraphCurveComparison {
  const geom = comparePointCurves(a?.points ?? null, b?.points ?? null);
  const rpmBank = banks.length === 1 ? banks[0] : null;
  const knotRows: GraphPointComparisonRow[] = geom.knotRows.map((row) => ({
    ...row,
    rpmA: rpmBank && row.dutyA !== null ? Math.round(estimateBankRpm(profileA, rpmBank, row.dutyA)) : null,
    rpmB: rpmBank && row.dutyB !== null ? Math.round(estimateBankRpm(profileB, rpmBank, row.dutyB)) : null,
  }));

  const sensorChanged = Boolean(a && b && a.sensor !== b.sensor);
  const pointsChanged = Boolean(a && b && !pointsEqual(a.points, b.points));

  const dynamics: FieldDiff<number | boolean>[] = [
    {
      key: 'upDelay',
      label: 'Up delay',
      a: a?.upDelay ?? null,
      b: b?.upDelay ?? null,
      changed: a !== null && b !== null && a.upDelay !== b.upDelay,
      delta: a && b ? round1(b.upDelay - a.upDelay) : undefined,
      unit: 's',
    },
    {
      key: 'downDelay',
      label: 'Down delay',
      a: a?.downDelay ?? null,
      b: b?.downDelay ?? null,
      changed: a !== null && b !== null && a.downDelay !== b.downDelay,
      delta: a && b ? round1(b.downDelay - a.downDelay) : undefined,
      unit: 's',
    },
    {
      key: 'hystUp',
      label: 'Hyst up',
      a: a?.hystUp ?? null,
      b: b?.hystUp ?? null,
      changed: a !== null && b !== null && a.hystUp !== b.hystUp,
      delta: a && b ? round1(b.hystUp - a.hystUp) : undefined,
      unit: '°C',
    },
    {
      key: 'hystDown',
      label: 'Hyst down',
      a: a?.hystDown ?? null,
      b: b?.hystDown ?? null,
      changed: a !== null && b !== null && a.hystDown !== b.hystDown,
      delta: a && b ? round1(b.hystDown - a.hystDown) : undefined,
      unit: '°C',
    },
    {
      key: 'ignoreAtLimits',
      label: 'Ignore hyst at limits',
      a: a?.ignoreAtLimits ?? null,
      b: b?.ignoreAtLimits ?? null,
      changed: a !== null && b !== null && a.ignoreAtLimits !== b.ignoreAtLimits,
    },
  ];
  const dynamicsChanged = dynamics.some((d) => d.changed);

  return {
    sensorChanged,
    pointsChanged,
    dynamicsChanged,
    dynamics,
    knotRows,
    diffBands: geom.diffBands,
    maxAbsDutyDiff: geom.maxAbsDutyDiff,
    maxSignedDutyDiff: geom.maxSignedDutyDiff,
    maxDiffTempC: geom.maxDiffTempC,
    meanDutyDiff: geom.meanDutyDiff,
    minT: geom.minT,
    maxT: geom.maxT,
  };
}

function compareTriggerCurves(a: TriggerSpec | null, b: TriggerSpec | null): TriggerCurveComparison {
  const fields: FieldDiff<string | number>[] = [
    {
      key: 'sensor',
      label: 'Sensor',
      a: a ? SENSOR_LABEL_BY_KEY[a.sensor] : null,
      b: b ? SENSOR_LABEL_BY_KEY[b.sensor] : null,
      changed: a !== null && b !== null && a.sensor !== b.sensor,
    },
    {
      key: 'idleTemp',
      label: 'Idle temp',
      a: a?.idleTemp ?? null,
      b: b?.idleTemp ?? null,
      changed: a !== null && b !== null && a.idleTemp !== b.idleTemp,
      delta: a && b ? round1(b.idleTemp - a.idleTemp) : undefined,
      unit: '°C',
    },
    {
      key: 'idleSpeed',
      label: 'Idle speed',
      a: a?.idleSpeed ?? null,
      b: b?.idleSpeed ?? null,
      changed: a !== null && b !== null && a.idleSpeed !== b.idleSpeed,
      delta: a && b ? round1(b.idleSpeed - a.idleSpeed) : undefined,
      unit: '%',
    },
    {
      key: 'loadTemp',
      label: 'Load temp',
      a: a?.loadTemp ?? null,
      b: b?.loadTemp ?? null,
      changed: a !== null && b !== null && a.loadTemp !== b.loadTemp,
      delta: a && b ? round1(b.loadTemp - a.loadTemp) : undefined,
      unit: '°C',
    },
    {
      key: 'loadSpeed',
      label: 'Load speed',
      a: a?.loadSpeed ?? null,
      b: b?.loadSpeed ?? null,
      changed: a !== null && b !== null && a.loadSpeed !== b.loadSpeed,
      delta: a && b ? round1(b.loadSpeed - a.loadSpeed) : undefined,
      unit: '%',
    },
    {
      key: 'upDelay',
      label: 'Up delay',
      a: a?.upDelay ?? null,
      b: b?.upDelay ?? null,
      changed: a !== null && b !== null && a.upDelay !== b.upDelay,
      delta: a && b ? round1(b.upDelay - a.upDelay) : undefined,
      unit: 's',
    },
    {
      key: 'downDelay',
      label: 'Down delay',
      a: a?.downDelay ?? null,
      b: b?.downDelay ?? null,
      changed: a !== null && b !== null && a.downDelay !== b.downDelay,
      delta: a && b ? round1(b.downDelay - a.downDelay) : undefined,
      unit: 's',
    },
  ];
  return { fields };
}

function compareFlatCurves(a: FlatSpec | null, b: FlatSpec | null): FlatCurveComparison {
  const percentA = a?.percent ?? null;
  const percentB = b?.percent ?? null;
  const deltaPercent = percentA !== null && percentB !== null ? round1(percentB - percentA) : null;
  return { percentA, percentB, deltaPercent };
}

function compareMixCurves(a: MixSpec | null, b: MixSpec | null): MixCurveComparison {
  const childrenA = a?.children ?? [];
  const childrenB = b?.children ?? [];
  const setA = new Set(childrenA);
  const setB = new Set(childrenB);
  const sharedChildren = childrenB.filter((c) => setA.has(c));
  const addedChildren = childrenB.filter((c) => !setA.has(c));
  const removedChildren = childrenA.filter((c) => !setB.has(c));
  const orderChanged =
    addedChildren.length === 0 &&
    removedChildren.length === 0 &&
    childrenA.some((c, i) => childrenB[i] !== c);

  const operationA = a?.operation ?? null;
  const operationB = b?.operation ?? null;
  return {
    operationA,
    operationB,
    operationLabelA: operationA !== null ? mixOperationLabel(operationA) : null,
    operationLabelB: operationB !== null ? mixOperationLabel(operationB) : null,
    operationChanged: a !== null && b !== null && a.operation !== b.operation,
    sharedChildren,
    addedChildren,
    removedChildren,
    orderChanged,
  };
}

function hasEnvComp(profile: ProfileDefinition): boolean {
  if (hasEnvironmentCompensation(profile.id)) return true;
  if (profile.baseProfileId && hasEnvironmentCompensation(profile.baseProfileId)) return true;
  const probeEnv = { ambientC: 35, dustBuildup: 0.5 };
  return profile.curves.some(
    (c) => c.kind === 'graph' && Math.abs(getEnvironmentCurveShift(profile, c.name, probeEnv)) > 1e-6,
  );
}

function formatFanBankMeta(profile: ProfileDefinition, bank: ChassisFanBank): string {
  if (!profile.controls[bank]) return 'Disabled';
  const hw = profile.fanHardware?.[bank] ?? DEFAULT_BANK_HARDWARE[bank];
  return `${hw.name} (${ratedFanRpm(hw)} RPM, ${hw.ratedCurrentA}A)`;
}

function formatCurvePoints(points: readonly CurvePoint[]): string {
  return points.map(([t, d]) => `${t}°C→${d}%`).join(', ');
}

function compareHardwareMeta(profileA: ProfileDefinition, profileB: ProfileDefinition): HardwareMetaDiff {
  const layoutA = profileA.caseLayout === 'verticalAerodeck' ? 'Vertical AeroDeck' : 'Horizontal';
  const layoutB = profileB.caseLayout === 'verticalAerodeck' ? 'Vertical AeroDeck' : 'Horizontal';
  const radDirA = profileA.radiatorDirection ?? 'intake';
  const radDirB = profileB.radiatorDirection ?? 'intake';
  const topDirA = profileA.topDirection ?? 'exhaust';
  const topDirB = profileB.topDirection ?? 'exhaust';
  const modA = profileA.bottomMod === 'upperGpuLouver' ? 'Upper GPU louver' : 'None';
  const modB = profileB.bottomMod === 'upperGpuLouver' ? 'Upper GPU louver' : 'None';
  const spacersA = profileA.bottomSpacers ? '12 mm GPU-side spacers' : 'None';
  const spacersB = profileB.bottomSpacers ? '12 mm GPU-side spacers' : 'None';
  const envA = hasEnvComp(profileA) ? 'Active' : 'None';
  const envB = hasEnvComp(profileB) ? 'Active' : 'None';

  const gpuCurveA = getAdrenalinGpuCurve(profileA.id, profileA.baseProfileId);
  const gpuCurveB = getAdrenalinGpuCurve(profileB.id, profileB.baseProfileId);
  const gpuCurveChanged = !pointsEqual(gpuCurveA, gpuCurveB);

  const rows: FieldDiff<string>[] = [
    { key: 'caseLayout', label: 'Case layout', a: layoutA, b: layoutB, changed: layoutA !== layoutB },
    { key: 'radiatorDirection', label: 'Radiator direction', a: radDirA, b: radDirB, changed: radDirA !== radDirB },
    { key: 'topDirection', label: 'Top fan direction', a: topDirA, b: topDirB, changed: topDirA !== topDirB },
    { key: 'bottomMod', label: 'Bottom/front louver', a: modA, b: modB, changed: modA !== modB },
    { key: 'bottomSpacers', label: 'Bottom/front spacers', a: spacersA, b: spacersB, changed: spacersA !== spacersB },
    { key: 'envCompensation', label: 'Ambient/dust curve shift', a: envA, b: envB, changed: envA !== envB },
    ...CHASSIS_FAN_BANKS.map((bank) => {
      const a = formatFanBankMeta(profileA, bank);
      const b = formatFanBankMeta(profileB, bank);
      return {
        key: `fan:${bank}`,
        label: `${CONTROL_LABELS[bank]} model`,
        a,
        b,
        changed: a !== b,
      };
    }),
    {
      key: 'adrenalinGpuCurve',
      label: 'Adrenalin GPU curve',
      a: formatCurvePoints(gpuCurveA),
      b: formatCurvePoints(gpuCurveB),
      changed: gpuCurveChanged,
    },
  ];

  return {
    rows,
    gpuCurveA,
    gpuCurveB,
    gpuCurveChanged,
    changedCount: rows.filter((r) => r.changed).length,
  };
}

function compareControlSpecs(profileA: ProfileDefinition, profileB: ProfileDefinition): ControlDiffEntry[] {
  return CONTROL_KEYS.map((bank) => {
    const a = profileA.controls[bank] ?? null;
    const b = profileB.controls[bank] ?? null;
    const label = CONTROL_LABELS[bank];
    const shortLabel = CONTROL_SHORT_LABELS[bank];

    if (!a && !b) {
      return {
        bank,
        label,
        shortLabel,
        status: 'disabled-both' as const,
        a: null,
        b: null,
        fields: [],
        changedSummary: [],
      };
    }

    const showManual = Boolean(a?.manualControl || b?.manualControl);
    const fields: FieldDiff<string | number | boolean>[] = [
      {
        key: 'curve',
        label: 'Assigned curve',
        a: a?.curve ?? null,
        b: b?.curve ?? null,
        changed: a !== null && b !== null && a.curve !== b.curve,
      },
      {
        key: 'minPercent',
        label: 'Min %',
        a: a?.minPercent ?? null,
        b: b?.minPercent ?? null,
        changed: a !== null && b !== null && a.minPercent !== b.minPercent,
        delta: a && b ? round1(b.minPercent - a.minPercent) : undefined,
        unit: '%',
      },
      {
        key: 'maxPercent',
        label: 'Max %',
        a: a?.maxPercent ?? null,
        b: b?.maxPercent ?? null,
        changed: a !== null && b !== null && a.maxPercent !== b.maxPercent,
        delta: a && b ? round1(b.maxPercent - a.maxPercent) : undefined,
        unit: '%',
      },
      {
        key: 'startPercent',
        label: 'Start %',
        a: a?.startPercent ?? null,
        b: b?.startPercent ?? null,
        changed: a !== null && b !== null && a.startPercent !== b.startPercent,
        delta: a && b ? round1(b.startPercent - a.startPercent) : undefined,
        unit: '%',
      },
      {
        key: 'stopPercent',
        label: 'Stop %',
        a: a?.stopPercent ?? null,
        b: b?.stopPercent ?? null,
        changed: a !== null && b !== null && a.stopPercent !== b.stopPercent,
        delta: a && b ? round1(b.stopPercent - a.stopPercent) : undefined,
        unit: '%',
      },
      {
        key: 'offset',
        label: 'Offset %',
        a: a?.offset ?? null,
        b: b?.offset ?? null,
        changed: a !== null && b !== null && a.offset !== b.offset,
        delta: a && b ? round1(b.offset - a.offset) : undefined,
        unit: '%',
      },
      {
        key: 'stepUp',
        label: 'Step Up',
        a: a?.stepUp ?? null,
        b: b?.stepUp ?? null,
        changed: a !== null && b !== null && a.stepUp !== b.stepUp,
        delta: a && b ? round1(b.stepUp - a.stepUp) : undefined,
        unit: '%/s',
      },
      {
        key: 'stepDown',
        label: 'Step Down',
        a: a?.stepDown ?? null,
        b: b?.stepDown ?? null,
        changed: a !== null && b !== null && a.stepDown !== b.stepDown,
        delta: a && b ? round1(b.stepDown - a.stepDown) : undefined,
        unit: '%/s',
      },
      {
        key: 'manualControl',
        label: 'Manual control',
        a: a ? Boolean(a.manualControl) : null,
        b: b ? Boolean(b.manualControl) : null,
        changed: a !== null && b !== null && Boolean(a.manualControl) !== Boolean(b.manualControl),
      },
      ...(showManual
        ? [
            {
              key: 'manualValue',
              label: 'Manual value',
              a: a?.manualControl ? (a.manualValue ?? 50) : null,
              b: b?.manualControl ? (b.manualValue ?? 50) : null,
              changed:
                a !== null &&
                b !== null &&
                (a.manualControl ? (a.manualValue ?? 50) : null) !== (b.manualControl ? (b.manualValue ?? 50) : null),
              unit: '%',
            } satisfies FieldDiff<string | number | boolean>,
          ]
        : []),
      {
        key: 'forceApply',
        label: 'Force apply',
        a: a ? Boolean(a.forceApply) : null,
        b: b ? Boolean(b.forceApply) : null,
        changed: a !== null && b !== null && Boolean(a.forceApply) !== Boolean(b.forceApply),
      },
    ];

    if (!a && b) {
      return {
        bank,
        label,
        shortLabel,
        status: 'added' as const,
        a: null,
        b,
        fields,
        changedSummary: [`Enabled in B (${b.curve}, ${b.minPercent}–${b.maxPercent}%)`],
      };
    }

    if (a && !b) {
      return {
        bank,
        label,
        shortLabel,
        status: 'removed' as const,
        a,
        b: null,
        fields,
        changedSummary: [`Disabled in B (was ${a.curve}, ${a.minPercent}–${a.maxPercent}%)`],
      };
    }

    const changedSummary: string[] = [];
    for (const f of fields) {
      if (!f.changed) continue;
      if (f.delta !== undefined) {
        const sign = f.delta >= 0 ? '+' : '';
        changedSummary.push(`${f.label} ${f.a}${f.unit ?? ''} → ${f.b}${f.unit ?? ''} (${sign}${f.delta}${f.unit ?? ''})`);
      } else {
        changedSummary.push(`${f.label} ${String(f.a)} → ${String(f.b)}`);
      }
    }

    return {
      bank,
      label,
      shortLabel,
      status: changedSummary.length > 0 ? ('changed' as const) : ('unchanged' as const),
      a,
      b,
      fields,
      changedSummary,
    };
  });
}

function summarizeCurveOneLine(curve: CurveSpec): string {
  switch (curve.kind) {
    case 'graph':
      return `${SENSOR_LABEL_BY_KEY[curve.sensor]} · ${formatCurvePoints(curve.points)}`;
    case 'trigger':
      return `${SENSOR_LABEL_BY_KEY[curve.sensor]} · ${curve.idleTemp}°C/${curve.idleSpeed}% → ${curve.loadTemp}°C/${curve.loadSpeed}%`;
    case 'flat':
      return `${curve.percent}%`;
    case 'mix':
      return `${mixOperationLabel(curve.operation)}(${curve.children.join(', ')})`;
  }
}

function buildCurveSummaryText(
  status: DiffStatus,
  a: CurveSpec | null,
  b: CurveSpec | null,
  graphDiff?: GraphCurveComparison,
  triggerDiff?: TriggerCurveComparison,
  flatDiff?: FlatCurveComparison,
  mixDiff?: MixCurveComparison,
): string {
  if (status === 'added' && b) return `Added in B · ${summarizeCurveOneLine(b)}`;
  if (status === 'removed' && a) return `Removed in B (was ${summarizeCurveOneLine(a)})`;
  if (status === 'kind-changed' && a && b) return `Type changed ${a.kind} → ${b.kind}`;
  if (status === 'unchanged' && a) return `Identical · ${summarizeCurveOneLine(a)}`;

  const parts: string[] = [];
  if (graphDiff && a?.kind === 'graph' && b?.kind === 'graph') {
    if (graphDiff.sensorChanged) {
      parts.push(`Sensor ${SENSOR_LABEL_BY_KEY[a.sensor]} → ${SENSOR_LABEL_BY_KEY[b.sensor]}`);
    }
    if (graphDiff.pointsChanged) {
      const sign = graphDiff.maxSignedDutyDiff >= 0 ? '+' : '';
      const atTemp = graphDiff.maxDiffTempC !== null ? ` @ ${graphDiff.maxDiffTempC}°C` : '';
      const meanSign = graphDiff.meanDutyDiff >= 0 ? '+' : '';
      parts.push(`Max ${sign}${graphDiff.maxSignedDutyDiff}%${atTemp} · Mean ${meanSign}${graphDiff.meanDutyDiff}%`);
    }
    if (graphDiff.dynamicsChanged) {
      const dyn = graphDiff.dynamics.filter((d) => d.changed).map((d) => `${d.label} ${String(d.a)}→${String(d.b)}${d.unit ?? ''}`);
      if (dyn.length > 0) parts.push(dyn.join(', '));
    }
  } else if (triggerDiff) {
    const ch = triggerDiff.fields
      .filter((f) => f.changed)
      .map((f) => `${f.label} ${String(f.a)}${f.unit ?? ''}→${String(f.b)}${f.unit ?? ''}`);
    parts.push(ch.join(', '));
  } else if (flatDiff) {
    const sign = (flatDiff.deltaPercent ?? 0) >= 0 ? '+' : '';
    parts.push(`${flatDiff.percentA}% → ${flatDiff.percentB}% (${sign}${flatDiff.deltaPercent}%)`);
  } else if (mixDiff) {
    if (mixDiff.operationChanged) {
      parts.push(`Op ${mixDiff.operationLabelA} → ${mixDiff.operationLabelB}`);
    }
    if (mixDiff.addedChildren.length > 0) parts.push(`+${mixDiff.addedChildren.length} child`);
    if (mixDiff.removedChildren.length > 0) parts.push(`-${mixDiff.removedChildren.length} child`);
    if (mixDiff.orderChanged) parts.push('Order changed');
  }
  return parts.join(' · ') || 'Changed';
}

function collectCurveBankMap(profile: ProfileDefinition): Map<string, ControlKey[]> {
  const map = new Map<string, ControlKey[]>();
  for (const bank of CONTROL_KEYS) {
    const names = collectControlCurveNames(profile, bank);
    for (const name of names) {
      const arr = map.get(name);
      if (arr) arr.push(bank);
      else map.set(name, [bank]);
    }
  }
  return map;
}

export function compareProfiles(
  profileA: ProfileDefinition,
  profileB: ProfileDefinition,
  options?: { labelA?: string; labelB?: string },
): ProfileComparisonModel {
  const labelA = options?.labelA ?? profileA.label;
  const labelB = options?.labelB ?? profileB.label;

  const hardware = compareHardwareMeta(profileA, profileB);
  const controls = compareControlSpecs(profileA, profileB);

  const bankMapA = collectCurveBankMap(profileA);
  const bankMapB = collectCurveBankMap(profileB);
  const byNameA = new Map(profileA.curves.map((c) => [c.name, c]));
  const byNameB = new Map(profileB.curves.map((c) => [c.name, c]));

  const orderedNames: string[] = [];
  const seenNames = new Set<string>();
  for (const c of profileA.curves) {
    if (!seenNames.has(c.name)) {
      seenNames.add(c.name);
      orderedNames.push(c.name);
    }
  }
  for (const c of profileB.curves) {
    if (!seenNames.has(c.name)) {
      seenNames.add(c.name);
      orderedNames.push(c.name);
    }
  }

  const curves: CurveDiffItem[] = orderedNames.map((name) => {
    const a = byNameA.get(name) ?? null;
    const b = byNameB.get(name) ?? null;
    const banksA = bankMapA.get(name) ?? [];
    const banksB = bankMapB.get(name) ?? [];
    const banks = [...new Set([...banksA, ...banksB])];
    const kindA = a?.kind ?? null;
    const kindB = b?.kind ?? null;
    const kind = b?.kind ?? a!.kind;
    const isFallback = Boolean((a && isFallbackPlumbingCurve(a)) || (b && isFallbackPlumbingCurve(b)));
    const primarySensor =
      b && (b.kind === 'graph' || b.kind === 'trigger')
        ? b.sensor
        : a && (a.kind === 'graph' || a.kind === 'trigger')
          ? a.sensor
          : null;

    let status: DiffStatus;
    let graphDiff: GraphCurveComparison | undefined;
    let triggerDiff: TriggerCurveComparison | undefined;
    let flatDiff: FlatCurveComparison | undefined;
    let mixDiff: MixCurveComparison | undefined;

    if (!a && b) {
      status = 'added';
      if (b.kind === 'graph') graphDiff = compareGraphCurves(null, b, banks, profileA, profileB);
      else if (b.kind === 'trigger') triggerDiff = compareTriggerCurves(null, b);
      else if (b.kind === 'flat') flatDiff = compareFlatCurves(null, b);
      else if (b.kind === 'mix') mixDiff = compareMixCurves(null, b);
    } else if (a && !b) {
      status = 'removed';
      if (a.kind === 'graph') graphDiff = compareGraphCurves(a, null, banks, profileA, profileB);
      else if (a.kind === 'trigger') triggerDiff = compareTriggerCurves(a, null);
      else if (a.kind === 'flat') flatDiff = compareFlatCurves(a, null);
      else if (a.kind === 'mix') mixDiff = compareMixCurves(a, null);
    } else if (a && b && a.kind !== b.kind) {
      status = 'kind-changed';
    } else if (a && b) {
      if (a.kind === 'graph' && b.kind === 'graph') {
        graphDiff = compareGraphCurves(a, b, banks, profileA, profileB);
        status =
          graphDiff.sensorChanged || graphDiff.pointsChanged || graphDiff.dynamicsChanged
            ? 'changed'
            : 'unchanged';
      } else if (a.kind === 'trigger' && b.kind === 'trigger') {
        triggerDiff = compareTriggerCurves(a, b);
        status = triggerDiff.fields.some((f) => f.changed) ? 'changed' : 'unchanged';
      } else if (a.kind === 'flat' && b.kind === 'flat') {
        flatDiff = compareFlatCurves(a, b);
        status = flatDiff.deltaPercent !== 0 ? 'changed' : 'unchanged';
      } else if (a.kind === 'mix' && b.kind === 'mix') {
        mixDiff = compareMixCurves(a, b);
        status =
          mixDiff.operationChanged ||
          mixDiff.addedChildren.length > 0 ||
          mixDiff.removedChildren.length > 0 ||
          mixDiff.orderChanged
            ? 'changed'
            : 'unchanged';
      } else {
        status = 'unchanged';
      }
    } else {
      status = 'unchanged';
    }

    const summaryText = buildCurveSummaryText(status, a, b, graphDiff, triggerDiff, flatDiff, mixDiff);

    return {
      name,
      status,
      kind,
      kindA,
      kindB,
      a,
      b,
      banks,
      banksA,
      banksB,
      isFallback,
      primarySensor,
      summaryText,
      graphDiff,
      triggerDiff,
      flatDiff,
      mixDiff,
    };
  });

  const countsByKind: Record<CurveSpec['kind'], number> = { graph: 0, trigger: 0, flat: 0, mix: 0 };
  let changedCurves = 0;
  let addedCurves = 0;
  let removedCurves = 0;
  let kindChangedCurves = 0;
  let unchangedCurves = 0;
  let fallbackCurveCount = 0;
  let changedFallbackCount = 0;
  let largestGraphShift: ProfileComparisonSummary['largestGraphShift'] = null;

  for (const c of curves) {
    countsByKind[c.kind]++;
    if (c.isFallback) {
      fallbackCurveCount++;
      if (c.status !== 'unchanged') changedFallbackCount++;
    }
    if (c.status === 'changed') changedCurves++;
    else if (c.status === 'added') addedCurves++;
    else if (c.status === 'removed') removedCurves++;
    else if (c.status === 'kind-changed') kindChangedCurves++;
    else unchangedCurves++;

    if (c.status === 'changed' && c.graphDiff && c.graphDiff.maxAbsDutyDiff > 0) {
      if (!largestGraphShift || c.graphDiff.maxAbsDutyDiff > Math.abs(largestGraphShift.maxSignedDelta)) {
        largestGraphShift = {
          name: c.name,
          maxSignedDelta: c.graphDiff.maxSignedDutyDiff,
          tempC: c.graphDiff.maxDiffTempC,
        };
      }
    }
  }

  const changedControls = controls.filter((c) => c.status !== 'unchanged' && c.status !== 'disabled-both').length;
  const totalActiveControls = controls.filter((c) => c.status !== 'disabled-both').length;
  const totalCurveDiffs = changedCurves + addedCurves + removedCurves + kindChangedCurves;
  const totalDifferences = totalCurveDiffs + changedControls + hardware.changedCount;
  const areIdentical = totalDifferences === 0;

  const narrativeLines: string[] = [];
  if (areIdentical) {
    narrativeLines.push(
      `${labelA} and ${labelB} are identical across all ${curves.length} curves, ${totalActiveControls} active controls, and hardware/layout settings.`,
    );
  } else {
    const curvePhraseParts: string[] = [];
    if (changedCurves > 0) curvePhraseParts.push(`${changedCurves} modified`);
    if (addedCurves > 0) curvePhraseParts.push(`${addedCurves} added in B`);
    if (removedCurves > 0) curvePhraseParts.push(`${removedCurves} removed from A`);
    if (kindChangedCurves > 0) curvePhraseParts.push(`${kindChangedCurves} type-changed`);
    const curveSummary =
      curvePhraseParts.length > 0
        ? `${totalCurveDiffs} of ${curves.length} curves differ (${curvePhraseParts.join(', ')})`
        : `All ${curves.length} curves match`;
    narrativeLines.push(
      `${curveSummary}; ${changedControls} of ${totalActiveControls} active controls and ${hardware.changedCount} hardware/layout properties differ.`,
    );

    if (largestGraphShift) {
      const sign = largestGraphShift.maxSignedDelta >= 0 ? '+' : '';
      const atTemp = largestGraphShift.tempC !== null ? ` at ${largestGraphShift.tempC}°C` : '';
      narrativeLines.push(
        `Largest curve shift: "${largestGraphShift.name}" (${sign}${largestGraphShift.maxSignedDelta}% duty${atTemp}).`,
      );
    }

    const ctrlChanges = controls.filter((c) => c.status !== 'unchanged' && c.status !== 'disabled-both');
    if (ctrlChanges.length > 0) {
      narrativeLines.push(
        `Control changes: ${ctrlChanges.map((c) => `${c.shortLabel} (${c.changedSummary.join('; ')})`).join(' · ')}.`,
      );
    }

    if (hardware.changedCount > 0) {
      const hwLabels = hardware.rows.filter((r) => r.changed).map((r) => r.label);
      narrativeLines.push(`Hardware & layout differences: ${hwLabels.join(', ')}.`);
    }
  }

  return {
    labelA,
    labelB,
    profileA,
    profileB,
    hardware,
    controls,
    curves,
    summary: {
      totalCurves: curves.length,
      changedCurves,
      addedCurves,
      removedCurves,
      kindChangedCurves,
      unchangedCurves,
      fallbackCurveCount,
      changedFallbackCount,
      countsByKind,
      changedControls,
      totalActiveControls,
      hardwareChanges: hardware.changedCount,
      totalDifferences,
      areIdentical,
      largestGraphShift,
      narrativeLines,
    },
  };
}

function curveMagnitude(c: CurveDiffItem): number {
  if (c.status === 'added' || c.status === 'removed' || c.status === 'kind-changed') return 1000;
  if (c.status === 'unchanged') return -1;
  if (c.graphDiff) return c.graphDiff.maxAbsDutyDiff + (c.graphDiff.dynamicsChanged ? 0.5 : 0);
  if (c.flatDiff) return Math.abs(c.flatDiff.deltaPercent ?? 0);
  if (c.triggerDiff) {
    return Math.max(
      1,
      ...c.triggerDiff.fields.map((f) => (f.changed && f.delta !== undefined ? Math.abs(f.delta) : 0)),
    );
  }
  if (c.mixDiff) return 10 + c.mixDiff.addedChildren.length + c.mixDiff.removedChildren.length;
  return 1;
}

export function filterCurveDiffs(
  curves: readonly CurveDiffItem[],
  filter: ProfileDiffFilter,
): CurveDiffItem[] {
  const query = filter.search.trim().toLowerCase();

  const filtered = curves.filter((c) => {
    if (!filter.includeFallbacks && c.isFallback) return false;
    if (filter.diffMode === 'changed' && c.status === 'unchanged') return false;
    if (filter.diffMode === 'unchanged' && c.status !== 'unchanged') return false;
    if (filter.kind !== 'all' && c.kind !== filter.kind) return false;
    if (filter.bank === 'unassigned') {
      if (c.banks.length > 0) return false;
    } else if (filter.bank !== 'all') {
      if (!c.banks.includes(filter.bank)) return false;
    }
    if (query) {
      const haystack = [
        c.name,
        c.kind,
        c.primarySensor ? SENSOR_LABEL_BY_KEY[c.primarySensor] : '',
        c.summaryText,
        ...c.banks.map((b) => CONTROL_LABELS[b]),
        ...(c.a?.kind === 'mix' ? c.a.children : []),
        ...(c.b?.kind === 'mix' ? c.b.children : []),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  if (filter.sortBy === 'profile-order') return filtered;

  return [...filtered].sort((x, y) => {
    if (filter.sortBy === 'name') {
      return x.name.localeCompare(y.name);
    }
    if (filter.sortBy === 'largest-delta') {
      const diff = curveMagnitude(y) - curveMagnitude(x);
      if (Math.abs(diff) > 1e-6) return diff;
      return x.name.localeCompare(y.name);
    }
    // 'changed-first'
    const xChanged = x.status !== 'unchanged' ? 0 : 1;
    const yChanged = y.status !== 'unchanged' ? 0 : 1;
    if (xChanged !== yChanged) return xChanged - yChanged;
    const xFallback = x.isFallback ? 1 : 0;
    const yFallback = y.isFallback ? 1 : 0;
    if (xFallback !== yFallback) return xFallback - yFallback;
    return 0;
  });
}

export function buildProfileDiffTextReport(
  model: ProfileComparisonModel,
  options?: {
    includeUnchanged?: boolean;
    filter?: ProfileDiffFilter;
  },
): string {
  const includeUnchanged = options?.includeUnchanged ?? false;
  const lines: string[] = [
    `# Profile Diff: ${model.labelA} vs ${model.labelB}`,
    `Total Differences: ${model.summary.totalDifferences} (${model.summary.changedCurves} modified, ${model.summary.addedCurves} added, ${model.summary.removedCurves} removed, ${model.summary.kindChangedCurves} type-changed, ${model.summary.changedControls} controls, ${model.summary.hardwareChanges} hardware)`,
    '',
    '## Summary',
    ...model.summary.narrativeLines.map((line) => `- ${line}`),
  ];

  const hwRows = includeUnchanged
    ? model.hardware.rows
    : model.hardware.rows.filter((r) => r.changed);
  lines.push('', '## Hardware & Layout');
  if (hwRows.length === 0) {
    lines.push('  (No hardware or layout differences)');
  } else {
    for (const r of hwRows) {
      lines.push(
        r.changed
          ? `~ ${r.label}: ${r.a ?? '—'} -> ${r.b ?? '—'}`
          : `  ${r.label}: ${r.a ?? '—'}`,
      );
    }
  }

  const ctrlRows = model.controls.filter(
    (c) => c.status !== 'disabled-both' && (includeUnchanged || c.status !== 'unchanged'),
  );
  lines.push('', '## Fan & Pump Controls');
  if (ctrlRows.length === 0) {
    lines.push('  (No control differences)');
  } else {
    for (const c of ctrlRows) {
      if (c.status === 'added') {
        lines.push(`+ ${c.label}: ${c.changedSummary.join('; ')}`);
      } else if (c.status === 'removed') {
        lines.push(`- ${c.label}: ${c.changedSummary.join('; ')}`);
      } else if (c.status === 'changed') {
        lines.push(`~ ${c.label}: ${c.changedSummary.join('; ')}`);
      } else if (c.a) {
        lines.push(`  ${c.label}: ${c.a.curve} (${c.a.minPercent}–${c.a.maxPercent}%, step ${c.a.stepUp}/${c.a.stepDown})`);
      }
    }
  }

  const baseFilter: ProfileDiffFilter = options?.filter ?? {
    diffMode: includeUnchanged ? 'all' : 'changed',
    bank: 'all',
    kind: 'all',
    includeFallbacks: true,
    search: '',
    sortBy: 'changed-first',
  };
  const curveRows = filterCurveDiffs(
    model.curves,
    includeUnchanged ? baseFilter : { ...baseFilter, diffMode: baseFilter.diffMode === 'unchanged' ? 'unchanged' : 'changed' },
  );

  lines.push('', `## Curves (${curveRows.length} shown of ${model.curves.length})`);
  if (curveRows.length === 0) {
    lines.push('  (No matching curves)');
  } else {
    for (const c of curveRows) {
      const tag =
        c.status === 'added'
          ? '[ADDED]'
          : c.status === 'removed'
            ? '[REMOVED]'
            : c.status === 'kind-changed'
              ? '[TYPE]'
              : c.status === 'changed'
                ? '[CHANGED]'
                : '[SAME]';
      const bankTag = c.banks.length > 0 ? ` (${c.banks.map((b) => CONTROL_SHORT_LABELS[b]).join(', ')})` : '';
      lines.push(`${tag} ${c.name} [${c.kind.toUpperCase()}]${bankTag} — ${c.summaryText}`);

      if (c.graphDiff && c.status === 'changed') {
        if (c.graphDiff.pointsChanged) {
          for (const row of c.graphDiff.knotRows) {
            const delta = row.deltaDuty ?? 0;
            const sign = delta >= 0 ? '+' : '';
            lines.push(`    ${row.tempC}°C: ${row.dutyA ?? '—'}% -> ${row.dutyB ?? '—'}% (${sign}${delta}%)`);
          }
        }
        const dynChanged = c.graphDiff.dynamics.filter((d) => d.changed);
        if (dynChanged.length > 0) {
          lines.push(
            `    Dynamics: ${dynChanged.map((d) => `${d.label} ${String(d.a)} -> ${String(d.b)}${d.unit ?? ''}`).join(', ')}`,
          );
        }
      } else if (c.triggerDiff && c.status === 'changed') {
        for (const f of c.triggerDiff.fields.filter((x) => x.changed)) {
          lines.push(`    ${f.label}: ${String(f.a)}${f.unit ?? ''} -> ${String(f.b)}${f.unit ?? ''}`);
        }
      } else if (c.mixDiff && c.status === 'changed') {
        if (c.mixDiff.operationChanged) {
          lines.push(`    Operation: ${c.mixDiff.operationLabelA} -> ${c.mixDiff.operationLabelB}`);
        }
        for (const child of c.mixDiff.addedChildren) lines.push(`    + child: ${child}`);
        for (const child of c.mixDiff.removedChildren) lines.push(`    - child: ${child}`);
      }
    }
  }

  return lines.join('\n');
}
