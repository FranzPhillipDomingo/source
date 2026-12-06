import { stableCurveShift } from '../1.0.0.2/environment.mjs';

const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for
 * 1.7.0-aerodeck and 1.7.0-lite-aerodeck (ARCTIC P12 Pro PST CO on radiator,
 * Corsair RS120 on Vertical AeroDeck).
 *
 * Calibrated for surgical high-load radiator headroom at warm ambient + dust
 * without over-spinning P12 Pro PST CO during 1080p/1440p/4K gaming stages.
 */
const aerodeck170Compensation = new Map([
  ['RS120 radiator intake · CPU', { room: 0.28, dust: 5.2 }],
  ['RS120 radiator intake · harsh-filter thermal protection', { room: 0.30, dust: 5.5 }],
  ['RS120 radiator intake · GPU edge assist', { room: 0.20, dust: 4.2 }],
  ['RS120 radiator intake · GPU hotspot assist', { room: 0.20, dust: 4.2 }],
  ['RS120 radiator intake · GPU VRAM assist', { room: 0.20, dust: 4.2 }],
  ['RS120 radiator intake · SSD assist', { room: 0.18, dust: 3.5 }],
  ['RS120 radiator intake · DIMM 1 assist', { room: 0.18, dust: 3.5 }],
  ['RS120 radiator intake · DIMM 3 assist', { room: 0.18, dust: 3.5 }],
  ['Vertical AeroDeck intake · GPU edge', { room: 0.22, dust: 4.5 }],
  ['Vertical AeroDeck intake · GPU hotspot', { room: 0.22, dust: 4.5 }],
  ['Vertical AeroDeck intake · GPU VRAM', { room: 0.22, dust: 4.5 }],
  ['Vertical AeroDeck intake · CPU assist', { room: 0.15, dust: 3.0 }],
  ['Vertical AeroDeck intake · SSD assist', { room: 0.18, dust: 3.5 }],
  ['P12 Pro Reverse bottom intake · GPU edge', { room: 0.14, dust: 2.8 }],
  ['P12 Pro Reverse bottom intake · GPU hotspot', { room: 0.14, dust: 2.8 }],
  ['P12 Pro Reverse bottom intake · GPU VRAM', { room: 0.14, dust: 2.8 }],
  ['P12 Pro Reverse bottom intake · CPU assist', { room: 0.12, dust: 2.0 }],
  ['Nautilus pump · CPU boost', { room: 0.45, dust: 4.0 }],
]);

/**
 * Compute the virtual temperature advance (°C) applied to a 1.7.0-aerodeck curve
 * under elevated room temperatures above 25 °C and dust-filter fouling in [0, 1].
 */
export function aerodeck170CurveShift(curveName, environment = {}) {
  const factors = aerodeck170Compensation.get(curveName);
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

export default aerodeck170CurveShift;
