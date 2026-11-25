import { clamp } from '@/lib/caseGeometry';
import type { CFDMetrics } from './cfdSolver';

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

export function coolingPerformance(metrics: CFDMetrics, ambientC: number) {
  const powerW = COOLING_BANKS.reduce((total, [key, , referenceRpm, watts]) => {
    const ratio = Math.max(0, metrics.rpms[key] / referenceRpm);
    return total + watts * (0.18 * ratio + 0.82 * ratio ** 3);
  }, 0);
  let mostLimited: string = COOLING_TARGETS[0][1];
  let burden = -Infinity;
  let headroomC = Infinity;
  const overTarget: string[] = [];
  for (const [key, label, limit] of COOLING_TARGETS) {
    const temp = metrics.physicalTemps[key];
    const fraction = (temp - ambientC) / Math.max(1, limit - ambientC);
    if (fraction > burden) {
      burden = fraction;
      mostLimited = label;
      headroomC = limit - temp;
    }
    if (temp >= limit) overTarget.push(label);
  }
  const heat = metrics.heatBalance;
  const rejectedW = heat.exhaustW + heat.surfaceLossW;
  const wattsPerWatt = powerW > 0 && rejectedW >= 0 ? rejectedW / powerW : null;
  const score = 100 * clamp(1 - 0.7 * Math.max(0, burden) - 0.3 * powerW / FULL_SPEED_W, 0, 1);
  const changing = Math.abs(heat.storedW) > heat.inputW * 0.05;
  return { powerW, rejectedW, wattsPerWatt, score, mostLimited, headroomC, overTarget, burden, changing };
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
