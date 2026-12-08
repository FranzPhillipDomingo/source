import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';
import { buildAeroDeck115Config, SOURCE_ROOT } from '../aerodeck-1.1.5/build-profiles.mjs';

const fmtPoint = ([t, d]) => `${t},${d}`;

function makeFlatCurve(name, percent) {
  return {
    Name: name,
    IsHidden: true,
    CommandMode: 0,
    Percent: percent,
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

export const AERODECK_200_CURVE_SETS = {
  // Side 360mm radiator: stock Nautilus Corsair RS120 (control/0, 20-100%, 425-2,096 RPM, 4.15 mmH2O, 0.40 A)
  radMinPercent: 20,
  radCpu: [[25, 20], [57, 20], [62, 35], [71.5, 38], [75, 52], [79, 62], [83, 73], [87.2, 76], [88.3, 100]],
  radHarshFilter: [[25, 20], [87.8, 20], [88.4, 98], [89.2, 100]],
  radGpuEdge: [[25, 20], [63, 20], [71, 23], [78, 28], [81.5, 36], [84, 52]],
  radGpuHotspot: [[25, 20], [68, 20], [77, 23], [84, 34], [89, 56], [93, 84], [96, 100]],
  radGpuVram: [[25, 20], [68, 20], [77, 23], [84, 28], [89, 38], [92.5, 56]],
  radSsd: [[25, 20], [50.5, 28], [56, 48], [60.5, 62], [64.5, 74]],
  radDimm: [[25, 20], [54, 20], [60, 26], [64.5, 36], [68, 48], [71, 60]],
  radCpuFallbackDuty: 98,
  radPostLoadRecovery: { idleTemp: 58, idleSpeed: 0, loadTemp: 72, loadSpeed: 22, downDelay: 8 },
  cpuHighTempHold: { loadTemp: 88.5, idleTemp: 85.0, exhaustLoadSpeed: 28 },
  pumpFloor: 0,
  pumpCpuBoost: [[25, 0], [72.5, 0], [78.0, 100]],

  // Back Exhaust: 2x Lian Li B4 stock 120x15 mm slim fans (control/1, live calibration 10% -> 277 RPM)
  // The stock pair moves ~1.8x the P12 Slim's CFM per RPM, so the same duties exhaust more air.
  topMinPercent: 10,
  topCpu: [[25, 10], [65, 10], [73, 14], [81, 18], [86, 22], [90, 26], [95, 36]],
  topGpuEdge: [[25, 10], [56, 10], [65, 14], [72, 18], [77, 23], [81, 26], [85, 30]],
  topGpuHotspot: [[25, 10], [64, 10], [73, 14], [81, 18], [87, 22], [91.5, 25], [97, 28]],
  topGpuVram: [[25, 10], [68, 10], [76, 15], [82, 20], [87, 24], [93, 28]],
  topSsd: [[25, 10], [50.5, 14], [56, 34], [60.5, 52], [64.5, 72]],
  topDimm: [[25, 10], [54, 10], [60, 24], [64, 40], [67.5, 56], [71, 70]],
  topHarshFilter: [[25, 10], [88.5, 10], [92.0, 18], [95.0, 22]],
  topSimCpu: [[25, 0], [76, 0], [82, 16], [88, 20], [94, 24]],
  topSimGpu: [[25, 0], [74, 0], [80, 16], [87, 20], [94, 24]],
  topCpuFallbackDuty: 50,
  topGpuFallbackDuty: 45,

  // Inner Front Intake: 3x ARCTIC P12 Pro Reverse (control/2, 500-3,000 RPM, 4.5 mmH2O, 0.40 A)
  bottomMinPercent: 5,
  bottomGpuEdge: [[25, 5], [64, 5], [72, 10], [78, 13], [82, 15], [86, 18]],
  bottomGpuHotspot: [[25, 5], [72, 5], [81, 9], [88, 12], [92, 14], [97, 17]],
  bottomGpuVram: [[25, 5], [68, 5], [77, 10], [84, 13], [89, 15], [93.5, 18]],
  bottomCpuAssist: [[25, 5], [90.5, 5], [94, 10], [97, 14]],
  bottomSsdAssist: [[25, 5], [59.0, 5], [62.5, 20], [65, 34]],
  bottomSsdFallbackDuty: 28,
  bottomGpuFallbackDuty: 45,

  // Outer Vertical AeroDeck: 3x ARCTIC P12 Pro PST CO (control/3, 600-3,000 RPM, 6.9 mmH2O, 0.33 A)
  aerodeckMinPercent: 8,
  aerodeckGpuEdge: [[25, 8], [55, 8], [62, 15], [69, 20], [76, 26], [81, 30], [86, 36]],
  aerodeckGpuHotspot: [[25, 8], [64, 8], [72, 13], [79, 18], [86, 24], [91, 28], [97, 34]],
  aerodeckGpuVram: [[25, 8], [66, 8], [76, 14], [83, 20], [88.5, 26], [93.5, 32]],
  aerodeckCpuAssist: [[25, 8], [89.5, 8], [93, 14], [96, 20]],
  aerodeckSsdAssist: [[25, 8], [56.5, 8], [60.5, 26], [65, 42]],
  aerodeckSsdFallbackDuty: 34,
  aerodeckGpuFallbackDuty: 50,
};

export const AERODECK_200_LITE_CURVE_SETS = {
  ...AERODECK_200_CURVE_SETS,
  radCpu: [[25, 20], [57, 20], [62, 36], [71.5, 39], [75, 52], [79, 62], [83, 73], [87.2, 76], [88.3, 100]],
  topCpu: [[25, 10], [60, 10], [63, 20], [72, 22], [78, 25], [83, 25], [87, 26], [90, 28], [95, 36]],
};

export const AERODECK_202_LITE_CURVE_SETS = {
  ...AERODECK_200_LITE_CURVE_SETS,
  pumpFloor: 75,
  pumpCpuBoost: [[25, 75], [61, 75], [70, 100]],
};

export const AERODECK_200_ALL_INTAKE_CURVE_SETS = {
  ...AERODECK_200_CURVE_SETS,
  // Filtered side radiator (3x RS120): widen 62-73.5 C CPU plateau so 32 C micro-bursts stay < 150 RPM,
  // flatten idle SSD creep, and supply quiet filtered intake on sensor faults
  radCpu: [[25, 20], [57, 20], [62, 35], [73.5, 38], [76.5, 52], [80, 62], [83, 73], [87.2, 76], [88.3, 100]],
  radSsd: [[25, 20], [49, 22], [52.5, 34], [56, 48], [60.5, 62], [64.5, 74]],
  radGpuFallbackDuty: 64,
  radSsdFallbackDuty: 64,
  radDimmFallbackDuty: 56,
  cpuHighTempHold: { loadTemp: 88.5, idleTemp: 85.0, exhaustLoadSpeed: 28 },

  // Back Intake (2x Lian Li B4 stock slim, unfiltered mesh):
  // 12% (~335 RPM, ~0.66 Pa shutoff) prevents reverse backflow at idle/gaming while staying <14% unfiltered fraction;
  // scales to 20-27% under hot 4K/dusty/combined loads to stay ahead of chamber pressure without excess dust ingress.
  topMinPercent: 12,
  topCpu: [[25, 12], [70, 12], [76, 16], [81, 20], [85, 23], [88.5, 27], [92, 30], [96, 34]],
  topGpuEdge: [[25, 12], [62, 12], [70, 15], [76, 19], [81, 22], [85, 24]],
  topGpuHotspot: [[25, 12], [70, 12], [78, 15], [85, 19], [91, 22], [97, 25]],
  topGpuVram: [[25, 12], [70, 12], [78, 15], [84, 19], [89, 22], [93, 25]],
  topSsd: [[25, 12], [54, 12], [58, 24], [61.5, 44], [65, 64]],
  topDimm: [[25, 12], [54, 12], [60, 20], [64, 36], [67.5, 52], [71, 68]],
  topHarshFilter: [[25, 12], [87.0, 12], [90.5, 24], [94.5, 27]],
  topSimCpu: [[25, 0], [77, 0], [83, 16], [88.5, 22], [94, 26]],
  topSimGpu: [[25, 0], [75, 0], [82, 16], [88, 22], [94, 26]],
  topCpuFallbackDuty: 50,
  topGpuFallbackDuty: 45,
  topSsdFallbackDuty: 42,
  topDimmFallbackDuty: 30,

  // Inner Front Intake (3x P12 Pro Reverse, filtered): keep series step behind AeroDeck
  bottomGpuFallbackDuty: 46,
  bottomSsdFallbackDuty: 36,
  bottomDimmFallbackDuty: 20,

  // Outer Vertical AeroDeck (3x P12 Pro PST CO, filtered): lead bottom & balance filtered intake on faults quietly
  aerodeckGpuFallbackDuty: 54,
  aerodeckSsdFallbackDuty: 44,
  aerodeckDimmFallbackDuty: 24,
};

export const AERODECK_200_LITE_ALL_INTAKE_CURVE_SETS = {
  ...AERODECK_200_ALL_INTAKE_CURVE_SETS,
  // Lite omits standalone SSD/DIMM sub-curves: lift RS120 gently above 55.3 C CPU so 15-min idle keeps SSD < 65 C,
  // while keeping 56-72.5 C monotonic and flat (+6 s upDelay) so light bursts avoid backflow and 32 C bursts stay < 150 RPM.
  radCpu: [[25, 20], [55.3, 21], [56.0, 37.5], [62, 37.8], [72.5, 39.0], [76, 52], [80, 62], [83, 73], [87.2, 76], [88.3, 100]],
};

export const AERODECK_202_LITE_RAD_EXHAUST_CURVE_SETS = {
  ...AERODECK_202_LITE_CURVE_SETS,
  // Side 360mm radiator as exhaust (no external filter): keeps 25C sustained CPU/combined below 90C while avoiding premature 100% negative pressure
  radCpu: [[25, 20], [58, 20], [62.5, 28], [71.5, 36], [75.5, 48], [80, 58], [84, 66], [87.5, 74], [91.5, 86], [96, 100]],
  radHarshFilter: [[25, 20], [92.5, 20], [96.0, 74], [100.0, 92]],
  radGpuEdge: [[25, 20], [66, 20], [74, 24], [80, 30], [84, 38]],
  radGpuHotspot: [[25, 20], [72, 20], [80, 24], [86, 30], [91, 44], [96, 68]],
  radCpuFallbackDuty: 74,

  // Back Exhaust (2x B4 stock slim): gentle 1080p SSD assist + GPU Screen Cooling exhaust without overpowering front intake
  topCpu: [[25, 10], [60.5, 10], [64, 15], [72, 18], [79, 21], [85, 24], [90, 28], [95, 34]],
  topGpuEdge: [[25, 10], [58, 10], [67, 13], [74, 17], [79, 21], [85, 26]],
  topGpuHotspot: [[25, 10], [66, 10], [75, 13], [82, 17], [88, 21], [93, 24], [97, 27]],
  topCpuFallbackDuty: 50,
  topGpuFallbackDuty: 45,

  // Inner Front Intake (3x P12 Pro Reverse): tracks CPU + GPU load behind AeroDeck to keep positive case pressure
  bottomGpuEdge: [[25, 5], [62, 5], [69, 12], [75, 18], [80, 25], [85, 35]],
  bottomGpuHotspot: [[25, 5], [70, 5], [78, 11], [85, 18], [90, 25], [97, 35]],
  bottomCpuAssist: [[25, 5], [59.0, 5], [62.5, 16], [71, 24], [78, 33], [84, 44], [88.5, 54], [93, 66]],
  bottomCpuFallbackDuty: 58,
  bottomGpuFallbackDuty: 45,

  // Outer Vertical AeroDeck (3x P12 Pro PST CO): sole primary room-air intake; leads P12 Pro Reverse + balances exhaust
  aerodeckGpuEdge: [[25, 8], [55, 8], [62, 18], [69, 26], [76, 35], [81, 44], [86, 56]],
  aerodeckGpuHotspot: [[25, 8], [63, 8], [71, 16], [79, 25], [86, 35], [91, 44], [97, 56]],
  aerodeckCpuAssist: [[25, 8], [59.0, 8], [62.5, 24], [71, 34], [78, 44], [84, 56], [88.5, 67], [93, 80]],
  aerodeckCpuFallbackDuty: 76,
};

export const AERODECK_202_RAD_EXHAUST_TOP_INTAKE_CURVE_SETS = {
  ...AERODECK_200_CURVE_SETS,
  pumpFloor: 75,
  pumpCpuBoost: [[25, 75], [61, 75], [70, 100]],

  // Side 360mm radiator as exhaust (3x RS120, external filter removed):
  // Ramps smoothly for CPU/combined headroom while staying behind filtered AeroDeck+Bottom intake so case pressure stays >= 0.
  radCpu: [[25, 20], [58, 20], [63, 27], [71.5, 32], [75.5, 42], [80, 54], [84, 64], [87.5, 74], [91, 86], [94.5, 100]],
  radHarshFilter: [[25, 20], [90.0, 20], [93.0, 82], [96.5, 100]],
  radGpuEdge: [[25, 20], [66, 20], [74, 22], [80, 27], [84, 34]],
  radGpuHotspot: [[25, 20], [72, 20], [80, 22], [86, 28], [91, 40], [95, 60]],
  radGpuVram: [[25, 20], [72, 20], [80, 22], [86, 27], [90, 36], [94, 50]],
  radSsd: [[25, 20], [45.0, 20], [50.0, 26], [55.0, 38], [59.5, 50], [63.5, 58]],
  radDimm: [[25, 20], [55, 20], [61, 24], [65, 30], [68.5, 40], [71, 50]],
  radCpuFallbackDuty: 70,
  radGpuFallbackDuty: 44,
  radSsdFallbackDuty: 36,
  radDimmFallbackDuty: 28,
  cpuHighTempHold: { loadTemp: 92.0, idleTemp: 87.5, exhaustLoadSpeed: 20 },

  // Back Intake (2x Lian Li B4 stock slim, unfiltered mesh):
  // 10% floor (~277 RPM) prevents reverse backflow under gentle positive pressure while keeping unfiltered fraction <= 14%.
  topMinPercent: 10,
  topCpu: [[25, 10], [79, 10], [85, 12.5], [90, 15], [94, 17], [97, 20]],
  topGpuEdge: [[25, 10], [68, 10], [76, 12], [82, 13], [86, 15]],
  topGpuHotspot: [[25, 10], [76, 10], [84, 12], [90, 14], [96, 16]],
  topGpuVram: [[25, 10], [76, 10], [84, 12], [89, 14], [94, 16]],
  topSsd: [[25, 10], [55.5, 10], [60.0, 12.5], [63.5, 15], [65.0, 22]],
  topDimm: [[25, 10], [56, 10], [61, 15], [65, 24], [68, 34], [71, 44]],
  topHarshFilter: [[25, 10], [89.5, 10], [93.5, 16], [97.0, 20]],
  topSimCpu: [[25, 0], [82, 0], [88, 12], [93, 15], [97, 18]],
  topSimGpu: [[25, 0], [80, 0], [86, 12], [91, 15], [96, 18]],
  topCpuFallbackDuty: 50,
  topGpuFallbackDuty: 45,
  topSsdFallbackDuty: 42,
  topDimmFallbackDuty: 30,

  // Inner Front Intake (3x P12 Pro Reverse, filtered): trails AeroDeck while shedding gently (6 %/s) on cooldown
  bottomMinPercent: 8,
  bottomGpuEdge: [[25, 8], [62, 8], [69, 14], [75, 20], [80, 27], [85, 36]],
  bottomGpuHotspot: [[25, 8], [71, 8], [79, 14], [86, 22], [91, 30], [97, 38]],
  bottomGpuVram: [[25, 8], [68, 8], [77, 14], [84, 20], [89, 27], [93.5, 35]],
  bottomCpuAssist: [[25, 8], [59.0, 8], [63.0, 14], [72.0, 21], [79.0, 34], [84.0, 45], [88.0, 55], [92.0, 66], [95.0, 78]],
  bottomSsdAssist: [[25, 8], [45.0, 8], [50.0, 14], [55.0, 28], [59.5, 42], [63.5, 50]],
  bottomCpuFallbackDuty: 64,
  bottomGpuFallbackDuty: 54,
  bottomSsdFallbackDuty: 48,
  bottomDimmFallbackDuty: 36,

  // Outer Vertical AeroDeck (3x P12 Pro PST CO, filtered): primary room-air supply ahead of bottom + radiator exhaust
  aerodeckMinPercent: 14,
  aerodeckGpuEdge: [[25, 14], [55, 14], [62, 20], [69, 28], [76, 36], [81, 44], [86, 54]],
  aerodeckGpuHotspot: [[25, 14], [63, 14], [71, 20], [79, 28], [86, 37], [91, 46], [97, 56]],
  aerodeckGpuVram: [[25, 14], [66, 14], [76, 21], [83, 29], [88.5, 37], [93.5, 48]],
  aerodeckCpuAssist: [[25, 14], [59.0, 14], [63.0, 21], [72.0, 30], [79.0, 45], [84.0, 60], [88.0, 72], [92.0, 84], [95.0, 96]],
  aerodeckSsdAssist: [[25, 14], [44.0, 14], [49.0, 20], [54.5, 38], [59.5, 54], [63.5, 64]],
  aerodeckCpuFallbackDuty: 82,
  aerodeckGpuFallbackDuty: 64,
  aerodeckSsdFallbackDuty: 60,
  aerodeckDimmFallbackDuty: 46,
};

export const AERODECK_202_LITE_RAD_EXHAUST_TOP_INTAKE_CURVE_SETS = {
  ...AERODECK_202_RAD_EXHAUST_TOP_INTAKE_CURVE_SETS,
  // Lite omits standalone SSD/DIMM curves: lift filtered AeroDeck+Bottom+Rad above 54.4 C CPU (6s upDelay, burst-immune)
  // so 15-min idle (~44/32/45%) & 8-hr 1080p gaming (~52.5/44/56%) keep M2A_CPU SSD < 65 C while keeping back intake <= 12-13%.
  radCpu: [[25, 20], [54.4, 20.5], [55.0, 44], [58.5, 45], [60.5, 52.5], [66.5, 53.5], [72.5, 54.5], [77.5, 55.5], [81.5, 59], [85, 66], [88, 75], [91, 86], [94.5, 100]],
  topCpu: [[25, 10], [59.5, 10], [63.5, 12.5], [79, 12.5], [85, 14], [90, 16], [94, 18], [97, 20]],
  bottomCpuAssist: [[25, 8], [54.4, 8.5], [55.0, 32], [58.5, 33], [60.5, 44], [66.5, 45], [72.5, 46], [79.0, 47], [84.0, 49], [88.0, 56], [92.0, 67], [95.0, 78]],
  aerodeckCpuAssist: [[25, 14], [54.4, 14.5], [55.0, 45], [58.5, 46], [60.5, 56], [66.5, 57], [72.5, 58], [79.0, 59], [84.0, 63], [88.0, 73], [92.0, 85], [95.0, 96]],
};

function applyCappedGpuFallback(fc, targetCurveName, dutyCurveName, capCurveName, capDuty) {
  const targetMix = fc.FanCurves.find((c) => c.Name === targetCurveName);
  if (!targetMix?.SelectedFanCurves?.some((c) => c.Name === 'GPU · telemetry fallback')) return;
  const flat = makeFlatCurve(dutyCurveName, capDuty);
  const capped = makeMixCurve(capCurveName, ['GPU · telemetry fallback', dutyCurveName], 3, true);
  const idx = fc.FanCurves.indexOf(targetMix);
  fc.FanCurves.splice(idx, 0, flat, capped);
  for (const child of targetMix.SelectedFanCurves) {
    if (child.Name === 'GPU · telemetry fallback') child.Name = capCurveName;
  }
}

export function buildAeroDeck200Config(sourcePath, curves = AERODECK_200_CURVE_SETS, isLite = false) {
  const config = buildAeroDeck115Config(sourcePath, curves, isLite);
  const fc = config.FanControl;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));

  // The top tray still runs the two stock Lian Li 120x15 mm slim fans (never swapped to ARCTIC P12 Slims).
  const topControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/1');
  if (topControl) {
    topControl.NickName = 'Back Exhaust - Lian Li B4 Stock Slim Fans';
    topControl.MinimumPercent = curves.topMinPercent;
    // Installed stock-pair PWM->RPM calibration measured through Fan Control (used for RPM display/readback).
    topControl.Calibration = [[1, 0, false], [10, 277, false], [20, 577, false], [30, 840, false],
      [40, 1070, false], [50, 1256, false], [60, 1438, false], [70, 1600, false],
      [80, 1745, false], [90, 1872, false], [100, 2009, false]];
    const tach = fc.FanSensors.find(({ Identifier }) => Identifier === topControl.PairedFanSensor?.Identifier);
    if (tach) tach.NickName = 'Back Exhaust - Lian Li B4 Stock Slim Fans RPM';
  }

  const curveOverrides = [
    ['RS120 radiator intake · GPU edge assist', curves.radGpuEdge],
    ['RS120 radiator intake · GPU VRAM assist', curves.radGpuVram],
    ['RS120 radiator intake · SSD assist', curves.radSsd],
    ['RS120 radiator intake · DIMM 1 assist', curves.radDimm],
    ['RS120 radiator intake · DIMM 3 assist', curves.radDimm],
  ];
  for (const [name, pts] of curveOverrides) {
    if (pts && byName.has(name)) byName.get(name).Points = pts.map(fmtPoint);
  }
  for (const ssdCurveName of [
    'RS120 radiator intake · SSD assist',
    'B4 top exhaust · SSD',
    'P12 Pro Reverse bottom intake · SSD assist',
    'Vertical AeroDeck intake · SSD assist',
  ]) {
    const c = byName.get(ssdCurveName);
    if (c?.HysteresisConfig) {
      c.HysteresisConfig = {
        ...c.HysteresisConfig,
        ResponseTimeDown: 8,
        HysteresisValueUp: 1.0,
        HysteresisValueDown: 2.5,
      };
    }
  }

  if (curves.radCpuFallbackDuty !== undefined) {
    const radFallbackDuty = byName.get('Radiator · CPU telemetry fallback duty');
    if (radFallbackDuty) {
      radFallbackDuty.Percent = curves.radCpuFallbackDuty;
    } else {
      const dutyCurve = makeFlatCurve('Radiator · CPU telemetry fallback duty', curves.radCpuFallbackDuty);
      const fallbackCurve = makeMixCurve('Radiator · CPU telemetry fallback', ['CPU · telemetry fallback', dutyCurve.Name], 3, true);
      const radMix = byName.get('RS120 radiator intake');
      const radIdx = fc.FanCurves.indexOf(radMix);
      if (radIdx >= 0) fc.FanCurves.splice(radIdx, 0, dutyCurve, fallbackCurve);
      else fc.FanCurves.push(dutyCurve, fallbackCurve);
      for (const child of radMix?.SelectedFanCurves ?? []) {
        if (child.Name === 'CPU · telemetry fallback') child.Name = fallbackCurve.Name;
      }
    }
  }
  if (curves.topCpuFallbackDuty !== undefined) {
    const c = byName.get('Exhaust · CPU telemetry fallback duty');
    if (c) c.Percent = curves.topCpuFallbackDuty;
  }
  if (curves.aerodeckGpuFallbackDuty !== undefined) {
    const sharedDuty = byName.get('GPU · fallback duty');
    if (sharedDuty) sharedDuty.Percent = curves.aerodeckGpuFallbackDuty;
    for (const prefix of ['GPU edge', 'GPU hotspot', 'GPU VRAM']) {
      const duty = byName.get(`${prefix} · fallback duty`);
      if (duty) duty.Percent = curves.aerodeckGpuFallbackDuty;
      const present = byName.get(`${prefix} · reading present`);
      if (present) present.Points = [[0, 0], [4, 0], [12, curves.aerodeckGpuFallbackDuty], [120, curves.aerodeckGpuFallbackDuty]].map(fmtPoint);
    }
  }
  if (curves.bottomGpuFallbackDuty !== undefined) {
    applyCappedGpuFallback(
      fc,
      'P12 Pro Reverse bottom intake',
      'Bottom intake · GPU telemetry fallback duty',
      'Bottom intake · GPU telemetry fallback',
      curves.bottomGpuFallbackDuty,
    );
  }
  if (curves.topGpuFallbackDuty !== undefined) {
    applyCappedGpuFallback(
      fc,
      'B4 top exhaust',
      'Exhaust · GPU telemetry fallback duty',
      'Exhaust · GPU telemetry fallback',
      curves.topGpuFallbackDuty,
    );
  }
  if (curves.pumpFloor !== undefined) {
    const ctrl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/4');
    if (ctrl) ctrl.MinimumPercent = curves.pumpFloor;
    const flat = byName.get('Nautilus pump · constant floor');
    if (flat) flat.Percent = curves.pumpFloor;
  }
  if (curves.radPostLoadRecovery) {
    const rec = fc.FanCurves.find((c) => c.Name.includes('post-load recovery'));
    if (rec) {
      rec.IdleTemperature = curves.radPostLoadRecovery.idleTemp;
      rec.IdleFanSpeed = curves.radPostLoadRecovery.idleSpeed;
      rec.LoadTemperature = curves.radPostLoadRecovery.loadTemp;
      rec.LoadFanSpeed = curves.radPostLoadRecovery.loadSpeed;
      if (rec.ResponseTimeConfig) rec.ResponseTimeConfig.ResponseTimeDown = curves.radPostLoadRecovery.downDelay;
    }
  }
  if (curves.cpuHighTempHold) {
    for (const c of fc.FanCurves) {
      if (c.Name === 'CPU · high-temperature hold' || c.Name === 'Exhaust · CPU high-temperature hold') {
        c.LoadTemperature = curves.cpuHighTempHold.loadTemp;
        c.IdleTemperature = curves.cpuHighTempHold.idleTemp;
        if (c.Name === 'Exhaust · CPU high-temperature hold') c.LoadFanSpeed = curves.cpuHighTempHold.exhaustLoadSpeed ?? 30;
      }
    }
  }

  return config;
}

function renameCurveRefs(fc, renameFn) {
  for (const curve of fc.FanCurves) {
    curve.Name = renameFn(curve.Name);
    for (const child of curve.SelectedFanCurves ?? []) {
      child.Name = renameFn(child.Name);
    }
  }
  for (const control of fc.Controls) {
    if (control.SelectedFanCurve) control.SelectedFanCurve.Name = renameFn(control.SelectedFanCurve.Name);
  }
}

function setControlLabel(fc, identifier, nickName, tachNickName) {
  const control = fc.Controls.find((c) => c.Identifier === identifier);
  if (!control) return;
  control.NickName = nickName;
  const tach = fc.FanSensors.find(({ Identifier }) => Identifier === control.PairedFanSensor?.Identifier);
  if (tach) tach.NickName = tachNickName;
}

function applyBurstHysteresis(curve) {
  if (!curve?.HysteresisConfig) return;
  curve.HysteresisConfig = {
    ...curve.HysteresisConfig,
    ResponseTimeUp: 6,
    ResponseTimeDown: 3,
    HysteresisValueUp: 1.0,
    HysteresisValueDown: 1.5,
  };
}

function ensureBottomCpuAssist(fc, curves) {
  if (!curves.bottomCpuAssist) return;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));
  const existing = byName.get('P12 Pro Reverse bottom intake · CPU assist');
  if (existing) {
    applyBurstHysteresis(existing);
    return;
  }
  const botMix = byName.get('P12 Pro Reverse bottom intake');
  const botEdge = byName.get('P12 Pro Reverse bottom intake · GPU edge');
  if (!botEdge) throw new Error('Missing bottom edge curve');
  const botCpu = {
    Name: 'P12 Pro Reverse bottom intake · CPU assist',
    IsHidden: true,
    CommandMode: 0,
    SelectedTempSource: { Identifier: '/amdcpu/0/temperature/2' },
    Points: curves.bottomCpuAssist.map(fmtPoint),
    MaximumTemperature: 120,
    MinimumTemperature: 0,
    MaximumCommand: 100,
    HysteresisConfig: {
      ResponseTimeUp: 6,
      ResponseTimeDown: 3,
      HysteresisValueUp: 1.0,
      HysteresisValueDown: 1.5,
      IgnoreHysteresisAtLimits: false,
    },
  };
  const botIdx = fc.FanCurves.indexOf(botMix);
  if (botIdx >= 0) fc.FanCurves.splice(botIdx, 0, botCpu);
  else fc.FanCurves.push(botCpu);
  botMix?.SelectedFanCurves?.push({ Name: botCpu.Name });
}

function setSensorFallbackDuty(fc, prefix, duty) {
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));
  const flat = byName.get(`${prefix} · fallback duty`);
  if (flat) flat.Percent = duty;
  const present = byName.get(`${prefix} · reading present`);
  if (present) present.Points = [[0, 0], [4, 0], [12, duty], [120, duty]].map(fmtPoint);
}

function attachFallbackToMix(fc, mixName, sourceFallbackName, dutyCurveName, capCurveName, capDuty) {
  if (capDuty === undefined) return;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));
  const targetMix = byName.get(mixName);
  if (!targetMix?.SelectedFanCurves) return;
  const duty = makeFlatCurve(dutyCurveName, capDuty);
  const capped = makeMixCurve(capCurveName, [sourceFallbackName, dutyCurveName], 3, true);
  const idx = fc.FanCurves.indexOf(targetMix);
  if (idx >= 0) fc.FanCurves.splice(idx, 0, duty, capped);
  else fc.FanCurves.push(duty, capped);
  const existing = targetMix.SelectedFanCurves.find((c) => c.Name === sourceFallbackName);
  if (existing) existing.Name = capCurveName;
  else targetMix.SelectedFanCurves.push({ Name: capCurveName });
}

function attachAllIntakeFallbacks(fc, curves) {
  const ssdCeiling = Math.max(47, curves.radSsdFallbackDuty ?? 0, curves.aerodeckSsdFallbackDuty ?? 0, curves.bottomSsdFallbackDuty ?? 0, curves.topSsdFallbackDuty ?? 0);
  setSensorFallbackDuty(fc, 'SSD', ssdCeiling);
  const dimmCeiling = Math.max(34, curves.radDimmFallbackDuty ?? 0, curves.aerodeckDimmFallbackDuty ?? 0, curves.bottomDimmFallbackDuty ?? 0, curves.topDimmFallbackDuty ?? 0);
  setSensorFallbackDuty(fc, 'DIMM 1', dimmCeiling);
  setSensorFallbackDuty(fc, 'DIMM 3', dimmCeiling);

  attachFallbackToMix(fc, 'B4 top exhaust', 'SSD · telemetry fallback', 'Back intake · SSD telemetry fallback duty', 'Back intake · SSD telemetry fallback', curves.topSsdFallbackDuty);
  attachFallbackToMix(fc, 'B4 top exhaust', 'DIMM 1 · telemetry fallback', 'Back intake · DIMM 1 telemetry fallback duty', 'Back intake · DIMM 1 telemetry fallback', curves.topDimmFallbackDuty);
  attachFallbackToMix(fc, 'B4 top exhaust', 'DIMM 3 · telemetry fallback', 'Back intake · DIMM 3 telemetry fallback duty', 'Back intake · DIMM 3 telemetry fallback', curves.topDimmFallbackDuty);

  attachFallbackToMix(fc, 'RS120 radiator intake', 'GPU · telemetry fallback', 'Radiator · GPU telemetry fallback duty', 'Radiator · GPU telemetry fallback', curves.radGpuFallbackDuty);
  attachFallbackToMix(fc, 'RS120 radiator intake', 'SSD · telemetry fallback', 'Radiator · SSD telemetry fallback duty', 'Radiator · SSD telemetry fallback', curves.radSsdFallbackDuty);
  attachFallbackToMix(fc, 'RS120 radiator intake', 'DIMM 1 · telemetry fallback', 'Radiator · DIMM 1 telemetry fallback duty', 'Radiator · DIMM 1 telemetry fallback', curves.radDimmFallbackDuty);
  attachFallbackToMix(fc, 'RS120 radiator intake', 'DIMM 3 · telemetry fallback', 'Radiator · DIMM 3 telemetry fallback duty', 'Radiator · DIMM 3 telemetry fallback', curves.radDimmFallbackDuty);

  for (const [mixName, prefix, cpuCap, dimmCap] of [
    ['Vertical AeroDeck intake', 'AeroDeck intake', curves.aerodeckCpuFallbackDuty, curves.aerodeckDimmFallbackDuty],
    ['P12 Pro Reverse bottom intake', 'Bottom intake', curves.bottomCpuFallbackDuty, curves.bottomDimmFallbackDuty],
  ]) {
    attachFallbackToMix(fc, mixName, 'CPU · telemetry fallback', `${prefix} · CPU telemetry fallback duty`, `${prefix} · CPU telemetry fallback`, cpuCap);
    attachFallbackToMix(fc, mixName, 'DIMM 1 · telemetry fallback', `${prefix} · DIMM 1 telemetry fallback duty`, `${prefix} · DIMM 1 telemetry fallback`, dimmCap);
    attachFallbackToMix(fc, mixName, 'DIMM 3 · telemetry fallback', `${prefix} · DIMM 3 telemetry fallback duty`, `${prefix} · DIMM 3 telemetry fallback`, dimmCap);
  }
}

export function buildAeroDeck202LiteRadExhaustConfig(sourcePath, curves = AERODECK_202_LITE_RAD_EXHAUST_CURVE_SETS) {
  const config = buildAeroDeck200Config(sourcePath, curves, true);
  const fc = config.FanControl;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));
  setControlLabel(fc, '/lpc/it8696e/control/0', 'Side Exhaust - Nautilus Radiator', 'Side Exhaust - Nautilus Radiator RPM');
  applyBurstHysteresis(byName.get('Vertical AeroDeck intake · CPU assist'));
  ensureBottomCpuAssist(fc, curves);

  for (const [mixName, dutyName, capName, capDuty] of [
    ['Vertical AeroDeck intake', 'AeroDeck intake · CPU telemetry fallback duty', 'AeroDeck intake · CPU telemetry fallback', curves.aerodeckCpuFallbackDuty],
    ['P12 Pro Reverse bottom intake', 'Bottom intake · CPU telemetry fallback duty', 'Bottom intake · CPU telemetry fallback', curves.bottomCpuFallbackDuty],
  ]) {
    attachFallbackToMix(fc, mixName, 'CPU · telemetry fallback', dutyName, capName, capDuty);
  }

  renameCurveRefs(fc, (name) => name.replace(/^RS120 radiator intake\b/, 'RS120 radiator exhaust'));
  return config;
}

export function buildAeroDeck200AllIntakeConfig(sourcePath, curves = AERODECK_200_ALL_INTAKE_CURVE_SETS, isLite = false) {
  const config = buildAeroDeck200Config(sourcePath, curves, isLite);
  const fc = config.FanControl;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));
  setControlLabel(fc, '/lpc/it8696e/control/1', 'Back Intake - Lian Li B4 Stock Slim Fans', 'Back Intake - Lian Li B4 Stock Slim Fans RPM');
  applyBurstHysteresis(byName.get('Vertical AeroDeck intake · CPU assist'));
  attachAllIntakeFallbacks(fc, curves);

  renameCurveRefs(fc, (name) => name
    .replace(/^B4 top exhaust\b/, 'B4 top intake')
    .replace(/^Top exhaust\b/, 'Top intake')
    .replace(/^Exhaust · /, 'Back intake · '));
  return config;
}

export function buildAeroDeck202RadExhaustTopIntakeConfig(
  sourcePath,
  curves = AERODECK_202_RAD_EXHAUST_TOP_INTAKE_CURVE_SETS,
  isLite = false,
) {
  const config = buildAeroDeck200Config(sourcePath, curves, isLite);
  const fc = config.FanControl;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));
  setControlLabel(fc, '/lpc/it8696e/control/0', 'Side Exhaust - Nautilus Radiator', 'Side Exhaust - Nautilus Radiator RPM');
  setControlLabel(fc, '/lpc/it8696e/control/1', 'Back Intake - Lian Li B4 Stock Slim Fans', 'Back Intake - Lian Li B4 Stock Slim Fans RPM');
  // Shed radiator exhaust & unfiltered back intake quickly while keeping filtered AeroDeck/bottom intake positive during cooldown.
  for (const [id, stepDown] of [
    ['/lpc/it8696e/control/0', 12],
    ['/lpc/it8696e/control/1', 13],
    ['/lpc/it8696e/control/2', 6],
    ['/lpc/it8696e/control/3', 6],
  ]) {
    const ctrl = fc.Controls.find((c) => c.Identifier === id);
    if (ctrl) ctrl.SelectedCommandStepDown = stepDown;
  }
  applyBurstHysteresis(byName.get('Vertical AeroDeck intake · CPU assist'));
  ensureBottomCpuAssist(fc, curves);
  attachAllIntakeFallbacks(fc, curves);

  renameCurveRefs(fc, (name) => name
    .replace(/^RS120 radiator intake\b/, 'RS120 radiator exhaust')
    .replace(/^B4 top exhaust\b/, 'B4 top intake')
    .replace(/^Top exhaust\b/, 'Top intake')
    .replace(/^Exhaust · /, 'Back intake · '));
  return config;
}

export function writeAeroDeck200Profiles(
  fullCurves = AERODECK_200_CURVE_SETS,
  liteCurves = AERODECK_200_LITE_CURVE_SETS,
  lite202Curves = AERODECK_202_LITE_CURVE_SETS,
  allIntakeFullCurves = AERODECK_200_ALL_INTAKE_CURVE_SETS,
  allIntakeLiteCurves = AERODECK_200_LITE_ALL_INTAKE_CURVE_SETS,
  radExhaustTopIntakeFullCurves = AERODECK_202_RAD_EXHAUST_TOP_INTAKE_CURVE_SETS,
  radExhaustTopIntakeLiteCurves = AERODECK_202_LITE_RAD_EXHAUST_TOP_INTAKE_CURVE_SETS,
) {
  const variants = [
    {
      name: '2.0.0-aerodeck',
      label: '2.0.0-aerodeck',
      baseProfileId: 'stable110',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/2.0.0-aerodeck'),
      isLite: false,
      curves: fullCurves,
    },
    {
      name: '2.0.0-lite-aerodeck',
      label: '2.0.0-lite-aerodeck',
      baseProfileId: 'stable110Lite',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/2.0.0-lite-aerodeck'),
      isLite: true,
      curves: liteCurves,
    },
    {
      name: '2.0.2-lite-aerodeck',
      label: '2.0.2-lite-aerodeck',
      baseProfileId: 'stable110Lite',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/2.0.2-lite-aerodeck'),
      isLite: true,
      curves: lite202Curves,
    },
    {
      name: '2.0.2-lite-aerodeck-rad-exhaust',
      label: '2.0.2-lite-aerodeck (Rad Exhaust)',
      baseProfileId: 'stable202LiteAerodeck',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'test-profiles/2.0.2-lite-aerodeck-rad-exhaust'),
      isLite: true,
      radiatorDirection: 'exhaust',
      category: 'Test profiles',
      curves: AERODECK_202_LITE_RAD_EXHAUST_CURVE_SETS,
    },
    {
      name: '2.0.2-aerodeck-rad-exhaust-top-intake',
      label: '2.0.2-aerodeck (Rad Exhaust · Top Intake)',
      baseProfileId: 'stable200Aerodeck',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'test-profiles/2.0.2-aerodeck-rad-exhaust-top-intake'),
      isLite: false,
      radiatorDirection: 'exhaust',
      topDirection: 'intake',
      category: 'Test profiles',
      curves: radExhaustTopIntakeFullCurves,
    },
    {
      name: '2.0.2-lite-aerodeck-rad-exhaust-top-intake',
      label: '2.0.2-lite-aerodeck (Rad Exhaust · Top Intake)',
      baseProfileId: 'stable202LiteAerodeck',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'test-profiles/2.0.2-lite-aerodeck-rad-exhaust-top-intake'),
      isLite: true,
      radiatorDirection: 'exhaust',
      topDirection: 'intake',
      category: 'Test profiles',
      curves: radExhaustTopIntakeLiteCurves,
    },
    {
      name: '2.0.0-aerodeck-all-intake',
      label: '2.0.0-aerodeck (All Intake)',
      baseProfileId: 'stable200Aerodeck',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'test-profiles/2.0.0-aerodeck-all-intake'),
      isLite: false,
      topDirection: 'intake',
      category: 'Test profiles',
      curves: allIntakeFullCurves,
    },
    {
      name: '2.0.0-lite-aerodeck-all-intake',
      label: '2.0.0-lite-aerodeck (All Intake)',
      baseProfileId: 'stable200LiteAerodeck',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'test-profiles/2.0.0-lite-aerodeck-all-intake'),
      isLite: true,
      topDirection: 'intake',
      category: 'Test profiles',
      curves: allIntakeLiteCurves,
    },
    {
      name: '2.0.0-aerodeck-gpu-louver',
      label: '2.0.0-aerodeck (GPU Louver + Spacers)',
      baseProfileId: 'stable200Aerodeck',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'test-profiles/2.0.0-aerodeck-gpu-louver'),
      isLite: false,
      bottomMod: 'upperGpuLouver',
      bottomSpacers: true,
      category: 'Test profiles',
      curves: fullCurves,
    },
  ];

  const written = [];
  for (const variant of variants) {
    const config = variant.radiatorDirection === 'exhaust' && variant.topDirection === 'intake'
      ? buildAeroDeck202RadExhaustTopIntakeConfig(variant.sourcePath, variant.curves, variant.isLite)
      : variant.radiatorDirection === 'exhaust'
        ? buildAeroDeck202LiteRadExhaustConfig(variant.sourcePath, variant.curves)
        : variant.topDirection === 'intake'
          ? buildAeroDeck200AllIntakeConfig(variant.sourcePath, variant.curves, variant.isLite)
          : buildAeroDeck200Config(variant.sourcePath, variant.curves, variant.isLite);
    validateProfileConfig(config);
    mkdirSync(variant.outDir, { recursive: true });
    const outPath = join(variant.outDir, 'fancontrol-b4-matx.json');
    writeFileSync(outPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
    writeFileSync(
      join(variant.outDir, 'fancontrol-b4-matx.hardware.json'),
      JSON.stringify({
        label: variant.label,
        baseProfileId: variant.baseProfileId,
        layout: 'verticalAerodeck',
        ...(variant.radiatorDirection ? { radiatorDirection: variant.radiatorDirection } : {}),
        ...(variant.topDirection ? { topDirection: variant.topDirection } : {}),
        ...(variant.bottomMod ? { bottomMod: variant.bottomMod } : {}),
        ...(variant.bottomSpacers ? { bottomSpacers: variant.bottomSpacers } : {}),
        ...(variant.category ? { category: variant.category } : {}),
        fans: {
          top: 'lianLiB4StockSlim',
          bottom: 'arcticP12ProReverse',
          aerodeck: 'arcticP12ProPstCo',
        },
      }, null, 2) + '\n',
      'utf8',
    );
    written.push({ ...variant, outPath, curves: config.FanControl.FanCurves.length });
  }
  return written;
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  for (const w of writeAeroDeck200Profiles()) {
    console.log(`${w.name}: wrote ${w.curves} curves -> ${w.outPath}`);
  }
}
