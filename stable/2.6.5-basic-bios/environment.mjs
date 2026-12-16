const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 2.6.5 - basic bios profile.
 * Reuses the dominant per-bank factors from the 2.6.5 extreme calibration, keyed to the
 * profile's 5 simple bank curves (one per controllable header).
 */
const basicBiosCompensation = new Map([
  ['RS120 radiator intake', { room: 0.44, dust: 6.5 }],
  ['B4 top exhaust', { room: 0, dust: 0 }],
  ['P12 Pro Reverse bottom intake', { room: 0.08, dust: 4.5 }],
  ['Vertical AeroDeck intake', { room: 0.10, dust: 6.0 }],
  ['Nautilus pump', { room: 0.25, dust: 14.0 }],
]);

export function basicBiosCurveShift(curveName, environment = {}) {
  const factors = basicBiosCompensation.get(curveName);
  if (!factors) return 0;
  const { ambientC, dustBuildup = 0 } = environment;
  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default basicBiosCurveShift;
