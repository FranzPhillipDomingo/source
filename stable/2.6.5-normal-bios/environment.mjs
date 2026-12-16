const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 2.6.5 - normal bios profile.
 * Same factors as 2.6.5 - extreme RSC; entries for curves this profile does not use are never queried.
 * Keeps 30 °C clean idle inside flat plateaus while pairing with even 50/50 RPM-linear curves
 * across all 5 controllable banks within real hardware ceilings (CPU <= 95 °C, GPU hotspot <= 110 °C,
 * GPU edge/VRAM <= 95 °C, SSD <= 70 °C, DIMM <= 85 °C).
 */
const extreme260Compensation = new Map([
  ['RS120 radiator intake · CPU', { room: 0.44, dust: 6.5 }],
  ['RS120 radiator intake · high-temp guard', { room: 0.40, dust: 5.5 }],
  ['RS120 radiator intake · GPU hotspot assist', { room: 0.15, dust: 4.0 }],
  ['RS120 radiator intake · SSD assist', { room: 0.15, dust: 3.0 }],
  ['B4 top exhaust · CPU', { room: 0, dust: 0 }],
  ['B4 top exhaust · GPU edge', { room: 0, dust: 0 }],
  ['B4 top exhaust · GPU hotspot', { room: 0, dust: 0 }],
  ['B4 top exhaust · GPU VRAM', { room: 0, dust: 0 }],
  ['B4 top exhaust · SSD', { room: 0.15, dust: 3.0 }],
  ['B4 top exhaust · DIMM 1', { room: 0.20, dust: 3.0 }],
  ['B4 top exhaust · DIMM 3', { room: 0.20, dust: 3.0 }],
  ['Vertical AeroDeck intake · GPU edge', { room: 0.10, dust: 5.4 }],
  ['Vertical AeroDeck intake · GPU hotspot', { room: 0.10, dust: 6.0 }],
  ['Vertical AeroDeck intake · GPU VRAM', { room: 0.08, dust: 4.2 }],
  ['Vertical AeroDeck intake · CPU assist', { room: 0, dust: 0 }],
  ['Vertical AeroDeck intake · SSD assist', { room: 0.25, dust: 4.0 }],
  ['P12 Pro Reverse bottom intake · GPU edge', { room: 0.08, dust: 4.05 }],
  ['P12 Pro Reverse bottom intake · GPU hotspot', { room: 0.08, dust: 4.5 }],
  ['P12 Pro Reverse bottom intake · GPU VRAM', { room: 0.064, dust: 3.15 }],
  ['P12 Pro Reverse bottom intake · CPU assist', { room: 0, dust: 0 }],
  ['P12 Pro Reverse bottom intake · SSD assist', { room: 0.20, dust: 3.5 }],
  ['Nautilus pump · CPU boost', { room: 0.25, dust: 14.0 }],
]);

export function extreme260CurveShift(curveName, environment = {}) {
  const factors = extreme260Compensation.get(curveName);
  if (!factors) return 0;
  const { ambientC, dustBuildup = 0 } = environment;
  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default extreme260CurveShift;
