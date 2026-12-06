import { stableCurveShift } from '../1.0.0.2/environment.mjs';

const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for
 * 1.1.0-aerodeck and 1.1.0-lite-aerodeck, extending 1.0.0.2 with outer
 * Vertical AeroDeck intake compensation.
 */
const aerodeckCompensation = new Map([
  ['Vertical AeroDeck intake · GPU edge', { room: 0.2, dust: 3.5 }],
  ['Vertical AeroDeck intake · GPU hotspot', { room: 0.2, dust: 3.5 }],
  ['Vertical AeroDeck intake · GPU VRAM', { room: 0.2, dust: 3.5 }],
]);

/**
 * Compute the virtual temperature advance (°C) applied to a 1.1.0-aerodeck curve
 * under elevated room temperatures above 25 °C and dust-filter fouling in [0, 1].
 */
export function aerodeckCurveShift(curveName, environment = {}) {
  const base = stableCurveShift(curveName, environment);
  if (base !== 0) return base;

  const factors = aerodeckCompensation.get(curveName);
  if (!factors) return 0;

  const { ambientC, dustBuildup = 0 } = environment;
  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default aerodeckCurveShift;
