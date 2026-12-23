import { describe, expect, it } from 'vitest';
import { PROFILES } from '@/lib/fanProfiles';
import {
  analyzeBankWorkloadSweep,
  analyzeRpmSweep,
  buildBankSweepDuties,
  runRpmSweepPoint,
  type RpmSweepPoint,
} from './autoTuneSweep';
import { B4CFDSolver, DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES, type SimulationInputs } from './cfdSolver';

function makePoint(overrides: Partial<RpmSweepPoint> & { duty: number; rpm: number }): RpmSweepPoint {
  return {
    duties: { radiator: overrides.duty },
    rpms: { radiator: overrides.rpm },
    temps: {
      cpu: 70,
      hotspot: 72,
      edge: 60,
      vram: 64,
      ssd: 48,
      dimm1: 42,
      dimm3: 42,
      coolant: 36,
      caseAir: 31,
      caseShell: 29,
      ...overrides.temps,
    },
    noiseDba: 32,
    powerW: 10,
    negativePressurePa: 0,
    backflowCfm: 0,
    unfilteredIntakeCfm: 1,
    stagnantHotPct: 0.5,
    minHeadroomC: 20,
    score: 82,
    subScores: { thermal: 85, heatSoak: 85, acousticPower: 80, airflowDust: 90, stability: 95 },
    seriesInterference: false,
    ...overrides,
  };
}

describe('autoTuneSweep', () => {
  it('builds valid duty grids for chassis banks and 0%-100% for pump', () => {
    const rad = buildBankSweepDuties(PROFILES.main, 'radiator', 44);
    expect(rad[0]).toBe(PROFILES.main.controls.radiator.minPercent);
    expect(rad.at(-1)).toBe(100);
    expect(rad).toContain(44);

    const pump = buildBankSweepDuties(PROFILES.amateur, 'pump', 100);
    expect(pump[0]).toBe(0);
    expect(pump.at(-1)).toBe(100);
    expect(pump).toContain(75);
  });

  it('detects flat-cooling knee and flags excessive baseline duty', () => {
    const pts: RpmSweepPoint[] = [
      makePoint({ duty: 20, rpm: 425, temps: { cpu: 78, hotspot: 72, edge: 60, vram: 64, ssd: 48, dimm1: 42, dimm3: 42, coolant: 38, caseAir: 31, caseShell: 29 }, noiseDba: 24, powerW: 2, score: 78 }),
      makePoint({ duty: 40, rpm: 841, temps: { cpu: 72, hotspot: 71, edge: 59, vram: 63, ssd: 47, dimm1: 41, dimm3: 41, coolant: 36, caseAir: 30, caseShell: 28 }, noiseDba: 28, powerW: 4, score: 83 }),
      makePoint({ duty: 60, rpm: 1255, temps: { cpu: 69, hotspot: 70, edge: 58, vram: 62, ssd: 46, dimm1: 41, dimm3: 41, coolant: 35, caseAir: 30, caseShell: 28 }, noiseDba: 33, powerW: 7, score: 84 }),
      makePoint({ duty: 80, rpm: 1671, temps: { cpu: 68.99, hotspot: 70, edge: 58, vram: 62, ssd: 46, dimm1: 41, dimm3: 41, coolant: 35, caseAir: 30, caseShell: 28 }, noiseDba: 38, powerW: 11, score: 80 }),
      makePoint({ duty: 100, rpm: 2096, temps: { cpu: 68.98, hotspot: 70, edge: 58, vram: 62, ssd: 46, dimm1: 41, dimm3: 41, coolant: 35, caseAir: 30, caseShell: 28 }, noiseDba: 43, powerW: 16, score: 75 }),
    ];
    const sweep = analyzeBankWorkloadSweep('radiator', 'gaming', pts, 80);
    expect(sweep.hasBadDiminishingReturns).toBe(true);
    expect(sweep.kneeDuty).toBe(60);
    expect(sweep.exceedsKnee).toBe(true);

    const combinedSweep = analyzeBankWorkloadSweep('radiator', 'combined', pts, 80);
    const summary = analyzeRpmSweep(PROFILES.main, [sweep, combinedSweep], { gaming: { radiator: 80 }, combined: { radiator: 80 } });
    const radAnalysis = summary.banks.find((b) => b.bank === 'radiator')!;
    expect(radAnalysis.status).toBe('excessive');
    expect(radAnalysis.recommendedCeilingDuty).toBe(60);
  });

  it('suppresses diminishing-returns flags when thermal headroom is tight (< 4 C)', () => {
    const pts: RpmSweepPoint[] = [
      makePoint({ duty: 60, rpm: 1255, temps: { cpu: 92.5, hotspot: 72, edge: 60, vram: 64, ssd: 48, dimm1: 42, dimm3: 42, coolant: 42, caseAir: 34, caseShell: 31 }, noiseDba: 33, powerW: 7, score: 65 }),
      makePoint({ duty: 80, rpm: 1671, temps: { cpu: 92.5, hotspot: 72, edge: 60, vram: 64, ssd: 48, dimm1: 42, dimm3: 42, coolant: 42, caseAir: 34, caseShell: 31 }, noiseDba: 38, powerW: 11, score: 62 }),
      makePoint({ duty: 100, rpm: 2096, temps: { cpu: 92.5, hotspot: 72, edge: 60, vram: 64, ssd: 48, dimm1: 42, dimm3: 42, coolant: 42, caseAir: 34, caseShell: 31 }, noiseDba: 43, powerW: 16, score: 59 }),
    ];
    const sweep = analyzeBankWorkloadSweep('radiator', 'combined', pts, 80);
    expect(sweep.hasBadDiminishingReturns).toBe(false);
    expect(sweep.kneeDuty).toBe(100);
  });

  it('detects negative-pressure onset knee immediately when score drops', () => {
    const pts: RpmSweepPoint[] = [
      makePoint({ duty: 20, rpm: 584, negativePressurePa: 0, noiseDba: 26, powerW: 2, score: 83 }),
      makePoint({ duty: 40, rpm: 1077, negativePressurePa: 0.08, noiseDba: 32, powerW: 3, score: 79 }),
    ];
    const sweep = analyzeBankWorkloadSweep('top', 'gaming', pts, 40);
    expect(sweep.hasBadDiminishingReturns).toBe(true);
    expect(sweep.kneeDuty).toBe(20);
  });

  it('computes score-optimal sweet spot and avoids narrow-step flat-cooling false positives', () => {
    const pts: RpmSweepPoint[] = [
      makePoint({ duty: 30, rpm: 627, temps: { cpu: 76, hotspot: 72, edge: 60, vram: 64, ssd: 48, dimm1: 42, dimm3: 42, coolant: 37, caseAir: 31, caseShell: 29 }, noiseDba: 26, powerW: 3, score: 80 }),
      makePoint({ duty: 50, rpm: 1045, temps: { cpu: 71, hotspot: 70, edge: 58, vram: 62, ssd: 46, dimm1: 41, dimm3: 41, coolant: 35, caseAir: 30, caseShell: 28 }, noiseDba: 30, powerW: 5, score: 85 }),
      makePoint({ duty: 51, rpm: 1065, temps: { cpu: 70.97, hotspot: 70, edge: 58, vram: 62, ssd: 46, dimm1: 41, dimm3: 41, coolant: 35, caseAir: 30, caseShell: 28 }, noiseDba: 30.2, powerW: 5.1, score: 84.99 }),
      makePoint({ duty: 70, rpm: 1460, temps: { cpu: 69.5, hotspot: 69, edge: 57, vram: 61, ssd: 45, dimm1: 40, dimm3: 40, coolant: 34, caseAir: 29, caseShell: 27 }, noiseDba: 36, powerW: 9, score: 82 }),
    ];
    const sweep = analyzeBankWorkloadSweep('radiator', 'gaming', pts, 51);
    expect(sweep.optimalDuty).toBe(50);
    expect(sweep.optimalScore).toBe(85);
    expect(sweep.steps[1].reason).not.toContain('Flat cooling plateau');

    const duties = buildBankSweepDuties(PROFILES.main, 'radiator', 41);
    expect(duties.some((d) => Math.abs(d - 40) < 3 && d !== 40)).toBe(false);
  });

  it('runs a real CFD sweep point on PROFILES.main', async () => {
    const inputs: SimulationInputs = {
      profileId: 'main',
      ambientC: 25,
      cpuWatts: 76,
      gpuWatts: 235,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const solver = new B4CFDSolver(inputs);
    const base = await runRpmSweepPoint(solver, PROFILES.main, inputs, 'gaming', null, 0);
    let yieldCalls = 0;
    const low = await runRpmSweepPoint(
      solver,
      PROFILES.main,
      inputs,
      'gaming',
      'radiator',
      30,
      base.duties,
      false,
      undefined,
      async () => {
        yieldCalls++;
      },
    );
    const high = await runRpmSweepPoint(solver, PROFILES.main, inputs, 'gaming', 'radiator', 90, base.duties);
    expect(yieldCalls).toBe(15);
    expect(Number.isFinite(low.temps.cpu)).toBe(true);
    expect(high.rpm).toBeGreaterThan(low.rpm);
    expect(high.powerW).toBeGreaterThan(low.powerW);
  });

  it('selects distinct goal-aware sweet spots and respects knee clamping per goal', () => {
    const pts: RpmSweepPoint[] = [
      makePoint({
        duty: 30,
        rpm: 627,
        temps: { cpu: 82, hotspot: 76, edge: 64, vram: 66, ssd: 50, dimm1: 43, dimm3: 43, coolant: 39, caseAir: 32, caseShell: 30 },
        noiseDba: 24,
        powerW: 2.5,
        wattsPerWatt: 55,
        minHeadroomC: 13,
        score: 80,
        subScores: { thermal: 75, heatSoak: 82, acousticPower: 90, airflowDust: 90, stability: 95 },
      }),
      makePoint({
        duty: 50,
        rpm: 1045,
        temps: { cpu: 76, hotspot: 73, edge: 61, vram: 64, ssd: 48, dimm1: 42, dimm3: 42, coolant: 36, caseAir: 31, caseShell: 29 },
        noiseDba: 29,
        powerW: 4.5,
        wattsPerWatt: 48,
        minHeadroomC: 19,
        score: 86,
        subScores: { thermal: 84, heatSoak: 85, acousticPower: 82, airflowDust: 90, stability: 95 },
      }),
      makePoint({
        duty: 65,
        rpm: 1360,
        temps: { cpu: 72, hotspot: 71, edge: 59, vram: 62, ssd: 46, dimm1: 41, dimm3: 41, coolant: 35, caseAir: 30, caseShell: 28 },
        noiseDba: 34,
        powerW: 7.5,
        wattsPerWatt: 32,
        minHeadroomC: 23,
        score: 85,
        subScores: { thermal: 89, heatSoak: 87, acousticPower: 72, airflowDust: 90, stability: 95 },
      }),
      // Knee at 65%: 80% gives real but small cooling (-0.4 C) with bad DR; 100% is a flat plateau
      makePoint({
        duty: 80,
        rpm: 1671,
        temps: { cpu: 71.6, hotspot: 70.8, edge: 58.8, vram: 61.8, ssd: 45.8, dimm1: 40.9, dimm3: 40.9, coolant: 34.8, caseAir: 30, caseShell: 28 },
        noiseDba: 39,
        powerW: 12,
        wattsPerWatt: 20,
        minHeadroomC: 23.4,
        score: 81,
        subScores: { thermal: 90, heatSoak: 88, acousticPower: 58, airflowDust: 90, stability: 95 },
      }),
      makePoint({
        duty: 100,
        rpm: 2096,
        temps: { cpu: 71.59, hotspot: 70.8, edge: 58.8, vram: 61.8, ssd: 45.8, dimm1: 40.9, dimm3: 40.9, coolant: 34.8, caseAir: 30, caseShell: 28 },
        noiseDba: 44,
        powerW: 17,
        wattsPerWatt: 14,
        minHeadroomC: 23.41,
        score: 76,
        subScores: { thermal: 90, heatSoak: 88, acousticPower: 46, airflowDust: 90, stability: 95 },
      }),
    ];

    const balanced = analyzeBankWorkloadSweep('radiator', 'gaming', pts, 80, 'balanced');
    const coolEfficient = analyzeBankWorkloadSweep('radiator', 'gaming', pts, 80, 'coolEfficient');
    const cooling = analyzeBankWorkloadSweep('radiator', 'gaming', pts, 80, 'cooling');
    const efficiency = analyzeBankWorkloadSweep('radiator', 'gaming', pts, 80, 'efficiency');
    const quiet = analyzeBankWorkloadSweep('radiator', 'gaming', pts, 80, 'quiet');

    expect(balanced.optimalDuty).toBe(50);
    expect(coolEfficient.optimalDuty).toBe(65); // coolest at/below knee (65%)
    expect(cooling.optimalDuty).toBe(80); // genuine cooling gain above knee, skips flat 100% plateau
    expect(efficiency.optimalDuty).toBe(50);
    expect(quiet.optimalDuty).toBe(30);

    const summaryCoolEff = analyzeRpmSweep(PROFILES.main, [coolEfficient], { gaming: { radiator: 80 } }, 'coolEfficient');
    const summaryCooling = analyzeRpmSweep(PROFILES.main, [cooling], { gaming: { radiator: 80 } }, 'cooling');
    expect(summaryCoolEff.banks.find((b) => b.bank === 'radiator')!.recommendedTargetDuty).toBe(65);
    expect(summaryCooling.banks.find((b) => b.bank === 'radiator')!.recommendedTargetDuty).toBe(80);
  });
});
