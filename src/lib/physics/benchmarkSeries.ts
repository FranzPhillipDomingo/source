import { DEFAULT_BANK_HARDWARE, type ChassisFanBank } from '@/lib/fanHardware';
import { RPM_CALIBRATION, interpolateCurve, type CurvePoint, type ProfileDefinition } from '@/lib/fanProfiles';
import type { CFDMetrics } from './cfdSolver';

export const SERIES_MAX_POINTS = 48;

export interface BenchmarkStageSeries {
  t: number[];
  cpu: number[];
  hotspot: number[];
  edge: number[];
  vram: number[];
  ssd: number[];
  dimm: number[];
  coolant: number[];
  caseAir: number[];
  caseShell: number[];
  psu: number[];
  noise: number[];
  rpmRadiator: number[];
  rpmTop: number[];
  rpmBottom: number[];
  rpmAerodeck: number[];
  rpmPump: number[];
  rpmGpu: number[];
  dutyRadiator: number[];
  dutyTop: number[];
  dutyBottom: number[];
  dutyAerodeck: number[];
  dutyPump: number[];
  dutyGpu: number[];
  rejectedW: number[];
  powerW: number[];
  unfilteredCfm: number[];
  netIntake: number[];
  netExhaust: number[];
  backflowCfm: number[];
  bypassPct: number[];
  casePressurePa: number[];
  stagnantHotPct: number[];
  dustRateMgHr: number[];
}

export type BenchmarkSeriesColumn = Exclude<keyof BenchmarkStageSeries, 't'>;

export const BENCHMARK_SERIES_COLUMNS: readonly BenchmarkSeriesColumn[] = [
  'cpu', 'hotspot', 'edge', 'vram', 'ssd', 'dimm', 'coolant', 'caseAir', 'caseShell', 'psu', 'noise',
  'rpmRadiator', 'rpmTop', 'rpmBottom', 'rpmAerodeck', 'rpmPump', 'rpmGpu',
  'dutyRadiator', 'dutyTop', 'dutyBottom', 'dutyAerodeck', 'dutyPump', 'dutyGpu',
  'rejectedW', 'powerW', 'unfilteredCfm', 'netIntake', 'netExhaust', 'backflowCfm', 'bypassPct',
  'casePressurePa', 'stagnantHotPct', 'dustRateMgHr',
];

export interface SeriesPerformanceSample {
  noiseDba: number;
  rejectedW: number;
  powerW: number;
}

export type BenchmarkSeriesCollector = BenchmarkStageSeries;

export function createSeriesCollector(): BenchmarkSeriesCollector {
  return {
    t: [],
    cpu: [], hotspot: [], edge: [], vram: [], ssd: [], dimm: [], coolant: [], caseAir: [], caseShell: [], psu: [], noise: [],
    rpmRadiator: [], rpmTop: [], rpmBottom: [], rpmAerodeck: [], rpmPump: [], rpmGpu: [],
    dutyRadiator: [], dutyTop: [], dutyBottom: [], dutyAerodeck: [], dutyPump: [], dutyGpu: [],
    rejectedW: [], powerW: [], unfilteredCfm: [], netIntake: [], netExhaust: [], backflowCfm: [], bypassPct: [],
    casePressurePa: [], stagnantHotPct: [], dustRateMgHr: [],
  };
}

function rounded(value: number | undefined, decimals: number): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  const scale = 10 ** decimals;
  return Math.round(value * scale) / scale;
}

export function appendSeriesSample(
  series: BenchmarkSeriesCollector,
  sample: CFDMetrics,
  performance: SeriesPerformanceSample,
  t: number,
): void {
  const temps = sample.physicalTemps;
  const diag = sample.diagnostics;
  series.t.push(rounded(t, 3));
  series.cpu.push(rounded(temps.cpu, 1));
  series.hotspot.push(rounded(temps.hotspot, 1));
  series.edge.push(rounded(temps.edge, 1));
  series.vram.push(rounded(temps.vram, 1));
  series.ssd.push(rounded(temps.ssd, 1));
  series.dimm.push(rounded(Math.max(temps.dimm1, temps.dimm3), 1));
  series.coolant.push(rounded(sample.coolantC, 1));
  series.caseAir.push(rounded(diag.meanAirTempC, 1));
  series.caseShell.push(rounded(diag.caseShellTempC, 1));
  series.psu.push(rounded(diag.psuC, 1));
  series.noise.push(rounded(performance.noiseDba, 1));
  series.rpmRadiator.push(rounded(sample.rpms.radiator, 0));
  series.rpmTop.push(rounded(sample.rpms.top, 0));
  series.rpmBottom.push(rounded(sample.rpms.bottom ?? 0, 0));
  series.rpmAerodeck.push(rounded(sample.rpms.aerodeck ?? 0, 0));
  series.rpmPump.push(rounded(sample.rpms.pump, 0));
  series.rpmGpu.push(rounded(sample.rpms.gpu, 0));
  series.dutyRadiator.push(rounded(sample.duties.radiator, 1));
  series.dutyTop.push(rounded(sample.duties.top, 1));
  series.dutyBottom.push(rounded(sample.duties.bottom ?? 0, 1));
  series.dutyAerodeck.push(rounded(sample.duties.aerodeck ?? 0, 1));
  series.dutyPump.push(rounded(sample.duties.pump, 1));
  series.dutyGpu.push(rounded(sample.duties.gpu ?? 0, 1));
  series.rejectedW.push(rounded(performance.rejectedW, 1));
  series.powerW.push(rounded(performance.powerW, 1));
  series.unfilteredCfm.push(rounded(diag.unfilteredIntakeCfm, 1));
  series.netIntake.push(rounded(sample.flowsCfm.netIntake, 1));
  series.netExhaust.push(rounded(sample.flowsCfm.netExhaust, 1));
  series.backflowCfm.push(rounded(diag.backflowCfm, 1));
  series.bypassPct.push(rounded(diag.bypassPct, 1));
  series.casePressurePa.push(rounded(sample.pressuresPa.caseMean, 2));
  series.stagnantHotPct.push(rounded(diag.stagnantHotPct, 1));
  series.dustRateMgHr.push(rounded(diag.dustIngressMgHr, 2));
}

/** Reduces a raw stage series to at most `maxPoints` evenly spaced samples (endpoints preserved). */
export function finalizeSeries(raw: BenchmarkSeriesCollector, maxPoints = SERIES_MAX_POINTS): BenchmarkStageSeries | undefined {
  const n = raw.t.length;
  if (n === 0) return undefined;
  if (n <= maxPoints) {
    const copy = createSeriesCollector();
    for (const col of ['t', ...BENCHMARK_SERIES_COLUMNS] as const) copy[col] = [...raw[col]];
    return copy;
  }
  const out = createSeriesCollector();
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.round((i * (n - 1)) / (maxPoints - 1));
    out.t.push(raw.t[idx]);
    for (const col of BENCHMARK_SERIES_COLUMNS) out[col].push(raw[col][idx]);
  }
  return out;
}

export interface LegacyStageReading {
  seconds: number;
  cpuPeakC: number;
  hotspotPeakC: number;
  edgePeakC: number;
  vramPeakC: number;
  ssdPeakC: number;
  dimmPeakC: number;
  coolantPeakC: number;
  caseAirPeakC?: number;
  caseShellPeakC?: number;
  psuPeakC?: number;
  noiseMeanDba: number;
  bankDutyMean?: Partial<Record<'radiator' | 'top' | 'bottom' | 'aerodeck' | 'pump', number>>;
}

export interface LegacyFanCurves {
  radiator: CurvePoint[];
  top: CurvePoint[];
  bottom: CurvePoint[];
  aerodeck: CurvePoint[];
  pump: CurvePoint[];
}

export function resolveLegacyFanCurves(profile: Pick<ProfileDefinition, 'fanHardware'> | undefined): LegacyFanCurves {
  const chassisCurve = (bank: ChassisFanBank): CurvePoint[] =>
    (profile?.fanHardware?.[bank] ?? DEFAULT_BANK_HARDWARE[bank]).rpmByPwm;
  return {
    radiator: chassisCurve('radiator'),
    top: chassisCurve('top'),
    bottom: chassisCurve('bottom'),
    aerodeck: chassisCurve('aerodeck'),
    pump: RPM_CALIBRATION.pump,
  };
}

function chassisRpm(curve: CurvePoint[], duty: number | undefined): number {
  if (duty === undefined || duty <= 0 || duty < curve[0][0]) return duty === undefined ? NaN : 0;
  return interpolateCurve(curve, duty);
}

/** One stage-level sample from per-stage aggregate readings, used for saved reports without `series`. */
export function buildLegacyStageSeries(reading: LegacyStageReading, curves: LegacyFanCurves): BenchmarkStageSeries {
  const duty = reading.bankDutyMean;
  const pumpDuty = duty?.pump;
  return {
    t: [reading.seconds / 2],
    cpu: [reading.cpuPeakC],
    hotspot: [reading.hotspotPeakC],
    edge: [reading.edgePeakC],
    vram: [reading.vramPeakC],
    ssd: [reading.ssdPeakC],
    dimm: [reading.dimmPeakC],
    coolant: [reading.coolantPeakC],
    caseAir: [reading.caseAirPeakC ?? NaN],
    caseShell: [reading.caseShellPeakC ?? NaN],
    psu: [reading.psuPeakC ?? NaN],
    noise: [reading.noiseMeanDba],
    rpmRadiator: [chassisRpm(curves.radiator, duty?.radiator)],
    rpmTop: [chassisRpm(curves.top, duty?.top)],
    rpmBottom: [chassisRpm(curves.bottom, duty?.bottom)],
    rpmAerodeck: [chassisRpm(curves.aerodeck, duty?.aerodeck)],
    rpmPump: [pumpDuty === undefined ? NaN : interpolateCurve(curves.pump, pumpDuty)],
    rpmGpu: [NaN],
    dutyRadiator: [duty?.radiator ?? NaN],
    dutyTop: [duty?.top ?? NaN],
    dutyBottom: [duty?.bottom ?? NaN],
    dutyAerodeck: [duty?.aerodeck ?? NaN],
    dutyPump: [pumpDuty ?? NaN],
    dutyGpu: [NaN],
    rejectedW: [NaN],
    powerW: [NaN],
    unfilteredCfm: [NaN],
    netIntake: [NaN],
    netExhaust: [NaN],
    backflowCfm: [NaN],
    bypassPct: [NaN],
    casePressurePa: [NaN],
    stagnantHotPct: [NaN],
    dustRateMgHr: [NaN],
  };
}
