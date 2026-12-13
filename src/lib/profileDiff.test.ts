import { describe, expect, it } from 'vitest';
import { FAN_MODELS } from '@/lib/fanHardware';
import { PROFILES, type ProfileDefinition } from '@/lib/fanProfiles';
import {
  buildProfileDiffTextReport,
  comparePointCurves,
  compareProfiles,
  filterCurveDiffs,
} from './profileDiff';

function makeBaseProfile(id: string, label: string): ProfileDefinition {
  return {
    id,
    label,
    caseLayout: 'verticalAerodeck',
    radiatorDirection: 'intake',
    topDirection: 'exhaust',
    controls: {
      radiator: {
        curve: 'Rad Mix',
        offset: 0,
        minPercent: 20,
        maxPercent: 100,
        stepUp: 10,
        stepDown: 5,
        startPercent: 20,
        stopPercent: 18,
      },
      top: {
        curve: 'Top Graph',
        offset: 0,
        minPercent: 15,
        maxPercent: 100,
        stepUp: 12,
        stepDown: 4,
        startPercent: 15,
        stopPercent: 12,
      },
      aerodeck: {
        curve: 'Aero Trigger',
        offset: 0,
        minPercent: 10,
        maxPercent: 100,
        stepUp: 15,
        stepDown: 6,
        startPercent: 10,
        stopPercent: 8,
      },
      pump: {
        curve: 'Pump Flat',
        offset: 0,
        minPercent: 60,
        maxPercent: 100,
        stepUp: 10,
        stepDown: 10,
        startPercent: 60,
        stopPercent: 60,
      },
    },
    curves: [
      {
        kind: 'graph',
        name: 'Rad CPU',
        sensor: 'cpu',
        points: [
          [30, 20],
          [60, 40],
          [90, 100],
        ],
        upDelay: 1,
        downDelay: 4,
        hystUp: 1,
        hystDown: 2,
        ignoreAtLimits: false,
      },
      {
        kind: 'graph',
        name: 'Top Graph',
        sensor: 'ssd',
        points: [
          [40, 20],
          [70, 80],
        ],
        upDelay: 2,
        downDelay: 5,
        hystUp: 1,
        hystDown: 1.5,
        ignoreAtLimits: true,
      },
      {
        kind: 'trigger',
        name: 'Aero Trigger',
        sensor: 'hotspot',
        idleTemp: 55,
        idleSpeed: 20,
        loadTemp: 75,
        loadSpeed: 70,
        upDelay: 1,
        downDelay: 4,
      },
      {
        kind: 'flat',
        name: 'Pump Flat',
        percent: 75,
      },
      {
        kind: 'mix',
        name: 'Rad Mix',
        operation: 0,
        children: ['Rad CPU', 'Rad Sensor Fallback'],
      },
      {
        kind: 'flat',
        name: 'Rad Sensor Fallback',
        percent: 65,
      },
    ],
  };
}

describe('profileDiff', () => {
  it('reports identical profiles with zero differences and empty diff bands', () => {
    const model = compareProfiles(PROFILES.main, PROFILES.main);
    expect(model.summary.areIdentical).toBe(true);
    expect(model.summary.totalDifferences).toBe(0);
    expect(model.summary.changedCurves).toBe(0);
    expect(model.summary.changedControls).toBe(0);
    expect(model.summary.hardwareChanges).toBe(0);
    for (const curve of model.curves) {
      expect(curve.status).toBe('unchanged');
      if (curve.graphDiff) {
        expect(curve.graphDiff.diffBands).toEqual([]);
        expect(curve.graphDiff.maxAbsDutyDiff).toBe(0);
      }
    }
  });

  it('computes exact crossing diff bands and knot metrics for graph curves with different point counts', () => {
    // A: 30°C->20%, 90°C->80% (linear: 60°C->50%)
    // B: 30°C->40%, 60°C->50%, 90°C->60% (B > A at 30°C by +20%, crosses at 60°C, B < A at 90°C by -20%)
    const geom = comparePointCurves(
      [
        [30, 20],
        [90, 80],
      ],
      [
        [30, 40],
        [60, 50],
        [90, 60],
      ],
    );
    expect(geom.knotRows.map((r) => r.tempC)).toEqual([30, 60, 90]);
    expect(geom.knotRows[0]).toMatchObject({ tempC: 30, dutyA: 20, dutyB: 40, deltaDuty: 20, isKnotA: true, isKnotB: true });
    expect(geom.knotRows[1]).toMatchObject({ tempC: 60, dutyA: 50, dutyB: 50, deltaDuty: 0, isKnotA: false, isKnotB: true });
    expect(geom.knotRows[2]).toMatchObject({ tempC: 90, dutyA: 80, dutyB: 60, deltaDuty: -20, isKnotA: true, isKnotB: true });
    expect(geom.maxAbsDutyDiff).toBe(20);
    expect(geom.meanDutyDiff).toBe(0);
    expect(geom.diffBands.some((b) => b.polarity === 'higher')).toBe(true);
    expect(geom.diffBands.some((b) => b.polarity === 'lower')).toBe(true);
  });

  it('handles strict crossing between shared knots by splitting into higher and lower bands', () => {
    const geom = comparePointCurves(
      [
        [40, 20],
        [80, 80],
      ],
      [
        [40, 40],
        [80, 60],
      ],
    );
    expect(geom.diffBands).toHaveLength(2);
    expect(geom.diffBands[0].polarity).toBe('higher');
    expect(geom.diffBands[1].polarity).toBe('lower');
    // Crossing is at 60°C, 50%
    expect(geom.diffBands[0].points[1][0]).toBeCloseTo(60, 5);
    expect(geom.diffBands[0].points[1][1]).toBeCloseTo(50, 5);
  });

  it('detects graph dynamics, trigger, flat, mix, added, removed, kind-changed, control, and hardware diffs', () => {
    const a = makeBaseProfile('a', 'Profile A');
    const b = makeBaseProfile('b', 'Profile B');

    b.caseLayout = 'horizontal';
    b.radiatorDirection = 'exhaust';
    b.topDirection = 'intake';
    b.bottomMod = 'upperGpuLouver';
    b.bottomSpacers = true;
    b.fanHardware = { radiator: FAN_MODELS.arcticP12ProPstCo };

    // Disable aerodeck, enable bottom, modify pump & radiator controls
    delete b.controls.aerodeck;
    b.controls.bottom = {
      curve: 'New Bottom Curve',
      offset: 2,
      minPercent: 25,
      maxPercent: 95,
      stepUp: 10,
      stepDown: 5,
      startPercent: 25,
      stopPercent: 20,
    };
    b.controls.pump.minPercent = 45;
    b.controls.radiator.stepUp = 20;

    // Modify graph dynamics & points
    const radCpu = b.curves.find((c) => c.name === 'Rad CPU')!;
    if (radCpu.kind === 'graph') {
      radCpu.points = [
        [30, 25],
        [60, 50],
        [90, 100],
      ];
      radCpu.upDelay = 3;
      radCpu.ignoreAtLimits = true;
    }

    // Change Top Graph kind from graph -> flat
    const topIdx = b.curves.findIndex((c) => c.name === 'Top Graph');
    b.curves[topIdx] = { kind: 'flat', name: 'Top Graph', percent: 35 };

    // Modify trigger
    const aeroTrig = b.curves.find((c) => c.name === 'Aero Trigger')!;
    if (aeroTrig.kind === 'trigger') {
      aeroTrig.loadTemp = 80;
      aeroTrig.loadSpeed = 85;
    }

    // Modify flat
    const pumpFlat = b.curves.find((c) => c.name === 'Pump Flat')!;
    if (pumpFlat.kind === 'flat') pumpFlat.percent = 65;

    // Modify mix
    const radMix = b.curves.find((c) => c.name === 'Rad Mix')!;
    if (radMix.kind === 'mix') {
      radMix.operation = 3;
      radMix.children = ['Rad CPU', 'New Bottom Curve'];
    }

    // Remove fallback from B, add a new curve to B
    b.curves = b.curves.filter((c) => c.name !== 'Rad Sensor Fallback');
    b.curves.push({
      kind: 'graph',
      name: 'New Bottom Curve',
      sensor: 'hotspot',
      points: [
        [40, 25],
        [85, 100],
      ],
      upDelay: 1,
      downDelay: 3,
      hystUp: 1,
      hystDown: 1,
      ignoreAtLimits: false,
    });

    const model = compareProfiles(a, b);
    expect(model.summary.areIdentical).toBe(false);
    expect(model.summary.hardwareChanges).toBeGreaterThanOrEqual(6);

    const aeroCtrl = model.controls.find((c) => c.bank === 'aerodeck')!;
    expect(aeroCtrl.status).toBe('removed');
    const bottomCtrl = model.controls.find((c) => c.bank === 'bottom')!;
    expect(bottomCtrl.status).toBe('added');
    const pumpCtrl = model.controls.find((c) => c.bank === 'pump')!;
    expect(pumpCtrl.status).toBe('changed');

    const radCpuDiff = model.curves.find((c) => c.name === 'Rad CPU')!;
    expect(radCpuDiff.status).toBe('changed');
    expect(radCpuDiff.graphDiff?.pointsChanged).toBe(true);
    expect(radCpuDiff.graphDiff?.dynamicsChanged).toBe(true);
    expect(radCpuDiff.graphDiff?.maxSignedDutyDiff).toBe(10);

    const topDiff = model.curves.find((c) => c.name === 'Top Graph')!;
    expect(topDiff.status).toBe('kind-changed');
    expect(topDiff.kindA).toBe('graph');
    expect(topDiff.kindB).toBe('flat');

    const trigDiff = model.curves.find((c) => c.name === 'Aero Trigger')!;
    expect(trigDiff.status).toBe('changed');
    expect(trigDiff.triggerDiff?.fields.some((f) => f.key === 'loadTemp' && f.changed)).toBe(true);

    const flatDiff = model.curves.find((c) => c.name === 'Pump Flat')!;
    expect(flatDiff.status).toBe('changed');
    expect(flatDiff.flatDiff?.deltaPercent).toBe(-10);

    const mixDiff = model.curves.find((c) => c.name === 'Rad Mix')!;
    expect(mixDiff.status).toBe('changed');
    expect(mixDiff.mixDiff?.operationChanged).toBe(true);
    expect(mixDiff.mixDiff?.addedChildren).toEqual(['New Bottom Curve']);
    expect(mixDiff.mixDiff?.removedChildren).toEqual(['Rad Sensor Fallback']);

    const addedCurve = model.curves.find((c) => c.name === 'New Bottom Curve')!;
    expect(addedCurve.status).toBe('added');

    const removedCurve = model.curves.find((c) => c.name === 'Rad Sensor Fallback')!;
    expect(removedCurve.status).toBe('removed');
    expect(removedCurve.isFallback).toBe(true);
  });

  it('filters and sorts curves accurately and builds deterministic text reports', () => {
    const model = compareProfiles(PROFILES.main, PROFILES.basic);
    expect(model.summary.areIdentical).toBe(false);
    expect(model.summary.totalCurves).toBeGreaterThan(20);

    const changedOnly = filterCurveDiffs(model.curves, {
      diffMode: 'changed',
      bank: 'all',
      kind: 'all',
      includeFallbacks: false,
      search: '',
      sortBy: 'largest-delta',
    });
    expect(changedOnly.every((c) => c.status !== 'unchanged' && !c.isFallback)).toBe(true);

    const textChanged = buildProfileDiffTextReport(model, { includeUnchanged: false });
    const textAll = buildProfileDiffTextReport(model, { includeUnchanged: true });
    expect(textChanged).toContain('# Profile Diff:');
    expect(textChanged).toContain('## Summary');
    expect(textChanged).not.toContain('[SAME]');
    expect(textAll.length).toBeGreaterThanOrEqual(textChanged.length);
  });
});
