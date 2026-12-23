import { describe, expect, it } from 'vitest';
import { B4CFDSolver, CELL_AMBIENT, CELL_SOLID, DEFAULT_UNCERTAINTIES, type CFDMetrics, SimulationInputs } from './cfdSolver';
import {
  CELL_AIR, GRID_NY, GRID_NZ, VERTICAL_AERODECK_GRID_BOUNDS, cellIndex, extractAirSlice, probeAir,
} from './airflowField';
import { FIELD_SCALES, sampleFieldColor } from './fieldColors';
import { SimulationRun } from './simulationRun';
import { RoomSmoke, SmokeTracers } from './smokeTracers';
import { coolingPerformance, preferredProfile, scoreToGrade } from './coolingComparison';
import {
  BENCHMARK_SECONDS, BENCHMARK_SPEEDS, BENCHMARK_STAGES, BENCHMARK_SUITES, benchmarkSteps,
  computeBenchmarkScoreWeights, rankBenchmark, runBenchmark,
  type BenchmarkProgress, type BenchmarkSolverState, type BenchmarkSpeed, type BenchmarkStage,
} from './benchmark';
import { AERODECK_FAN_CENTERS, BOTTOM_FAN_CENTERS, TABLE_Y_MM, buildCaseGeometry } from '@/lib/caseGeometry';
import { readFanHardware } from '@/lib/fanHardware';
import { PROFILES, RPM_CALIBRATION, registerProfiles } from '@/lib/fanProfiles';
import type { GpuThermalSolver } from './gpuThermalSolver';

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
  it('benchmarks different pressure and power at identical PWM and RPM and restores stock between profiles', () => {
    const inputs = makeInputs({ profileId: 'stable' });
    const custom = {
      ...PROFILES.stable,
      id: 'test-custom-radiator',
      baseProfileId: 'stable',
      fanHardware: readFanHardware({
        radiator: {
          name: 'Test radiator fan',
          rpmByPwm: RPM_CALIBRATION.radiator,
          pressureByCfm: [[0, 6.9], [77, 0]],
          ratedCurrentA: 0.33,
        },
      }),
    };
    const stages: BenchmarkStage[] = [{ workload: 'idle', seconds: 1 }];
    const snapshots = new Map<string, CFDMetrics>();
    const results = runBenchmark(
      { inputs, profiles: [custom.id, 'stable'], customProfiles: [custom] },
      ({ samples }) => { for (const { profileId, metrics } of samples) snapshots.set(profileId, metrics); },
      stages,
    );
    const swapped = snapshots.get(custom.id)!;
    const stock = snapshots.get('stable')!;
    expect(swapped.duties).toEqual(stock.duties);
    expect(swapped.rpms).toEqual(stock.rpms);
    expect(swapped.flowsCfm.radiator).toBeGreaterThan(stock.flowsCfm.radiator);
    expect(results[0].readings[0].coolingJ).toBeLessThan(results[1].readings[0].coolingJ);
    expect(results[1]).toEqual(runBenchmark({ inputs, profiles: ['stable'] }, () => {}, stages)[0]);
  });

  it('continues a failed GPU thermal step from the same state as the CPU solver', async () => {
    const inputs = makeInputs({ cpuWatts: 120, gpuWatts: 235 });
    const cpu = new B4CFDSolver(inputs);
    let attempts = 0;
    const gpu = {
      available: true,
      async advance() {
        attempts++;
        this.available = false;
        return undefined;
      },
    };
    const accelerated = new B4CFDSolver(inputs, gpu as unknown as GpuThermalSolver);

    expect(await accelerated.stepAsync(inputs, 0.25)).toEqual(cpu.step(inputs, 0.25));
    expect(await accelerated.stepThermalMacroAsync(inputs, 15, 2)).toEqual(cpu.stepThermalMacro(inputs, 15, 2));
    expect(attempts).toBe(1);
  });

  it('runs every focused scenario in the full benchmark with a fresh baseline for each', () => {
    const { full, ...focused } = BENCHMARK_SUITES;
    const scenarios: BenchmarkStage[][] = [];
    for (const { startsScenario, ...stage } of full.stages) {
      if (startsScenario) scenarios.push([]);
      scenarios.at(-1)!.push(stage);
    }
    expect(scenarios).toHaveLength(Object.keys(focused).length);
    expect(scenarios).toEqual(expect.arrayContaining(Object.values(focused).map(({ stages }) => stages)));

    const inputs = makeInputs();
    const request = { inputs, profiles: ['alpha4'] };
    const firstProgress = benchmarkSteps(request).next().value;
    expect(firstProgress).toMatchObject({ stageCount: full.stages.length, totalSec: BENCHMARK_SECONDS });

    const firstSamples: number[] = [];
    const stages = full.stages.map((stage) => ({ ...stage, seconds: 0.25 }));
    const [result] = runBenchmark(request, ({ stage, samples }) => {
      if (stages[stage].startsScenario && samples.length) firstSamples.push(samples[0].metrics.simTimeSec);
    }, stages);
    expect(result.readings).toHaveLength(full.stages.length);
    expect(firstSamples).toEqual(scenarios.map(() => 0.25));
  });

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
      expect(light.cpuStartC).toBe(58);
      const lightEnd = snapshots.find(({ stage, stageElapsedSec, profileId }) =>
        stage === 0 && stageElapsedSec === 1 && profileId === result.profileId);
      expect(gaming.cpuStartC).toBe(lightEnd?.samples[0].metrics.physicalTemps.cpu);
      expect(gaming.hotspotSwitchEndC).toBeGreaterThan(gaming.hotspotStartC);
      expect(gaming.coolingJ).toBeGreaterThan(0);
    }
    expect(rankBenchmark([
      { ...results[0], overTargetSec: 1, thermalViolationDegSec: 0.2, overTargetFrac: 0.02, meanExcessC: 0.01, averageScore: 60 },
      { ...results[1], overTargetSec: 0, thermalViolationDegSec: 0, overTargetFrac: 0, meanExcessC: 0, averageScore: 50 },
      { ...results[0], profileId: 'severe', overTargetSec: 20, thermalViolationDegSec: 25, overTargetFrac: 0.4, meanExcessC: 0.8, averageScore: 90 },
    ]).map((r) => r.profileId)).toEqual(['alpha4', 'main', 'severe']);
    expect(rankBenchmark(results.map((result) => ({ ...result, overTargetSec: 0, averageScore: 60 })))
      .map(({ rank }) => rank)).toEqual([1, 1]);
  });
  it('carries combined-load heat into the sustained suite cooldown', () => {
    const { stages } = BENCHMARK_SUITES.sustained;
    expect(stages.map(({ workload, seconds }) => [workload, seconds])).toEqual([
      ['idle', 300], ['cpu', 300], ['combined', 300], ['idle', 300],
    ]);

    const [result] = runBenchmark(
      { inputs: makeInputs(), profiles: ['alpha4'] },
      () => {},
      stages.map((stage) => ({ ...stage, seconds: 1 })),
    );
    const [initialIdle, , combined, cooldown] = result.readings;
    expect(cooldown.cpuStartC).toBe(combined.cpuSwitchEndC);
    expect(cooldown.hotspotStartC).toBeGreaterThan(initialIdle.hotspotStartC);
  });
  it.each([
    { suiteId: 'gamingMarathon', elapsed: [900, 29700, 31500] },
    { suiteId: 'gamingMarathon1080p', elapsed: [900, 8100, 18900, 29700, 31500] },
  ] as const)('projects $suiteId and starts cooldown from the last simulated temperature', ({ suiteId, elapsed }) => {
    const configuredStages = BENCHMARK_SUITES[suiteId].stages;
    const stages = configuredStages.map((stage) => ({ ...stage, simulatedSampleSeconds: 1 }));
    const lastSamples: BenchmarkProgress[] = [];
    const [result] = runBenchmark({ inputs: makeInputs(), profiles: ['alpha4'] }, (progress) => {
      if (progress.stageElapsedSec === stages[progress.stage].seconds) lastSamples.push(progress);
    }, stages);

    expect(configuredStages.reduce((sum, stage) => sum + (stage.simulatedSampleSeconds ?? stage.seconds), 0)).toBe(240);
    expect(lastSamples.map(({ elapsedSec }) => elapsedSec)).toEqual(elapsed);
    expect(lastSamples.map(({ samples }) => samples[0].metrics.simTimeSec)).toEqual(elapsed.map((_, index) => index + 1));
    expect(result.readings.at(-1)?.cpuStartC).toBe(lastSamples.at(-2)?.samples[0].metrics.physicalTemps.cpu);
  });
  it('applies distinct game loads and returns to idle in the 1080p suite', () => {
    const stages = BENCHMARK_SUITES.gaming1080p.stages.map((stage) => ({ ...stage, seconds: 0.25 }));
    const inputWatts: number[] = [];
    const results = runBenchmark({ inputs: makeInputs(), profiles: ['alpha4'] }, ({ samples }) => {
      if (samples.length) inputWatts.push(samples[0].metrics.heatBalance.inputW);
    }, stages);

    expect(stages.map(({ workload }) => workload)).toEqual(['idle', 'valorant', 'dota2', 'tarkov', 'idle']);
    expect(results[0].readings).toHaveLength(stages.length);
    expect(results[0].readings[0].cpuStartC).toBe(52);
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
      physicalTemps: { ...profile.physicalTemps, cpu: 97 },
      rpms: { ...profile.rpms, pump: 1550 },
    }, 25);
    expect(cool.powerW).toBeCloseTo(5);
    expect(cool.wattsPerWatt).toBeCloseTo(22);
    expect(hot.wattsPerWatt!).toBeGreaterThan(22);
    expect(preferredProfile(cool, hot)).toBe('A');
    expect(preferredProfile(cool, cool)).toBeNull();
    expect(hot.issues.some((issue) => issue.id === 'over-target')).toBe(true);
  });

  it('scores thermal target crossings continuously without a 95 C step cliff and downgrades grades proportionally', () => {
    const base = new B4CFDSolver().getMetrics();
    const atCpu = (cpu: number, ssd = 40) => coolingPerformance({
      ...base,
      physicalTemps: { ...base.physicalTemps, cpu, ssd },
      rpms: { radiator: 1200, top: 800, bottom: 800, gpu: 0, pump: 2400, psu: 750 },
      heatBalance: { ...base.heatBalance, inputW: 142, exhaustW: 120, surfaceLossW: 22 },
    }, 25);

    const s9499 = atCpu(94.99);
    const s9500 = atCpu(95.00);
    const s9501 = atCpu(95.01);
    const s9600 = atCpu(96.00);
    const s10000 = atCpu(100.00);
    expect(Math.abs(s9499.score - s9500.score)).toBeLessThan(0.2);
    expect(Math.abs(s9500.score - s9501.score)).toBeLessThan(0.5);
    expect(s9500.score).toBeGreaterThan(55);
    expect(s9501.score).toBeLessThanOrEqual(s9500.score);
    expect(s9600.score).toBeLessThan(s9501.score - 2);
    expect(s10000.score).toBeLessThan(s9600.score - 15);

    // Exact multi-sensor boundary (cpu=95.0, ssd=70.0) and a second sensor hitting limit while another is already over must not jump
    expect(Math.abs(atCpu(94.99, 70.0).score - atCpu(95.0, 70.0).score)).toBeLessThan(0.2);
    const hotSsdBefore = atCpu(94.99, 71.0);
    const hotSsdAt = atCpu(95.00, 71.0);
    const hotSsdAfter = atCpu(95.01, 71.0);
    expect(Math.abs(hotSsdBefore.score - hotSsdAt.score)).toBeLessThan(0.2);
    expect(Math.abs(hotSsdAt.score - hotSsdAfter.score)).toBeLessThan(0.3);
    expect(hotSsdAt.grade).not.toBe('F');

    expect(scoreToGrade(85, 1, 0)).toBe('A');
    expect(scoreToGrade(76, 1, 0)).toBe('B');
    expect(scoreToGrade(68, 1, 0)).toBe('C');
    expect(scoreToGrade(55, 1, 0)).toBe('D');
    expect(scoreToGrade(45, 1, 0)).toBe('F');
    expect(scoreToGrade(85, 2, 0)).toBe('F');
    expect(scoreToGrade(85, 0, 1)).toBe('F');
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
    expect(dusty.flowsCfm.bottom).toBeLessThan(clean.flowsCfm.bottom!);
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
    const inputs = makeInputs({ ambientC: 69.99 });
    const stages = [{ workload: 'gpu' as const, seconds: 0.25 }];
    const [result] = runBenchmark({ inputs, profiles: ['alpha4'] }, () => {}, stages);
    const overshootC = result.peakTemps.ssd - 70;
    expect(overshootC).toBeGreaterThan(0);
    const duration = 0.25 * overshootC / (result.peakTemps.ssd - inputs.ambientC);
    expect(result.overTargetSec).toBeCloseTo(duration, 10);
    expect(result.thermalViolationDegSec).toBeCloseTo(overshootC * duration / 2, 10);
    // Tiny localized graze should stay above the old <=44 cliff.
    expect(result.readings[0].score).toBeGreaterThan(44);

    // Steady-stage boundary crossing (entire stage just below vs just above limit) must not suffer an 18-point step cliff.
    const [belowStage] = runBenchmark(
      { inputs: makeInputs({ ambientC: 69.94 }), profiles: ['alpha4'] },
      () => {},
      [{ workload: 'cpu', seconds: 0.25 }],
    );
    const [aboveStage] = runBenchmark(
      { inputs: makeInputs({ ambientC: 70.01 }), profiles: ['alpha4'] },
      () => {},
      [{ workload: 'cpu', seconds: 0.25 }],
    );
    expect(belowStage.overTargetSec).toBe(0);
    expect(aboveStage.overTargetSec).toBeCloseTo(0.25, 5);
    expect(belowStage.readings[0].score - aboveStage.readings[0].score).toBeLessThan(4);

    // Mild localized overrun across a normal run should not force Grade F, while severe sustained overrun should.
    const [mildRun] = runBenchmark(
      { inputs: makeInputs({ ambientC: 41 }), profiles: ['amateur'] },
      () => {},
      [
        { workload: 'idle', seconds: 12 },
        { workload: 'combined', seconds: 15, dustBuildup: 0.55 },
      ],
    );
    expect(mildRun.overTargetSec).toBeGreaterThan(0);
    expect(mildRun.averageScore).toBeGreaterThan(52);
    expect(mildRun.grade).not.toBe('F');

    const severeInputs = makeInputs({ ambientC: 68 });
    const [severe] = runBenchmark({ inputs: severeInputs, profiles: ['alpha4'] }, () => {}, [
      { workload: 'cpu' as const, seconds: 5 },
    ]);
    expect(severe.grade).toBe('F');
    expect(severe.meanExcessC).toBeGreaterThanOrEqual(0.5);
  });

  it('weights full benchmark scenarios equally (1/7 each) and keeps standalone marathon weights consistent', () => {
    const fullWeights = computeBenchmarkScoreWeights(BENCHMARK_SUITES.full.stages);
    const fullTotal = fullWeights.reduce((sum, w) => sum + w, 0);
    expect(fullTotal).toBeCloseTo(1, 10);

    const scenarioSums: number[] = [];
    BENCHMARK_SUITES.full.stages.forEach((stage, i) => {
      if (stage.startsScenario || scenarioSums.length === 0) scenarioSums.push(0);
      scenarioSums[scenarioSums.length - 1] += fullWeights[i];
    });
    expect(scenarioSums).toHaveLength(7);
    for (const share of scenarioSums) {
      expect(share).toBeCloseTo(1 / 7, 10);
    }

    // Standalone marathon weights by simulatedSampleSeconds (60, 120, 60 => 0.25, 0.5, 0.25), matching full.
    expect(computeBenchmarkScoreWeights(BENCHMARK_SUITES.gamingMarathon.stages)).toEqual([0.25, 0.5, 0.25]);
    expect(computeBenchmarkScoreWeights([
      { workload: 'idle', seconds: 0.25 },
      { workload: 'gaming', seconds: 0.75 },
    ])).toEqual([0.25, 0.75]);
  });

  it('models Lian Li Vertical Mode + Vertical AeroDeck series flow, tempered glass shroud, and mixed-layout benchmarks', () => {
    const verticalId = 'verticalAeroUnit';
    const base = PROFILES.stable;
    const hw = readFanHardware({ top: 'arcticP12SlimPwmPst', aerodeck: 'arcticP12ProPstCo' });
    registerProfiles([{
      ...base,
      id: verticalId,
      label: 'Vertical AeroDeck Test',
      baseProfileId: 'stable',
      caseLayout: 'verticalAerodeck',
      fanHardware: hw,
      controls: {
        ...base.controls,
        aerodeck: { ...base.controls.bottom!, minPercent: 10 },
      },
    }]);

    const verticalInputs = makeInputs({ profileId: verticalId, cpuWatts: 76, gpuWatts: 235 });
    const solver = new B4CFDSolver(verticalInputs);
    expect(solver.gridBounds).toEqual(VERTICAL_AERODECK_GRID_BOUNDS);
    const vb = solver.gridBounds;
    // AeroDeck aligns to the vertical chassis (12.4..400 mm), staggering its 3 fans higher than the inner bottom fans
    expect(AERODECK_FAN_CENTERS[0] - BOTTOM_FAN_CENTERS[0]).toBeGreaterThan(25);
    expect(solver.cellType[cellIndex(32, 2, 9, vb.nx, vb.ny)]).toBe(CELL_AMBIENT);
    expect(solver.cellType[cellIndex(32, 3, 9, vb.nx, vb.ny)]).toBe(CELL_SOLID);
    // AeroDeck side glass wall at z < 10 is solid while central fan plane (x = 305, y = 165, z = 95) and top fan slot (y = 375) are air
    expect(solver.cellType[cellIndex(32, 18, 0, vb.nx, vb.ny)]).toBe(CELL_SOLID);
    expect(solver.cellType[cellIndex(32, 18, 9, vb.nx, vb.ny)]).toBe(CELL_AIR);
    expect(solver.cellType[cellIndex(32, 39, 9, vb.nx, vb.ny)]).toBe(CELL_AIR);
    expect(solver.cellType[cellIndex(32, 40, 9, vb.nx, vb.ny)]).toBe(CELL_SOLID);

    for (let i = 0; i < 4; i++) solver.step(verticalInputs, 0.25, { steadyFan: true });
    const metrics = solver.getMetrics();
    expect(metrics.caseLayout).toBe('verticalAerodeck');
    expect(metrics.rpms.aerodeck).toBeGreaterThan(600);
    expect(metrics.flowsCfm.aerodeck).toBeGreaterThan(30);
    expect(metrics.flowsCfm.bottom).toBeGreaterThan(30);
    expect(metrics.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);
    expect(metrics.heatBalance.residualW).toBeLessThan(0.2);

    const slice = solver.extractSlice('z', 0.48, 'temp');
    expect(slice.width).toBe(VERTICAL_AERODECK_GRID_BOUNDS.nx);
    expect(slice.height).toBe(VERTICAL_AERODECK_GRID_BOUNDS.ny);

    const inAeroGap = probeAir(solver.getFieldSnapshot(), 295, 165, 95);
    expect(inAeroGap.kind).toBe('air');
    expect(inAeroGap.speedMs).toBeGreaterThan(0.1);

    // Ensure comparing horizontal stock vs vertical AeroDeck transitions grids cleanly in benchmarkSteps
    const bench = runBenchmark(
      { inputs: makeInputs({ profileId: 'stable' }), profiles: ['stable', verticalId] },
      () => {},
      [{ workload: 'gaming', seconds: 0.5 }],
    );
    expect(bench).toHaveLength(2);
    expect(bench.every((r) => Number.isFinite(r.averageScore))).toBe(true);
  });

  it('models series-fan acoustic beat/choking, swirl/starvation derating, and edge safety in verticalAeroDeck', () => {
    const base = PROFILES.stable;
    const registerFlatVertical = (
      id: string,
      adPct: number,
      botPct: number | null,
      fans: Parameters<typeof readFanHardware>[0],
    ) => {
      registerProfiles([{
        ...base,
        id,
        label: id,
        baseProfileId: 'stable',
        caseLayout: 'verticalAerodeck',
        fanHardware: readFanHardware(fans),
        controls: {
          radiator: { ...base.controls.radiator, curve: `${id}-rad`, minPercent: 20 },
          top: { ...base.controls.top, curve: `${id}-top`, minPercent: 10 },
          pump: { ...base.controls.pump, curve: `${id}-pump`, minPercent: 75 },
          aerodeck: { ...base.controls.bottom!, curve: `${id}-ad`, minPercent: 5 },
          ...(botPct === null ? {} : { bottom: { ...base.controls.bottom!, curve: `${id}-bot`, minPercent: 5 } }),
        },
        curves: [
          { kind: 'flat', name: `${id}-rad`, percent: 30 },
          { kind: 'flat', name: `${id}-top`, percent: 20 },
          { kind: 'flat', name: `${id}-pump`, percent: 75 },
          { kind: 'flat', name: `${id}-ad`, percent: adPct },
          ...(botPct === null ? [] : [{ kind: 'flat' as const, name: `${id}-bot`, percent: botPct }]),
        ],
      }]);
    };

    // Match RPMs (~1048 vs ~1026 RPM) across matched-RPM vs mismatched-RPM fan families
    registerFlatVertical('seriesMatchedNarrow', 24.5, 26, {
      top: 'arcticP12SlimPwmPst',
      bottom: 'arcticP12ProReverse',
      aerodeck: 'arcticP12ProPstCo',
    });
    registerFlatVertical('seriesMismatchedNarrow', 50, 26, {
      top: 'arcticP12SlimPwmPst',
      bottom: 'arcticP12ProReverse',
      aerodeck: 'corsairRs120',
    });
    // Downstream starvation (bottom ~1938 RPM >> aerodeck ~1170 RPM) vs healthy lead (aerodeck ~2142 RPM)
    registerFlatVertical('seriesStarved', 30, 60, {
      top: 'arcticP12SlimPwmPst',
      bottom: 'arcticP12ProReverse',
      aerodeck: 'arcticP12ProPstCo',
    });
    registerFlatVertical('seriesHealthyLead', 66, 60, {
      top: 'arcticP12SlimPwmPst',
      bottom: 'arcticP12ProReverse',
      aerodeck: 'arcticP12ProPstCo',
    });
    // Matched vs mismatched rated RPM/pressure with identical actual aerodeck P-Q at 1135 RPM (isolates swirlFactor)
    registerFlatVertical('seriesMatchedSwirl', 30, 30, {
      top: 'arcticP12SlimPwmPst',
      bottom: 'arcticP12ProReverse',
      aerodeck: 'arcticP12ProReverse',
    });
    registerFlatVertical('seriesMismatchedSwirl', 5, 30, {
      top: 'arcticP12SlimPwmPst',
      bottom: 'arcticP12ProReverse',
      aerodeck: {
        name: 'Custom Half-Rated Series Test Fan',
        ratedCurrentA: 0.30,
        rpmByPwm: [[5, 1135], [100, 1500]],
        pressureByCfm: [[0, 1.125], [10, 0.9075], [16, 0.68], [21.5, 0.65], [27.5, 0.425], [32.5, 0.18], [36.5, 0]],
      },
    });
    registerFlatVertical('seriesNoBottom', 50, null, {
      top: 'arcticP12SlimPwmPst',
      aerodeck: 'corsairRs120',
    });

    const matched = new B4CFDSolver(makeInputs({ profileId: 'seriesMatchedNarrow' })).equilibrate(
      makeInputs({ profileId: 'seriesMatchedNarrow' }),
      8,
    );
    const mismatched = new B4CFDSolver(makeInputs({ profileId: 'seriesMismatchedNarrow' })).equilibrate(
      makeInputs({ profileId: 'seriesMismatchedNarrow' }),
      8,
    );
    expect(Math.abs((matched.rpms.aerodeck ?? 0) - (mismatched.rpms.aerodeck ?? 0))).toBeLessThan(15);
    expect(mismatched.rpms.bottom).toBeCloseTo(matched.rpms.bottom!, 2);
    expect(mismatched.diagnostics.noiseDba).toBeGreaterThan(matched.diagnostics.noiseDba + 0.25);
    expect(mismatched.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);
    expect(Math.abs(mismatched.heatBalance.residualW)).toBeLessThan(0.02);
    expect(coolingPerformance(mismatched, 25).issues.some((i) => i.id === 'series-fan-interference')).toBe(false);

    const matchedSwirl = new B4CFDSolver(makeInputs({ profileId: 'seriesMatchedSwirl' })).equilibrate(
      makeInputs({ profileId: 'seriesMatchedSwirl' }),
      8,
    );
    const mismatchedSwirl = new B4CFDSolver(makeInputs({ profileId: 'seriesMismatchedSwirl' })).equilibrate(
      makeInputs({ profileId: 'seriesMismatchedSwirl' }),
      8,
    );
    expect(mismatchedSwirl.rpms.aerodeck).toBeCloseTo(matchedSwirl.rpms.aerodeck!, 1);
    expect(mismatchedSwirl.flowsCfm.bottom!).toBeLessThan(matchedSwirl.flowsCfm.bottom! - 0.15);

    const starved = new B4CFDSolver(makeInputs({ profileId: 'seriesStarved' })).equilibrate(
      makeInputs({ profileId: 'seriesStarved' }),
      8,
    );
    const healthyLead = new B4CFDSolver(makeInputs({ profileId: 'seriesHealthyLead' })).equilibrate(
      makeInputs({ profileId: 'seriesHealthyLead' }),
      8,
    );
    expect(starved.rpms.bottom!).toBeGreaterThan(starved.rpms.aerodeck! + 25);
    expect(coolingPerformance(starved, 25).issues.some((i) => i.id === 'series-fan-interference')).toBe(true);
    expect(starved.diagnostics.noiseDba).toBeGreaterThan(healthyLead.diagnostics.noiseDba);
    expect(starved.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);

    // Stopped or omitted series fan and horizontal layout must not trigger series interference
    const noBottom = new B4CFDSolver(makeInputs({ profileId: 'seriesNoBottom' })).equilibrate(
      makeInputs({ profileId: 'seriesNoBottom' }),
      4,
    );
    expect(noBottom.flowsCfm.bottom).toBeUndefined();
    expect(Number.isFinite(noBottom.diagnostics.noiseDba)).toBe(true);
    expect(coolingPerformance(noBottom, 25).issues.some((i) => i.id === 'series-fan-interference')).toBe(false);

    const stalledAdInputs = makeInputs({
      profileId: 'seriesStarved',
      faults: {
        loseCpuSensor: false,
        loseGpuSensor: false,
        stallTopFans: false,
        stallBottomFans: false,
        stallAerodeckFans: true,
        burstActive: false,
      },
    });
    const stalledAd = new B4CFDSolver(stalledAdInputs).equilibrate(stalledAdInputs, 4);
    expect(stalledAd.rpms.aerodeck).toBe(0);
    expect(coolingPerformance(stalledAd, 25, stalledAdInputs.faults).issues.some((i) => i.id === 'series-fan-interference')).toBe(false);

    const horiz = new B4CFDSolver(makeInputs({ profileId: 'stable' })).equilibrate(makeInputs({ profileId: 'stable' }), 4);
    expect(Number.isFinite(horiz.diagnostics.noiseDba)).toBe(true);
    expect(coolingPerformance(horiz, 25).issues.some((i) => i.id === 'series-fan-interference')).toBe(false);
  });

  it('models radiator exhaust flow outward without side-filter drag or backflow penalties and updates on profile switch', () => {
    const base = PROFILES.stable;
    const common = {
      ...base,
      caseLayout: 'verticalAerodeck' as const,
      fanHardware: readFanHardware({
        top: 'lianLiB4StockSlim',
        bottom: 'arcticP12ProReverse',
        aerodeck: 'arcticP12ProPstCo',
      }),
      controls: {
        radiator: { ...base.controls.radiator, curve: 'ex-rad', minPercent: 20 },
        top: { ...base.controls.top, curve: 'ex-top', minPercent: 10 },
        bottom: { ...base.controls.bottom!, curve: 'ex-bot', minPercent: 5 },
        aerodeck: { ...base.controls.bottom!, curve: 'ex-ad', minPercent: 8 },
        pump: { ...base.controls.pump, curve: 'ex-pump', minPercent: 75 },
      },
      curves: [
        { kind: 'flat' as const, name: 'ex-rad', percent: 45 },
        { kind: 'flat' as const, name: 'ex-top', percent: 18 },
        { kind: 'flat' as const, name: 'ex-bot', percent: 35 },
        { kind: 'flat' as const, name: 'ex-ad', percent: 50 },
        { kind: 'flat' as const, name: 'ex-pump', percent: 75 },
      ],
    };
    registerProfiles([
      { ...common, id: 'radIntakeCheck', label: 'radIntakeCheck', radiatorDirection: 'intake' },
      { ...common, id: 'radExhaustCheck', label: 'radExhaustCheck', radiatorDirection: 'exhaust' },
    ]);

    const exInputs = makeInputs({ profileId: 'radExhaustCheck', cpuWatts: 120, gpuWatts: 180 });
    const solver = new B4CFDSolver(exInputs);
    const metrics = solver.equilibrate(exInputs, 12);
    expect(metrics.radiatorDirection).toBe('exhaust');
    expect(metrics.flowsCfm.radiator).toBeGreaterThan(20);
    expect(metrics.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);
    expect(Math.abs(metrics.heatBalance.residualW)).toBeLessThan(0.2);

    const snap = solver.getFieldSnapshot();
    const radSample = solver.sampleField(100, 200, 175);
    expect(radSample.vz).toBeGreaterThan(0.2);
    // Outward radiator exhaust vents into the room on +Z (axis=2, sign=+1, speed>0) without acting as an inlet.
    let radExhaustVentCount = 0;
    for (let i = 0; i < snap.roomVents.length; i += 8) {
      if (snap.roomVents[i + 3] === 2 && snap.roomVents[i + 4] === 1 && snap.roomVents[i + 5] > 0.2) {
        radExhaustVentCount++;
      }
    }
    expect(radExhaustVentCount).toBeGreaterThan(50);

    // Switching from intake back to exhaust reverses Z flow cleanly inside the same solver instance.
    const inInputs = makeInputs({ profileId: 'radIntakeCheck', cpuWatts: 120, gpuWatts: 180 });
    solver.equilibrate(inInputs, 6);
    expect(solver.sampleField(100, 200, 175).vz).toBeLessThan(-0.2);
    const switchedOut = solver.equilibrate(exInputs, 6);
    expect(switchedOut.radiatorDirection).toBe('exhaust');
    expect(solver.sampleField(100, 200, 175).vz).toBeGreaterThan(0.2);
  });

  it('models top fans as intake inward without false backflow and updates cleanly on profile switch', () => {
    const base = PROFILES.stable;
    const common = {
      ...base,
      caseLayout: 'verticalAerodeck' as const,
      fanHardware: readFanHardware({
        top: 'lianLiB4StockSlim',
        bottom: 'arcticP12ProReverse',
        aerodeck: 'arcticP12ProPstCo',
      }),
      controls: {
        radiator: { ...base.controls.radiator, curve: 'ti-rad', minPercent: 20 },
        top: { ...base.controls.top, curve: 'ti-top', minPercent: 12 },
        bottom: { ...base.controls.bottom!, curve: 'ti-bot', minPercent: 5 },
        aerodeck: { ...base.controls.bottom!, curve: 'ti-ad', minPercent: 8 },
        pump: { ...base.controls.pump, curve: 'ti-pump', minPercent: 75 },
      },
      curves: [
        { kind: 'flat' as const, name: 'ti-rad', percent: 36 },
        { kind: 'flat' as const, name: 'ti-top', percent: 34 },
        { kind: 'flat' as const, name: 'ti-bot', percent: 15 },
        { kind: 'flat' as const, name: 'ti-ad', percent: 20 },
        { kind: 'flat' as const, name: 'ti-pump', percent: 75 },
      ],
    };
    registerProfiles([
      { ...common, id: 'topIntakeCheck', label: 'topIntakeCheck', radiatorDirection: 'intake', topDirection: 'intake' },
      { ...common, id: 'topExhaustCheck', label: 'topExhaustCheck', radiatorDirection: 'intake', topDirection: 'exhaust' },
    ]);

    const inInputs = makeInputs({ profileId: 'topIntakeCheck', cpuWatts: 120, gpuWatts: 180 });
    const solver = new B4CFDSolver(inInputs);
    const metrics = solver.equilibrate(inInputs, 12);
    expect(metrics.topDirection).toBe('intake');
    expect(metrics.flowsCfm.top).toBeGreaterThan(15);
    expect(metrics.diagnostics.backflowCfm).toBeLessThan(0.5);
    expect(metrics.diagnostics.unfilteredIntakeCfm).toBeGreaterThan(metrics.flowsCfm.top * 0.8);
    expect(metrics.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);
    expect(Math.abs(metrics.heatBalance.residualW)).toBeLessThan(0.2);

    // Top-as-intake draws room air inward along +X (vx > 0.2) in vertical layout; switching back to exhaust reverses it.
    expect(solver.sampleField(45, 160, 95).vx).toBeGreaterThan(0.2);
    const exInputs = makeInputs({ profileId: 'topExhaustCheck', cpuWatts: 120, gpuWatts: 180 });
    const switchedOut = solver.equilibrate(exInputs, 6);
    expect(switchedOut.topDirection).toBeUndefined();
    expect(solver.sampleField(45, 160, 95).vx).toBeLessThan(-0.2);
  });

  it('deflects upper inner-front airflow downward onto the GPU and cuts front bypass when upperGpuLouver is enabled', () => {
    const base = PROFILES.stable;
    const common = {
      ...base,
      caseLayout: 'verticalAerodeck' as const,
      fanHardware: readFanHardware({
        top: 'lianLiB4StockSlim',
        bottom: 'arcticP12ProReverse',
        aerodeck: 'arcticP12ProPstCo',
      }),
      controls: {
        radiator: { ...base.controls.radiator, curve: 'lv-rad', minPercent: 20 },
        top: { ...base.controls.top, curve: 'lv-top', minPercent: 10 },
        bottom: { ...base.controls.bottom!, curve: 'lv-bot', minPercent: 5 },
        aerodeck: { ...base.controls.bottom!, curve: 'lv-ad', minPercent: 8 },
        pump: { ...base.controls.pump, curve: 'lv-pump', minPercent: 0 },
      },
      curves: [
        { kind: 'flat' as const, name: 'lv-rad', percent: 36 },
        { kind: 'flat' as const, name: 'lv-top', percent: 18 },
        { kind: 'flat' as const, name: 'lv-bot', percent: 28 },
        { kind: 'flat' as const, name: 'lv-ad', percent: 34 },
        { kind: 'flat' as const, name: 'lv-pump', percent: 0 },
      ],
    };
    registerProfiles([
      { ...common, id: 'louverOffCheck', label: 'louverOffCheck' },
      { ...common, id: 'louverOnCheck', label: 'louverOnCheck', bottomMod: 'upperGpuLouver' },
    ]);

    const baseInputs = makeInputs({ profileId: 'louverOffCheck', cpuWatts: 72, gpuWatts: 270 });
    const modInputs = makeInputs({ profileId: 'louverOnCheck', cpuWatts: 72, gpuWatts: 270 });

    const baseline = new B4CFDSolver(baseInputs).equilibrate(baseInputs, 16);
    const modSolver = new B4CFDSolver(modInputs);
    const modded = modSolver.equilibrate(modInputs, 16);

    expect(baseline.bottomMod).toBeUndefined();
    expect(modded.bottomMod).toBe('upperGpuLouver');
    expect(modded.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);
    expect(Math.abs(modded.heatBalance.residualW)).toBeLessThan(0.2);

    expect(baseline.flowsCfm.bottomBypass).toBeGreaterThan(2.5);
    expect(modded.flowsCfm.bottomBypass).toBeLessThan(baseline.flowsCfm.bottomBypass * 0.4);
    expect(modded.diagnostics.bypassPct).toBeLessThan(baseline.diagnostics.bypassPct * 0.4);

    // At the upper fan louver exit (X=245, Y=295, Z=95), flow bends strongly downward (-Y) toward the GPU
    const baseSolver = new B4CFDSolver(baseInputs);
    baseSolver.equilibrate(baseInputs, 16);
    const baseJet = baseSolver.sampleField(245, 295, 95);
    const modJet = modSolver.sampleField(245, 295, 95);
    expect(modJet.vy).toBeLessThan(-0.35);
    expect(modJet.vy).toBeLessThan(baseJet.vy - 0.3);

    // Switching back to unmodded in the same solver restores baseline straight flow
    const switchedBack = modSolver.equilibrate(baseInputs, 6);
    expect(switchedBack.bottomMod).toBeUndefined();
    expect(switchedBack.flowsCfm.bottomBypass).toBeGreaterThan(2.5);
  });

  it('models 12 mm GPU-side spacers above lower and middle P12 Pro Reverse fans with higher GPU plenum pressure and clean switching', () => {
    const base = PROFILES.stable;
    const common = {
      ...base,
      caseLayout: 'verticalAerodeck' as const,
      fanHardware: readFanHardware({
        top: 'lianLiB4StockSlim',
        bottom: 'arcticP12ProReverse',
        aerodeck: 'arcticP12ProPstCo',
      }),
      controls: {
        radiator: { ...base.controls.radiator, curve: 'sp-rad', minPercent: 20 },
        top: { ...base.controls.top, curve: 'sp-top', minPercent: 10 },
        bottom: { ...base.controls.bottom!, curve: 'sp-bot', minPercent: 5 },
        aerodeck: { ...base.controls.bottom!, curve: 'sp-ad', minPercent: 8 },
        pump: { ...base.controls.pump, curve: 'sp-pump', minPercent: 0 },
      },
      curves: [
        { kind: 'flat' as const, name: 'sp-rad', percent: 36 },
        { kind: 'flat' as const, name: 'sp-top', percent: 18 },
        { kind: 'flat' as const, name: 'sp-bot', percent: 28 },
        { kind: 'flat' as const, name: 'sp-ad', percent: 34 },
        { kind: 'flat' as const, name: 'sp-pump', percent: 0 },
      ],
    };
    registerProfiles([
      { ...common, id: 'spacerOffCheck', label: 'spacerOffCheck', bottomMod: 'upperGpuLouver' },
      { ...common, id: 'spacerOnCheck', label: 'spacerOnCheck', bottomMod: 'upperGpuLouver', bottomSpacers: true },
    ]);

    const offInputs = makeInputs({ profileId: 'spacerOffCheck', cpuWatts: 72, gpuWatts: 270 });
    const onInputs = makeInputs({ profileId: 'spacerOnCheck', cpuWatts: 72, gpuWatts: 270 });

    const louverOnly = new B4CFDSolver(offInputs).equilibrate(offInputs, 16);
    const spacerSolver = new B4CFDSolver(onInputs);
    const withSpacers = spacerSolver.equilibrate(onInputs, 16);

    expect(louverOnly.bottomSpacers).toBeUndefined();
    expect(withSpacers.bottomSpacers).toBe(true);
    expect(withSpacers.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);
    expect(Math.abs(withSpacers.heatBalance.residualW)).toBeLessThan(0.2);
    expect(withSpacers.pressuresPa.gpuPlenum).toBeGreaterThan(louverOnly.pressuresPa.gpuPlenum);
    expect(withSpacers.flowsCfm.bottomBypass).toBeLessThan(2.5);

    const switchedOff = spacerSolver.equilibrate(offInputs, 6);
    expect(switchedOff.bottomSpacers).toBeUndefined();
    expect(switchedOff.pressuresPa.gpuPlenum).toBeLessThan(withSpacers.pressuresPa.gpuPlenum);
  });

  it('uses per-hardware acoustic reference (3000 RPM / 44.5 dBA) when arcticP12ProPst is installed on radiator', () => {
    const base = PROFILES.stable;
    const makeTestProfile = (id: string, radHw: 'corsairRs120' | 'arcticP12ProPst') => ({
      ...base,
      id,
      label: id,
      baseProfileId: 'stable',
      caseLayout: 'verticalAerodeck' as const,
      fanHardware: readFanHardware({
        radiator: radHw,
        top: 'lianLiB4StockSlim',
        bottom: 'arcticP12ProReverse',
        aerodeck: 'arcticP12ProPstCo',
      }),
      controls: {
        radiator: { ...base.controls.radiator, curve: `${id}-rad`, minPercent: 5 },
        top: { ...base.controls.top, curve: `${id}-top`, minPercent: 10 },
        bottom: { ...base.controls.bottom!, curve: `${id}-bot`, minPercent: 5 },
        aerodeck: { ...base.controls.bottom!, curve: `${id}-ad`, minPercent: 8 },
        pump: { ...base.controls.pump, curve: `${id}-pump`, minPercent: 0 },
      },
      curves: [
        { kind: 'flat' as const, name: `${id}-rad`, percent: 50 },
        { kind: 'flat' as const, name: `${id}-top`, percent: 10 },
        { kind: 'flat' as const, name: `${id}-bot`, percent: 5 },
        { kind: 'flat' as const, name: `${id}-ad`, percent: 8 },
        { kind: 'flat' as const, name: `${id}-pump`, percent: 0 },
      ],
    });
    registerProfiles([
      makeTestProfile('noiseRs120Rad', 'corsairRs120'),
      makeTestProfile('noiseP12ProRad', 'arcticP12ProPst'),
    ]);
    const mRs = new B4CFDSolver(makeInputs({ profileId: 'noiseRs120Rad' })).equilibrate(makeInputs({ profileId: 'noiseRs120Rad' }), 4);
    const mP12 = new B4CFDSolver(makeInputs({ profileId: 'noiseP12ProRad' })).equilibrate(makeInputs({ profileId: 'noiseP12ProRad' }), 4);
    // At 50% PWM: RS120 is 1048/2100 = 0.50 -> 38.5 + 42*log10(0.5) = 25.86 dBA; P12 Pro PST is 1720/3000 = 0.573 -> 44.5 + 42*log10(0.573) = 34.34 dBA.
    expect(mP12.diagnostics.noiseDba).toBeGreaterThan(mRs.diagnostics.noiseDba + 3);
  });

  it('models GPU-top and PSU-side cable obstruction across horizontal and vertical layouts and benchmark runs', () => {
    for (const profileId of ['alpha4', 'stable200Aerodeck'] as const) {
      const clearInputs = makeInputs({
        profileId,
        cpuWatts: 72,
        gpuWatts: 270,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, cableObstruction: 0 },
      });
      const blockedInputs = makeInputs({
        profileId,
        cpuWatts: 72,
        gpuWatts: 270,
        uncertainties: { ...DEFAULT_UNCERTAINTIES },
      });
      const clear = new B4CFDSolver(clearInputs).equilibrate(clearInputs, 12);
      const blockedSolver = new B4CFDSolver(blockedInputs);
      const blocked = blockedSolver.equilibrate(blockedInputs, 12);

      // Default cableObstruction (1.0) cuts Screen Cooling CFM by ~50-80% while conserving mass and heat.
      const dropRatio = 1 - blocked.flowsCfm.gpuScreenCooling / Math.max(1e-6, clear.flowsCfm.gpuScreenCooling);
      expect(dropRatio).toBeGreaterThan(0.45);
      expect(dropRatio).toBeLessThan(0.85);
      expect(blocked.flowsCfm.balanceErrorCfm).toBeLessThan(0.01);
      expect(Math.abs(blocked.heatBalance.residualW)).toBeLessThan(0.2);

      // Verify solid cable core cell over Screen Cooling, fluid perimeter cutout cell, and PSU-side solid trunk
      if (profileId === 'alpha4') {
        expect(blockedSolver.cellType[cellIndex(28, 10, 8)]).toBe(CELL_SOLID);
        expect(blockedSolver.cellType[cellIndex(26, 10, 4)]).toBe(CELL_AIR);
        expect(blockedSolver.cellType[cellIndex(33, 17, 9)]).toBe(CELL_SOLID);
      } else {
        const vb = blockedSolver.gridBounds;
        expect(blockedSolver.cellType[cellIndex(20, 28, 8, vb.nx, vb.ny)]).toBe(CELL_SOLID);
        expect(blockedSolver.cellType[cellIndex(20, 26, 4, vb.nx, vb.ny)]).toBe(CELL_AIR);
        expect(blockedSolver.cellType[cellIndex(13, 33, 9, vb.nx, vb.ny)]).toBe(CELL_SOLID);
      }
      expect(
        blocked.flowsCfm.gpuSideFins > clear.flowsCfm.gpuSideFins ||
          blocked.physicalTemps.hotspot > clear.physicalTemps.hotspot,
      ).toBe(true);
    }

    const stages: BenchmarkStage[] = [{ workload: 'gaming4k', seconds: 1 }];
    const [benchClear] = runBenchmark(
      { inputs: makeInputs({ profileId: 'alpha4', uncertainties: { ...DEFAULT_UNCERTAINTIES, cableObstruction: 0 } }), profiles: ['alpha4'] },
      () => {},
      stages,
    );
    const [benchBlocked] = runBenchmark(
      { inputs: makeInputs({ profileId: 'alpha4' }), profiles: ['alpha4'] },
      () => {},
      stages,
    );
    expect(benchBlocked.averageScore).not.toBe(benchClear.averageScore);
  });
});
