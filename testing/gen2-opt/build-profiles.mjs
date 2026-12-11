import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';
import { SOURCE_ROOT } from '../aerodeck-1.1.5/build-profiles.mjs';

const SENSORS = {
  cpu: '/amdcpu/0/temperature/2',
  edge: 'ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU',
  hotspot: 'ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot',
  vram: 'ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory',
  ssd: '/nvme/0/temperature/0',
  dimm1: '/memory/dimm/1/temperature/0',
  dimm3: '/memory/dimm/3/temperature/0',
};

const fmtPoint = ([t, d]) => `${t},${d}`;

function makeFlatCurve(name, percent) {
  return { Name: name, IsHidden: true, CommandMode: 0, Percent: percent };
}

function makeGraphCurve(name, sensorId, points, hysteresis) {
  return {
    Name: name,
    IsHidden: true,
    CommandMode: 0,
    SelectedTempSource: { Identifier: sensorId },
    Points: points.map(fmtPoint),
    MaximumTemperature: 120,
    MinimumTemperature: 0,
    MaximumCommand: 100,
    HysteresisConfig: { ...hysteresis },
  };
}

function makeTriggerCurve(name, sensorId, { idleTemp, loadTemp, idleSpeed, loadSpeed, upDelay = 0, downDelay = 8 }) {
  return {
    Name: name,
    IsHidden: true,
    CommandMode: 0,
    SelectedTempSource: { Identifier: sensorId },
    LoadFanSpeed: loadSpeed,
    LoadTemperature: loadTemp,
    IdleFanSpeed: idleSpeed,
    IdleTemperature: idleTemp,
    ResponseTimeConfig: { ResponseTimeUp: upDelay, ResponseTimeDown: downDelay },
  };
}

function makeMixCurve(name, childNames, mixFunction = 0, isHidden = true) {
  return {
    Name: name,
    IsHidden: isHidden,
    CommandMode: 0,
    SelectedFanCurves: childNames.map((n) => ({ Name: n })),
    SelectedMixFunction: mixFunction,
  };
}

function makeReadingPresent(name, sensorId, duty) {
  return makeGraphCurve(name, sensorId, [[0, 0], [4, 0], [12, duty], [120, duty]], {
    ResponseTimeUp: 0,
    ResponseTimeDown: 0,
    HysteresisValueUp: 0,
    HysteresisValueDown: 0,
    IgnoreHysteresisAtLimits: false,
  });
}

export const GEN2_OPT_CURVE_SETS = {
  // Control minimums
  radMinPercent: 20,
  topMinPercent: 10,
  bottomMinPercent: 5,
  aerodeckMinPercent: 8,
  pumpMinPercent: 0,

  // Shared telemetry-loss fallback duties
  cpuFallbackDuty: 100,
  topCpuFallbackDuty: 50,
  gpuFallbackDuty: 50,
  chassisGpuFallbackDuty: 45,
  ssdFallbackDuty: 42,
  bottomSsdFallbackDuty: 28,
  dimmFallbackDuty: 30,

  // Side 360mm radiator: 3x Corsair RS120 (20-100%, 424-2,090 RPM)
  radCpu: [[25, 20], [62.6, 20], [64.8, 35.5], [76.2, 37.5], [79.8, 62], [83.5, 76], [87.0, 88], [89.0, 96]],
  radHighTempGuard: [[25, 20], [85.0, 20], [87.5, 84], [89.5, 96], [91.0, 100]],
  radGpuHotspot: [[25, 20], [74, 20], [82, 34], [86, 58], [90, 90], [93, 98]],
  radSsd: [[25, 20], [44.0, 20], [48.5, 38], [53.0, 48], [57.5, 56], [62.0, 62]],
  radPostLoadRecovery: { idleTemp: 58, idleSpeed: 0, loadTemp: 72, loadSpeed: 22, upDelay: 0, downDelay: 8 },

  // Back Exhaust: 2x Lian Li B4 stock 120x15mm slim (10-100%, 277-2,009 RPM; capped <= 26% for positive pressure)
  topCpu: [[25, 10], [80.5, 10], [85.0, 18], [89.5, 24], [93.0, 26]],
  topGpuHotspot: [[25, 10], [64, 10], [73, 14], [81, 18], [89, 22], [95, 26]],
  topSsd: [[25, 10], [45.0, 10], [49.0, 16], [53.0, 21], [57.0, 25], [62.0, 26]],
  topDimm: [[25, 10], [54, 10], [60, 16], [65, 20], [70, 22]],

  // Inner Front Intake: 3x ARCTIC P12 Pro Reverse (5-100%, 500-3,000 RPM; strictly behind AeroDeck)
  bottomGpuEdge: [[25, 5], [58, 5], [63, 11], [68, 21], [73, 29], [78, 36], [83, 41]],
  bottomGpuHotspot: [[25, 5], [66, 5], [74, 12], [80, 21], [85, 29], [90, 37], [96, 42]],
  bottomGpuVram: [[25, 5], [68, 5], [74, 11], [80, 20], [85, 29], [90, 36], [94, 41]],
  bottomCpuAssist: [[25, 5], [84, 5], [89, 10], [94, 18], [98, 25]],
  bottomSsdAssist: [[25, 5], [52.0, 5], [57.0, 14], [61.0, 25], [64.0, 32]],

  // Outer Vertical AeroDeck: 3x ARCTIC P12 Pro PST CO (8-100%, 630-3,000 RPM; primary front lead)
  aerodeckGpuEdge: [[25, 8], [55, 8], [61, 15], [66, 28], [71, 40], [76, 47], [82, 53]],
  aerodeckGpuHotspot: [[25, 8], [64, 8], [72, 16], [78, 27], [83, 38], [89, 48], [95, 55]],
  aerodeckGpuVram: [[25, 8], [66, 8], [72, 15], [78, 26], [84, 38], [89, 47], [93, 54]],
  aerodeckCpuAssist: [[25, 8], [82, 8], [88, 14], [93, 22], [97, 30]],
  aerodeckSsdAssist: [[25, 8], [50.0, 8], [55.0, 20], [59.0, 30], [62.0, 40]],

  // AIO Pump: Corsair Nautilus 360 RS (0% = 1,554 RPM, 100% = 3,169 RPM)
  pumpCpuBoost: [[25, 0], [72.5, 0], [75.8, 70], [78.8, 100]],
};

export const GEN2_220_OPT_CURVE_SETS = {
  ...GEN2_OPT_CURVE_SETS,
  radCpu: [[25, 20], [59.0, 20], [63.0, 34], [73.0, 37], [77.5, 56], [81.5, 70], [85.5, 82], [88.0, 96], [89.5, 100]],
  radHighTempGuard: [[25, 20], [86.0, 20], [88.0, 92], [89.2, 100]],
  radGpuHotspot: [[25, 20], [74, 20], [81, 26], [86, 44], [90, 74], [94, 98]],
  radSsd: [[25, 20], [48.5, 20], [52.0, 38], [56.0, 49], [60.0, 58], [63.5, 66]],
  topCpu: [[25, 10], [78.0, 10], [84.0, 16], [89.0, 22], [93.0, 26]],
  topGpuHotspot: [[25, 10], [66, 10], [74, 12], [82, 13.5], [89, 17], [95, 21]],
  topSsd: [[25, 10], [50.5, 10], [54.5, 17], [58.5, 23], [62.0, 26]],
  topDimm: [[25, 10], [54, 10], [60, 16], [65, 20], [70, 24]],
  bottomGpuEdge: [[25, 5], [62, 5], [68, 10], [73, 15], [78, 21], [84, 28]],
  bottomGpuHotspot: [[25, 5], [70, 5], [78, 15], [84, 21], [90, 25], [96, 30]],
  bottomGpuVram: [[25, 5], [68, 5], [75, 10], [82, 16], [88, 22], [94, 28]],
  bottomCpuAssist: [[25, 5], [90.0, 5], [94.0, 11], [98.0, 18]],
  bottomSsdAssist: [[25, 5], [57.5, 5], [61.0, 14], [64.5, 24]],
  aerodeckGpuEdge: [[25, 8], [56, 8], [62, 14], [68, 21], [74, 29], [79, 36], [85, 43]],
  aerodeckGpuHotspot: [[25, 8], [64, 8], [72, 14], [79, 27], [85, 36], [90, 40], [96, 44]],
  aerodeckGpuVram: [[25, 8], [66, 8], [74, 14], [81, 21], [87, 29], [93, 38]],
  aerodeckCpuAssist: [[25, 8], [89.0, 8], [93.0, 15], [97.0, 24]],
  aerodeckSsdAssist: [[25, 8], [53.5, 8], [57.5, 18], [62.0, 30]],
  pumpCpuBoost: [[25, 0], [72.5, 0], [75.8, 70], [78.8, 100]],
};

export const GEN2_225_OPT_CURVE_SETS = {
  ...GEN2_220_OPT_CURVE_SETS,
  topCpuFallbackDuty: 100,

  // Side 360mm radiator: 3x Corsair RS120 (20-100%, 425-2,096 RPM) — every active scenario reaches 100%
  radGpuHotspot: [[25, 20], [74, 20], [81, 26], [86, 44], [90, 74], [94, 100]],
  radSsd: [[25, 20], [48.5, 20], [52.0, 38], [56.0, 49], [60.0, 62], [62.5, 84], [65.0, 100]],

  // Back Exhaust: 2x Lian Li B4 stock slim (10-100%, 277-2,009 RPM) — unlocked from 26% cap to 100% on every scenario
  topCpu: [[25, 10], [78.0, 10], [84.0, 18], [88.0, 32], [90.5, 62], [92.5, 86], [94.0, 100]],
  topGpuHotspot: [[25, 10], [66.0, 10], [74.0, 14], [82.0, 20], [87.0, 34], [91.0, 68], [94.5, 100]],
  topSsd: [[25, 10], [50.5, 10], [54.5, 17], [58.5, 23], [61.0, 46], [63.0, 76], [65.0, 100]],
  topDimm: [[25, 10], [54.0, 10], [60.0, 22], [64.0, 48], [67.5, 76], [70.5, 100]],

  // Inner Front Intake: 3x ARCTIC P12 Pro Reverse (5-95%, 500-2,868 RPM; 5% / +132 RPM series lag behind 100% AeroDeck)
  bottomGpuEdge: [[25, 5], [62.0, 5], [68.0, 10], [73.0, 16], [78.0, 28], [82.5, 58], [86.0, 95]],
  bottomGpuHotspot: [[25, 5], [70.0, 5], [78.0, 15], [84.0, 24], [89.0, 48], [93.0, 76], [96.0, 95]],
  bottomGpuVram: [[25, 5], [68.0, 5], [75.0, 10], [82.0, 20], [88.0, 52], [94.0, 95]],
  bottomCpuAssist: [[25, 5], [89.0, 5], [92.0, 26], [95.0, 62], [98.0, 95]],
  bottomSsdAssist: [[25, 5], [57.5, 5], [60.5, 16], [62.5, 48], [64.0, 76], [65.5, 95]],

  // Outer Vertical AeroDeck: 3x ARCTIC P12 Pro PST CO (8-100%, 600-3,000 RPM) — unlocked to 100% on every scenario
  aerodeckGpuEdge: [[25, 8], [56.0, 8], [62.0, 14], [68.0, 22], [74.0, 34], [79.5, 60], [84.5, 100]],
  aerodeckGpuHotspot: [[25, 8], [64.0, 8], [72.0, 14], [79.0, 28], [85.0, 44], [90.0, 70], [95.0, 100]],
  aerodeckGpuVram: [[25, 8], [66.0, 8], [74.0, 14], [81.0, 24], [87.5, 58], [93.0, 100]],
  aerodeckCpuAssist: [[25, 8], [87.5, 8], [91.0, 32], [94.0, 68], [97.0, 100]],
  aerodeckSsdAssist: [[25, 8], [53.5, 8], [57.5, 18], [60.5, 38], [62.5, 70], [64.5, 100]],
};

export const EXTREME_230_CURVE_SETS = {
  ...GEN2_220_OPT_CURVE_SETS,
  radCpu: [[25, 20], [59.0, 20], [63.0, 35.6], [73.5, 37.6], [78.0, 53], [82.5, 68], [86.5, 82], [90.0, 90], [92.8, 100]],
  radHighTempGuard: [[25, 20], [89.5, 20], [91.8, 92], [93.2, 100]],
  radGpuHotspot: [[25, 20], [84, 20], [91, 28], [96, 52], [100, 78], [104, 100]],
  radSsd: [[25, 20], [49.0, 20], [52.5, 38], [56.5, 49], [60.5, 58], [65.5, 82], [68.5, 100]],

  topCpu: [[25, 10], [72.8, 10], [74.0, 24.5], [89.0, 24.5], [92.2, 34], [93.5, 68], [94.5, 100]],
  topGpuEdge: [[25, 10], [64.0, 10], [72.0, 14], [79.0, 20], [81.5, 60], [83.0, 100]],
  topGpuHotspot: [[25, 10], [66.0, 10], [74.0, 12.0], [79.2, 13.0], [81.1, 21.8], [81.6, 27.7], [89.0, 27.7], [96.5, 35], [102.0, 68], [106.0, 100]],
  topGpuVram: [[25, 10], [67.0, 10], [67.6, 22.2], [71.1, 22.4], [71.5, 27.7], [84.0, 27.7], [88.5, 38], [90.5, 70], [92.0, 100]],
  topSsd: [[25, 10], [51.5, 10], [55.5, 17], [59.5, 23], [63.5, 30], [66.5, 68], [69.0, 100]],
  topDimm: [[25, 10], [54.0, 10], [60.0, 16], [68.0, 28], [75.0, 66], [81.0, 100]],

  bottomGpuEdge: [[25, 5], [62, 5], [68, 10], [73, 15], [78, 21], [84, 28], [90.5, 40], [93.5, 100]],
  bottomGpuHotspot: [[25, 5], [70, 5], [78, 15], [84, 21], [90, 25], [99.5, 30], [104.0, 65], [108.0, 100]],
  bottomGpuVram: [[25, 5], [68, 5], [75, 10], [82, 16], [88, 22], [91.5, 38], [93.0, 70], [94.5, 100]],
  bottomCpuAssist: [[25, 5], [90.0, 5], [92.8, 11], [94.4, 18], [94.7, 60], [95.0, 100]],
  bottomSsdAssist: [[25, 5], [57.5, 5], [61.0, 14], [65.0, 26], [68.0, 64], [70.0, 100]],

  aerodeckGpuEdge: [[25, 8], [56, 8], [62, 14], [68, 21], [74, 29], [79, 36], [85, 43], [89, 62], [92.0, 100]],
  aerodeckGpuHotspot: [[25, 8], [64, 8], [72, 14], [79, 27], [85, 36], [90, 40], [98.5, 44], [102.5, 72], [106.0, 100]],
  aerodeckGpuVram: [[25, 8], [66, 8], [74, 14], [81, 21], [87, 29], [90.0, 48], [91.5, 78], [92.5, 100]],
  aerodeckCpuAssist: [[25, 8], [89.0, 8], [92.0, 15], [93.8, 26], [94.4, 66], [94.8, 100]],
  aerodeckSsdAssist: [[25, 8], [53.5, 8], [57.5, 18], [63.0, 32], [66.5, 68], [68.5, 100]],

  pumpCpuBoost: [[25, 0], [76.5, 0], [79.0, 70], [81.5, 100]],
  cpuAssistHystUp: 0.8,
};

export const EXTREME_250_CURVE_SETS = {
  ...EXTREME_230_CURVE_SETS,
  // Side 360mm radiator: 3x Corsair RS120 (50% RPM = 1,048 @ 50.0% PWM, 75% RPM = 1,572 @ 75.2% PWM, 100% = 2,096 RPM)
  radCpu: [[25, 20], [59.0, 20], [63.0, 35.6], [73.5, 37.6], [77.0, 50.0], [86.0, 75.2], [95.0, 100]],
  radHighTempGuard: [[25, 20], [89.0, 20], [90.0, 35.1], [91.0, 50.0], [92.0, 75.2], [93.0, 100]],
  radGpuHotspot: [[25, 20], [84.0, 20], [89.5, 35.1], [95.0, 50.0], [100.5, 75.2], [106.0, 100]],
  radSsd: [[25, 20], [49.0, 20], [54.0, 35.1], [59.0, 50.0], [64.0, 75.2], [69.0, 100]],

  // Back Exhaust: 2x Lian Li B4 stock slim (50% RPM = 1,005 @ 37.2% PWM, 75% RPM = 1,507 @ 64.2% PWM, 100% = 2,009 RPM)
  topCpu: [[25, 10], [79.0, 10], [83.0, 22.4], [87.0, 37.2], [91.0, 64.2], [95.0, 100]],
  topGpuEdge: [[25, 10], [71.0, 10], [77.0, 22.4], [83.0, 37.2], [89.0, 64.2], [95.0, 100]],
  topGpuHotspot: [[25, 10], [70.0, 10], [75.0, 12.0], [79.2, 13.0], [81.1, 23.8], [81.6, 28.2], [88.5, 28.2], [90.0, 37.2], [100.0, 64.2], [110.0, 100]],
  topGpuVram: [[25, 10], [67.0, 10], [67.6, 24.0], [71.1, 24.2], [71.5, 28.2], [79.5, 28.5], [81.0, 37.2], [88.0, 64.2], [95.0, 100]],
  topSsd: [[25, 10], [54.0, 10], [58.0, 22.4], [62.0, 37.2], [66.0, 64.2], [70.0, 100]],
  topDimm: [[25, 10], [55.0, 10], [62.5, 22.4], [70.0, 37.2], [77.5, 64.2], [85.0, 100]],

  // Inner Front Intake: 3x ARCTIC P12 Pro Reverse (50% RPM = 1,500 @ 43.6% PWM, 75% RPM = 2,250 @ 72.0% PWM, 100% = 3,000 RPM)
  bottomGpuEdge: [[25, 5], [69.0, 5], [75.5, 25.0], [82.0, 43.6], [88.5, 72.0], [95.0, 100]],
  bottomGpuHotspot: [[25, 5], [72.0, 5], [78.0, 15.0], [84.0, 21.0], [89.0, 25.0], [91.0, 43.6], [100.5, 72.0], [110.0, 100]],
  bottomGpuVram: [[25, 5], [71.0, 5], [77.0, 25.0], [83.0, 43.6], [89.0, 72.0], [95.0, 100]],
  bottomCpuAssist: [[25, 5], [89.0, 5], [90.5, 25.0], [92.0, 43.6], [93.5, 72.0], [95.0, 100]],
  bottomSsdAssist: [[25, 5], [57.0, 5], [60.25, 25.0], [63.5, 43.6], [66.75, 72.0], [70.0, 100]],

  // Outer Vertical AeroDeck: 3x ARCTIC P12 Pro PST CO (50% RPM = 1,500 @ 41.9% PWM, 75% RPM = 2,250 @ 70.0% PWM, 100% = 3,000 RPM)
  aerodeckGpuEdge: [[25, 8], [62.0, 8], [69.5, 25.7], [77.0, 41.9], [84.5, 70.0], [92.0, 100]],
  aerodeckGpuHotspot: [[25, 8], [70.0, 8], [72.0, 14.0], [79.0, 27.0], [85.0, 36.0], [89.0, 41.9], [98.5, 70.0], [108.0, 100]],
  aerodeckGpuVram: [[25, 8], [67.0, 8], [73.25, 25.7], [79.5, 41.9], [85.75, 70.0], [92.0, 100]],
  aerodeckCpuAssist: [[25, 8], [88.0, 8], [89.5, 25.7], [91.0, 41.9], [92.5, 70.0], [94.0, 100]],
  aerodeckSsdAssist: [[25, 8], [53.0, 8], [56.88, 25.7], [60.75, 41.9], [64.63, 70.0], [68.5, 100]],

  // AIO Pump: Corsair Nautilus 360 RS (50% PWM at exact midpoint 79.5 C)
  pumpCpuBoost: [[25, 0], [76.5, 0], [79.5, 50], [82.5, 100]],
  cpuAssistHystUp: 0.8,
  // Smooth 3%/s intake ramp-down prevents transient negative-pressure spikes when radiator fans stall.
  bottomStepDown: 3,
  aerodeckStepDown: 3,
};

export const EXTREME_250_COOLING_CURVE_SETS = {
  ...EXTREME_250_CURVE_SETS,
  cpuFallbackDuty: 100,
  topCpuFallbackDuty: 100,
  gpuFallbackDuty: 100,
  chassisGpuFallbackDuty: 100,
  ssdFallbackDuty: 100,
  bottomSsdFallbackDuty: 100,
  dimmFallbackDuty: 100,

  radCpu: [[25, 100], [95.0, 100]],
  radHighTempGuard: [[25, 100], [93.0, 100]],
  radGpuHotspot: [[25, 100], [106.0, 100]],
  radSsd: [[25, 100], [69.0, 100]],

  topCpu: [[25, 100], [95.0, 100]],
  topGpuEdge: [[25, 100], [95.0, 100]],
  topGpuHotspot: [[25, 100], [110.0, 100]],
  topGpuVram: [[25, 100], [95.0, 100]],
  topSsd: [[25, 100], [70.0, 100]],
  topDimm: [[25, 100], [85.0, 100]],

  bottomGpuEdge: [[25, 100], [95.0, 100]],
  bottomGpuHotspot: [[25, 100], [110.0, 100]],
  bottomGpuVram: [[25, 100], [95.0, 100]],
  bottomCpuAssist: [[25, 100], [95.0, 100]],
  bottomSsdAssist: [[25, 100], [70.0, 100]],

  aerodeckGpuEdge: [[25, 100], [92.0, 100]],
  aerodeckGpuHotspot: [[25, 100], [108.0, 100]],
  aerodeckGpuVram: [[25, 100], [92.0, 100]],
  aerodeckCpuAssist: [[25, 100], [94.0, 100]],
  aerodeckSsdAssist: [[25, 100], [68.5, 100]],

  pumpCpuBoost: [[25, 100], [82.5, 100]],
};

export function buildGen2OptConfig(
  sourcePath = join(SOURCE_ROOT, 'stable/2.0.0-aerodeck/fancontrol-b4-matx.json'),
  curves = GEN2_OPT_CURVE_SETS,
  includeRecovery = false,
) {
  const base = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const fc = base.FanControl;

  const setCtrl = (id, props) => {
    const ctrl = fc.Controls.find((c) => c.Identifier === id);
    if (!ctrl) throw new Error(`Missing control ${id}`);
    Object.assign(ctrl, props);
  };

  setCtrl('/lpc/it8696e/control/0', {
    NickName: 'Side Intake - Nautilus Radiator',
    SelectedFanCurve: { Name: 'RS120 radiator intake' },
    MinimumPercent: curves.radMinPercent,
    MaximumPercent: 100,
    SelectedCommandStepUp: 100,
    SelectedCommandStepDown: 6,
  });
  setCtrl('/lpc/it8696e/control/1', {
    NickName: 'Back Exhaust - Lian Li B4 Stock Slim Fans',
    SelectedFanCurve: { Name: 'B4 top exhaust' },
    MinimumPercent: curves.topMinPercent,
    MaximumPercent: 100,
    SelectedCommandStepUp: 100,
    SelectedCommandStepDown: 13,
  });
  setCtrl('/lpc/it8696e/control/2', {
    NickName: 'Inner Front Intake - ARCTIC P12 Pro Reverse',
    SelectedFanCurve: { Name: 'P12 Pro Reverse bottom intake' },
    MinimumPercent: curves.bottomMinPercent,
    MaximumPercent: 100,
    SelectedCommandStepUp: 100,
    SelectedCommandStepDown: curves.bottomStepDown ?? 11,
  });
  setCtrl('/lpc/it8696e/control/3', {
    NickName: 'Vertical AeroDeck Intake - ARCTIC P12 Pro PST CO',
    SelectedFanCurve: { Name: 'Vertical AeroDeck intake' },
    MinimumPercent: curves.aerodeckMinPercent,
    MaximumPercent: 100,
    SelectedCommandStepUp: 100,
    SelectedCommandStepDown: curves.aerodeckStepDown ?? 11,
    Calibration: [],
  });
  setCtrl('/lpc/it8696e/control/4', {
    NickName: 'AIO Pump - Nautilus 360 RS',
    SelectedFanCurve: { Name: 'Nautilus pump' },
    MinimumPercent: curves.pumpMinPercent,
    MaximumPercent: 100,
    SelectedCommandStepUp: 100,
    SelectedCommandStepDown: 4,
  });

  const hystCpuSlow = { ResponseTimeUp: 6, ResponseTimeDown: 3, HysteresisValueUp: 1.0, HysteresisValueDown: 1.5, IgnoreHysteresisAtLimits: false };
  const hystRadFast = { ResponseTimeUp: 0, ResponseTimeDown: 3, HysteresisValueUp: 0.5, HysteresisValueDown: 1.5, IgnoreHysteresisAtLimits: false };
  const hystTopCpu = { ResponseTimeUp: 6, ResponseTimeDown: 3, HysteresisValueUp: curves.cpuAssistHystUp ?? 1.0, HysteresisValueDown: 1.5, IgnoreHysteresisAtLimits: false };
  const hystCpuAssist = { ...hystCpuSlow, HysteresisValueUp: curves.cpuAssistHystUp ?? 1.0 };
  const hystGpu = { ResponseTimeUp: 0, ResponseTimeDown: 4, HysteresisValueUp: 0.2, HysteresisValueDown: 1.5, IgnoreHysteresisAtLimits: false };
  const hystSsd = { ResponseTimeUp: 0, ResponseTimeDown: 8, HysteresisValueUp: 1.0, HysteresisValueDown: 2.5, IgnoreHysteresisAtLimits: false };
  const hystRadSsd = { ResponseTimeUp: 0, ResponseTimeDown: 8, HysteresisValueUp: 1.0, HysteresisValueDown: 2.5, IgnoreHysteresisAtLimits: false };
  const hystDimm = { ResponseTimeUp: 2, ResponseTimeDown: 2, HysteresisValueUp: 1.0, HysteresisValueDown: 1.2, IgnoreHysteresisAtLimits: false };
  const hystPump = { ResponseTimeUp: 4, ResponseTimeDown: 6, HysteresisValueUp: 0.8, HysteresisValueDown: 1.5, IgnoreHysteresisAtLimits: false };

  const fanCurves = [
    // 1. Shared telemetry-loss fallback layer (25 curves)
    makeFlatCurve('CPU · fallback duty', curves.cpuFallbackDuty),
    makeReadingPresent('CPU · reading present', SENSORS.cpu, curves.cpuFallbackDuty),
    makeMixCurve('CPU · telemetry fallback', ['CPU · fallback duty', 'CPU · reading present'], 4, true),
    makeFlatCurve('Exhaust · CPU fallback duty', curves.topCpuFallbackDuty),
    makeMixCurve('Exhaust · CPU telemetry fallback', ['CPU · telemetry fallback', 'Exhaust · CPU fallback duty'], 3, true),

    makeFlatCurve('GPU · fallback duty', curves.gpuFallbackDuty),
    makeReadingPresent('GPU edge · reading present', SENSORS.edge, curves.gpuFallbackDuty),
    makeMixCurve('GPU edge · telemetry fallback', ['GPU · fallback duty', 'GPU edge · reading present'], 4, true),
    makeReadingPresent('GPU hotspot · reading present', SENSORS.hotspot, curves.gpuFallbackDuty),
    makeMixCurve('GPU hotspot · telemetry fallback', ['GPU · fallback duty', 'GPU hotspot · reading present'], 4, true),
    makeReadingPresent('GPU VRAM · reading present', SENSORS.vram, curves.gpuFallbackDuty),
    makeMixCurve('GPU VRAM · telemetry fallback', ['GPU · fallback duty', 'GPU VRAM · reading present'], 4, true),
    makeMixCurve('GPU · telemetry fallback', ['GPU edge · telemetry fallback', 'GPU hotspot · telemetry fallback', 'GPU VRAM · telemetry fallback'], 0, true),
    makeFlatCurve('Chassis · GPU fallback duty', curves.chassisGpuFallbackDuty),
    makeMixCurve('Chassis · GPU telemetry fallback', ['GPU · telemetry fallback', 'Chassis · GPU fallback duty'], 3, true),

    makeFlatCurve('SSD · fallback duty', curves.ssdFallbackDuty),
    makeReadingPresent('SSD · reading present', SENSORS.ssd, curves.ssdFallbackDuty),
    makeMixCurve('SSD · telemetry fallback', ['SSD · fallback duty', 'SSD · reading present'], 4, true),
    makeFlatCurve('Bottom · SSD fallback duty', curves.bottomSsdFallbackDuty),
    makeMixCurve('Bottom · SSD telemetry fallback', ['SSD · telemetry fallback', 'Bottom · SSD fallback duty'], 3, true),

    makeFlatCurve('DIMM · fallback duty', curves.dimmFallbackDuty),
    makeReadingPresent('DIMM 1 · reading present', SENSORS.dimm1, curves.dimmFallbackDuty),
    makeMixCurve('DIMM 1 · telemetry fallback', ['DIMM · fallback duty', 'DIMM 1 · reading present'], 4, true),
    makeReadingPresent('DIMM 3 · reading present', SENSORS.dimm3, curves.dimmFallbackDuty),
    makeMixCurve('DIMM 3 · telemetry fallback', ['DIMM · fallback duty', 'DIMM 3 · reading present'], 4, true),

    // 2. Active cooling & control mix curves
    makeGraphCurve('RS120 radiator intake · CPU', SENSORS.cpu, curves.radCpu, hystCpuSlow),
    makeGraphCurve('RS120 radiator intake · high-temp guard', SENSORS.cpu, curves.radHighTempGuard, hystRadFast),
    makeGraphCurve('RS120 radiator intake · GPU hotspot assist', SENSORS.hotspot, curves.radGpuHotspot, hystRadFast),
    makeGraphCurve('RS120 radiator intake · SSD assist', SENSORS.ssd, curves.radSsd, hystRadSsd),
    ...(includeRecovery
      ? [makeTriggerCurve('RS120 radiator intake · post-load recovery', SENSORS.cpu, curves.radPostLoadRecovery)]
      : []),
    makeMixCurve('RS120 radiator intake', [
      'RS120 radiator intake · CPU',
      'RS120 radiator intake · high-temp guard',
      'RS120 radiator intake · GPU hotspot assist',
      'RS120 radiator intake · SSD assist',
      ...(includeRecovery ? ['RS120 radiator intake · post-load recovery'] : []),
      'CPU · telemetry fallback',
    ], 0, false),

    makeGraphCurve('B4 top exhaust · CPU', SENSORS.cpu, curves.topCpu, hystTopCpu),
    ...(curves.topGpuEdge
      ? [makeGraphCurve('B4 top exhaust · GPU edge', SENSORS.edge, curves.topGpuEdge, hystGpu)]
      : []),
    makeGraphCurve('B4 top exhaust · GPU hotspot', SENSORS.hotspot, curves.topGpuHotspot, hystGpu),
    ...(curves.topGpuVram
      ? [makeGraphCurve('B4 top exhaust · GPU VRAM', SENSORS.vram, curves.topGpuVram, hystGpu)]
      : []),
    makeGraphCurve('B4 top exhaust · SSD', SENSORS.ssd, curves.topSsd, hystSsd),
    makeGraphCurve('B4 top exhaust · DIMM 1', SENSORS.dimm1, curves.topDimm, hystDimm),
    makeGraphCurve('B4 top exhaust · DIMM 3', SENSORS.dimm3, curves.topDimm, hystDimm),
    makeMixCurve('B4 top exhaust', [
      'B4 top exhaust · CPU',
      ...(curves.topGpuEdge ? ['B4 top exhaust · GPU edge'] : []),
      'B4 top exhaust · GPU hotspot',
      ...(curves.topGpuVram ? ['B4 top exhaust · GPU VRAM'] : []),
      'B4 top exhaust · SSD',
      'B4 top exhaust · DIMM 1',
      'B4 top exhaust · DIMM 3',
      'Exhaust · CPU telemetry fallback',
      'Chassis · GPU telemetry fallback',
      'SSD · telemetry fallback',
      'DIMM 1 · telemetry fallback',
      'DIMM 3 · telemetry fallback',
    ], 0, false),

    makeGraphCurve('P12 Pro Reverse bottom intake · GPU edge', SENSORS.edge, curves.bottomGpuEdge, hystGpu),
    makeGraphCurve('P12 Pro Reverse bottom intake · GPU hotspot', SENSORS.hotspot, curves.bottomGpuHotspot, hystGpu),
    makeGraphCurve('P12 Pro Reverse bottom intake · GPU VRAM', SENSORS.vram, curves.bottomGpuVram, hystGpu),
    makeGraphCurve('P12 Pro Reverse bottom intake · CPU assist', SENSORS.cpu, curves.bottomCpuAssist, hystCpuAssist),
    makeGraphCurve('P12 Pro Reverse bottom intake · SSD assist', SENSORS.ssd, curves.bottomSsdAssist, hystSsd),
    makeMixCurve('P12 Pro Reverse bottom intake', [
      'P12 Pro Reverse bottom intake · GPU edge',
      'P12 Pro Reverse bottom intake · GPU hotspot',
      'P12 Pro Reverse bottom intake · GPU VRAM',
      'P12 Pro Reverse bottom intake · CPU assist',
      'P12 Pro Reverse bottom intake · SSD assist',
      'Chassis · GPU telemetry fallback',
      'Bottom · SSD telemetry fallback',
    ], 0, false),

    makeGraphCurve('Vertical AeroDeck intake · GPU edge', SENSORS.edge, curves.aerodeckGpuEdge, hystGpu),
    makeGraphCurve('Vertical AeroDeck intake · GPU hotspot', SENSORS.hotspot, curves.aerodeckGpuHotspot, hystGpu),
    makeGraphCurve('Vertical AeroDeck intake · GPU VRAM', SENSORS.vram, curves.aerodeckGpuVram, hystGpu),
    makeGraphCurve('Vertical AeroDeck intake · CPU assist', SENSORS.cpu, curves.aerodeckCpuAssist, hystCpuAssist),
    makeGraphCurve('Vertical AeroDeck intake · SSD assist', SENSORS.ssd, curves.aerodeckSsdAssist, hystSsd),
    makeMixCurve('Vertical AeroDeck intake', [
      'Vertical AeroDeck intake · GPU edge',
      'Vertical AeroDeck intake · GPU hotspot',
      'Vertical AeroDeck intake · GPU VRAM',
      'Vertical AeroDeck intake · CPU assist',
      'Vertical AeroDeck intake · SSD assist',
      'GPU · telemetry fallback',
      'SSD · telemetry fallback',
    ], 0, false),

    makeGraphCurve('Nautilus pump · CPU boost', SENSORS.cpu, curves.pumpCpuBoost, hystPump),
    makeMixCurve('Nautilus pump', ['Nautilus pump · CPU boost', 'CPU · telemetry fallback'], 0, false),
  ];

  fc.FanCurves = fanCurves;
  const config = { __VERSION__: '287', FanControl: fc, Sensors: base.Sensors, MainWindow: base.MainWindow };
  validateProfileConfig(config);
  return config;
}

export function writeGen2OptProfile(
  curves = GEN2_OPT_CURVE_SETS,
  includeRecovery = false,
  { folder = 'stable/2.0.2-gen2-opt', fileStem = 'fancontrol-b4-matx', label = '2.0.2-gen2-opt', category } = {},
) {
  const outDir = join(SOURCE_ROOT, folder);
  const config = buildGen2OptConfig(
    join(SOURCE_ROOT, 'stable/2.0.0-aerodeck/fancontrol-b4-matx.json'),
    curves,
    includeRecovery,
  );
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, `${fileStem}.json`);
  const sidecarPath = join(outDir, `${fileStem}.hardware.json`);
  writeFileSync(outPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
  writeFileSync(
    sidecarPath,
    JSON.stringify(
      {
        label,
        baseProfileId: 'stable110',
        layout: 'verticalAerodeck',
        ...(category ? { category } : {}),
        fans: {
          top: 'lianLiB4StockSlim',
          bottom: 'arcticP12ProReverse',
          aerodeck: 'arcticP12ProPstCo',
        },
      },
      null,
      2,
    ) + '\n',
    'utf8',
  );
  return { outPath, sidecarPath, curves: config.FanControl.FanCurves.length };
}

export function writeGen220OptProfile(curves = GEN2_220_OPT_CURVE_SETS, includeRecovery = false) {
  return writeGen2OptProfile(curves, includeRecovery, {
    folder: 'stable/2.2.0-gen2-opt',
    label: '2.2.0-gen2-opt',
  });
}

export function writeGen225OptProfile(curves = GEN2_225_OPT_CURVE_SETS, includeRecovery = false) {
  const testing = writeGen2OptProfile(curves, includeRecovery, {
    folder: 'testing/2.2.5-gen2-opt',
    label: '2.2.5-gen2-opt',
    category: 'Test profiles',
  });
  const testProfile = writeGen2OptProfile(curves, includeRecovery, {
    folder: 'test-profiles/2.2.5-gen2-opt',
    label: '2.2.5-gen2-opt',
    category: 'Test profiles',
  });
  return { testing, testProfile, curves: testing.curves };
}

export function writeExtreme230Profile(curves = EXTREME_230_CURVE_SETS, includeRecovery = false) {
  return writeGen2OptProfile(curves, includeRecovery, {
    folder: 'stable/2.3.0-extreme',
    label: '2.3.0 - extreme',
  });
}

export function writeExtreme250Profile(curves = EXTREME_250_CURVE_SETS, includeRecovery = false) {
  const testing = writeGen2OptProfile(curves, includeRecovery, {
    folder: 'testing/2.5.0-extreme',
    label: '2.5.0 - extreme',
    category: 'Test profiles',
  });
  const testProfile = writeGen2OptProfile(curves, includeRecovery, {
    folder: 'test-profiles/2.5.0-extreme',
    label: '2.5.0 - extreme',
    category: 'Test profiles',
  });
  return { testing, testProfile, curves: testing.curves };
}

export function writeExtreme250CoolingProfile(curves = EXTREME_250_COOLING_CURVE_SETS, includeRecovery = false) {
  const testing = writeGen2OptProfile(curves, includeRecovery, {
    folder: 'testing/2.5.0-extreme',
    fileStem: 'fancontrol-b4-matx-cooling',
    label: '2.5.0 - extreme cooling',
    category: 'Test profiles',
  });
  const testProfile = writeGen2OptProfile(curves, includeRecovery, {
    folder: 'test-profiles/2.5.0-extreme',
    fileStem: 'fancontrol-b4-matx-cooling',
    label: '2.5.0 - extreme cooling',
    category: 'Test profiles',
  });
  return { testing, testProfile, curves: testing.curves };
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const written202 = writeGen2OptProfile();
  console.log(`2.0.2-gen2-opt: wrote ${written202.curves} curves -> ${written202.outPath}`);
  const written220 = writeGen220OptProfile();
  console.log(`2.2.0-gen2-opt: wrote ${written220.curves} curves -> ${written220.outPath}`);
  const written225 = writeGen225OptProfile();
  console.log(`2.2.5-gen2-opt: wrote ${written225.curves} curves -> ${written225.testing.outPath} & ${written225.testProfile.outPath}`);
  const written230 = writeExtreme230Profile();
  console.log(`2.3.0 - extreme: wrote ${written230.curves} curves -> ${written230.outPath}`);
  const written250 = writeExtreme250Profile();
  console.log(`2.5.0 - extreme: wrote ${written250.curves} curves -> ${written250.testing.outPath} & ${written250.testProfile.outPath}`);
  const written250Cooling = writeExtreme250CoolingProfile();
  console.log(`2.5.0 - extreme cooling: wrote ${written250Cooling.curves} curves -> ${written250Cooling.testing.outPath} & ${written250Cooling.testProfile.outPath}`);
}
