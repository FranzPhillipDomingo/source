import { describe, expect, it } from 'vitest';
import { B4CFDSolver, CELL_AMBIENT, CELL_SOLID, DEFAULT_UNCERTAINTIES, SimulationInputs } from './cfdSolver';
import { CELL_AIR, GRID_NY, GRID_NZ, cellIndex, extractAirSlice, probeAir } from './airflowField';
import { FIELD_SCALES, sampleFieldColor } from './fieldColors';
import { SimulationRun } from './simulationRun';
import { RoomSmoke, SmokeTracers } from './smokeTracers';
import { coolingPerformance, preferredProfile } from './coolingComparison';
import {
  BENCHMARK_SPEEDS, BENCHMARK_STAGES, BENCHMARK_SUITES, benchmarkSteps, rankBenchmark, runBenchmark,
  type BenchmarkProgress, type BenchmarkSolverState, type BenchmarkSpeed,
} from './benchmark';
import { BOTTOM_FAN_CENTERS, TABLE_Y_MM, buildCaseGeometry } from '@/lib/caseGeometry';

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
  it('benchmarks general workloads and carries each profile temperature into the workload switch', () => {
    expect(new Set(BENCHMARK_STAGES.map((stage) => stage.workload))).toEqual(
      new Set(['idle', 'light', 'gaming', 'gaming4k', 'combined', 'cpu', 'gpu']),
    );
    const settings = makeInputs();
    const snapshots: BenchmarkProgress[] = [];
    const results = runBenchmark({ inputs: settings, profiles: ['alpha4', 'main'] }, (progress) => snapshots.push(progress), [
      { workload: 'light', seconds: 1 },
      { workload: 'gaming4k', seconds: 1 },
    ]);
    expect(results).toHaveLength(2);
    expect(snapshots.every(({ samples }) => samples.length <= 1)).toBe(true);
    expect(snapshots.filter(({ stage, stageElapsedSec }) => stage === 1 && stageElapsedSec === 1)
      .map(({ elapsedSec, samples: [{ profileId, metrics }] }) => [profileId, elapsedSec, metrics.simTimeSec]))
      .toEqual([['alpha4', 2, 2], ['main', 4, 2]]);
    expect(snapshots.find((progress) => progress.stage === 1 && progress.stageElapsedSec === 0)?.elapsedSec).toBe(1);
    for (const result of results) {
      const [light, gaming] = result.readings;
      expect(light.cpuStartC).toBe(settings.ambientC);
      expect(gaming.cpuStartC).toBe(light.cpuPeakC);
      expect(gaming.hotspotSwitchEndC).toBeGreaterThan(gaming.hotspotStartC);
      expect(gaming.coolingJ).toBeGreaterThan(0);
    }
    expect(rankBenchmark([
      { ...results[0], overTargetSec: 1, averageScore: 60 },
      { ...results[1], overTargetSec: 0, averageScore: 50 },
    ])[0].profileId).toBe('main');
    expect(rankBenchmark(results.map((result) => ({ ...result, overTargetSec: 0, averageScore: 60 })))
      .map(({ rank }) => rank)).toEqual([1, 1]);
  });
  it('applies distinct game loads and returns to idle in the 1080p suite', () => {
    const stages = BENCHMARK_SUITES.gaming1080p.stages.map((stage) => ({ ...stage, seconds: 0.25 }));
    const inputWatts: number[] = [];
    const results = runBenchmark({ inputs: makeInputs(), profiles: ['alpha4'] }, ({ samples }) => {
      if (samples.length) inputWatts.push(samples[0].metrics.heatBalance.inputW);
    }, stages);

    expect(stages.map(({ workload }) => workload)).toEqual(['idle', 'valorant', 'dota2', 'tarkov', 'idle']);
    expect(results[0].readings).toHaveLength(stages.length);
    const [idle, valorant, dota2, tarkov, cooldown] = inputWatts;
    expect(valorant).toBeGreaterThan(idle);
    expect(dota2).toBeGreaterThan(valorant);
    expect(tarkov).toBeGreaterThan(dota2);
    expect(cooldown).toBeCloseTo(idle);
  });
  it('keeps the bottom fans touching with the specified rear overhang and front clearance', () => {
    const { bottom, case: chassis, side: radiator } = buildCaseGeometry().obj;
    expect(bottom.min[0]).toBeCloseTo(-15);
    expect(bottom.max[0]).toBeCloseTo(345);
    expect(BOTTOM_FAN_CENTERS).toEqual([45, 165, 285]);
    expect(chassis.max[0]).toBeCloseTo(400);
    expect(radiator.max[0] - radiator.min[0]).toBeCloseTo(396);
    expect(chassis.vertices.some((value, i, vertices) => i % 6 === 0 && Math.abs(value - 400) < 1e-6 && vertices[i + 1] === 0)).toBe(true);
    const solver = new B4CFDSolver();
    expect(solver.cellType[cellIndex(0, 1, 9)]).toBe(CELL_SOLID);
    expect(solver.cellType[cellIndex(35, 1, 9)]).toBe(CELL_AIR);
    expect(solver.cellType[cellIndex(37, 1, 9)]).not.toBe(CELL_AMBIENT);
    expect(solver.cellType[cellIndex(41, 1, 9)]).not.toBe(CELL_AMBIENT);
    expect(solver.cellType[cellIndex(42, 1, 9)]).toBe(CELL_AMBIENT);
    expect(solver.cellType[cellIndex(13, 1, 4)]).toBe(CELL_SOLID);
  });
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

    // Check the PSU box at x = 355 mm.
    const psuIdx = cellIndex(37, 21, 6);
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
    expect(probeAir(solver.getFieldSnapshot(), 355, 215, 65).kind).toBe('solid');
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

  it('extends signed room-side vent plumes to the selected distance and mixes exhaust toward room temperature', () => {
    const field = new B4CFDSolver().getFieldSnapshot();
    field.roomVents = new Float32Array([421, 150, 100, 0, 1, 1, 45, 1]);
    const room = new RoomSmoke();
    room.updateField(field, 300, true);
    const farthest = room.particles.reduce((a, b) => a.x > b.x ? a : b);
    expect(farthest.x).toBeGreaterThan(700);
    expect(farthest.x).toBeLessThan(721);
    expect(farthest.tempC).toBeGreaterThan(field.ambientC);
    expect(farthest.tempC).toBeLessThan(35);
    expect(farthest.vx).toBeGreaterThan(0);
    room.updateField({ ...field, roomVents: new Float32Array([421, 150, 100, 0, 1, -1, 25, 1]) }, 100, true);
    expect(room.particles[0].vx).toBeLessThan(0);
    room.updateField(field, 0, false);
    expect(room.particles.some((p) => p.active)).toBe(false);
  });

  it('routes bottom intake smoke sideways above the tabletop', () => {
    const field = new B4CFDSolver().getFieldSnapshot();
    field.roomVents = new Float32Array([160, -1, 70, 1, -1, -1, 25, 1]);
    const room = new RoomSmoke();
    room.updateField(field, 200, true);
    room.step(0.05);
    expect(room.particles.every((p) => p.y >= TABLE_Y_MM)).toBe(true);
    const outside = room.particles.find((p) => p.z < 0);
    expect(outside?.vz).toBeGreaterThan(0);
    expect(outside?.vy).toBe(0);
  });

  it('calculates heat per estimated watt and gives priority to profiles within all thermal targets', () => {
    const base = new B4CFDSolver().getMetrics();
    const profile = {
      ...base,
      rpms: { radiator: 0, top: 0, bottom: 0, gpu: 0, pump: 3169, psu: 0 },
      heatBalance: { ...base.heatBalance, inputW: 110, exhaustW: 90, surfaceLossW: 20 },
    };
    const cool = coolingPerformance(profile, 25);
    const hot = coolingPerformance({
      ...profile,
      physicalTemps: { ...profile.physicalTemps, cpu: 92 },
      rpms: { ...profile.rpms, pump: 1550 },
    }, 25);
    expect(cool.powerW).toBeCloseTo(5);
    expect(cool.wattsPerWatt).toBeCloseTo(22);
    expect(hot.wattsPerWatt!).toBeGreaterThan(22);
    expect(preferredProfile(cool, hot)).toBe('A');
    expect(preferredProfile(cool, cool)).toBeNull();
    expect(hot.issues.some((issue) => issue.id === 'over-target')).toBe(true);
  });

  it('models dust buildup fouling on filters and fins while conserving mass and energy', () => {
    const clean = new B4CFDSolver().equilibrate(
      makeInputs({ profileId: 'profileAlpha', cpuWatts: 138, gpuWatts: 255 }),
      14,
    );
    const dusty = new B4CFDSolver().equilibrate(
      makeInputs({
        profileId: 'profileAlpha',
        cpuWatts: 138,
        gpuWatts: 255,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: 0.75 },
      }),
      14,
    );

    expect(dusty.diagnostics.dustBuildup).toBeCloseTo(0.75, 5);
    expect(dusty.flowsCfm.radiator).toBeLessThan(clean.flowsCfm.radiator);
    expect(dusty.flowsCfm.bottom).toBeLessThan(clean.flowsCfm.bottom);
    expect(dusty.coolantC).toBeGreaterThan(clean.coolantC);
    expect(dusty.physicalTemps.hotspot).toBeGreaterThan(clean.physicalTemps.hotspot);
    expect(dusty.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);
    expect(Math.abs(dusty.heatBalance.residualW)).toBeLessThan(0.02);
  });

  it('tracks partial/peripheral sensor failures, pump/radiator stalls, dust ingress and noise diagnostics', () => {
    const hotspotFault = new B4CFDSolver().equilibrate(
      makeInputs({
        profileId: 'profileAlpha',
        cpuWatts: 50,
        gpuWatts: 180,
        faults: {
          loseCpuSensor: false,
          loseGpuSensor: false,
          loseGpuHotspotOnly: true,
          loseSsdSensor: true,
          loseDimmSensor: true,
          stallTopFans: false,
          stallBottomFans: true,
          burstActive: false,
        },
      }),
      10,
    );
    expect(hotspotFault.reportedReadings.hotspot).toBeNull();
    expect(hotspotFault.reportedReadings.edge).not.toBeNull();
    expect(hotspotFault.reportedReadings.ssd).toBeNull();
    expect(hotspotFault.reportedReadings.dimm1).toBeNull();
    expect(hotspotFault.rpms.bottom).toBe(0);
    // Negative pressure with bottom stalled + top running draws unfiltered air and raises dust ingress
    expect(hotspotFault.diagnostics.unfilteredIntakeCfm).toBeGreaterThan(0);
    expect(hotspotFault.diagnostics.dustIngressMgHr).toBeGreaterThan(0);
    expect(hotspotFault.diagnostics.noiseDba).toBeGreaterThan(20);

    const perf = coolingPerformance(hotspotFault, 25);
    expect(perf.issues.some((i) => i.id === 'stalled-banks')).toBe(true);
    expect(perf.subScores.stability).toBeLessThan(100);

    const pumpStall = new B4CFDSolver().equilibrate(
      makeInputs({
        profileId: 'profileAlpha',
        cpuWatts: 142,
        gpuWatts: 20,
        faults: {
          loseCpuSensor: false,
          loseGpuSensor: false,
          stallTopFans: false,
          stallBottomFans: false,
          stallPump: true,
          burstActive: false,
        },
      }),
      10,
    );
    expect(pumpStall.rpms.pump).toBe(0);
    expect(pumpStall.physicalTemps.cpu).toBeGreaterThan(95);
  });

  it('produces identical full-precision results at every pace, with time-weighted stage scores and sound energy', () => {
    expect(BENCHMARK_STAGES.some((s) => s.category === 'sensorFault')).toBe(true);
    expect(BENCHMARK_STAGES.some((s) => s.category === 'dustStress')).toBe(true);
    expect(BENCHMARK_STAGES.some((s) => s.category === 'hardwareFault')).toBe(true);
    expect(BENCHMARK_STAGES.some((s) => s.burstPattern)).toBe(true);

    const shortStages = [
      { workload: 'light' as const, seconds: 3.25, burstPattern: true, category: 'burst' as const },
      { workload: 'cpu' as const, seconds: 0.5, faults: { loseCpuSensor: true }, category: 'sensorFault' as const },
      { workload: 'gaming' as const, seconds: 0.5, faults: { stallTopFans: true }, category: 'hardwareFault' as const },
      { workload: 'combined' as const, seconds: 0.6, dustBuildup: 0.65, ambientDeltaC: 4, category: 'dustStress' as const },
    ];
    const inputs = makeInputs({ profileId: 'profileAlpha' });
    const request = { inputs, profiles: ['profileAlpha', 'amateur'] };
    const ref = runBenchmark({ ...request, speed: '1x' }, () => {}, shortStages);
    const workerState: BenchmarkSolverState = {};
    for (const speed of Object.keys(BENCHMARK_SPEEDS) as BenchmarkSpeed[]) {
      if (speed === '1x') continue;
      const steps = benchmarkSteps({ inputs, profiles: ['amateur'], speed }, shortStages, workerState);
      let step = steps.next();
      while (!step.done) step = steps.next();
      expect(step.value).toEqual([ref[1]]);
    }

    const totalSeconds = shortStages.reduce((total, stage) => total + stage.seconds, 0);
    for (const result of ref) {
      const score = result.readings.reduce((sum, r, i) => sum + r.score * shortStages[i].seconds, 0) / totalSeconds;
      const soundEnergy = result.readings.reduce((sum, r, i) => sum + 10 ** (r.noiseMeanDba / 10) * shortStages[i].seconds, 0);
      expect(result.averageScore).toBeCloseTo(score, 10);
      expect(result.noiseMeanDba).toBeCloseTo(10 * Math.log10(soundEnergy / totalSeconds), 10);
      expect(result.readings[2].fanStallSec).toBe(0);
      expect(result.dustIngressMg).toBeGreaterThan(0);
    }
  });

  it('estimates fractional time and degree-seconds at a thermal target crossing', () => {
    const inputs = makeInputs({ ambientC: 64.99 });
    const stages = [{ workload: 'idle' as const, seconds: 0.25 }];
    const [result] = runBenchmark({ inputs, profiles: ['alpha4'] }, () => {}, stages);
    const overshootC = result.peakTemps.ssd - 65;
    expect(overshootC).toBeGreaterThan(0);
    const duration = 0.25 * overshootC / (result.peakTemps.ssd - inputs.ambientC);
    expect(result.overTargetSec).toBeCloseTo(duration, 10);
    expect(result.thermalViolationDegSec).toBeCloseTo(overshootC * duration / 2, 10);
  });
});
