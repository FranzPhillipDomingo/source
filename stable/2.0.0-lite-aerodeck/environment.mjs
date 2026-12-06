import { aerodeck200CurveShift } from '../2.0.0-aerodeck/environment.mjs';

/**
 * Environmental temperature-shift hook for 2.0.0-lite-aerodeck.
 * Shares the validated compensation table from 2.0.0-aerodeck.
 */
export function aerodeck200LiteCurveShift(curveName, environment) {
  return aerodeck200CurveShift(curveName, environment);
}

export default aerodeck200LiteCurveShift;
