const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 2.0.2-gen2-opt.
 * Keeps 30 °C clean idle inside flat plateaus while maintaining RS120 < 90 °C headroom
 * and preserving strict Vertical AeroDeck > Bottom series RPM lead under warm/dusty loads.
 */
const gen2OptCompensation = new Map([
  ['RS120 radiator intake · CPU', { room: 0.45, dust: 26.0 }],
  ['RS120 radiator intake · high-temp guard', { room: 1.25, dust: 31.0 }],
  ['RS120 radiator intake · GPU hotspot assist', { room: 0.32, dust: 11.0 }],
  ['RS120 radiator intake · SSD assist', { room: 0.25, dust: 4.5 }],
  ['B4 top exhaust · CPU', { room: 0.35, dust: 9.0 }],
  ['B4 top exhaust · GPU hotspot', { room: 0.2, dust: 6.0 }],
  ['B4 top exhaust · SSD', { room: 0.25, dust: 4.0 }],
  ['B4 top exhaust · DIMM 1', { room: 0.2, dust: 3.0 }],
  ['B4 top exhaust · DIMM 3', { room: 0.2, dust: 3.0 }],
  ['Vertical AeroDeck intake · GPU edge', { room: 0.25, dust: 5.5 }],
  ['Vertical AeroDeck intake · GPU hotspot', { room: 0.2, dust: 6.5 }],
  ['Vertical AeroDeck intake · GPU VRAM', { room: 0.2, dust: 4.5 }],
  ['Vertical AeroDeck intake · CPU assist', { room: 0.2, dust: 6.0 }],
  ['Vertical AeroDeck intake · SSD assist', { room: 0.45, dust: 6.0 }],
  ['P12 Pro Reverse bottom intake · GPU edge', { room: 0.2, dust: 4.0 }],
  ['P12 Pro Reverse bottom intake · GPU hotspot', { room: 0.15, dust: 4.5 }],
  ['P12 Pro Reverse bottom intake · GPU VRAM', { room: 0.15, dust: 3.5 }],
  ['P12 Pro Reverse bottom intake · CPU assist', { room: 0.15, dust: 4.5 }],
  ['P12 Pro Reverse bottom intake · SSD assist', { room: 0.4, dust: 5.0 }],
  ['Nautilus pump · CPU boost', { room: 0.14, dust: 14.0 }],
]);

export function gen2OptCurveShift(curveName, environment = {}) {
  const factors = gen2OptCompensation.get(curveName);
  if (!factors) return 0;
  const { ambientC, dustBuildup = 0 } = environment;
  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default gen2OptCurveShift;
