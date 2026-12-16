import { describe, expect, it } from 'vitest';
import { interpolateCurve } from '@/lib/fanProfiles';
import { buildBenchmarkReport } from '@/lib/benchmarkHistory';
import { BENCHMARK_SUITES, benchmarkSteps, summarizeBenchmarkProfile, type BenchmarkStage } from './benchmark';
import { DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES, WORKLOAD_PRESETS, type CFDMetrics } from './cfdSolver';
import {
  BENCHMARK_SERIES_COLUMNS,
  SERIES_MAX_POINTS,
  appendSeriesSample,
  buildLegacyStageSeries,
  createSeriesCollector,
  finalizeSeries,
  resolveLegacyFanCurves,
} from './benchmarkSeries';

function makeMetrics(overrides: { cpu?: number; rpmRadiator?: number; noiseDba?: number } = {}): CFDMetrics {
  return {
    simTimeSec: 1.25,
    physicalTemps: {
      cpu: overrides.cpu ?? 60,
      hotspot: 70.14,
      edge: 63.26,
      vram: 66.04,
      ssd: 48.96,
      dimm1: 44.24,
      dimm3: 45.06,
    },
    reportedReadings: {} as CFDMetrics['reportedReadings'],
    coolantC: 38.44,
    duties: { radiator: 24.36, top: 50.04, bottom: 18.5, aerodeck: 30.02, pump: 100, gpu: 0, psu: 0 },
    rpms: {
      radiator: overrides.rpmRadiator ?? 1030.6,
      top: 576.6,
      bottom: 812.2,
      aerodeck: 1400.4,
      pump: 3169,
      gpu: 0,
      psu: 0,
    },
    flowsCfm: {
      radiator: 10, radiatorRear: 0, radiatorMid: 0, radiatorFront: 0, bottom: 12.34, bottomBypass: 1.2,
      aerodeck: 5, top: 20.56, topRear: 0, topCenter: 0, gpuScreenCooling: 0, gpuSideFins: 0,
      rearPassiveBleed: 0, frontPassiveBleed: 0, netIntake: 35.67, netExhaust: 34.89, balanceErrorCfm: 0.78,
    },
    pressuresPa: { caseMean: -0.456, gpuPlenum: 0, topPlenum: 0, hosePocket: 0 },
    maxDivergence: 0.1,
    heatBalance: {} as CFDMetrics['heatBalance'],
    diagnostics: {
      meanAirTempC: 31.24,
      maxAirTempC: 0,
      caseShellTempC: 29.06,
      psuC: 33.44,
      noiseDba: overrides.noiseDba ?? 33.56,
      unfilteredIntakeCfm: 0.42,
      dustIngressMgHr: 1.234,
      filterLoadMgHr: 0,
      stagnantHotPct: 5.26,
      caseAirRiseC: 0,
      soakRateCPerMin: 0,
      gpuIntakeTempC: 0,
      radAirAddedC: 0,
      ssdAirAddedC: 0,
      dimmAirAddedC: 0,
      hosePocketTempC: 0,
      backflowCfm: 0.12,
      bypassPct: 3.34,
      cfmPerWatt: 0,
    },
  } as unknown as CFDMetrics;
}

describe('benchmarkSeries', () => {
  it('appends one rounded value per column on each sample', () => {
    const series = createSeriesCollector();
    appendSeriesSample(series, makeMetrics(), { noiseDba: 33.56, rejectedW: 210.44, powerW: 14.56 }, 1.25);

    expect(series.t).toEqual([1.25]);
    for (const col of BENCHMARK_SERIES_COLUMNS) expect(series[col]).toHaveLength(1);
    expect(series.rpmRadiator[0]).toBe(1031);
    expect(series.cpu[0]).toBe(60);
    expect(series.dimm[0]).toBe(45.1);
    expect(series.hotspot[0]).toBe(70.1);
    expect(series.caseAir[0]).toBe(31.2);
    expect(series.dutyRadiator[0]).toBe(24.4);
    expect(series.noise[0]).toBe(33.6);
    expect(series.rejectedW[0]).toBe(210.4);
    expect(series.casePressurePa[0]).toBe(-0.46);
    expect(series.dustRateMgHr[0]).toBe(1.23);
    expect(series.netIntake[0]).toBe(35.7);
  });

  it('downsamples to SERIES_MAX_POINTS while preserving endpoints and values', () => {
    const raw = createSeriesCollector();
    for (let i = 0; i < 200; i++) {
      appendSeriesSample(raw, makeMetrics({ cpu: 60, rpmRadiator: 1000 }), { noiseDba: 30, rejectedW: 200, powerW: 10 }, i * 0.25);
    }
    const reduced = finalizeSeries(raw);
    expect(reduced).toBeDefined();
    expect(reduced!.t).toHaveLength(SERIES_MAX_POINTS);
    expect(reduced!.t[0]).toBe(raw.t[0]);
    expect(reduced!.t.at(-1)).toBe(raw.t.at(-1));
    for (let i = 1; i < reduced!.t.length; i++) {
      expect(reduced!.t[i]).toBeGreaterThanOrEqual(reduced!.t[i - 1]);
    }
    expect(reduced!.cpu.every((v) => v === 60)).toBe(true);
    expect(reduced!.rpmRadiator.every((v) => v === 1000)).toBe(true);
    expect(reduced!.t.length).toBeLessThan(raw.t.length);
  });

  it('returns undefined for empty series and keeps short series unchanged in length', () => {
    expect(finalizeSeries(createSeriesCollector())).toBeUndefined();
    const raw = createSeriesCollector();
    for (let i = 0; i < 10; i++) {
      appendSeriesSample(raw, makeMetrics(), { noiseDba: 30, rejectedW: 200, powerW: 10 }, i);
    }
    const kept = finalizeSeries(raw);
    expect(kept).toBeDefined();
    expect(kept!.t).toHaveLength(10);
  });

  it('builds legacy stage-level estimates from per-stage readings and fan curves', () => {
    const curves = resolveLegacyFanCurves(undefined);
    const reading = {
      seconds: 20,
      cpuPeakC: 71.5,
      hotspotPeakC: 78.25,
      edgePeakC: 66.5,
      vramPeakC: 70.5,
      ssdPeakC: 49.5,
      dimmPeakC: 46.5,
      coolantPeakC: 41.5,
      caseAirPeakC: 33.5,
      caseShellPeakC: 30.5,
      psuPeakC: 34.5,
      noiseMeanDba: 33.5,
      bankDutyMean: { radiator: 24, top: 50, bottom: 18, aerodeck: 30, pump: 100 },
    };
    const series = buildLegacyStageSeries(reading, curves);
    expect(series.t).toEqual([10]);
    expect(series.cpu[0]).toBe(71.5);
    expect(series.hotspot[0]).toBe(78.25);
    expect(series.noise[0]).toBe(33.5);
    expect(series.rpmRadiator[0]).toBeCloseTo(interpolateCurve(curves.radiator, 24), 5);
    expect(series.rpmPump[0]).toBeCloseTo(interpolateCurve(curves.pump, 100), 5);
    expect(series.rpmTop[0]).toBeCloseTo(interpolateCurve(curves.top, 50), 5);
    expect(series.dutyRadiator[0]).toBe(24);
    expect(series.unfilteredCfm[0]).toBeNaN();
    expect(series.rpmGpu[0]).toBeNaN();

    const sparse = buildLegacyStageSeries({ ...reading, bankDutyMean: undefined }, curves);
    expect(sparse.rpmRadiator[0]).toBeNaN();
    expect(sparse.dutyRadiator[0]).toBeNaN();
  });

  it('records per-stage series in benchmark results and strips it from report stage telemetry', () => {
    const stages: BenchmarkStage[] = [{ workload: 'gaming', seconds: 2, category: 'gaming' }];
    const inputs = {
      profileId: 'stable' as const,
      ambientC: 25,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const steps = benchmarkSteps({ inputs, profiles: ['stable'] }, stages);
    let next = steps.next();
    while (!next.done) next = steps.next();
    const [result] = next.value;
    const series = result.readings[0].series;
    expect(series).toBeDefined();
    expect(series!.t.length).toBeGreaterThan(1);
    expect(series!.t.length).toBeLessThanOrEqual(SERIES_MAX_POINTS);
    for (const col of BENCHMARK_SERIES_COLUMNS) expect(series![col].length).toBe(series!.t.length);
    expect(series!.t[0]).toBeGreaterThan(0);
    expect(series!.t.at(-1)).toBeGreaterThan(series!.t[0]);
    expect(series!.rpmRadiator.some((v) => v > 0)).toBe(true);

    const report = buildBenchmarkReport({
      results: [result],
      suiteId: 'full',
      inputs,
      speed: 'instant',
      wallMs: null,
      fromCache: false,
      profileName: () => 'Stable',
      stages,
    });
    expect(report.results[0].readings[0].series).toBeDefined();
    expect('series' in report.profiles[0].stages[0].telemetry).toBe(false);
  });

  it('keeps series aligned when scenario slices are assembled into a profile result', () => {
    const stages = BENCHMARK_SUITES.full.stages.slice(0, 4);
    const sliced = stages.map((stage) => ({ ...stage, seconds: 0.5, simulatedSampleSeconds: undefined }));
    const inputs = {
      profileId: 'stable' as const,
      ambientC: 25,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const assembled = new Array(sliced.length);
    for (let i = 0; i < sliced.length; i++) {
      const steps = benchmarkSteps({ inputs, profiles: ['stable'], stageRange: [i, i + 1] }, sliced);
      let next = steps.next();
      while (!next.done) next = steps.next();
      assembled[i] = next.value[0].readings[0];
    }
    const merged = summarizeBenchmarkProfile('stable', assembled, sliced);
    merged.readings.forEach((reading, index) => {
      expect(reading.series).toBeDefined();
      expect(reading.series!.t.length).toBeGreaterThan(0);
      expect(reading.series!.t.at(-1)).toBeCloseTo(sliced[index].seconds, 3);
    });
  });
});
