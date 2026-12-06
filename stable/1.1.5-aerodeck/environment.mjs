import { stableCurveShift } from '../1.0.0.2/environment.mjs';

const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for
 * 1.1.5-aerodeck and 1.1.5-lite-aerodeck.
 *
 * Gives the outer Vertical AeroDeck bank (6.9 mmH₂O behind the PVC magnetic filter)
 * stronger dust and warm-room compensation so it absorbs filter fouling ahead of the
 * inner P12 Pro Reverse bank and prevents plenum starvation.
 */
const aerodeck115Compensation = new Map([
  ['Vertical AeroDeck intake · GPU edge', { room: 0.30, dust: 5.5 }],
  ['Vertical AeroDeck intake · GPU hotspot', { room: 0.30, dust: 5.5 }],
  ['Vertical AeroDeck intake · GPU VRAM', { room: 0.30, dust: 5.5 }],
  ['Vertical AeroDeck intake · CPU assist', { room: 0.20, dust: 3.5 }],
  ['Vertical AeroDeck intake · SSD assist', { room: 0.20, dust: 4.0 }],
  ['P12 Pro Reverse bottom intake · CPU assist', { room: 0.15, dust: 2.5 }],
]);

/**
 * Compute the virtual temperature advance (°C) applied to a 1.1.5-aerodeck curve
 * under elevated room temperatures above 25 °C and dust-filter fouling in [0, 1].
 */
export function aerodeck115CurveShift(curveName, environment = {}) {
  const factors = aerodeck115Compensation.get(curveName);
  if (factors) {
    const { ambientC, dustBuildup = 0 } = environment;
    const warmingC = Number.isFinite(ambientC)
      ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
      : 0;
    const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
    return warmingC * factors.room + dust * factors.dust;
  }

  return stableCurveShift(curveName, environment);
}

export default aerodeck115CurveShift;
