import { describe, expect, it } from 'vitest';
import { B4CFDSolver, CELL_AMBIENT, CELL_SOLID, DEFAULT_UNCERTAINTIES, SimulationInputs } from './cfdSolver';
import { CELL_AIR, GRID_NY, GRID_NZ, cellIndex, extractAirSlice, probeAir } from './airflowField';
import { FIELD_SCALES, sampleFieldColor } from './fieldColors';
import { SimulationRun } from './simulationRun';
import { SmokeTracers } from './smokeTracers';

function makeInputs(overrides?: Partial<SimulationInputs>): SimulationInputs {
  return {
    profileId: 'alpha4',
    ambientC: 25,
    cpuWatts: 22,
    gpuWatts: 18,
    gpuZeroRpm: true,
    uncertainties: { ...DEFAULT_UNCERTAINTIES },
    faults: {
      loseCpuSensor: false,
      loseGpuSensor: false,
      stallTopFans: false,
      stallBottomFans: false,
      burstActive: false,
    },
    ...overrides,
  };
}

describe('3D MAC CFD and Thermal Solver', { timeout: 25000 }, () => {
  it('conserves mass and heat across exterior vents under idle and combined loads', () => {
    const solver = new B4CFDSolver();
    const mIdle = solver.equilibrate(makeInputs(), 12);
    expect(Number.isFinite(mIdle.physicalTemps.cpu)).toBe(true);
    expect(Number.isFinite(mIdle.flowsCfm.radiator)).toBe(true);
    expect(mIdle.flowsCfm.netIntake).toBeGreaterThan(5);
    expect(mIdle.flowsCfm.netExhaust).toBeGreaterThan(5);
    // Divergences across interior fluid cells and total boundary flux imbalance should remain small
    expect(mIdle.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);
    expect(mIdle.maxDivergence).toBeLessThan(3);
    expect(Math.abs(mIdle.heatBalance.residualW)).toBeLessThan(0.02);

    const mCombined = solver.equilibrate(makeInputs({ cpuWatts: 138, gpuWatts: 255 }), 18);
    expect(mCombined.physicalTemps.cpu).toBeGreaterThan(mIdle.physicalTemps.cpu + 12);
    expect(mCombined.physicalTemps.hotspot).toBeGreaterThan(mIdle.physicalTemps.hotspot + 18);
    expect(mCombined.rpms.radiator).toBeGreaterThan(mIdle.rpms.radiator + 200);
    expect(mCombined.rpms.top).toBeGreaterThan(mIdle.rpms.top + 150);
    expect(mCombined.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);
    expect(Math.abs(mCombined.heatBalance.residualW)).toBeLessThan(0.02);
  });

  it('reduces rear top exhaust share when left-exit S-fold hose obstruction increases', () => {
    const clearHoses = new B4CFDSolver().equilibrate(
      makeInputs({
        cpuWatts: 120,
        gpuWatts: 210,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, hoseObstruction: 0.3 },
      }),
      16,
    );
    const blockedHoses = new B4CFDSolver().equilibrate(
      makeInputs({
        cpuWatts: 120,
        gpuWatts: 210,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, hoseObstruction: 2.0 },
      }),
      16,
    );

    const clearRearShare = clearHoses.flowsCfm.topRear / Math.max(1, clearHoses.flowsCfm.top);
    const blockedRearShare = blockedHoses.flowsCfm.topRear / Math.max(1, blockedHoses.flowsCfm.top);
    expect(blockedHoses.flowsCfm.topRear).toBeLessThan(clearHoses.flowsCfm.topRear);
    expect(blockedRearShare).toBeLessThan(clearRearShare);
  });

  it('drops radiator intake CFM and raises coolant/CPU temps as external filter drag increases', () => {
    const lowFilter = new B4CFDSolver().equilibrate(
      makeInputs({
        cpuWatts: 142,
        gpuWatts: 20,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, filterDrag: 0.35 },
      }),
      18,
    );
    const highFilter = new B4CFDSolver().equilibrate(
      makeInputs({
        cpuWatts: 142,
        gpuWatts: 20,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, filterDrag: 2.1 },
      }),
      18,
    );

    expect(highFilter.flowsCfm.radiator).toBeLessThan(lowFilter.flowsCfm.radiator);
    expect(highFilter.coolantC).toBeGreaterThan(lowFilter.coolantC);
  });

  it('recomputes case pressure and cooling when top exhaust fans stall', () => {
    const normalGpu = new B4CFDSolver().equilibrate(
      makeInputs({ cpuWatts: 70, gpuWatts: 235 }),
      18,
    );
    const stalledTop = new B4CFDSolver().equilibrate(
      makeInputs({
        cpuWatts: 70,
        gpuWatts: 235,
        faults: {
          loseCpuSensor: false,
          loseGpuSensor: false,
          stallTopFans: true,
          stallBottomFans: false,
          burstActive: false,
        },
      }),
      18,
    );

    expect(stalledTop.rpms.top).toBe(0);
    expect(stalledTop.flowsCfm.top).toBeLessThan(normalGpu.flowsCfm.top * 0.5);
    expect(stalledTop.pressuresPa.topPlenum).toBeGreaterThan(normalGpu.pressuresPa.topPlenum);
    expect(stalledTop.physicalTemps.hotspot).not.toBe(normalGpu.physicalTemps.hotspot);
  });

  it('keeps CAD obstacles solid (zero velocity inside PSU & behind rear I/O ambient void) and extracts valid 2D slices', () => {
    const solver = new B4CFDSolver();
    solver.step(makeInputs({ cpuWatts: 80, gpuWatts: 200 }));

    // Check inside PSU box (x = 375 -> i = 39, y = 215 -> j = 21, z = 65 -> k = 6)
    const psuIdx = 39 + 44 * (21 + 29 * 6);
    expect(solver.cellType[psuIdx]).toBe(CELL_SOLID);

    // Check ambient exterior behind rear I/O (x = -15 -> i = 0, y = 185 -> j = 18, z = 95 -> k = 9)
    const rearExtIdx = 0 + 44 * (18 + 29 * 9);
    expect(solver.cellType[rearExtIdx]).toBe(CELL_AMBIENT);

    // Extract Z thermal slice near GPU Screen Cooling plane
    const slice = solver.extractSlice('z', 0.48, 'temp');
    expect(slice.width).toBe(44);
    expect(slice.height).toBe(29);
    expect(slice.rgba.length).toBe(44 * 29 * 4);
    expect(Array.from(slice.values).every((v) => Number.isFinite(v))).toBe(true);
    expect(probeAir(solver.getFieldSnapshot(), 375, 215, 65).kind).toBe('solid');
  });

  it('preserves identical runs and applies real controller differences at the same simulated time', () => {
    const inputs = makeInputs({ ambientC: 30, cpuWatts: 138, gpuWatts: 255 });
    const matched = new SimulationRun(inputs, 'alpha4');
    const different = new SimulationRun(inputs, 'main');
    expect(matched.snapshot().a.metrics.physicalTemps.cpu).toBe(30);
    matched.advance(inputs, 8);
    different.advance(inputs, 8);
    const same = matched.snapshot();
    expect(same.a).toEqual(same.b);
    const { a, b } = different.snapshot();
    expect(b).not.toBeNull();
    expect(a.metrics).toEqual(same.a.metrics);
    expect(a.metrics.simTimeSec).toBe(2);
    expect(b!.metrics.simTimeSec).toBe(2);
    expect(b!.metrics.heatBalance.inputW).toBeCloseTo(a.metrics.heatBalance.inputW, 10);
    expect(a.metrics.rpms.top).not.toBe(b!.metrics.rpms.top);
    expect(a.metrics.flowsCfm.top).not.toBe(b!.metrics.flowsCfm.top);
    expect(a.metrics.coolantC).not.toBe(b!.metrics.coolantC);
  });

  it('adds burst watts to the same energy budget used by the air and component temperatures', () => {
    const normal = makeInputs();
    const boost = makeInputs({ faults: { ...normal.faults, burstActive: true } });
    const a = new B4CFDSolver(normal).step(normal, 0.25);
    const b = new B4CFDSolver(boost).step(boost, 0.25);
    expect(b.heatBalance.inputW - a.heatBalance.inputW).toBeCloseTo(42 / 0.9, 6);
    expect(b.physicalTemps.cpu).toBeGreaterThan(a.physicalTemps.cpu);
    expect(b.heatBalance.storedW).toBeGreaterThan(a.heatBalance.storedW);
    expect(Math.abs(b.heatBalance.residualW)).toBeLessThan(0.02);
  });

  it('samples an absolute Celsius color from the same air field in both rooms', () => {
    const field = new B4CFDSolver().getFieldSnapshot();
    field.cellType.fill(CELL_AIR);
    field.temp.fill(35);
    const rgb = new Float32Array(3);
    const sample = probeAir(field, 255, 105, 85);
    expect(sample.kind).toBe('air');
    if (sample.kind !== 'air') throw new Error('Expected an air reading');
    sampleFieldColor(FIELD_SCALES.temp, sample.tempC, rgb);
    expect([...rgb]).toEqual([255, 226, 147]);
    const a = extractAirSlice(field, 'z', 0.45, 'temp');
    const b = extractAirSlice({ ...field, ambientC: 30 }, 'z', 0.45, 'temp');
    expect(a.positionMm).toBe(85);
    expect(a.rgba).toEqual(b.rgba);
    expect([...a.rgba.slice(0, 3)]).toEqual([...rgb]);
  });

  it('carries smoke along the resolved airflow, stops it at solid cells and samples its air temperature', () => {
    const field = new B4CFDSolver().getFieldSnapshot();
    field.cellType.fill(CELL_AIR);
    field.u.fill(0.4);
    field.temp.fill(33);
    const smoke = new SmokeTracers();
    smoke.setField(field);
    smoke.step(0.015);
    expect(smoke.particles.some((p) => p.active)).toBe(false);
    field.inlets = new Float32Array([1, 145, 95, 0, 1]);
    smoke.step(0.015);
    expect(smoke.particles[0].x).toBeCloseTo(7);
    expect(smoke.particles[0].tempC).toBeCloseTo(33);
    for (let k = 0; k < GRID_NZ; k++) {
      for (let j = 0; j < GRID_NY; j++) field.cellType[cellIndex(3, j, k)] = CELL_SOLID;
    }
    smoke.step(0.035);
    expect(smoke.particles.some((p) => p.active)).toBe(false);
  });
});
