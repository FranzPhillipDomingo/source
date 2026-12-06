import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCE_ROOT, writeReleasePair } from './profile-builder.mjs';

export const AERODECK_150_CURVE_SETS = {
  // Side 360mm radiator: 3x ARCTIC P12 Pro PST CO (5-100%, 600-3,000 RPM, 6.9 mmH2O)
  radMinPercent: 10,
  radCpu: [[25, 10], [56, 12], [62, 19], [67, 29], [72, 46], [77, 68], [82, 86], [86, 98], [88, 100]],
  radHarshFilter: [[25, 10], [79, 10], [82.5, 86], [85.5, 97], [87.5, 100]],
  radGpuEdge: [[25, 10], [56, 10], [64, 15], [71, 22], [76, 30], [80, 42], [83, 56]],
  radGpuHotspot: [[25, 10], [60, 10], [69, 16], [78, 23], [85, 34], [90, 48], [95, 68]],
  radGpuVram: [[25, 10], [64, 10], [73, 15], [81, 22], [88, 34], [92, 48]],
  radSsd: [[25, 10], [50, 10], [55, 16], [59.5, 28], [62.5, 42], [65, 56]],
  radDimm: [[25, 10], [51, 10], [57, 16], [62, 26], [67, 40], [71, 56]],
  radCpuFallbackDuty: 100,
  radPostLoadRecovery: { idleTemp: 60, idleSpeed: 0, loadTemp: 75, loadSpeed: 24, downDelay: 45 },
  pumpCpuBoost: [[25, 75], [64, 75], [75, 100]],

  // Back Exhaust: 2x ARCTIC P12 Slim PWM PST (control/1)
  topMinPercent: 13,
  topCpu: [[25, 13], [61, 13], [69, 20], [76, 31], [81.5, 44], [86, 56], [89.5, 64], [95, 72]],
  topGpuEdge: [[25, 13], [54, 13], [63, 17], [71, 23], [77, 35], [81, 50], [83, 66], [84.5, 76]],
  topGpuHotspot: [[25, 13], [63, 13], [71, 17], [80, 23], [87, 35], [91.5, 50], [94.5, 64], [97, 76]],
  topGpuVram: [[25, 13], [68, 13], [76, 21], [82, 34], [87, 48], [91, 64], [93, 76]],
  topSsd: [[25, 13], [54, 13], [58.5, 26], [61.5, 46], [63.5, 64], [65, 76]],
  topDimm: [[25, 13], [53, 13], [59, 28], [63.5, 44], [67, 62], [71, 76]],
  topHarshFilter: [[25, 13], [83.5, 13], [86, 56], [89, 68]],
  topSimCpu: [[25, 0], [74, 0], [79, 36], [83.5, 48], [88, 56], [93, 66]],
  topSimGpu: [[25, 0], [72, 0], [77, 36], [83, 48], [89, 58], [94, 70]],

  // Inner Front Intake: 3x ARCTIC P12 Pro Reverse (control/2, 500-3,000 RPM)
  // Stays safely behind outer Corsair RS120 RPM across all loads
  bottomMinPercent: 8,
  bottomGpuEdge: [[25, 8], [64, 8], [72, 15], [78, 24], [81.5, 36], [84, 50], [85.5, 60]],
  bottomGpuHotspot: [[25, 8], [72, 8], [81, 15], [88, 24], [92, 36], [95, 50], [97, 60]],
  bottomGpuVram: [[25, 8], [68, 8], [77, 15], [84, 24], [88.5, 36], [91, 48], [93, 60]],
  bottomCpuAssist: [[25, 8], [87, 8], [91, 18], [95, 26]],
  bottomSsdAssist: [[25, 8], [58, 8], [62, 20], [65, 32]],
  bottomSsdFallbackDuty: 28,

  // Outer Vertical AeroDeck: 3x Corsair RS120 (control/3, 20-100%, 425-2,096 RPM, 4.15 mmH2O)
  // Minimum 32% (670 RPM) keeps RS120 safely above its 20% stall floor while leading P12 Pro Reverse (556 RPM)
  aerodeckMinPercent: 32,
  aerodeckGpuEdge: [[25, 32], [56, 32], [64, 42], [72, 54], [78, 72], [81.5, 88], [84, 98], [85.5, 100]],
  aerodeckGpuHotspot: [[25, 32], [64, 32], [72, 42], [81, 54], [88, 72], [92, 88], [95, 98], [97, 100]],
  aerodeckGpuVram: [[25, 32], [66, 32], [76, 44], [83, 58], [88, 76], [91, 90], [93, 98]],
  aerodeckCpuAssist: [[25, 32], [87, 32], [91, 56], [95, 72]],
  aerodeckSsdAssist: [[25, 32], [58, 32], [62, 54], [65, 72]],
  aerodeckSsdFallbackDuty: 34,
};

export const AERODECK_150_LITE_CURVE_SETS = {
  ...AERODECK_150_CURVE_SETS,
  radCpu: [[25, 10], [55, 13], [61.5, 25], [67, 34], [72, 48], [77, 68], [82, 86], [86, 98], [88, 100]],
  topCpu: [[25, 13], [60.5, 13], [64, 19], [69, 23], [76, 31], [81.5, 44], [86, 56], [89.5, 64], [95, 72]],
};

export function writeAeroDeck150Profiles(
  fullCurves = AERODECK_150_CURVE_SETS,
  liteCurves = AERODECK_150_LITE_CURVE_SETS,
) {
  return writeReleasePair([
    {
      name: '1.5.0-aerodeck',
      label: '1.5.0-aerodeck',
      baseProfileId: 'stable110',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/1.5.0-aerodeck'),
      isLite: false,
      curves: fullCurves,
    },
    {
      name: '1.5.0-lite-aerodeck',
      label: '1.5.0-lite-aerodeck',
      baseProfileId: 'stable110Lite',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/1.5.0-lite-aerodeck'),
      isLite: true,
      curves: liteCurves,
    },
  ]);
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  for (const w of writeAeroDeck150Profiles()) {
    console.log(`${w.name}: wrote ${w.curves} curves -> ${w.outPath}`);
  }
}
