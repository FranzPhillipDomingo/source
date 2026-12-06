import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCE_ROOT, writeReleasePair } from '../aerodeck-1.5.0/profile-builder.mjs';

export const AERODECK_170_CURVE_SETS = {
  // Side 360mm radiator: 3x ARCTIC P12 Pro PST CO (5-100%, 600-3,000 RPM, 6.9 mmH2O)
  // Quiet gaming floor (650-1,100 RPM), RS120-equivalent efficiency through 85.5 C (< 39.5 dBA),
  // and surgical 3,000 RPM (6.9 mmH2O) turbo knee above 86.5 C for zero-overheat 30 C CPU/Combined loads.
  radMinPercent: 10,
  radCpu: [[25, 10], [56, 11], [62, 17], [67, 24], [72, 33], [77, 44], [82, 57], [85.5, 67], [87.2, 95], [88.5, 100]],
  radHarshFilter: [[25, 10], [83.2, 10], [85.8, 72], [87.2, 98], [88.5, 100]],
  radGpuEdge: [[25, 10], [61, 10], [69, 13], [76, 17], [80.5, 24], [83.5, 34]],
  radGpuHotspot: [[25, 10], [65, 10], [75, 13], [83, 17], [88.5, 24], [92.5, 34], [95, 48]],
  radGpuVram: [[25, 10], [67, 10], [76, 13], [84, 18], [89.5, 26], [93, 40]],
  radSsd: [[25, 10], [51, 10], [56, 19], [59.5, 32], [62, 46], [65, 60]],
  radDimm: [[25, 10], [54, 10], [60, 14], [64.5, 22], [68, 34], [71, 46]],
  radCpuFallbackDuty: 100,
  radPostLoadRecovery: { idleTemp: 60, idleSpeed: 0, loadTemp: 75, loadSpeed: 20, downDelay: 30 },
  pumpCpuBoost: [[25, 75], [61, 75], [70, 100]],

  // Back Exhaust: 2x ARCTIC P12 Slim PWM PST (control/1)
  topMinPercent: 12,
  topCpu: [[25, 12], [61, 12], [69, 18], [76, 26], [82, 36], [86, 46], [89.5, 53], [95, 60]],
  topGpuEdge: [[25, 12], [56, 12], [65, 15], [72, 21], [78, 32], [81.5, 46], [83.5, 62], [85, 72]],
  topGpuHotspot: [[25, 12], [64, 12], [72, 15], [81, 21], [88, 32], [92, 46], [95, 60], [97, 72]],
  topGpuVram: [[25, 12], [69, 12], [77, 19], [83, 30], [88, 44], [91.5, 60], [93.5, 72]],
  topSsd: [[25, 12], [52, 12], [57, 25], [60.5, 42], [62.5, 58], [65, 70]],
  topDimm: [[25, 12], [54, 12], [60, 24], [64, 40], [67.5, 56], [71, 70]],
  topHarshFilter: [[25, 12], [84, 12], [86.5, 50], [89.5, 60]],
  topSimCpu: [[25, 0], [74, 0], [79, 32], [83.5, 43], [88, 52], [93, 60]],
  topSimGpu: [[25, 0], [72, 0], [77, 32], [83, 43], [89, 53], [94, 64]],
  topCpuFallbackDuty: 64,

  // Inner Front Intake: 3x ARCTIC P12 Pro Reverse (control/2, 500-3,000 RPM)
  // Quiet 6% (519 RPM) idle floor trailing Corsair RS120 (562 RPM) cleanly on every workload
  bottomMinPercent: 6,
  bottomGpuEdge: [[25, 6], [65, 6], [73, 12], [78.5, 19], [82, 30], [84.5, 42], [85.5, 54]],
  bottomGpuHotspot: [[25, 6], [73, 6], [82, 12], [88.5, 19], [92, 30], [95, 42], [97, 54]],
  bottomGpuVram: [[25, 6], [69, 6], [78, 12], [84.5, 19], [89, 30], [91.5, 42], [93, 54]],
  bottomCpuAssist: [[25, 6], [88, 6], [92, 14], [96, 22]],
  bottomSsdAssist: [[25, 6], [58, 6], [62, 16], [65, 28]],
  bottomSsdFallbackDuty: 28,

  // Outer Vertical AeroDeck: 3x Corsair RS120 (control/3, 20-100%, 425-2,096 RPM)
  // 27% (562 RPM) idle floor safely above 20% spin cutoff while leading inner P12 Pro Reverse (519 RPM)
  aerodeckMinPercent: 27,
  aerodeckGpuEdge: [[25, 27], [57, 27], [65, 33], [73, 44], [79, 60], [82, 76], [84.5, 90], [86, 98]],
  aerodeckGpuHotspot: [[25, 27], [65, 27], [73, 33], [82, 44], [88.5, 60], [92.5, 76], [95, 90], [97, 98]],
  aerodeckGpuVram: [[25, 27], [67, 27], [77, 35], [84, 48], [89, 66], [91.5, 82], [93, 94]],
  aerodeckCpuAssist: [[25, 27], [88, 27], [92, 46], [96, 62]],
  aerodeckSsdAssist: [[25, 27], [58, 27], [62, 44], [65, 62]],
  aerodeckSsdFallbackDuty: 34,
};

export const AERODECK_170_LITE_CURVE_SETS = {
  ...AERODECK_170_CURVE_SETS,
  radCpu: [[25, 10], [55, 12], [60.5, 22], [66.5, 29], [72, 36], [77, 45], [82, 57], [85.5, 67], [87.2, 95], [88.5, 100]],
  topCpu: [[25, 12], [60, 12], [63.5, 19], [69, 22], [76, 26], [82, 36], [86, 46], [89.5, 53], [95, 60]],
};

export function writeAeroDeck170Profiles(
  fullCurves = AERODECK_170_CURVE_SETS,
  liteCurves = AERODECK_170_LITE_CURVE_SETS,
) {
  return writeReleasePair([
    {
      name: '1.7.0-aerodeck',
      label: '1.7.0-aerodeck',
      baseProfileId: 'stable110',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/1.7.0-aerodeck'),
      isLite: false,
      curves: fullCurves,
    },
    {
      name: '1.7.0-lite-aerodeck',
      label: '1.7.0-lite-aerodeck',
      baseProfileId: 'stable110Lite',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/1.7.0-lite-aerodeck'),
      isLite: true,
      curves: liteCurves,
    },
  ]);
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  for (const w of writeAeroDeck170Profiles()) {
    console.log(`${w.name}: wrote ${w.curves} curves -> ${w.outPath}`);
  }
}
