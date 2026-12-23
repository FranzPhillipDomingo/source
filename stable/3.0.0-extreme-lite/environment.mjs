const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 3.0.0 - extreme lite.
 * Compressed 20-curve profile derived from 3.0.0 - extreme with identical active thermal response.
 */
const extreme300LiteCompensation = new Map([
  ["P12 Pro PST radiator intake · CPU", { room: 0.04, dust: 0.6 }],
  ["P12 Pro PST radiator intake · high-temp guard", { room: 0.04, dust: 0.6 }],
  ["P12 Pro PST radiator intake · SSD assist", { room: 0.15, dust: 3 }],
  ["Vertical AeroDeck intake · GPU hotspot", { room: 0.1, dust: 6 }],
  ["Nautilus pump · CPU boost", { room: 0.25, dust: 10 }],
]);

export function extreme300LiteCurveShift(curveName, environment = {}) {
  const factors = extreme300LiteCompensation.get(curveName);
  if (!factors) return 0;
  const { ambientC, dustBuildup = 0 } = environment;
  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default extreme300LiteCurveShift;
