import { stableCurveShift } from '../1.0.0.2/environment.mjs';

const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for
 * 1.5.0-aerodeck and 1.5.0-lite-aerodeck (ARCTIC P12 Pro PST CO on radiator,
 * Corsair RS120 on Vertical AeroDeck).
 */
const aerodeck150Compensation = new Map([
  ['RS120 radiator intake · CPU', { room: 0.45, dust: 8.5 }],
  ['RS120 radiator intake · harsh-filter thermal protection', { room: 0.45, dust: 7.5 }],
  ['RS120 radiator intake · GPU edge assist', { room: 0.55, dust: 9.0 }],
  ['RS120 radiator intake · GPU hotspot assist', { room: 0.55, dust: 9.0 }],
  ['RS120 radiator intake · GPU VRAM assist', { room: 0.50, dust: 8.5 }],
  ['RS120 radiator intake · SSD assist', { room: 0.25, dust: 4.5 }],
  ['RS120 radiator intake · DIMM 1 assist', { room: 0.25, dust: 4.5 }],
  ['RS120 radiator intake · DIMM 3 assist', { room: 0.25, dust: 4.5 }],
  ['Vertical AeroDeck intake · GPU edge', { room: 0.30, dust: 6.0 }],
  ['Vertical AeroDeck intake · GPU hotspot', { room: 0.30, dust: 6.0 }],
  ['Vertical AeroDeck intake · GPU VRAM', { room: 0.30, dust: 6.0 }],
  ['Vertical AeroDeck intake · CPU assist', { room: 0.20, dust: 3.5 }],
  ['Vertical AeroDeck intake · SSD assist', { room: 0.20, dust: 4.0 }],
  ['P12 Pro Reverse bottom intake · GPU edge', { room: 0.18, dust: 3.5 }],
  ['P12 Pro Reverse bottom intake · GPU hotspot', { room: 0.18, dust: 3.5 }],
  ['P12 Pro Reverse bottom intake · GPU VRAM', { room: 0.18, dust: 3.5 }],
  ['P12 Pro Reverse bottom intake · CPU assist', { room: 0.15, dust: 2.5 }],
  ['Nautilus pump · CPU boost', { room: 0.45, dust: 4.0 }],
]);

/**
 * Compute the virtual temperature advance (°C) applied to a 1.5.0-aerodeck curve
 * under elevated room temperatures above 25 °C and dust-filter fouling in [0, 1].
 */
export function aerodeck150CurveShift(curveName, environment = {}) {
  const factors = aerodeck150Compensation.get(curveName);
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

export default aerodeck150CurveShift;
