const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 1.0.0 (Stable)
 * and 1.0.0-lite (Stable Lite).
 *
 * Pre-cools radiator coolant and CPU/GPU thermal transfers ahead of sustained combined loads
 * in warm rooms or dusty filters while preserving buffered desktop burst immunity.
 */
const curveCompensation = new Map([
  ['RS120 radiator intake · CPU', { room: 0.54, dust: 7.5 }],
  ['RS120 radiator intake · harsh-filter thermal protection', { room: 0.5, dust: 6 }],
  ['RS120 radiator intake · GPU edge assist', { room: 0.72, dust: 10 }],
  ['RS120 radiator intake · GPU hotspot assist', { room: 0.72, dust: 10 }],
  ['RS120 radiator intake · GPU VRAM assist', { room: 0.65, dust: 9.5 }],
  ['P12 Pro Reverse bottom intake · GPU edge', { room: 0.2, dust: 3.5 }],
  ['P12 Pro Reverse bottom intake · GPU hotspot', { room: 0.2, dust: 3.5 }],
  ['P12 Pro Reverse bottom intake · GPU VRAM', { room: 0.2, dust: 3.5 }],
  ['B4 top exhaust · GPU edge', { room: 0.15, dust: 2.5 }],
  ['B4 top exhaust · GPU hotspot', { room: 0.15, dust: 2.5 }],
  ['B4 top exhaust · GPU VRAM', { room: 0.15, dust: 2.5 }],
  ['Nautilus pump · CPU boost', { room: 0.5, dust: 4 }],
]);

/**
 * Compute the virtual temperature advance (°C) applied to a 1.0.0 / 1.0.0-lite curve
 * under elevated room temperatures above 25 °C and dust-filter fouling in [0, 1].
 */
export function stableCurveShift(curveName, { ambientC, dustBuildup = 0 } = {}) {
  const factors = curveCompensation.get(curveName);
  if (!factors) return 0;

  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default stableCurveShift;
