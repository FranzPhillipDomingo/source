import { stableCurveShift } from '../1.0.0/environment.mjs';

/**
 * Environmental temperature-shift hook for 1.0.0-lite (Stable Lite).
 * Shares the validated compensation curve table from 1.0.0 (Stable).
 */
export function stableLiteCurveShift(curveName, environment) {
  return stableCurveShift(curveName, environment);
}

export default stableLiteCurveShift;
