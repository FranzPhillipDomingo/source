const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 0.1.0-beta.3.
 *
 * Compared with beta.2, intake GPU assists pre-cool loop liquid earlier as ambient room
 * temperature or filter fouling rises, while CPU plateaus stay buffered below 56 °C so
 * 3 s light-desktop bursts remain silent even in a 35 °C room.
 */
const curveCompensation = new Map([
  ['RS120 radiator intake · CPU', { room: 0.55, dust: 7 }],
  ['RS120 radiator intake · harsh-filter thermal protection', { room: 0.35, dust: 5 }],
  ['RS120 radiator intake · GPU edge assist', { room: 0.75, dust: 10 }],
  ['RS120 radiator intake · GPU hotspot assist', { room: 0.75, dust: 10 }],
  ['RS120 radiator intake · GPU VRAM assist', { room: 0.65, dust: 9 }],
  ['P12 Pro Reverse bottom intake · GPU edge', { room: 0.25, dust: 4 }],
  ['P12 Pro Reverse bottom intake · GPU hotspot', { room: 0.25, dust: 4 }],
  ['P12 Pro Reverse bottom intake · GPU VRAM', { room: 0.25, dust: 4 }],
  ['B4 top exhaust · GPU edge', { room: 0.2, dust: 3 }],
  ['B4 top exhaust · GPU hotspot', { room: 0.2, dust: 3 }],
  ['B4 top exhaust · GPU VRAM', { room: 0.2, dust: 3 }],
  ['Nautilus pump · CPU boost', { room: 0.5, dust: 4 }],
]);

/**
 * Compute the virtual temperature advance (°C) applied to a 0.1.0-beta.3 curve
 * under elevated room temperatures above 25 °C and dust-filter fouling in [0, 1].
 */
export function beta3CurveShift(curveName, { ambientC, dustBuildup = 0 } = {}) {
  const factors = curveCompensation.get(curveName);
  if (!factors) return 0;

  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default beta3CurveShift;
