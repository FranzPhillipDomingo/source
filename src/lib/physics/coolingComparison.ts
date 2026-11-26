import { clamp } from '@/lib/caseGeometry';
import type { CFDMetrics, SimulationFaults } from './cfdSolver';

// Shared fan-control targets from the case profile audit, in Celsius.
export const COOLING_TARGETS = [
  ['cpu', 'CPU', 90],
  ['hotspot', 'GPU hotspot', 97],
  ['edge', 'GPU edge', 83],
  ['vram', 'GPU memory', 92],
  ['ssd', 'SSD', 65],
  ['dimm1', 'DIMM A2', 71],
  ['dimm3', 'DIMM B2', 71],
] as const;

export const COOLING_COOLANT_LIMIT_C = 50;

// Whole-bank estimates at reference RPM. The same assumptions apply to both runs.
export const COOLING_BANKS = [
  ['radiator', 'Radiator fans', 2100, 14.4],
  ['top', 'Top fans', 2015, 6],
  ['bottom', 'Bottom fans', 3000, 14.4],
  ['gpu', 'GPU fans', 3843, 9],
  ['pump', 'AIO pump', 3169, 5],
  ['psu', 'PSU fan', 3000, 3],
] as const;
const FULL_SPEED_W = COOLING_BANKS.reduce((sum, [, , , watts]) => sum + watts, 0);
export const SCORE_TIE_POINTS = 0.5;

const STALL_FAULTS = [
  ['radiator', 'stallRadiatorFans'],
  ['top', 'stallTopFans'],
  ['bottom', 'stallBottomFans'],
  ['pump', 'stallPump'],
] as const;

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
  acousticPower: number;
  airflowDust: number;
  stability: number;
}

export const COOLING_SCORE_WEIGHTS = { thermal: 0.40, acousticPower: 0.24, airflowDust: 0.20, stability: 0.16 } as const;

export function scoreCooling(scores: ScoreSubScores, deductions: number) {
  return clamp(
    COOLING_SCORE_WEIGHTS.thermal * scores.thermal +
      COOLING_SCORE_WEIGHTS.acousticPower * scores.acousticPower +
      COOLING_SCORE_WEIGHTS.airflowDust * scores.airflowDust +
      COOLING_SCORE_WEIGHTS.stability * scores.stability - deductions,
    0,
    100,
  );
}

export interface CoolingPenalties {
  thermal: number;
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

export function scoreToGrade(score: number, overTargetCount = 0, criticalFaultCount = 0): ScoreGrade {
  if (overTargetCount > 1 || criticalFaultCount > 0 || score < 38) return 'F';
  if (overTargetCount === 1 || score < 52) return 'D';
  if (score < 64) return 'C';
  if (score < 74) return 'B';
  if (score < 84) return 'A';
  return 'S';
}

export function coolingPerformance(metrics: CFDMetrics, ambientC: number, activeFaults?: Partial<SimulationFaults>) {
  const powerW = COOLING_BANKS.reduce((total, [key, , referenceRpm, watts]) => {
    const ratio = Math.max(0, metrics.rpms[key] / referenceRpm);
    return total + watts * (0.18 * ratio + 0.82 * ratio ** 3);
  }, 0);

  let burden = -Infinity;
  let mostLimited: string = COOLING_TARGETS[0][1];
  let headroomC = Infinity;
  let burdenSqSum = 0;
  let overshootC = 0;
  const overTarget: string[] = [];
  const lowMarginSensors: string[] = [];

  for (const [key, label, limit] of COOLING_TARGETS) {
    const temp = metrics.physicalTemps[key];
    const fraction = (temp - ambientC) / Math.max(1, limit - ambientC);
    burdenSqSum += Math.max(0, fraction) ** 2;
    burden = Math.max(burden, fraction);
    if (limit - temp < headroomC) {
      headroomC = limit - temp;
      mostLimited = label;
    }
    if (temp >= limit) {
      overTarget.push(label);
      overshootC += temp - limit;
    } else if (limit - temp < 4) {
      lowMarginSensors.push(label);
    }
  }

  const rmsBurden = Math.sqrt(burdenSqSum / COOLING_TARGETS.length);
  const coolantBurden = Math.max(0, (metrics.coolantC - ambientC) / Math.max(1, COOLING_COOLANT_LIMIT_C - ambientC));
  const compositeBurden = 0.55 * Math.max(0, burden) + 0.30 * rmsBurden + 0.15 * coolantBurden;
  const marginPenalty = lowMarginSensors.length > 0 ? clamp((4 - Math.max(0, headroomC)) * 3.5, 0, 14) : 0;
  const overshootPenalty = overTarget.length > 0 ? 22 + overshootC * 4.5 + (overTarget.length - 1) * 6 : 0;
  const thermalScore = clamp(100 * (1 - 0.52 * compositeBurden) - marginPenalty - overshootPenalty, 0, 100);

  const diag = metrics.diagnostics;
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
  if ((gpuAllLost || gpuPartialLost) && (metrics.duties.top < 45 || metrics.duties.bottom < 45)) {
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
    if (metrics.rpms[bank] > 5 || activeFaults?.[fault]) continue;
    if (bank !== 'pump' && activeFaults && metrics.duties[bank] <= 0) continue;
    fanStallPenalty += bank === 'pump' ? 40 : 24;
    stalledBanks.push(bank);
  }

  // Detect phantom fallback leak when all sensors are healthy at cool temps (e.g. broken Sensor Present curve).
  const allHealthyCool = !cpuLost && gpuLostCount === 0 && !ssdLost && !dimmLost &&
    metrics.physicalTemps.cpu < 52 && metrics.physicalTemps.hotspot < 50 &&
    metrics.physicalTemps.ssd < 50 && metrics.physicalTemps.dimm1 < 48;
  const idleNoiseWastePenalty = allHealthyCool && (metrics.duties.top >= 35 || metrics.duties.bottom >= 35) ? 14 : 0;

  const stabilityScore = clamp(100 - sensorFaultPenalty - fanStallPenalty - idleNoiseWastePenalty, 0, 100);

  const heat = metrics.heatBalance;
  const rejectedW = heat.exhaustW + heat.surfaceLossW;
  const wattsPerWatt = powerW > 0 && rejectedW >= 0 ? rejectedW / powerW : null;

  // Direct error deductions ensure severe flaws cannot hide inside weighted sub-score averages.
  const directThermalDed = overTarget.length > 0 ? 14 + overshootC * 4.5 + (overTarget.length - 1) * 6 : 0;
  const directStallDed = stalledBanks.length * 16 + (stalledBanks.includes('pump') ? 20 : 0);
  const directFallbackDed = unsafeFallbacks.length * 22;
  const directNoiseDed = clamp(Math.max(0, noiseDba - 39.5) * 1.8, 0, 12);
  const directDustSuctionDed = clamp(negPa * 8 + Math.max(0, unfilteredFrac - 0.22) * 35, 0, 12);
  const directIdleLeakDed = idleNoiseWastePenalty * 0.6;
  const directDeductions =
    directThermalDed + directStallDed + directFallbackDed + directNoiseDed + directDustSuctionDed + directIdleLeakDed;

  const subScores = { thermal: thermalScore, acousticPower: acousticPowerScore, airflowDust: airflowDustScore, stability: stabilityScore };
  let score = scoreCooling(subScores, directDeductions);
  if (overTarget.length > 0) {
    score = Math.min(score, clamp(48 - overshootC * 3, 0, 48));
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
  if (metrics.coolantC >= 44) {
    issues.push({
      id: 'hot-coolant',
      severity: metrics.coolantC >= COOLING_COOLANT_LIMIT_C ? 'critical' : 'warn',
      category: 'thermal',
      label: `Elevated AIO coolant (${metrics.coolantC.toFixed(1)} °C)`,
      detail: `High loop soak compresses CPU cooling headroom (CPU-loop ΔT ${(diag?.cpuCoolantDeltaC ?? 0).toFixed(1)} °C).`,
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
      label: `Cooling bank stalled (${COOLING_BANKS.filter(([key]) => stalledBanks.includes(key)).map(([, label]) => label).join(', ')})`,
      detail: 'A cooling bank expected to be running reported zero RPM.',
    });
  }
  if (idleNoiseWastePenalty > 0) {
    issues.push({
      id: 'idle-fallback-leak',
      severity: 'warn',
      category: 'stability',
      label: `Phantom idle ramp (${Math.round(Math.max(metrics.duties.top, metrics.duties.bottom))}% at cool idle)`,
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
  if (noiseDba >= 39.5) {
    issues.push({
      id: 'high-noise',
      severity: noiseDba >= 43 ? 'critical' : 'warn',
      category: 'acoustic',
      label: `High acoustic output (${noiseDba.toFixed(1)} dBA)`,
      detail: `High fan RPM and/or filter turbulence drives noticeable noise.`,
    });
  }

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
      noise: noiseNorm * 65,
      power: powerNorm * 35,
      dustIngress: dustIngressPenalty,
      recirculation: recircPenalty,
      stagnantAir: stagnantPenalty,
      backflow: backflowPenalty,
      bypass: bypassPenalty,
      sensorFault: sensorFaultPenalty,
      fanStall: fanStallPenalty,
      directDeductions,
    } satisfies CoolingPenalties,
    issues,
    grade: scoreToGrade(score, overTarget.length, unsafeFallbacks.length + stalledBanks.length),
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
