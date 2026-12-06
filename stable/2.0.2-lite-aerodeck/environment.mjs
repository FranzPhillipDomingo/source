import { aerodeck200LiteCurveShift } from '../2.0.0-lite-aerodeck/environment.mjs';

/**
 * Environmental temperature-shift hook for 2.0.2-lite-aerodeck.
 * Uses 1.7.0's pump boost compensation (matching the 75-100% / 61-70 C pump curve)
 * and shares all chassis/radiator compensation with 2.0.0-lite-aerodeck.
 */
export function aerodeck202LiteCurveShift(curveName, environment = {}) {
  if (curveName === 'Nautilus pump · CPU boost') {
    const { ambientC, dustBuildup = 0 } = environment;
    const warmingC = Number.isFinite(ambientC) ? Math.max(0, Math.min(12, ambientC - 25)) : 0;
    const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
    return warmingC * 0.45 + dust * 4.0;
  }

  return aerodeck200LiteCurveShift(curveName, environment);
}

export default aerodeck202LiteCurveShift;
