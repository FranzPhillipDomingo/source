import {
  CONTROL_KEYS,
  RPM_CALIBRATION,
  registerProfiles,
  type ControlKey,
  type ProfileDefinition,
} from '@/lib/fanProfiles';
import type { BenchmarkSpeed } from './benchmark';
import {
  B4CFDSolver,
  WORKLOAD_PRESETS,
  type CFDMetrics,
  type SimulationInputs,
  type WorkloadPresetId,
} from './cfdSolver';
import {
  coolingPerformance,
  resolveThermalLimits,
  type CoolingScoringOptions,
  type ScoreSubScores,
  type ThermalLimitsInput,
} from './coolingComparison';

export const AUTO_TUNE_SWEEP_WORKLOADS: readonly WorkloadPresetId[] = ['gaming', 'combined'];

export type AutoTuneGoalId = 'balanced' | 'coolEfficient' | 'cooling' | 'efficiency' | 'quiet';

export interface RpmSweepPoint {
  duty: number;
  rpm: number;
  duties: Partial<Record<ControlKey, number>>;
  rpms: Partial<Record<ControlKey | 'gpu', number>>;
  temps: {
    cpu: number;
    hotspot: number;
    edge: number;
    vram: number;
    ssd: number;
    dimm1: number;
    dimm3: number;
    coolant: number;
    caseAir: number;
    caseShell: number;
  };
  noiseDba: number;
  powerW: number;
  wattsPerWatt?: number | null;
  negativePressurePa: number;
  backflowCfm: number;
  unfilteredIntakeCfm: number;
  stagnantHotPct: number;
  minHeadroomC: number;
  score: number;
  subScores: ScoreSubScores;
  seriesInterference: boolean;
}

export interface RpmSweepStepMetrics {
  fromDuty: number;
  toDuty: number;
  fromRpm: number;
  toRpm: number;
  deltaRpm: number;
  deltaTempC: number;
  deltaDba: number;
  deltaWatts: number;
  deltaScore: number;
  tempDropPer100Rpm: number;
  tempDropPerDba: number;
  tempDropPerWatt: number;
  focusHeadroomBeforeC: number;
  negPressureOnset: boolean;
  backflowOnset: boolean;
  seriesInterferenceOnset: boolean;
  isBadDiminishingReturn: boolean;
  reason: string;
}

export interface BankWorkloadSweep {
  bank: ControlKey;
  workload: WorkloadPresetId;
  baselineDuty: number;
  points: RpmSweepPoint[];
  steps: RpmSweepStepMetrics[];
  kneeIndex: number;
  kneeDuty: number;
  kneeRpm: number;
  optimalIndex: number;
  optimalDuty: number;
  optimalRpm: number;
  optimalScore: number;
  baselineFocusTempC: number;
  hasBadDiminishingReturns: boolean;
  exceedsKnee: boolean;
  summary: string;
}

export interface BankRpmAnalysis {
  bank: ControlKey;
  label: string;
  fanModelName: string;
  gamingSweep: BankWorkloadSweep | null;
  combinedSweep: BankWorkloadSweep | null;
  gamingKneeDuty: number;
  gamingKneeRpm: number;
  combinedKneeDuty: number;
  combinedKneeRpm: number;
  gamingOptimalDuty: number;
  gamingOptimalRpm: number;
  combinedOptimalDuty: number;
  combinedOptimalRpm: number;
  recommendedCeilingDuty: number;
  recommendedTargetDuty: number;
  sweetSpotDeltaDuty: number;
  profileGamingDuty: number;
  profileCombinedDuty: number;
  profileMaxDuty: number;
  badDiminishingReturns: boolean;
  profileExceedsKnee: boolean;
  status: 'excessive' | 'knee-detected' | 'healthy';
  verdict: string;
}

export interface RpmSweepSummary {
  workloads: WorkloadPresetId[];
  baseDutiesByWorkload: Partial<Record<WorkloadPresetId, Partial<Record<ControlKey, number>>>>;
  banks: BankRpmAnalysis[];
}

export interface RpmSweepRequest {
  kind: 'rpmSweep';
  jobId: string;
  inputs: SimulationInputs;
  profile: ProfileDefinition;
  workload: WorkloadPresetId;
  bank: ControlKey | null;
  duties: number[];
  baseDuties?: Partial<Record<ControlKey, number>>;
  speed?: BenchmarkSpeed;
  useGpu?: boolean;
  gpuPort?: MessagePort;
  ignoreEfficiency?: boolean;
  thermalLimits?: ThermalLimitsInput;
  workerDuty?: number;
  workerCount?: number;
}

export type RpmSweepWorkerMessage =
  | { kind: 'rpmSweepProgress'; jobId: string; completed: number; total: number; point?: RpmSweepPoint; nextDuty?: number }
  | { kind: 'rpmSweepResult'; jobId: string; bank: ControlKey | null; workload: WorkloadPresetId; points: RpmSweepPoint[] }
  | { kind: 'backend'; backend: 'gpu' | 'cpu' }
  | { kind: 'error'; message: string };

const BANK_LABELS: Record<ControlKey, string> = {
  radiator: 'Radiator Fans',
  top: 'Top / Back Exhaust',
  bottom: 'Bottom / Inner Front',
  aerodeck: 'Vertical AeroDeck',
  pump: 'AIO Pump',
};

const DEFAULT_FAN_NAMES: Record<ControlKey, string> = {
  radiator: 'Corsair RS120 (3x)',
  top: 'Lian Li B4 Slim (2x)',
  bottom: 'ARCTIC P12 Pro Reverse (3x)',
  aerodeck: 'ARCTIC P12 Pro PST CO (3x)',
  pump: 'Corsair Nautilus 360 RS Pump',
};

function minSpinningPwm(profile: ProfileDefinition, bank: ControlKey): number {
  if (bank === 'pump') return 0;
  const hw = profile.fanHardware?.[bank];
  if (hw && hw.rpmByPwm.length > 0) return hw.rpmByPwm[0][0];
  const cal = RPM_CALIBRATION[bank === 'aerodeck' ? 'aerodeck' : bank];
  const firstSpin = cal.find(([, rpm]) => rpm > 0);
  return firstSpin ? firstSpin[0] : 10;
}

export function buildBankSweepDuties(
  profile: ProfileDefinition,
  bank: ControlKey,
  baselineDuty?: number,
): number[] {
  const control = profile.controls[bank];
  if (!control) return [];
  if (bank === 'pump') {
    const set = new Set<number>([0, 25, 45, 65, 75, 85, 95, 100]);
    if (baselineDuty !== undefined && Number.isFinite(baselineDuty)) {
      const clamped = Math.round(Math.max(0, Math.min(100, baselineDuty)));
      if (![...set].some((d) => Math.abs(d - clamped) < 3)) {
        set.add(clamped);
      }
    }
    return [...set].sort((a, b) => a - b);
  }
  const floor = Math.min(100, Math.max(control.minPercent, minSpinningPwm(profile, bank)));
  const set = new Set<number>([floor, 100]);
  for (let d = Math.ceil(floor / 10) * 10; d < 100; d += 10) {
    if (d >= floor) set.add(d);
  }
  if (baselineDuty !== undefined && Number.isFinite(baselineDuty)) {
    const rounded = Math.round(baselineDuty);
    if (rounded >= floor && rounded <= 100 && ![...set].some((d) => Math.abs(d - rounded) < 3)) {
      set.add(rounded);
    }
  }
  return [...set].sort((a, b) => a - b);
}

export function bankFocusTemp(bank: ControlKey, temps: RpmSweepPoint['temps']): number {
  switch (bank) {
    case 'radiator':
    case 'pump':
      return 0.65 * temps.cpu + 0.25 * temps.coolant + 0.1 * temps.ssd;
    case 'bottom':
    case 'aerodeck':
      return 0.45 * temps.hotspot + 0.25 * temps.edge + 0.2 * temps.vram + 0.1 * temps.ssd;
    case 'top':
      return (
        0.3 * temps.ssd +
        0.25 * temps.hotspot +
        0.2 * temps.cpu +
        0.15 * Math.max(temps.dimm1, temps.dimm3) +
        0.1 * temps.caseAir
      );
  }
}

export function bankFocusHeadroomC(
  bank: ControlKey,
  temps: Pick<RpmSweepPoint['temps'], 'cpu' | 'hotspot' | 'edge' | 'vram' | 'ssd' | 'dimm1' | 'dimm3' | 'coolant'>,
  thermalLimits?: ThermalLimitsInput,
): number {
  const limits = resolveThermalLimits(thermalLimits);
  switch (bank) {
    case 'radiator':
    case 'pump':
      return Math.min(limits.cpu - temps.cpu, limits.coolant - temps.coolant);
    case 'bottom':
    case 'aerodeck':
      return Math.min(limits.hotspot - temps.hotspot, limits.edge - temps.edge, limits.vram - temps.vram, limits.ssd - temps.ssd);
    case 'top':
      return Math.min(
        limits.cpu - temps.cpu,
        limits.hotspot - temps.hotspot,
        limits.edge - temps.edge,
        limits.vram - temps.vram,
        limits.ssd - temps.ssd,
        limits.dimm1 - temps.dimm1,
        limits.dimm3 - temps.dimm3,
      );
  }
}

function toSweepPoint(
  profile: ProfileDefinition,
  metrics: CFDMetrics,
  ambientC: number,
  bank: ControlKey | null,
  duty: number,
  faults: SimulationInputs['faults'],
  scoringOptions?: CoolingScoringOptions,
): RpmSweepPoint {
  const perf = coolingPerformance(metrics, ambientC, faults, scoringOptions);
  const effectiveBank = bank ?? 'radiator';
  const duties: Partial<Record<ControlKey, number>> = {};
  for (const key of CONTROL_KEYS) {
    if (metrics.duties[key] !== undefined) duties[key] = metrics.duties[key];
  }
  const rpms: Partial<Record<ControlKey | 'gpu', number>> = {
    radiator: metrics.rpms.radiator,
    top: metrics.rpms.top,
    pump: metrics.rpms.pump,
    gpu: metrics.rpms.gpu,
    ...(metrics.rpms.bottom !== undefined ? { bottom: metrics.rpms.bottom } : {}),
    ...(metrics.rpms.aerodeck !== undefined ? { aerodeck: metrics.rpms.aerodeck } : {}),
  };
  const seriesInterference =
    profile.caseLayout === 'verticalAerodeck' &&
    metrics.rpms.bottom !== undefined &&
    metrics.rpms.aerodeck !== undefined &&
    metrics.rpms.bottom > metrics.rpms.aerodeck - 50;

  return {
    duty: bank === null ? (metrics.duties.radiator ?? duty) : duty,
    rpm: metrics.rpms[effectiveBank] ?? 0,
    duties,
    rpms,
    temps: {
      cpu: metrics.physicalTemps.cpu,
      hotspot: metrics.physicalTemps.hotspot,
      edge: metrics.physicalTemps.edge,
      vram: metrics.physicalTemps.vram,
      ssd: metrics.physicalTemps.ssd,
      dimm1: metrics.physicalTemps.dimm1,
      dimm3: metrics.physicalTemps.dimm3,
      coolant: metrics.coolantC,
      caseAir: metrics.diagnostics.meanAirTempC,
      caseShell: metrics.diagnostics.caseShellTempC,
    },
    noiseDba: metrics.diagnostics.noiseDba,
    powerW: perf.powerW,
    wattsPerWatt: perf.wattsPerWatt,
    negativePressurePa: metrics.diagnostics.negativePressurePa,
    backflowCfm: metrics.diagnostics.backflowCfm,
    unfilteredIntakeCfm: metrics.diagnostics.unfilteredIntakeCfm,
    stagnantHotPct: metrics.diagnostics.stagnantHotPct,
    minHeadroomC: perf.headroomC,
    score: perf.score,
    subScores: perf.subScores,
    seriesInterference,
  };
}

export async function runRpmSweepPoint(
  solver: B4CFDSolver,
  profile: ProfileDefinition,
  inputs: SimulationInputs,
  workload: WorkloadPresetId,
  bank: ControlKey | null,
  duty: number,
  baseDuties?: Partial<Record<ControlKey, number>>,
  useGpu = false,
  scoringOptions?: CoolingScoringOptions,
  yieldSlice?: () => Promise<void>,
): Promise<RpmSweepPoint> {
  registerProfiles([profile]);
  const preset = WORKLOAD_PRESETS[workload];
  let manualFans: SimulationInputs['manualFans'];
  if (bank !== null) {
    const channels: Partial<Record<ControlKey, number>> = {};
    for (const key of CONTROL_KEYS) {
      if (!profile.controls[key]) continue;
      if (key === bank) channels[key] = duty;
      else if (baseDuties?.[key] !== undefined) channels[key] = baseDuties[key];
    }
    manualFans = { channels };
  }

  const simInputs: SimulationInputs = {
    ...inputs,
    profileId: profile.id,
    cpuWatts: preset.cpuWatts,
    gpuWatts: preset.gpuWatts,
    manualFans,
  };

  solver.reset(simInputs.ambientC, simInputs);
  for (let i = 0; i < 8; i++) {
    if (useGpu) await solver.stepAsync(simInputs, 1, { steadyFan: true, fluidSubsteps: 4 });
    else solver.step(simInputs, 1, { steadyFan: true, fluidSubsteps: 4 });
    if (yieldSlice) await yieldSlice();
  }
  for (let i = 0; i < 3; i++) {
    if (useGpu) await solver.stepThermalMacroAsync(simInputs, 30, 2);
    else solver.stepThermalMacro(simInputs, 30, 2);
    if (yieldSlice) await yieldSlice();
  }
  let metrics = solver.getMetrics();
  for (let i = 0; i < 4; i++) {
    metrics = useGpu
      ? await solver.stepAsync(simInputs, 1, { steadyFan: true, fluidSubsteps: 2 })
      : solver.step(simInputs, 1, { steadyFan: true, fluidSubsteps: 2 });
    if (yieldSlice) await yieldSlice();
  }
  return toSweepPoint(profile, metrics, simInputs.ambientC, bank, duty, simInputs.faults, scoringOptions);
}

export function analyzeBankWorkloadSweep(
  bank: ControlKey,
  workload: WorkloadPresetId,
  points: readonly RpmSweepPoint[],
  baselineDuty: number,
  goal: AutoTuneGoalId = 'balanced',
  options?: { ignoreEfficiency?: boolean; thermalLimits?: ThermalLimitsInput },
): BankWorkloadSweep {
  if (points.length === 0) {
    return {
      bank,
      workload,
      baselineDuty,
      points: [],
      steps: [],
      kneeIndex: 0,
      kneeDuty: baselineDuty,
      kneeRpm: 0,
      optimalIndex: 0,
      optimalDuty: baselineDuty,
      optimalRpm: 0,
      optimalScore: 0,
      baselineFocusTempC: 0,
      hasBadDiminishingReturns: false,
      exceedsKnee: false,
      summary: 'No sweep points.',
    };
  }

  const sorted = [...points].sort((a, b) => a.duty - b.duty);
  const steps: RpmSweepStepMetrics[] = [];
  const rpmPer100Threshold = bank === 'pump' ? 0.12 : 0.18;

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const deltaRpm = Math.max(0, curr.rpm - prev.rpm);
    const deltaTempC = bankFocusTemp(bank, prev.temps) - bankFocusTemp(bank, curr.temps);
    const deltaDba = curr.noiseDba - prev.noiseDba;
    const deltaWatts = curr.powerW - prev.powerW;
    const deltaScore = curr.score - prev.score;
    const tempDropPer100Rpm = deltaRpm > 5 ? (deltaTempC / deltaRpm) * 100 : 0;
    const tempDropPerDba = deltaDba > 0.05 ? deltaTempC / deltaDba : deltaTempC > 0 ? 10 : 0;
    const tempDropPerWatt = deltaWatts > 0.05 ? deltaTempC / deltaWatts : deltaTempC > 0 ? 10 : 0;
    const focusHeadroomBeforeC = bankFocusHeadroomC(bank, prev.temps, options?.thermalLimits);

    const negPressureOnset = prev.negativePressurePa <= 0.02 && curr.negativePressurePa > 0.02;
    const backflowOnset = prev.backflowCfm <= 0.35 && curr.backflowCfm > 0.35;
    const seriesInterferenceOnset = !prev.seriesInterference && curr.seriesInterference;

    const dutySpan = Math.max(1, curr.duty - prev.duty);
    const flatCooling = deltaTempC <= 0.02 && (dutySpan >= 5 || tempDropPer100Rpm < 0.04);
    const poorMarginalGain =
      tempDropPer100Rpm < rpmPer100Threshold && (deltaScore < 0 || tempDropPerWatt < 0.25);
    const aeroFault = (negPressureOnset || backflowOnset || seriesInterferenceOnset) && deltaScore < 0;

    const isBadDiminishingReturn =
      !options?.ignoreEfficiency && focusHeadroomBeforeC >= 4 && (flatCooling || poorMarginalGain || aeroFault);

    let reason = 'Productive cooling gain';
    if (focusHeadroomBeforeC < 4) {
      reason = 'Protected: tight thermal margin (< 4 °C)';
    } else if (aeroFault) {
      reason = negPressureOnset
        ? 'Negative pressure onset'
        : backflowOnset
          ? 'Fan backflow onset'
          : 'Series intake interference';
    } else if (flatCooling) {
      reason = 'Flat cooling plateau (<= 0.02 °C drop)';
    } else if (poorMarginalGain) {
      reason = `Low marginal gain (${tempDropPer100Rpm.toFixed(2)} °C/100 RPM)`;
    }

    steps.push({
      fromDuty: prev.duty,
      toDuty: curr.duty,
      fromRpm: prev.rpm,
      toRpm: curr.rpm,
      deltaRpm,
      deltaTempC,
      deltaDba,
      deltaWatts,
      deltaScore,
      tempDropPer100Rpm,
      tempDropPerDba,
      tempDropPerWatt,
      focusHeadroomBeforeC,
      negPressureOnset,
      backflowOnset,
      seriesInterferenceOnset,
      isBadDiminishingReturn,
      reason,
    });
  }

  let kneeIndex = sorted.length - 1;
  if (!options?.ignoreEfficiency) {
    const aeroIdx = steps.findIndex(
      (s) =>
        s.focusHeadroomBeforeC >= 4 &&
        s.deltaScore < 0 &&
        (s.negPressureOnset || s.backflowOnset || s.seriesInterferenceOnset),
    );
    if (aeroIdx >= 0) {
      kneeIndex = aeroIdx;
    } else {
      let foundConsecutive = false;
      for (let i = 0; i < steps.length - 1; i++) {
        if (steps[i].isBadDiminishingReturn && steps[i + 1].isBadDiminishingReturn) {
          kneeIndex = i;
          foundConsecutive = true;
          break;
        }
      }
      if (!foundConsecutive && steps.length > 0 && steps[steps.length - 1].isBadDiminishingReturn) {
        kneeIndex = sorted.length - 2;
      }
    }
  }

  const kneePoint = sorted[kneeIndex];

  // Goal-aware sweet spot: prefer safe headroom + clean airflow, then optimize for the selected tuning priority.
  const focusTemps = sorted.map((p) => bankFocusTemp(bank, p.temps));
  const allIndices = sorted.map((_, idx) => idx);
  const tierA = allIndices.filter(
    (idx) =>
      sorted[idx].minHeadroomC >= 2 &&
      !sorted[idx].seriesInterference &&
      sorted[idx].negativePressurePa <= 0.02,
  );
  const tierB = allIndices.filter((idx) => sorted[idx].minHeadroomC >= 0);
  const candidateIndices = tierA.length > 0 ? tierA : tierB.length > 0 ? tierB : allIndices;

  let optimalIndex = candidateIndices[0] ?? 0;
  if (options?.ignoreEfficiency) {
    const safePool = tierB.length > 0 ? tierB : allIndices;
    if (goal === 'cooling') {
      const minFocusT = Math.min(...safePool.map((idx) => focusTemps[idx]));
      const nearMin = safePool.filter((idx) => focusTemps[idx] <= minFocusT + 0.05);
      nearMin.sort(
        (a, b) =>
          sorted[b].score - sorted[a].score ||
          sorted[b].minHeadroomC - sorted[a].minHeadroomC ||
          sorted[b].duty - sorted[a].duty,
      );
      optimalIndex = nearMin[0] ?? optimalIndex;
    } else {
      const maxScore = Math.max(...safePool.map((idx) => sorted[idx].score));
      const nearMax = safePool.filter((idx) => sorted[idx].score >= maxScore - 0.05);
      nearMax.sort(
        (a, b) =>
          focusTemps[a] - focusTemps[b] ||
          sorted[b].minHeadroomC - sorted[a].minHeadroomC ||
          sorted[b].duty - sorted[a].duty,
      );
      optimalIndex = nearMax[0] ?? optimalIndex;
    }
  } else if (goal === 'coolEfficient') {
    const kneePool = candidateIndices.filter((idx) => idx <= kneeIndex);
    const pool = kneePool.length > 0 ? kneePool : candidateIndices;
    const minFocusT = Math.min(...pool.map((idx) => focusTemps[idx]));
    const nearCoolest = pool.filter((idx) => focusTemps[idx] <= minFocusT + 0.15);
    nearCoolest.sort(
      (a, b) =>
        sorted[a].duty - sorted[b].duty ||
        sorted[a].powerW - sorted[b].powerW ||
        sorted[b].score - sorted[a].score,
    );
    optimalIndex = nearCoolest[0] ?? optimalIndex;
  } else if (goal === 'cooling') {
    const minFocusT = Math.min(...candidateIndices.map((idx) => focusTemps[idx]));
    const nearMin = candidateIndices.filter((idx) => focusTemps[idx] <= minFocusT + 0.08);
    nearMin.sort((a, b) => sorted[a].duty - sorted[b].duty || sorted[b].score - sorted[a].score);
    optimalIndex = nearMin[0] ?? optimalIndex;
  } else if (goal === 'efficiency') {
    const kneePool = candidateIndices.filter((idx) => idx <= kneeIndex);
    const margin5 = kneePool.filter((idx) => sorted[idx].minHeadroomC >= 5);
    const margin4 = kneePool.filter((idx) => sorted[idx].minHeadroomC >= 4);
    const pool = margin5.length > 0 ? margin5 : margin4.length > 0 ? margin4 : kneePool.length > 0 ? kneePool : candidateIndices;
    const effScore = (idx: number) =>
      sorted[idx].score +
      0.25 * sorted[idx].subScores.acousticPower -
      0.55 * sorted[idx].powerW +
      (sorted[idx].wattsPerWatt != null ? 0.08 * Math.min(80, sorted[idx].wattsPerWatt!) : 0);
    const maxEffScore = Math.max(...pool.map(effScore));
    const nearEff = pool.filter((idx) => effScore(idx) >= maxEffScore - 0.15);
    nearEff.sort(
      (a, b) =>
        sorted[a].powerW - sorted[b].powerW ||
        sorted[a].duty - sorted[b].duty ||
        sorted[b].score - sorted[a].score,
    );
    optimalIndex = nearEff[0] ?? optimalIndex;
  } else if (goal === 'quiet') {
    const kneePool = candidateIndices.filter((idx) => idx <= kneeIndex);
    const margin6 = kneePool.filter((idx) => sorted[idx].minHeadroomC >= 6);
    const margin4 = kneePool.filter((idx) => sorted[idx].minHeadroomC >= 4);
    const pool = margin6.length > 0 ? margin6 : margin4.length > 0 ? margin4 : kneePool.length > 0 ? kneePool : candidateIndices;
    const minNoise = Math.min(...pool.map((idx) => sorted[idx].noiseDba));
    const nearQuiet = pool.filter((idx) => sorted[idx].noiseDba <= minNoise + 0.3);
    nearQuiet.sort((a, b) => sorted[b].score - sorted[a].score || sorted[a].duty - sorted[b].duty);
    optimalIndex = nearQuiet[0] ?? optimalIndex;
  } else {
    const maxTierScore = Math.max(...candidateIndices.map((idx) => sorted[idx].score));
    const nearMax = candidateIndices.filter((idx) => sorted[idx].score >= maxTierScore - 0.05);
    nearMax.sort((a, b) => sorted[a].duty - sorted[b].duty || sorted[a].noiseDba - sorted[b].noiseDba || sorted[b].score - sorted[a].score);
    optimalIndex = nearMax[0] ?? optimalIndex;
  }
  const optimalPoint = sorted[optimalIndex];

  let baselineFocusTempC = bankFocusTemp(bank, sorted[0].temps);
  if (baselineDuty >= sorted[sorted.length - 1].duty) {
    baselineFocusTempC = bankFocusTemp(bank, sorted[sorted.length - 1].temps);
  } else if (baselineDuty > sorted[0].duty) {
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].duty >= baselineDuty) {
        const d0 = sorted[i - 1].duty;
        const d1 = sorted[i].duty;
        const t0 = bankFocusTemp(bank, sorted[i - 1].temps);
        const t1 = bankFocusTemp(bank, sorted[i].temps);
        const frac = d1 > d0 ? (baselineDuty - d0) / (d1 - d0) : 0;
        baselineFocusTempC = t0 + (t1 - t0) * frac;
        break;
      }
    }
  }

  const hasBadDiminishingReturns = !options?.ignoreEfficiency && steps.some((s) => s.isBadDiminishingReturn);
  const exceedsKnee = hasBadDiminishingReturns && baselineDuty > kneePoint.duty + 2;
  const summary = options?.ignoreEfficiency
    ? `All-RPM mode: target ${optimalPoint.duty}% (${Math.round(optimalPoint.rpm)} RPM), efficiency/knee limits disabled`
    : hasBadDiminishingReturns
      ? `Sweet spot ${optimalPoint.duty}% (${Math.round(optimalPoint.rpm)} RPM), knee ${kneePoint.duty}% (${Math.round(kneePoint.rpm)} RPM) — ${steps[kneeIndex]?.reason ?? 'diminishing returns above this'}`
      : `Sweet spot ${optimalPoint.duty}% (${Math.round(optimalPoint.rpm)} RPM), healthy up to ${kneePoint.duty}%`;

  return {
    bank,
    workload,
    baselineDuty,
    points: sorted,
    steps,
    kneeIndex,
    kneeDuty: kneePoint.duty,
    kneeRpm: kneePoint.rpm,
    optimalIndex,
    optimalDuty: optimalPoint.duty,
    optimalRpm: optimalPoint.rpm,
    optimalScore: optimalPoint.score,
    baselineFocusTempC,
    hasBadDiminishingReturns,
    exceedsKnee,
    summary,
  };
}

export function analyzeRpmSweep(
  profile: ProfileDefinition,
  sweeps: readonly BankWorkloadSweep[],
  baseDutiesByWorkload: RpmSweepSummary['baseDutiesByWorkload'],
  goal: AutoTuneGoalId = 'balanced',
  options?: { ignoreEfficiency?: boolean },
): RpmSweepSummary {
  const banks: BankRpmAnalysis[] = [];
  for (const bank of CONTROL_KEYS) {
    if (!profile.controls[bank]) continue;
    const gamingSweep = sweeps.find((s) => s.bank === bank && s.workload === 'gaming') ?? null;
    const combinedSweep = sweeps.find((s) => s.bank === bank && s.workload === 'combined') ?? null;
    const profileGamingDuty = baseDutiesByWorkload.gaming?.[bank] ?? 0;
    const profileCombinedDuty = baseDutiesByWorkload.combined?.[bank] ?? 0;
    const profileMaxDuty = Math.max(profileGamingDuty, profileCombinedDuty);
    const gamingKneeDuty = gamingSweep?.kneeDuty ?? 100;
    const gamingKneeRpm = gamingSweep?.kneeRpm ?? 0;
    const combinedKneeDuty = combinedSweep?.kneeDuty ?? 100;
    const combinedKneeRpm = combinedSweep?.kneeRpm ?? 0;
    const gamingOptimalDuty = gamingSweep?.optimalDuty ?? profileGamingDuty;
    const gamingOptimalRpm = gamingSweep?.optimalRpm ?? 0;
    const combinedOptimalDuty = combinedSweep?.optimalDuty ?? profileCombinedDuty;
    const combinedOptimalRpm = combinedSweep?.optimalRpm ?? 0;
    const recommendedCeilingDuty = options?.ignoreEfficiency ? 100 : (combinedSweep ? combinedKneeDuty : gamingKneeDuty);
    const badDiminishingReturns = options?.ignoreEfficiency
      ? false
      : Boolean(gamingSweep?.hasBadDiminishingReturns || combinedSweep?.hasBadDiminishingReturns);
    const rawTargetDuty = combinedSweep ? combinedOptimalDuty : gamingOptimalDuty;
    const recommendedTargetDuty =
      !options?.ignoreEfficiency && badDiminishingReturns && goal !== 'cooling'
        ? Math.min(rawTargetDuty, recommendedCeilingDuty)
        : rawTargetDuty;
    const sweetSpotDeltaDuty = profileMaxDuty - recommendedTargetDuty;
    const profileExceedsKnee = options?.ignoreEfficiency
      ? false
      : Boolean(gamingSweep?.exceedsKnee || combinedSweep?.exceedsKnee);

    const status: BankRpmAnalysis['status'] = profileExceedsKnee
      ? 'excessive'
      : badDiminishingReturns
        ? 'knee-detected'
        : 'healthy';

    const badStep = gamingSweep?.steps.find((s) => s.isBadDiminishingReturn) ?? combinedSweep?.steps.find((s) => s.isBadDiminishingReturn);
    const marginalDetail = badStep
      ? ` (${badStep.tempDropPer100Rpm.toFixed(2)} °C/100 RPM, +${badStep.deltaDba.toFixed(1)} dBA, +${badStep.deltaWatts.toFixed(1)} W)`
      : '';

    const verdict = options?.ignoreEfficiency
      ? `All-RPM mode: target ~${gamingOptimalDuty}% gaming / ${combinedOptimalDuty}% combined (efficiency & knee limits disabled).`
      : profileExceedsKnee
        ? `Baseline (${Math.round(profileMaxDuty)}%) exceeds knee (${gamingKneeDuty}% gaming / ${combinedKneeDuty}% combined); sweet spot ~${recommendedTargetDuty}%${marginalDetail}.`
        : badDiminishingReturns
          ? `Sweet spot ~${gamingOptimalDuty}% gaming / ${combinedOptimalDuty}% combined; knee at ${gamingKneeDuty}% / ${combinedKneeDuty}%${marginalDetail}.`
          : `Sweet spot ~${gamingOptimalDuty}% gaming / ${combinedOptimalDuty}% combined; healthy up to 100%.`;

    banks.push({
      bank,
      label: BANK_LABELS[bank],
      fanModelName: bank === 'pump' ? DEFAULT_FAN_NAMES.pump : (profile.fanHardware?.[bank]?.name ?? DEFAULT_FAN_NAMES[bank]),
      gamingSweep,
      combinedSweep,
      gamingKneeDuty,
      gamingKneeRpm,
      combinedKneeDuty,
      combinedKneeRpm,
      gamingOptimalDuty,
      gamingOptimalRpm,
      combinedOptimalDuty,
      combinedOptimalRpm,
      recommendedCeilingDuty,
      recommendedTargetDuty,
      sweetSpotDeltaDuty,
      profileGamingDuty,
      profileCombinedDuty,
      profileMaxDuty,
      badDiminishingReturns,
      profileExceedsKnee,
      status,
      verdict,
    });
  }

  return {
    workloads: [...AUTO_TUNE_SWEEP_WORKLOADS],
    baseDutiesByWorkload,
    banks,
  };
}
