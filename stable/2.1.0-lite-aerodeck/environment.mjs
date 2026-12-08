import { aerodeck210CurveShift } from '../2.1.0-aerodeck/environment.mjs';

/**
 * Environmental temperature-shift hook for 2.1.0-lite-aerodeck.
 * Shares the calibrated compensation table from 2.1.0-aerodeck.
 */
export function aerodeck210LiteCurveShift(curveName, environment) {
  return aerodeck210CurveShift(curveName, environment);
}

export default aerodeck210LiteCurveShift;
