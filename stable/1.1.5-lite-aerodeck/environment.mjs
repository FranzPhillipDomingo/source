import { aerodeck115CurveShift } from '../1.1.5-aerodeck/environment.mjs';

/**
 * Environmental temperature-shift hook for 1.1.5-lite-aerodeck.
 * Shares the validated compensation curve table from 1.1.5-aerodeck.
 */
export function aerodeck115LiteCurveShift(curveName, environment) {
  return aerodeck115CurveShift(curveName, environment);
}

export default aerodeck115LiteCurveShift;
