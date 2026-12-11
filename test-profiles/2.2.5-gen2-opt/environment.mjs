const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 2.2.5-gen2-opt.
 * Keeps 30 °C clean idle inside flat plateaus while scaling all active scenarios up to 100%
 * (95% on Inner Front Bottom for >= +132 RPM series lead behind 100% Vertical AeroDeck).
 */
const gen225OptCompensation = new Map([
  ['RS120 radiator intake · CPU', { room: 0.50, dust: 9.0 }],
  ['RS120 radiator intake · high-temp guard', { room: 1.10, dust: 12.0 }],
  ['RS120 radiator intake · GPU hotspot assist', { room: 0.20, dust: 6.5 }],
  ['RS120 radiator intake · SSD assist', { room: 0.15, dust: 3.0 }],
  ['B4 top exhaust · CPU', { room: 0.25, dust: 6.0 }],
  ['B4 top exhaust · GPU hotspot', { room: 0.15, dust: 3.0 }],
  ['B4 top exhaust · SSD', { room: 0.15, dust: 3.0 }],
  ['B4 top exhaust · DIMM 1', { room: 0.20, dust: 3.0 }],
  ['B4 top exhaust · DIMM 3', { room: 0.20, dust: 3.0 }],
  ['Vertical AeroDeck intake · GPU edge', { room: 0.25, dust: 11.5 }],
  ['Vertical AeroDeck intake · GPU hotspot', { room: 0.25, dust: 13.0 }],
  ['Vertical AeroDeck intake · GPU VRAM', { room: 0.20, dust: 8.0 }],
  ['Vertical AeroDeck intake · CPU assist', { room: 0.25, dust: 8.5 }],
  ['Vertical AeroDeck intake · SSD assist', { room: 0.25, dust: 4.0 }],
  ['P12 Pro Reverse bottom intake · GPU edge', { room: 0.20, dust: 8.5 }],
  ['P12 Pro Reverse bottom intake · GPU hotspot', { room: 0.20, dust: 9.5 }],
  ['P12 Pro Reverse bottom intake · GPU VRAM', { room: 0.15, dust: 6.0 }],
  ['P12 Pro Reverse bottom intake · CPU assist', { room: 0.20, dust: 6.5 }],
  ['P12 Pro Reverse bottom intake · SSD assist', { room: 0.20, dust: 3.5 }],
  ['Nautilus pump · CPU boost', { room: 0.35, dust: 14.0 }],
]);

export function gen225OptCurveShift(curveName, environment = {}) {
  const factors = gen225OptCompensation.get(curveName);
  if (!factors) return 0;
  const { ambientC, dustBuildup = 0 } = environment;
  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default gen225OptCurveShift;
