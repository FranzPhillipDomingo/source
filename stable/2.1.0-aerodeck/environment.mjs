import { aerodeck200CurveShift } from '../2.0.0-aerodeck/environment.mjs';

const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for
 * 2.1.0-aerodeck (3 × ARCTIC P12 Pro PST CO on radiator, 3 × P12 Pro PST CO on AeroDeck,
 * 3 × P12 Pro Reverse inner front, 2 × Lian Li B4 stock slim back exhaust).
 */
const aerodeck210Compensation = new Map([
  ['P12 Pro PST CO radiator intake · CPU', { room: 0.32, dust: 5.2 }],
  ['P12 Pro PST CO radiator intake · harsh-filter thermal protection', { room: 0.34, dust: 5.5 }],
  ['P12 Pro PST CO radiator intake · GPU edge assist', { room: 0.14, dust: 3.5 }],
  ['P12 Pro PST CO radiator intake · GPU hotspot assist', { room: 0.12, dust: 3.5 }],
  ['P12 Pro PST CO radiator intake · GPU VRAM assist', { room: 0.12, dust: 3.0 }],
  ['P12 Pro PST CO radiator intake · SSD assist', { room: 0.15, dust: 3.0 }],
  ['P12 Pro PST CO radiator intake · DIMM 1 assist', { room: 0.15, dust: 3.0 }],
  ['P12 Pro PST CO radiator intake · DIMM 3 assist', { room: 0.15, dust: 3.0 }],
]);

export function aerodeck210CurveShift(curveName, environment = {}) {
  const factors = aerodeck210Compensation.get(curveName);
  if (factors) {
    const { ambientC, dustBuildup = 0 } = environment;
    const warmingC = Number.isFinite(ambientC)
      ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
      : 0;
    const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
    return warmingC * factors.room + dust * factors.dust;
  }

  return aerodeck200CurveShift(curveName, environment);
}

export default aerodeck210CurveShift;
