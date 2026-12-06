import { aerodeckCurveShift } from '../1.1.0-aerodeck/environment.mjs';

/**
 * Environmental temperature-shift hook for 1.1.0-lite-aerodeck.
 * Shares the validated compensation curve table from 1.1.0-aerodeck.
 */
export function aerodeckLiteCurveShift(curveName, environment) {
  return aerodeckCurveShift(curveName, environment);
}

export default aerodeckLiteCurveShift;
