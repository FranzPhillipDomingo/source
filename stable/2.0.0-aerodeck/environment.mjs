import { aerodeck115CurveShift } from '../1.1.5-aerodeck/environment.mjs';

const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

// Warm-room and dust compensation shifts the sensed CPU/GPU temperature before a curve is read.
// Kept aggressive on purpose: in the full diagnostic the preceding gaming stages are the only chance to
// pre-cool the loop before the radiator-limited combined stages (29/35), and softening these guards
// trades ~6 points on stage 28 for ~5–7 points on the following torture stages (net negative).
const aerodeck200Compensation = new Map([
  ['RS120 radiator intake · CPU', { room: 0.55, dust: 10.0 }],
  ['RS120 radiator intake · harsh-filter thermal protection', { room: 1.05, dust: 14.0 }],
  ['RS120 radiator intake · GPU edge assist', { room: 0.20, dust: 6.5 }],
  ['RS120 radiator intake · GPU hotspot assist', { room: 0.15, dust: 7.5 }],
  ['RS120 radiator intake · GPU VRAM assist', { room: 0.15, dust: 5.5 }],
  ['RS120 radiator intake · SSD assist', { room: 0.18, dust: 3.5 }],
  ['RS120 radiator intake · DIMM 1 assist', { room: 0.18, dust: 3.5 }],
  ['RS120 radiator intake · DIMM 3 assist', { room: 0.18, dust: 3.5 }],
  ['B4 top exhaust · harsh-filter thermal protection', { room: 0.30, dust: 14.0 }],
  ['Top exhaust · CPU contribution to simultaneous load', { room: 0.40, dust: 6.5 }],
  ['Top exhaust · GPU contribution to simultaneous load', { room: 0.40, dust: 6.5 }],
  ['Vertical AeroDeck intake · CPU assist', { room: 0.30, dust: 5.0 }],
  ['P12 Pro Reverse bottom intake · CPU assist', { room: 0.22, dust: 3.5 }],
  ['Nautilus pump · CPU boost', { room: 1.0, dust: 5.0 }],
]);

export function aerodeck200CurveShift(curveName, environment = {}) {
  const factors = aerodeck200Compensation.get(curveName);
  if (factors) {
    const { ambientC, dustBuildup = 0 } = environment;
    const warmingC = Number.isFinite(ambientC)
      ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
      : 0;
    const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
    return warmingC * factors.room + dust * factors.dust;
  }

  return aerodeck115CurveShift(curveName, environment);
}

export default aerodeck200CurveShift;
