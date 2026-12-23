const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 3.0.0 - extreme.
 * Tuned for ARCTIC P12 Pro PST on the 360 mm side radiator while respecting all hardware ceilings
 * (CPU <= 95 °C, GPU hotspot <= 110 °C, GPU edge <= 83 °C, GPU VRAM <= 92 °C, SSD <= 70 °C, DIMM <= 85 °C).
 */
const extreme300Compensation = new Map([
  ["P12 Pro PST radiator intake · CPU", { room: 0.04, dust: 0.6 }],
  ["P12 Pro PST radiator intake · high-temp guard", { room: 0.04, dust: 0.6 }],
  ["P12 Pro PST radiator intake · GPU hotspot assist", { room: 0.15, dust: 4 }],
  ["P12 Pro PST radiator intake · SSD assist", { room: 0.15, dust: 3 }],
  ["B4 top exhaust · CPU", { room: 0, dust: 0 }],
  ["B4 top exhaust · GPU edge", { room: 0, dust: 0 }],
  ["B4 top exhaust · GPU hotspot", { room: 0, dust: 0 }],
  ["B4 top exhaust · GPU VRAM", { room: 0, dust: 0 }],
  ["B4 top exhaust · SSD", { room: 0.15, dust: 3 }],
  ["B4 top exhaust · DIMM 1", { room: 0.2, dust: 3 }],
  ["B4 top exhaust · DIMM 3", { room: 0.2, dust: 3 }],
  ["Vertical AeroDeck intake · GPU edge", { room: 0.1, dust: 5.4 }],
  ["Vertical AeroDeck intake · GPU hotspot", { room: 0.1, dust: 6 }],
  ["Vertical AeroDeck intake · GPU VRAM", { room: 0.08, dust: 4.2 }],
  ["Vertical AeroDeck intake · CPU assist", { room: 0, dust: 0 }],
  ["Vertical AeroDeck intake · SSD assist", { room: 0.25, dust: 4 }],
  ["P12 Pro Reverse bottom intake · GPU edge", { room: 0.08, dust: 4.05 }],
  ["P12 Pro Reverse bottom intake · GPU hotspot", { room: 0.08, dust: 4.5 }],
  ["P12 Pro Reverse bottom intake · GPU VRAM", { room: 0.064, dust: 3.15 }],
  ["P12 Pro Reverse bottom intake · CPU assist", { room: 0, dust: 0 }],
  ["P12 Pro Reverse bottom intake · SSD assist", { room: 0.2, dust: 3.5 }],
  ["Nautilus pump · CPU boost", { room: 0.25, dust: 10 }],
]);

export function extreme300CurveShift(curveName, environment = {}) {
  const factors = extreme300Compensation.get(curveName);
  if (!factors) return 0;
  const { ambientC, dustBuildup = 0 } = environment;
  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default extreme300CurveShift;
