const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

// Advance the intake curves as cooling headroom falls. The exhaust, emergency
// holds, and sensor-presence curves still use the reported component temperatures.
const curveCompensation = new Map([
  ['RS120 radiator intake · CPU', { room: 0.65, dust: 6 }],
  ['RS120 radiator intake · GPU edge assist', { room: 0.2, dust: 3 }],
  ['RS120 radiator intake · GPU hotspot assist', { room: 0.2, dust: 3 }],
  ['RS120 radiator intake · GPU VRAM assist', { room: 0.2, dust: 3 }],
  ['RS120 radiator intake · SSD assist', { room: 0.2, dust: 3 }],
  ['RS120 radiator intake · DIMM 1 assist', { room: 0.2, dust: 3 }],
  ['RS120 radiator intake · DIMM 3 assist', { room: 0.2, dust: 3 }],
  ['P12 Pro Reverse bottom intake · GPU edge', { room: 0.45, dust: 6 }],
  ['P12 Pro Reverse bottom intake · GPU hotspot', { room: 0.45, dust: 6 }],
  ['P12 Pro Reverse bottom intake · GPU VRAM', { room: 0.45, dust: 6 }],
  ['Nautilus pump · CPU boost', { room: 0.4, dust: 1.5 }],
]);

/**
 * @param {string} curveName
 * @param {{ ambientC: number, dustBuildup?: number }} environment
 */
export function beta2CurveShift(curveName, { ambientC, dustBuildup = 0 }) {
  const factors = curveCompensation.get(curveName);
  if (!factors) return 0;

  const warmingC = Number.isFinite(ambientC) ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C)) : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}
