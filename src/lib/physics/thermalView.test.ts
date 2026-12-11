import { describe, expect, it } from 'vitest';
import { formatPreciseMetric } from '@/lib/benchmarkHistory';
import { VERTICAL_TABLE_Y_MM, buildCaseGeometry } from '@/lib/caseGeometry';
import { readFanHardware } from '@/lib/fanHardware';
import { PROFILES, registerProfiles } from '@/lib/fanProfiles';
import { rankBenchmark, runBenchmark } from './benchmark';
import { B4CFDSolver, DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES } from './cfdSolver';
import { coolingPerformance } from './coolingComparison';
import {
  buildExpandedAirTempGrid, computeGroupShades, getSharedCaseMeshData,
  resolvePartTemperature, resolveRotorColorRgb, sampleGridTemp, writeThermalColors,
} from './thermalView';

describe('Case and component thermal view & diagnostics', { timeout: 25000 }, () => {
  it('exposes PSU, case shell, case air rise, and per-component air warming under sustained load', () => {
    const inp = {
      profileId: 'stable',
      ambientC: 25,
      cpuWatts: 138,
      gpuWatts: 255,
      gpuZeroRpm: false,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const solver = new B4CFDSolver(inp);

    const initial = solver.getMetrics();
    expect(initial.diagnostics.caseAirRiseC).toBeCloseTo(0, 5);
    expect(initial.diagnostics.caseShellTempC).toBeCloseTo(25, 5);
    expect(initial.diagnostics.psuC).toBeCloseTo(25, 5);

    for (let i = 0; i < 8; i++) solver.step(inp, 1, { steadyFan: true, fluidSubsteps: i < 2 ? 2 : 0 });
    const warmed = solver.getMetrics();

    expect(warmed.diagnostics.meanAirTempC).toBeGreaterThan(26);
    expect(warmed.diagnostics.maxAirTempC).toBeGreaterThan(warmed.diagnostics.meanAirTempC);
    expect(warmed.diagnostics.caseAirRiseC).toBeCloseTo(warmed.diagnostics.meanAirTempC - 25, 6);
    expect(warmed.diagnostics.caseShellTempC).toBeGreaterThan(25);
    expect(warmed.diagnostics.caseShellTempC).toBeLessThan(warmed.diagnostics.maxAirTempC);
    expect(warmed.diagnostics.psuC).toBeGreaterThan(25);
    expect(warmed.diagnostics.gpuHeatsinkC).toBeGreaterThan(25);
    expect(warmed.diagnostics.gpuHeatsinkC).toBeLessThan(warmed.physicalTemps.hotspot);
    expect(warmed.diagnostics.ssdAirAddedC).toBeGreaterThan(0.2);
    expect(warmed.diagnostics.dimmAirAddedC).toBeGreaterThan(0.1);
    expect(warmed.diagnostics.gpuAirAddedC).toBeGreaterThan(0.5);
  });

  it('produces valid finite 3D thermal vertex colors across all case and component meshes', () => {
    const inp = {
      profileId: 'stable',
      ambientC: 25,
      cpuWatts: 120,
      gpuWatts: 240,
      gpuZeroRpm: false,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const solver = new B4CFDSolver(inp);
    for (let i = 0; i < 6; i++) solver.step(inp, 1, { steadyFan: true, fluidSubsteps: i < 2 ? 2 : 0 });
    const metrics = solver.getMetrics();
    const field = solver.getFieldSnapshot();
    const { groups } = buildCaseGeometry();
    const shades = computeGroupShades(groups);
    const outRgb = new Float32Array(shades.length * 3);

    writeThermalColors(groups, shades, field, metrics, outRgb);
    expect(Array.from(outRgb).every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);

    const expanded = buildExpandedAirTempGrid(field);
    const topPanelAir = sampleGridTemp(expanded, 240, 287, 94);
    const floorFilterAir = sampleGridTemp(expanded, 165, 1, 95);
    expect(topPanelAir).toBeGreaterThan(floorFilterAir);

    const topShellTemp = resolvePartTemperature('shell', 240, 287, 94, topPanelAir, field.ambientC, metrics);
    const floorShellTemp = resolvePartTemperature('floor', 165, 1, 95, floorFilterAir, field.ambientC, metrics);
    expect(topShellTemp).toBeGreaterThan(floorShellTemp);

    const cpuPlateTemp = resolvePartTemperature('pump', 128, 209, 20, topPanelAir, field.ambientC, metrics);
    const hoseTemp = resolvePartTemperature('pump', 50, 190, 95, topPanelAir, field.ambientC, metrics);
    expect(cpuPlateTemp).toBeCloseTo(metrics.physicalTemps.cpu, 4);
    expect(hoseTemp).toBeCloseTo(metrics.coolantC, 4);
  });

  it('keeps idle (~52 C) and light (~58 C) CPU steady temperatures aligned with 25 C ambient and scales +3 C at 28 C', () => {
    const runIdle = (ambientC: number, cpuWatts: number, gpuWatts: number) => {
      const inp = {
        profileId: 'stable',
        ambientC,
        cpuWatts,
        gpuWatts,
        gpuZeroRpm: true,
        uncertainties: DEFAULT_UNCERTAINTIES,
        faults: DEFAULT_FAULTS,
      };
      const solver = new B4CFDSolver(inp);
      for (let i = 0; i < 30; i++) solver.step(inp, 1, { steadyFan: true, fluidSubsteps: i === 0 ? 4 : 0 });
      return solver.getMetrics().physicalTemps.cpu;
    };
    const idle25 = runIdle(25, 22, 18);
    const light25 = runIdle(25, 48, 45);
    const idle28 = runIdle(28, 22, 18);
    expect(Math.abs(idle25 - 52)).toBeLessThan(1.0);
    expect(Math.abs(light25 - 58)).toBeLessThan(1.0);
    expect(idle28 - idle25).toBeGreaterThan(2.5);
    expect(idle28 - idle25).toBeLessThan(3.5);
  });

  it('tracks chassis heat soak over time, scores it across runs, and continues marathon thermal soak', () => {
    const inp = {
      profileId: 'amateur',
      ambientC: 25,
      cpuWatts: 138,
      gpuWatts: 255,
      gpuZeroRpm: false,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const solver = new B4CFDSolver(inp);
    const early = solver.step(inp, 1, { steadyFan: true, fluidSubsteps: 2 });
    const earlyPerf = coolingPerformance(early, inp.ambientC);

    let later = early;
    for (let s = 0; s < 16; s++) {
      later = solver.step(inp, 1, { steadyFan: true, fluidSubsteps: s % 8 === 0 ? 1 : 0 });
    }
    const laterPerf = coolingPerformance(later, inp.ambientC);

    expect(later.diagnostics.caseShellTempC).toBeGreaterThan(early.diagnostics.caseShellTempC + 0.15);
    expect(later.diagnostics.psuC).toBeGreaterThan(early.diagnostics.psuC + 0.15);
    expect(later.diagnostics.soakRateCPerMin).toBeGreaterThan(0);
    expect(Math.abs(later.heatBalance.residualW)).toBeLessThan(0.02);
    expect(laterPerf.subScores.heatSoak).toBeLessThan(earlyPerf.subScores.heatSoak);

    // Real marathon stage (>= 10 s sample window + >= 30 s remainder) continues integrating thermal soak past sampleEnd
    const [marathonResult] = runBenchmark({ inputs: inp, profiles: ['stable'] }, () => {}, [
      { workload: 'gaming', seconds: 600, simulatedSampleSeconds: 10, category: 'gaming' },
    ]);
    const reading = marathonResult.readings[0];
    expect(marathonResult.subScores.heatSoak).toBeGreaterThan(0);
    expect(marathonResult.subScores.heatSoak).toBeLessThanOrEqual(100);
    expect(reading.coolantTailC).toBeGreaterThan(reading.coolantStartC + 1.5);
    expect(reading.caseShellPeakC).toBeGreaterThan(reading.caseShellStartC + 0.5);
    expect(reading.heatSoakClimbC).toBeGreaterThan(1.0);
  });

  it('orders same-tier benchmark results strictly by unrounded overall score and expands decimals up to .00000 when close', () => {
    const inp = {
      profileId: 'stable',
      ambientC: 25,
      cpuWatts: 22,
      gpuWatts: 18,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const [base] = runBenchmark({ inputs: inp, profiles: ['stable'] }, () => {}, [{ workload: 'light', seconds: 0.25 }]);
    const ranked = rankBenchmark([
      { ...base, profileId: 'a', overTargetSec: 1.0, thermalViolationDegSec: 0.2, overTargetFrac: 0.02, meanExcessC: 0.01, averageScore: 55.12341 },
      { ...base, profileId: 'b', overTargetSec: 2.0, thermalViolationDegSec: 0.5, overTargetFrac: 0.04, meanExcessC: 0.02, averageScore: 68.12345 },
      { ...base, profileId: 'c', overTargetSec: 0.0, thermalViolationDegSec: 0.0, overTargetFrac: 0.0, meanExcessC: 0.0, averageScore: 79.12340 },
      { ...base, profileId: 'd', overTargetSec: 0.0, thermalViolationDegSec: 0.0, overTargetFrac: 0.0, meanExcessC: 0.0, averageScore: 79.12349 },
      { ...base, profileId: 'e', overTargetSec: 20.0, thermalViolationDegSec: 30.0, overTargetFrac: 0.4, meanExcessC: 0.8, averageScore: 88.0 },
    ]);

    expect(ranked.map((r) => [r.profileId, r.rank])).toEqual([
      ['d', 1],
      ['c', 2],
      ['b', 3],
      ['a', 4],
      ['e', 5],
    ]);

    // Fallback path when meanExcessC / overTargetFrac are omitted on synthetic fixtures
    const fallbackRanked = rankBenchmark([
      { ...base, profileId: 'severe-fallback', overTargetSec: 8, thermalViolationDegSec: 20, overTargetFrac: undefined, meanExcessC: undefined, averageScore: 85 },
      { ...base, profileId: 'mild-fallback', overTargetSec: 1, thermalViolationDegSec: 0.5, overTargetFrac: undefined, meanExcessC: undefined, averageScore: 65 },
    ]);
    expect(fallbackRanked.map((r) => r.profileId)).toEqual(['mild-fallback', 'severe-fallback']);

    // Within SCORE_TIE_POINTS (< 1e-5), lower thermal violation / overrun duration must win rank and partial severe fallback must trigger.
    const tieWindowRanked = rankBenchmark([
      { ...base, profileId: 'tiny-over', overTargetSec: 5.0, thermalViolationDegSec: 1.5, overTargetFrac: 0.05, meanExcessC: 0.02, averageScore: 79.123456 },
      { ...base, profileId: 'zero-over', overTargetSec: 0.0, thermalViolationDegSec: 0.0, overTargetFrac: 0.0, meanExcessC: 0.0, averageScore: 79.123451 },
    ]);
    expect(tieWindowRanked.map((r) => [r.profileId, r.rank])).toEqual([
      ['zero-over', 1],
      ['tiny-over', 2],
    ]);

    const partialSevere = rankBenchmark([
      { ...base, profileId: 'partial-severe', overTargetSec: 2, thermalViolationDegSec: 1.2, overTargetFrac: undefined, meanExcessC: 0.6, averageScore: 90 },
      { ...base, profileId: 'healthy', overTargetSec: 0, thermalViolationDegSec: 0, overTargetFrac: 0, meanExcessC: 0, averageScore: 75 },
    ]);
    expect(partialSevere.map((r) => r.profileId)).toEqual(['healthy', 'partial-severe']);

    expect(formatPreciseMetric(79.12349, [79.12349, 79.12346], 2, 5)).toBe('79.12349');
    expect(formatPreciseMetric(79.12346, [79.12349, 79.12346], 2, 5)).toBe('79.12346');
    expect(formatPreciseMetric(79.12340, [79.12349, 79.12340], 2, 5)).toBe('79.1234');
    expect(formatPreciseMetric(81.5, [81.5, 74.2], 2, 5)).toBe('81.50');
  });

  it('builds Vertical + AeroDeck 3D geometry and produces finite thermal colors across all vertical components', () => {
    const verticalId = 'verticalThermalViewUnit';
    const base = PROFILES.stable;
    const hw = readFanHardware({ top: 'arcticP12SlimPwmPst', aerodeck: 'arcticP12ProPstCo' });
    registerProfiles([{
      ...base,
      id: verticalId,
      label: 'Vertical Thermal View Test',
      baseProfileId: 'stable',
      caseLayout: 'verticalAerodeck',
      fanHardware: hw,
      controls: {
        ...base.controls,
        aerodeck: { ...base.controls.bottom!, minPercent: 10 },
      },
    }]);

    const inp = {
      profileId: verticalId,
      ambientC: 25,
      cpuWatts: 95,
      gpuWatts: 245,
      gpuZeroRpm: false,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const solver = new B4CFDSolver(inp);
    for (let i = 0; i < 4; i++) solver.step(inp, 0.5, { steadyFan: true });

    const field = solver.getFieldSnapshot();
    const metrics = solver.getMetrics();
    const shared = getSharedCaseMeshData('verticalAerodeck');
    expect(shared.geom.obj.aerodeck).toBeDefined();
    expect(shared.geom.obj.aerodeck.min[0]).toBeGreaterThanOrEqual(288);
    expect(shared.geom.obj.aerodeck.min[1]).toBeCloseTo(12.38, 1);
    expect(shared.geom.obj.aerodeck.max[1]).toBeCloseTo(400.2, 1);
    expect(shared.geom.obj.desk.max[1]).toBeCloseTo(VERTICAL_TABLE_Y_MM + 0.05, 5);

    const outRgb = new Float32Array(shared.totalVertices * 3);
    writeThermalColors(shared.geom.groups, shared.shades, field, metrics, outRgb);
    expect(outRgb.length).toBeGreaterThan(0);
    for (let i = 0; i < outRgb.length; i++) {
      expect(Number.isFinite(outRgb[i])).toBe(true);
      expect(outRgb[i]).toBeGreaterThanOrEqual(0);
      expect(outRgb[i]).toBeLessThanOrEqual(1);
    }

    const exhaustShared = getSharedCaseMeshData('verticalAerodeck', true, 'exhaust');
    expect(exhaustShared.geom.obj.sideFilter).toBeUndefined();
    const radArrow = exhaustShared.geom.air.side.paths[0].p;
    expect(radArrow[radArrow.length - 1][2]).toBeGreaterThan(radArrow[0][2]);

    const topExhaustShared = getSharedCaseMeshData('verticalAerodeck', true, 'intake', 'exhaust');
    const topIntakeShared = getSharedCaseMeshData('verticalAerodeck', true, 'intake', 'intake');
    expect(topIntakeShared).not.toBe(topExhaustShared);
    const topExArrow = topExhaustShared.geom.air.top.paths[0].p;
    const topInArrow = topIntakeShared.geom.air.top.paths[0].p;
    expect(topExArrow[topExArrow.length - 1][0]).toBeLessThan(topExArrow[0][0]);
    expect(topInArrow[topInArrow.length - 1][0]).toBeGreaterThan(topInArrow[0][0]);
  });

  it('resolves finite rotor thermal RGB colors across horizontal and vertical layouts and clamps extreme temperatures', () => {
    const inp = {
      profileId: 'stable',
      ambientC: 25,
      cpuWatts: 120,
      gpuWatts: 250,
      gpuZeroRpm: false,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const solver = new B4CFDSolver(inp);
    for (let i = 0; i < 6; i++) solver.step(inp, 1, { steadyFan: true, fluidSubsteps: i < 2 ? 2 : 0 });
    const field = solver.getFieldSnapshot();
    const metrics = solver.getMetrics();
    const expanded = buildExpandedAirTempGrid(field);
    const shared = getSharedCaseMeshData('horizontal');

    for (const rotor of shared.geom.rotors) {
      const rgb = resolveRotorColorRgb(rotor, expanded, field, field.ambientC, metrics);
      expect(rgb).toHaveLength(3);
      for (const ch of rgb) {
        expect(Number.isFinite(ch)).toBe(true);
        expect(ch).toBeGreaterThanOrEqual(0);
        expect(ch).toBeLessThanOrEqual(1);
      }
    }

    // Hot top exhaust / GPU heatsink rotor vs cool floor intake rotor under combined load
    const topRotor = shared.geom.rotors.find((r) => r.bank === 'top')!;
    const botRotor = shared.geom.rotors.find((r) => r.bank === 'bottom')!;
    const topRgb = resolveRotorColorRgb(topRotor, expanded, field, field.ambientC, metrics);
    const botRgb = resolveRotorColorRgb(botRotor, expanded, field, field.ambientC, metrics);
    expect(topRgb[0] - topRgb[2]).toBeGreaterThan(botRgb[0] - botRgb[2]);

    // Extreme temperatures clamp safely without NaN
    const coldMetrics = {
      ...metrics,
      diagnostics: { ...metrics.diagnostics, psuC: -20, caseShellTempC: -20 },
    };
    const hotMetrics = {
      ...metrics,
      diagnostics: { ...metrics.diagnostics, psuC: 250, caseShellTempC: 250 },
    };
    const psuRotor = shared.geom.rotors.find((r) => r.bank === 'psu')!;
    for (const m of [coldMetrics, hotMetrics]) {
      const clamped = resolveRotorColorRgb(psuRotor, expanded, field, field.ambientC, m);
      expect(clamped.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
    }

    // Vertical AeroDeck layout rotor thermal lookup
    const vertShared = getSharedCaseMeshData('verticalAerodeck');
    for (const rotor of vertShared.geom.rotors) {
      const rgb = resolveRotorColorRgb(rotor, expanded, field, field.ambientC, metrics);
      expect(rgb.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
    }
  });
});
