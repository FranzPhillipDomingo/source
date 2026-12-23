import { clamp } from '@/lib/caseGeometry';
import { FAN_BANK_COUNTS, ratedFanRpm, type ChassisFanBank, type FanHardwareOverrides } from '@/lib/fanHardware';
import type { CFDMetrics, SimulationFaults } from './cfdSolver';

// Hardware thermal targets for the installed rig, in Celsius:
// - CPU (Ryzen 7 9800X3D): 95 °C TjMax (throttles at 95 °C; board protection beyond)
// - GPU hotspot (Gigabyte RX 9070 GRE GAMING OC 12G): ~110 °C junction throttle (~118 °C thermal cut)
// - GPU edge (RX 9070 GRE): 83 °C control target (~95 °C hardware ceiling)
// - GPU memory (12 GB GDDR6): 92 °C protective setpoint
// - SSD (Samsung 9100 PRO): 70 °C rated operating max (~80-85 °C throttle, ~90-95 °C critical)
// - DIMMs (DDR5): 85 °C JEDEC operating max (~95-100 °C module protection)
export const COOLING_TARGETS = [
  ['cpu', 'CPU', 95],
  ['hotspot', 'GPU hotspot', 110],
  ['edge', 'GPU edge', 83],
  ['vram', 'GPU memory', 92],
  ['ssd', 'SSD', 70],
  ['dimm1', 'DIMM A2', 85],
  ['dimm3', 'DIMM B2', 85],
] as const;

export const COOLING_COOLANT_LIMIT_C = 50;

// Stock bank estimates at reference RPM.
export const COOLING_BANKS = [
  ['radiator', 'Radiator fans', 2100, 14.4],
  ['top', 'Top fans', 2015, 6],
  ['bottom', 'Bottom fans', 3000, 14.4],
  ['gpu', 'GPU fans', 3843, 9],
  ['pump', 'AIO pump', 3169, 5],
  ['psu', 'PSU fan', 3000, 3],
] as const;
const FULL_SPEED_W = COOLING_BANKS.reduce((sum, [, , , watts]) => sum + watts, 0);
export const SCORE_TIE_POINTS = 1e-5;

const STALL_FAULTS = [
  ['radiator', 'stallRadiatorFans'],
  ['top', 'stallTopFans'],
  ['bottom', 'stallBottomFans'],
  ['pump', 'stallPump'],
] as const;

const BANK_LABELS: Record<keyof CFDMetrics['rpms'], string> = {
  radiator: 'Radiator fans',
  top: 'Top fans',
  bottom: 'Bottom fans',
  aerodeck: 'Vertical AeroDeck fans',
  gpu: 'GPU fans',
  pump: 'AIO pump',
  psu: 'PSU fan',
};

function bankWattageAtRpm(bank: ChassisFanBank, rpm: number, stockRpm: number, stockWatts: number, fans?: FanHardwareOverrides): number {
  const model = fans?.[bank];
  const ratio = Math.max(0, rpm / (model ? ratedFanRpm(model) : stockRpm));
  const watts = model ? 12 * FAN_BANK_COUNTS[bank] * model.ratedCurrentA : stockWatts;
  return watts * (0.18 * ratio + 0.82 * ratio ** 3);
}

export type ScoreGrade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

export interface CoolingIssue {
  id: string;
  severity: 'critical' | 'warn' | 'info';
  category: 'thermal' | 'acoustic' | 'dust' | 'airflow' | 'stability' | 'fault';
  label: string;
  detail: string;
}

export interface ScoreSubScores {
  thermal: number;
  heatSoak: number;
  acousticPower: number;
  airflowDust: number;
  stability: number;
}

export interface ThermalLimits {
  cpu: number;
  hotspot: number;
  edge: number;
  vram: number;
  ssd: number;
  dimm1: number;
  dimm3: number;
  coolant: number;
}

export type ThermalLimitsInput = Partial<ThermalLimits & { dimm: number }>;

export interface CoolingScoringOptions {
  ignoreEfficiency?: boolean;
  thermalLimits?: ThermalLimitsInput;
}

export const DEFAULT_THERMAL_LIMITS: ThermalLimits = {
  cpu: COOLING_TARGETS[0][2],
  hotspot: COOLING_TARGETS[1][2],
  edge: COOLING_TARGETS[2][2],
  vram: COOLING_TARGETS[3][2],
  ssd: COOLING_TARGETS[4][2],
  dimm1: COOLING_TARGETS[5][2],
  dimm3: COOLING_TARGETS[6][2],
  coolant: COOLING_COOLANT_LIMIT_C,
};

export function resolveThermalLimits(overrides?: ThermalLimitsInput): ThermalLimits {
  if (!overrides) return { ...DEFAULT_THERMAL_LIMITS };
  const clampLimit = (val: number | undefined, max: number) =>
    typeof val === 'number' && Number.isFinite(val) ? clamp(val, 35, max) : max;
  const dimmOverride = overrides.dimm;
  return {
    cpu: clampLimit(overrides.cpu, DEFAULT_THERMAL_LIMITS.cpu),
    hotspot: clampLimit(overrides.hotspot, DEFAULT_THERMAL_LIMITS.hotspot),
    edge: clampLimit(overrides.edge, DEFAULT_THERMAL_LIMITS.edge),
    vram: clampLimit(overrides.vram, DEFAULT_THERMAL_LIMITS.vram),
    ssd: clampLimit(overrides.ssd, DEFAULT_THERMAL_LIMITS.ssd),
    dimm1: clampLimit(overrides.dimm1 ?? dimmOverride, DEFAULT_THERMAL_LIMITS.dimm1),
    dimm3: clampLimit(overrides.dimm3 ?? dimmOverride, DEFAULT_THERMAL_LIMITS.dimm3),
    coolant: clampLimit(overrides.coolant, DEFAULT_THERMAL_LIMITS.coolant),
  };
}

export function hasCustomThermalLimits(overrides?: ThermalLimitsInput): boolean {
  if (!overrides) return false;
  const resolved = resolveThermalLimits(overrides);
  return (
    resolved.cpu !== DEFAULT_THERMAL_LIMITS.cpu ||
    resolved.hotspot !== DEFAULT_THERMAL_LIMITS.hotspot ||
    resolved.edge !== DEFAULT_THERMAL_LIMITS.edge ||
    resolved.vram !== DEFAULT_THERMAL_LIMITS.vram ||
    resolved.ssd !== DEFAULT_THERMAL_LIMITS.ssd ||
    resolved.dimm1 !== DEFAULT_THERMAL_LIMITS.dimm1 ||
    resolved.dimm3 !== DEFAULT_THERMAL_LIMITS.dimm3 ||
    resolved.coolant !== DEFAULT_THERMAL_LIMITS.coolant
  );
}

export const COOLING_SCORE_WEIGHTS = {
  thermal: 0.34,
  heatSoak: 0.12,
  acousticPower: 0.22,
  airflowDust: 0.18,
  stability: 0.14,
} as const;

export const IGNORE_EFFICIENCY_SCORE_WEIGHTS = {
  thermal: 0.48,
  heatSoak: 0.20,
  acousticPower: 0,
  airflowDust: 0.18,
  stability: 0.14,
} as const;

export function scoreCooling(scores: ScoreSubScores, deductions: number, ignoreEfficiency = false) {
  const w = ignoreEfficiency ? IGNORE_EFFICIENCY_SCORE_WEIGHTS : COOLING_SCORE_WEIGHTS;
  return clamp(
    w.thermal * scores.thermal +
      w.heatSoak * scores.heatSoak +
      w.acousticPower * scores.acousticPower +
      w.airflowDust * scores.airflowDust +
      w.stability * scores.stability - deductions,
    0,
    100,
  );
}

export interface CoolingPenalties {
  thermal: number;
  heatSoak: number;
  noise: number;
  power: number;
  dustIngress: number;
  recirculation: number;
  stagnantAir: number;
  backflow: number;
  bypass: number;
  sensorFault: number;
  fanStall: number;
  directDeductions: number;
}

const GRADE_TIERS: readonly ScoreGrade[] = ['S', 'A', 'B', 'C', 'D', 'F'];

export function scoreToGrade(score: number, overTargetCount = 0, criticalFaultCount = 0): ScoreGrade {
  if (overTargetCount > 1 || criticalFaultCount > 0 || score < 38) return 'F';
  const baseIdx =
    score >= 84 ? 0 :
    score >= 74 ? 1 :
    score >= 64 ? 2 :
    score >= 52 ? 3 : 4;
  return GRADE_TIERS[Math.min(GRADE_TIERS.length - 1, baseIdx + (overTargetCount === 1 ? 1 : 0))];
}

const ROTOR_PREFIX_BY_BANK: Record<ChassisFanBank | 'gpu', { prefix: string; count: number }> = {
  radiator: { prefix: 'side', count: 3 },
  top: { prefix: 'top', count: 2 },
  bottom: { prefix: 'bottom', count: 3 },
  aerodeck: { prefix: 'aerodeck', count: 3 },
  gpu: { prefix: 'gpu', count: 3 },
};

function resolvedBankWattage(
  bank: ChassisFanBank | 'gpu',
  rpm: number,
  stockRpm: number,
  stockWatts: number,
  fans?: FanHardwareOverrides,
  rotorRpms?: Record<string, number>,
): number {
  if (rotorRpms) {
    const { prefix, count } = ROTOR_PREFIX_BY_BANK[bank];
    const vals: number[] = [];
    for (let i = 0; i < count; i++) {
      const r = rotorRpms[`${prefix}-${i}`];
      if (typeof r === 'number' && Number.isFinite(r)) vals.push(r);
    }
    if (vals.length > 0) {
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      if (Math.abs(mean - rpm) < 1) {
        return vals.reduce((sum, r) => sum + bankWattageAtRpm(bank as ChassisFanBank, r, stockRpm, stockWatts, fans), 0) / vals.length;
      }
    }
  }
  return bankWattageAtRpm(bank as ChassisFanBank, rpm, stockRpm, stockWatts, fans);
}

export function estimateCoolingPower(
  rpms: CFDMetrics['rpms'],
  fans?: FanHardwareOverrides,
  rotorRpms?: Record<string, number>,
): number {
  let total = COOLING_BANKS.reduce((sum, [key, , stockRpm, stockWatts]) => {
    const rpm = rpms[key];
    if (rpm === undefined) return sum;
    if (key === 'radiator' || key === 'top' || key === 'bottom' || key === 'gpu') {
      return sum + resolvedBankWattage(key, rpm, stockRpm, stockWatts, fans, rotorRpms);
    }
    return sum + bankWattageAtRpm(key as ChassisFanBank, rpm, stockRpm, stockWatts, fans);
  }, 0);
  if (rpms.aerodeck !== undefined) {
    total += resolvedBankWattage('aerodeck', rpms.aerodeck, 3000, 11.88, fans, rotorRpms);
  }
  return total;
}

export function coolingPerformance(
  metrics: CFDMetrics,
  ambientC: number,
  activeFaults?: Partial<SimulationFaults>,
  options?: CoolingScoringOptions,
) {
  const limits = resolveThermalLimits(options?.thermalLimits);
  const ignoreEfficiency = Boolean(options?.ignoreEfficiency);
  const powerW = estimateCoolingPower(metrics.rpms, metrics.fanHardware, metrics.rotorRpms);

  let burden = -Infinity;
  let mostLimited: string = COOLING_TARGETS[0][1];
  let headroomC = Infinity;
  let burdenSqSum = 0;
  let overshootC = 0;
  const overTarget: string[] = [];
  const overTargetExcesses: number[] = [];
  const lowMarginSensors: string[] = [];

  for (const [key, label] of COOLING_TARGETS) {
    const limit = limits[key];
    const temp = metrics.physicalTemps[key];
    const fraction = (temp - ambientC) / Math.max(1, limit - ambientC);
    burdenSqSum += Math.max(0, fraction) ** 2;
    burden = Math.max(burden, fraction);
    if (limit - temp < headroomC) {
      headroomC = limit - temp;
      mostLimited = label;
    }
    if (temp >= limit) {
      const excess = temp - limit;
      overTarget.push(label);
      overTargetExcesses.push(excess);
      overshootC += excess;
    } else if (limit - temp < 4) {
      lowMarginSensors.push(label);
    }
  }

  const coolantLimit = limits.coolant;
  const rmsBurden = Math.sqrt(burdenSqSum / COOLING_TARGETS.length);
  const coolantBurden = Math.max(0, (metrics.coolantC - ambientC) / Math.max(1, coolantLimit - ambientC));
  if (options?.thermalLimits?.coolant !== undefined) {
    if (metrics.coolantC >= coolantLimit) {
      const excess = metrics.coolantC - coolantLimit;
      overTarget.push('AIO coolant');
      overTargetExcesses.push(excess);
      overshootC += excess;
      if (coolantLimit - metrics.coolantC < headroomC) {
        headroomC = coolantLimit - metrics.coolantC;
        mostLimited = 'AIO coolant';
      }
    } else {
      const coolantMargin = coolantLimit - metrics.coolantC;
      if (coolantMargin < headroomC) {
        headroomC = coolantMargin;
        mostLimited = 'AIO coolant';
      }
      if (coolantMargin < 4) {
        lowMarginSensors.push('AIO coolant');
      }
    }
  }
  const compositeBurden = 0.55 * Math.max(0, burden) + 0.30 * rmsBurden + 0.15 * coolantBurden;
  const marginPenalty = headroomC < 4 ? clamp((4 - Math.max(0, headroomC)) * 3.5, 0, 14) : 0;
  const sortedExcesses = [...overTargetExcesses].sort((a, b) => b - a);
  const multiSensorScale = sortedExcesses.slice(1).reduce((sum, excess) => sum + Math.min(1, excess), 0);
  const overshootPenalty = overTarget.length > 0
    ? overshootC * 8 + (overshootC ** 1.5) * 2.5 + multiSensorScale * 4
    : 0;
  const thermalScore = clamp(100 * (1 - 0.52 * compositeBurden) - marginPenalty - overshootPenalty, 0, 100);

  const diag = metrics.diagnostics;
  const caseAirRiseC = Math.max(0, diag?.caseAirRiseC ?? ((diag?.meanAirTempC ?? ambientC) - ambientC));
  const caseShellRiseC = Math.max(0, diag?.caseShellRiseC ?? ((diag?.caseShellTempC ?? ambientC) - ambientC));
  const coolantRiseC = Math.max(0, diag?.coolantRiseC ?? (metrics.coolantC - ambientC));
  const psuRiseC = Math.max(0, diag?.psuRiseC ?? ((diag?.psuC ?? ambientC) - ambientC));
  const soakRateCPerMin = diag?.soakRateCPerMin ?? 0;
  const soakIndex =
    0.32 * (caseAirRiseC / 14) +
    0.26 * (caseShellRiseC / 10) +
    0.24 * (coolantRiseC / 22) +
    0.18 * (psuRiseC / 16);
  const soakClimbPenalty = soakIndex > 0.30 ? clamp(Math.max(0, soakRateCPerMin - 0.6) * 4.5, 0, 18) : 0;
  const heatSoakScore = clamp(100 * (1 - 0.55 * soakIndex) - soakClimbPenalty, 0, 100);

  const noiseDba = diag?.noiseDba ?? 22;
  const noiseNorm = clamp((noiseDba - 18) / 28, 0, 1);
  const powerNorm = clamp(powerW / FULL_SPEED_W, 0, 1);
  const acousticPowerScore = clamp(100 * (1 - (0.65 * noiseNorm + 0.35 * powerNorm)), 0, 100);

  const unfilteredCfm = diag?.unfilteredIntakeCfm ?? 0;
  const totalInCfm = Math.max(5, (diag?.filteredIntakeCfm ?? 0) + unfilteredCfm);
  const unfilteredFrac = unfilteredCfm / totalInCfm;
  const negPa = diag?.negativePressurePa ?? 0;
  const recircDeltaC = Math.max(0, (diag?.gpuIntakeTempC ?? ambientC) - ambientC);
  const stagnantPct = diag?.stagnantHotPct ?? 0;
  const backflowCfm = diag?.backflowCfm ?? 0;
  const bypassPct = diag?.bypassPct ?? 0;
  const dustBuildup = diag?.dustBuildup ?? 0;

  // Baseline perimeter mesh entrainment (~12-16%) is normal when case pressure >= 0;
  // penalize negative-pressure suction and elevated (>18%) unfiltered intake fraction.
  const dustIngressPenalty = clamp(Math.max(0, unfilteredFrac - 0.14) * 145 + negPa * 24, 0, 48);
  const recircPenalty = clamp(Math.max(0, recircDeltaC - 1.5) * 2.6, 0, 28);
  const stagnantPenalty = clamp(stagnantPct * 1.1, 0, 25);
  const backflowPenalty = clamp(backflowCfm * 5.0, 0, 25);
  const bypassPenalty = clamp(Math.max(0, bypassPct - 28) * 0.35, 0, 12);
  const dustLoadPenalty = clamp(dustBuildup * 12, 0, 12);
  const airflowDustScore = clamp(
    100 - dustIngressPenalty - recircPenalty - stagnantPenalty - backflowPenalty - bypassPenalty - dustLoadPenalty,
    0,
    100,
  );

  // Detect sensor faults, unsafe fallback duties, and unplanned stalled hardware banks.
  const r = metrics.reportedReadings;
  const cpuLost = r.cpu === null;
  const gpuLostCount = [r.edge, r.hotspot, r.vram].filter((v) => v === null).length;
  const gpuPartialLost = gpuLostCount > 0 && gpuLostCount < 3;
  const gpuAllLost = gpuLostCount === 3;
  const ssdLost = r.ssd === null;
  const dimmLost = r.dimm1 === null || r.dimm3 === null;

  let sensorFaultPenalty = 0;
  const unsafeFallbacks: string[] = [];
  if (cpuLost && (metrics.duties.radiator < 60 || metrics.duties.top < 50 || metrics.duties.pump < 80)) {
    sensorFaultPenalty += 30;
    unsafeFallbacks.push('CPU');
  }
  const missingBottomFallback = metrics.duties.bottom !== undefined && metrics.duties.bottom < 45;
  const missingAerodeckFallback = metrics.duties.aerodeck !== undefined && metrics.duties.aerodeck < 45;
  const missingIntakeFallback = (metrics.duties.bottom === undefined && metrics.duties.aerodeck === undefined)
    || missingBottomFallback || missingAerodeckFallback;
  if ((gpuAllLost || gpuPartialLost) && (metrics.duties.top < 45 || missingIntakeFallback)) {
    sensorFaultPenalty += 28;
    unsafeFallbacks.push(gpuAllLost ? 'GPU' : 'GPU partial');
  }
  if (ssdLost && metrics.duties.top < 42) {
    sensorFaultPenalty += 20;
    unsafeFallbacks.push('SSD');
  }
  if (dimmLost && metrics.duties.top < 30) {
    sensorFaultPenalty += 15;
    unsafeFallbacks.push('DIMM');
  }

  let fanStallPenalty = 0;
  const stalledBanks: Array<keyof typeof metrics.rpms> = [];
  for (const [bank, fault] of STALL_FAULTS) {
    // Benchmark scenarios know which stops were injected and which banks were commanded to run.
    if (bank !== 'pump' && metrics.duties[bank] === undefined) continue;
    if ((metrics.rpms[bank] ?? 0) > 5 || activeFaults?.[fault]) continue;
    if (bank !== 'pump' && (metrics.fansStoppedByPwm?.includes(bank) || (activeFaults && (metrics.duties[bank] ?? 0) <= 0))) continue;
    fanStallPenalty += bank === 'pump' ? 40 : 24;
    stalledBanks.push(bank);
  }
  if (metrics.duties.aerodeck !== undefined && (metrics.rpms.aerodeck ?? 0) <= 5 && !activeFaults?.stallAerodeckFans) {
    if (!metrics.fansStoppedByPwm?.includes('aerodeck') && !(activeFaults && metrics.duties.aerodeck <= 0)) {
      fanStallPenalty += 24;
      stalledBanks.push('aerodeck');
    }
  }

  // Detect phantom fallback leak when all sensors are healthy at cool idle temps (e.g. broken Sensor Present curve).
  const allHealthyCool = !cpuLost && gpuLostCount === 0 && !ssdLost && !dimmLost &&
    metrics.physicalTemps.cpu < ambientC + 31 && metrics.physicalTemps.hotspot < ambientC + 20 &&
    metrics.physicalTemps.ssd < ambientC + 20 && metrics.physicalTemps.dimm1 < ambientC + 18;
  const idleNoiseWastePenalty = !ignoreEfficiency && allHealthyCool &&
    (metrics.duties.top >= 35 || (metrics.duties.bottom ?? 0) >= 35 || (metrics.duties.aerodeck ?? 0) >= 35)
    ? 14
    : 0;

  const stabilityScore = clamp(100 - sensorFaultPenalty - fanStallPenalty - idleNoiseWastePenalty, 0, 100);

  const heat = metrics.heatBalance;
  const rejectedW = heat.exhaustW + heat.surfaceLossW;
  const wattsPerWatt = powerW > 0 && rejectedW >= 0 ? rejectedW / powerW : null;

  // Direct error deductions ensure severe flaws cannot hide inside weighted sub-score averages.
  const directThermalDed = overTarget.length > 0 ? overshootC * 3.5 + multiSensorScale * 3 : 0;
  const directStallDed = stalledBanks.length * 16 + (stalledBanks.includes('pump') ? 20 : 0);
  const directFallbackDed = unsafeFallbacks.length * 22;
  const directNoiseDed = ignoreEfficiency ? 0 : clamp(Math.max(0, noiseDba - 39.5) * 1.8, 0, 12);
  const directDustSuctionDed = clamp(negPa * 8 + Math.max(0, unfilteredFrac - 0.22) * 35, 0, 12);
  const directHeatSoakDed = clamp(
    Math.max(0, caseAirRiseC - 11) * 1.4 + Math.max(0, caseShellRiseC - 8) * 1.6,
    0,
    10,
  );
  const directIdleLeakDed = idleNoiseWastePenalty * 0.6;
  const directDeductions =
    directThermalDed + directStallDed + directFallbackDed + directNoiseDed + directDustSuctionDed + directHeatSoakDed + directIdleLeakDed;

  const subScores = {
    thermal: thermalScore,
    heatSoak: heatSoakScore,
    acousticPower: acousticPowerScore,
    airflowDust: airflowDustScore,
    stability: stabilityScore,
  };
  let score = scoreCooling(subScores, directDeductions, ignoreEfficiency);
  if (unsafeFallbacks.length > 0 || stalledBanks.length > 0) {
    score = Math.min(score, clamp(35 - (unsafeFallbacks.length + stalledBanks.length) * 6, 0, 35));
  }
  const changing = Math.abs(heat.storedW) > heat.inputW * 0.05;

  const issues: CoolingIssue[] = [];
  if (overTarget.length > 0) {
    issues.push({
      id: 'over-target',
      severity: 'critical',
      category: 'thermal',
      label: `Over thermal target (${overTarget.join(', ')})`,
      detail: `${overshootC.toFixed(1)} °C combined above safe targets. Smallest margin ${headroomC.toFixed(1)} °C on ${mostLimited}.`,
    });
  } else if (lowMarginSensors.length > 0) {
    issues.push({
      id: 'low-margin',
      severity: 'warn',
      category: 'thermal',
      label: `Tight thermal margin (< 4 °C)`,
      detail: `${lowMarginSensors.join(', ')} close to limit (${headroomC.toFixed(1)} °C left on ${mostLimited}).`,
    });
  }
  if (metrics.coolantC >= Math.min(44, coolantLimit - 4)) {
    issues.push({
      id: 'hot-coolant',
      severity: metrics.coolantC >= coolantLimit ? 'critical' : 'warn',
      category: 'thermal',
      label: `Elevated AIO coolant (${metrics.coolantC.toFixed(1)} °C)`,
      detail: `High loop soak compresses CPU cooling headroom (CPU-loop ΔT ${(diag?.cpuCoolantDeltaC ?? 0).toFixed(1)} °C).`,
    });
  }
  if (caseAirRiseC >= 10 || caseShellRiseC >= 7.5) {
    issues.push({
      id: 'case-heat-soak',
      severity: caseAirRiseC >= 13 || caseShellRiseC >= 10 ? 'critical' : 'warn',
      category: 'thermal',
      label: `Enclosure heat soak (+${caseAirRiseC.toFixed(1)} °C air · +${caseShellRiseC.toFixed(1)} °C shell)`,
      detail: `Sustained internal heat buildup is warming the case shell and PSU bay (+${psuRiseC.toFixed(1)} °C).`,
    });
  }
  if ((diag?.gpuHotspotDeltaC ?? 0) >= 18) {
    issues.push({
      id: 'hotspot-spread',
      severity: 'warn',
      category: 'thermal',
      label: `Wide GPU hotspot spread (+${diag.gpuHotspotDeltaC.toFixed(1)} °C)`,
      detail: `Hotspot-to-edge spread exceeds 18 °C, indicating heatsink saturation or starved bottom static pressure.`,
    });
  }
  if (unsafeFallbacks.length > 0) {
    issues.push({
      id: 'unsafe-fallback',
      severity: 'critical',
      category: 'fault',
      label: `Unsafe sensor-loss response (${unsafeFallbacks.join(', ')})`,
      detail: `Profile failed to engage protective fallback duties after sensor telemetry dropped out.`,
    });
  } else if (cpuLost || gpuAllLost || gpuPartialLost || ssdLost || dimmLost) {
    const lostNames = [
      cpuLost ? 'CPU' : null,
      gpuAllLost ? 'GPU (all)' : gpuPartialLost ? 'GPU (partial)' : null,
      ssdLost ? 'SSD' : null,
      dimmLost ? 'DIMM' : null,
    ].filter(Boolean).join(', ');
    issues.push({
      id: 'sensor-lost-safe',
      severity: 'info',
      category: 'fault',
      label: `Sensor telemetry lost (${lostNames})`,
      detail: `Protective fallback floors engaged cleanly without dropping cooling coverage.`,
    });
  }
  if (stalledBanks.length > 0) {
    issues.push({
      id: 'stalled-banks',
      severity: 'critical',
      category: 'stability',
      label: `Cooling bank stalled (${stalledBanks.map((bank) => BANK_LABELS[bank]).join(', ')})`,
      detail: 'A cooling bank expected to be running reported zero RPM.',
    });
  }
  if (idleNoiseWastePenalty > 0) {
    issues.push({
      id: 'idle-fallback-leak',
      severity: 'warn',
      category: 'stability',
      label: `Phantom idle ramp (${Math.round(Math.max(metrics.duties.top, metrics.duties.bottom ?? 0, metrics.duties.aerodeck ?? 0))}% at cool idle)`,
      detail: `Partial sensor-loss subtraction or floor miscalibration spins fans aggressively when all temperatures are cool.`,
    });
  }
  if (negPa >= 0.15 || unfilteredFrac >= 0.22) {
    issues.push({
      id: 'dust-ingress',
      severity: negPa >= 0.5 || unfilteredFrac >= 0.30 ? 'critical' : 'warn',
      category: 'dust',
      label: `Negative-pressure dust ingress (${unfilteredCfm.toFixed(1)} CFM / ${(unfilteredFrac * 100).toFixed(0)}% unfiltered)`,
      detail: `Case mean ${metrics.pressuresPa.caseMean.toFixed(2)} Pa pulls ~${(diag?.dustIngressMgHr ?? 0).toFixed(2)} mg/hr of unfiltered dust.`,
    });
  }
  if (dustBuildup >= 0.35) {
    issues.push({
      id: 'dust-buildup',
      severity: dustBuildup >= 0.65 ? 'critical' : 'warn',
      category: 'dust',
      label: `Dust buildup fouling (${Math.round(dustBuildup * 100)}%)`,
      detail: `Clogged filters and fin matting restrict intake pressure and insulate radiator/GPU heat rejection.`,
    });
  }
  if (recircDeltaC >= 4.5) {
    issues.push({
      id: 'gpu-recirc',
      severity: 'warn',
      category: 'airflow',
      label: `GPU intake preheating (+${recircDeltaC.toFixed(1)} °C)`,
      detail: `Warm exhaust air is recirculating into the bottom GPU plenum instead of clearing out the top.`,
    });
  }
  if (stagnantPct >= 6) {
    issues.push({
      id: 'stagnant-hot',
      severity: 'warn',
      category: 'airflow',
      label: `Stagnant hot pockets (${stagnantPct.toFixed(1)}% volume)`,
      detail: `Low-velocity air (< 0.15 m/s) >= +10 °C above ambient around hoses, VRM, or backplate.`,
    });
  }
  if (backflowCfm >= 1.5) {
    issues.push({
      id: 'fan-backflow',
      severity: 'warn',
      category: 'airflow',
      label: `Fan plane backflow (${backflowCfm.toFixed(1)} CFM)`,
      detail: `Higher chamber pressure is pushing air backward across a fan disk.`,
    });
  }
  if (bypassPct >= 42) {
    issues.push({
      id: 'front-bypass',
      severity: 'info',
      category: 'airflow',
      label: `High bottom front bypass (${bypassPct.toFixed(0)}%)`,
      detail: `Frontmost P12 Pro air bypasses the GPU shroud into the front PSU bay.`,
    });
  }
  const adRpm = metrics.rpms.aerodeck ?? 0;
  const botRpm = metrics.rpms.bottom ?? 0;
  if (metrics.caseLayout === 'verticalAerodeck' && adRpm > 5 && botRpm > 5 && botRpm > adRpm + 25) {
    issues.push({
      id: 'series-fan-interference',
      severity: 'warn',
      category: 'airflow',
      label: `Series intake starvation (${Math.round(botRpm)} > ${Math.round(adRpm)} RPM)`,
      detail: 'Inner bottom fans are spinning faster than the outer AeroDeck fans, starving the plenum and raising turbulence noise.',
    });
  }
  if (!ignoreEfficiency && noiseDba >= 39.5) {
    issues.push({
      id: 'high-noise',
      severity: noiseDba >= 43 ? 'critical' : 'warn',
      category: 'acoustic',
      label: `High acoustic output (${noiseDba.toFixed(1)} dBA)`,
      detail: `High fan RPM and/or filter turbulence drives noticeable noise.`,
    });
  }

  const positiveOverTargetCount = overTargetExcesses.filter((excess) => excess > 0).length;
  const overTargetSeverity = overTarget.length === 0 ? 0 : (positiveOverTargetCount > 1 || overshootC >= 3.0) ? 2 : 1;
  return {
    powerW,
    rejectedW,
    wattsPerWatt,
    score,
    mostLimited,
    headroomC,
    overTarget,
    burden,
    changing,
    rmsBurden,
    coolantBurden,
    overshootC,
    lowMarginSensors,
    noiseDba,
    stalledBanks,
    subScores,
    penalties: {
      thermal: 100 - thermalScore,
      heatSoak: 100 - heatSoakScore,
      noise: ignoreEfficiency ? 0 : noiseNorm * 65,
      power: ignoreEfficiency ? 0 : powerNorm * 35,
      dustIngress: dustIngressPenalty,
      recirculation: recircPenalty,
      stagnantAir: stagnantPenalty,
      backflow: backflowPenalty,
      bypass: bypassPenalty,
      sensorFault: sensorFaultPenalty,
      fanStall: fanStallPenalty,
      directDeductions,
    } satisfies CoolingPenalties,
    soakMetrics: { caseAirRiseC, caseShellRiseC, coolantRiseC, psuRiseC, soakRateCPerMin },
    issues,
    grade: scoreToGrade(score, overTargetSeverity, unsafeFallbacks.length + stalledBanks.length),
  };
}

export type CoolingPerformance = ReturnType<typeof coolingPerformance>;

export function preferredProfile(a: CoolingPerformance, b: CoolingPerformance) {
  if (a.overTarget.length > 0 || b.overTarget.length > 0) {
    if (!a.overTarget.length) return 'A';
    if (!b.overTarget.length) return 'B';
    if (Math.abs(a.burden - b.burden) > 0.005) return a.burden < b.burden ? 'A' : 'B';
  }
  if (Math.abs(a.score - b.score) < SCORE_TIE_POINTS) return null;
  return a.score > b.score ? 'A' : 'B';
}
