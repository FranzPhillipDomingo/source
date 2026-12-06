import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SOURCE_ROOT = join(HERE, '..', '..');

const fmtPoint = ([t, d]) => `${t},${d}`;

export const AERODECK_115_CURVE_SETS = {
  // Side 360mm RS120 radiator + pump: preserves 1.1.0 quiet discipline with earlier pump + dusty-4K GPU assist ahead of hot soak
  radMinPercent: 28,
  radCpu: [[25, 28], [56, 28], [62, 34], [67, 54], [72, 80], [77, 96], [79.5, 100]],
  radHarshFilter: [[25, 28], [72.5, 28], [75, 98], [77.5, 100]],
  radGpuHotspot: [[25, 28], [59, 28], [67, 38], [75, 48], [84, 56], [89, 66], [95, 80]],
  pumpCpuBoost: [[25, 75], [60, 75], [72, 100]],

  // Back Exhaust 2x ARCTIC P12 Slim PWM PST (control/1)
  topMinPercent: 12,
  topCpu: [[25, 13], [61, 13], [69, 20], [76, 31], [81.5, 44], [86, 54], [89.5, 58], [95, 62]],
  topGpuEdge: [[25, 13], [54, 13], [63, 17], [71, 23], [77, 35], [81, 50], [83, 66], [84.5, 76]],
  topGpuHotspot: [[25, 13], [63, 13], [71, 17], [80, 23], [87, 35], [91.5, 50], [94.5, 64], [97, 76]],
  topGpuVram: [[25, 13], [68, 13], [76, 21], [82, 34], [87, 48], [91, 64], [93, 76]],
  topSsd: [[25, 13], [54, 13], [58.5, 26], [61.5, 46], [63.5, 64], [65, 76]],
  topDimm: [[25, 13], [53, 13], [59, 28], [63.5, 44], [67, 62], [71, 76]],
  topHarshFilter: [[25, 13], [83.5, 13], [86, 56], [89, 66]],
  topSimCpu: [[25, 0], [74, 0], [79, 36], [83.5, 48], [88, 56], [93, 62]],
  topSimGpu: [[25, 0], [72, 0], [77, 36], [83, 48], [89, 58], [94, 68]],

  // Inner Front Intake 3x ARCTIC P12 Pro Reverse (control/2, 500-3000 RPM, 4.5 mmH2O, 0.40 A)
  // Downstream stage behind AeroDeck plenum: calibrated 10% (594 RPM) floor, stays flat until 87C CPU to avoid radiator back-pressure
  bottomMinPercent: 10,
  bottomGpuEdge: [[25, 10], [63, 10], [71, 15], [77, 22], [81, 35], [83.5, 52], [85.5, 72]],
  bottomGpuHotspot: [[25, 10], [71, 10], [80, 15], [87, 22], [91.5, 35], [94.5, 52], [97, 72]],
  bottomGpuVram: [[25, 10], [67, 10], [76, 15], [83, 22], [88, 35], [91, 50], [93, 70]],
  bottomCpuAssist: [[25, 10], [87, 10], [91, 22], [95, 30]],
  bottomSsdAssist: [[25, 10], [57, 10], [61, 24], [65, 38]],
  bottomSsdFallbackDuty: 28,

  // Outer Vertical AeroDeck 3x ARCTIC P12 Pro PST CO (control/3, 600-3000 RPM, 6.9 mmH2O, 0.33 A)
  // Upstream stage directly behind PVC filter, staggered higher (+32.4 mm) on chassis:
  // Quiet 13% (733 RPM) floor (+139 RPM lead over bottom 594 RPM) rising to +150..+280 RPM lead under GPU heat & dust fouling
  aerodeckMinPercent: 13,
  aerodeckGpuEdge: [[25, 13], [56, 13], [63, 17], [71, 21], [77, 28], [81, 41], [83.5, 58], [85.5, 78]],
  aerodeckGpuHotspot: [[25, 13], [64, 13], [71, 17], [80, 21], [87, 28], [91.5, 41], [94.5, 58], [97, 78]],
  aerodeckGpuVram: [[25, 13], [66, 13], [76, 20], [83, 28], [88, 41], [91, 56], [93, 76]],
  aerodeckCpuAssist: [[25, 13], [87, 13], [91, 26], [95, 35]],
  aerodeckSsdAssist: [[25, 13], [57, 13], [61, 28], [65, 42]],
  aerodeckSsdFallbackDuty: 34,
};

// Lite profile keeps the compact 45-curve topology (no SSD/DIMM sub-curves) while cooling M2A_CPU SSD during 1080p gaming
// via gentle RS120 mid-band flow (61.5 C -> 42%) and quiet topCpu (64 C -> 19%), clearing warn:low-margin cleanly.
export const AERODECK_115_LITE_CURVE_SETS = {
  ...AERODECK_115_CURVE_SETS,
  radCpu: [[25, 28], [55, 28], [61.5, 42], [67, 54], [72, 80], [77, 96], [79.5, 100]],
  topCpu: [[25, 13], [60.5, 13], [64, 19], [69, 23], [76, 31], [81.5, 44], [86, 54], [89.5, 58], [95, 62]],
};

function setPoints(byName, name, points) {
  const curve = byName.get(name);
  if (!curve) return false;
  curve.Points = points.map(fmtPoint);
  return true;
}

function makeGraphCurve(name, sensorIdentifier, points, hysteresis) {
  return {
    Name: name,
    IsHidden: true,
    CommandMode: 0,
    SelectedTempSource: { Identifier: sensorIdentifier },
    Points: points.map(fmtPoint),
    MaximumTemperature: 120,
    MinimumTemperature: 0,
    MaximumCommand: 100,
    HysteresisConfig: { ...hysteresis },
  };
}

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

export function buildAeroDeck115Config(sourcePath, curves = AERODECK_115_CURVE_SETS, isLite = false) {
  const config = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const fc = config.FanControl;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));

  // 0. Side 360mm RS120 radiator + Nautilus pump
  const radControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0');
  radControl.MinimumPercent = curves.radMinPercent;
  setPoints(byName, 'RS120 radiator intake · CPU', curves.radCpu);
  setPoints(byName, 'RS120 radiator intake · harsh-filter thermal protection', curves.radHarshFilter);
  if (curves.radGpuHotspot) setPoints(byName, 'RS120 radiator intake · GPU hotspot assist', curves.radGpuHotspot);
  setPoints(byName, 'Nautilus pump · CPU boost', curves.pumpCpuBoost);

  // 1. Back exhaust 2x ARCTIC P12 Slim PWM PST on control/1
  const topControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/1');
  topControl.NickName = 'Back Exhaust - ARCTIC P12 Slim PWM PST';
  topControl.MinimumPercent = curves.topMinPercent;
  topControl.Calibration = [];

  setPoints(byName, 'B4 top exhaust · CPU', curves.topCpu);
  setPoints(byName, 'B4 top exhaust · GPU edge', curves.topGpuEdge);
  setPoints(byName, 'B4 top exhaust · GPU hotspot', curves.topGpuHotspot);
  setPoints(byName, 'B4 top exhaust · GPU VRAM', curves.topGpuVram);
  setPoints(byName, 'B4 top exhaust · SSD', curves.topSsd);
  setPoints(byName, 'B4 top exhaust · DIMM 1', curves.topDimm);
  setPoints(byName, 'B4 top exhaust · DIMM 3', curves.topDimm);
  setPoints(byName, 'B4 top exhaust · harsh-filter thermal protection', curves.topHarshFilter);
  setPoints(byName, 'Top exhaust · CPU contribution to simultaneous load', curves.topSimCpu);
  setPoints(byName, 'Top exhaust · GPU contribution to simultaneous load', curves.topSimGpu);

  // 2. Inner front 3x ARCTIC P12 Pro Reverse on control/2
  const bottomControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/2');
  const bottomStepUp = bottomControl.SelectedCommandStepUp;
  const bottomStepDown = bottomControl.SelectedCommandStepDown;
  const refEdgeCurve = byName.get('P12 Pro Reverse bottom intake · GPU edge');
  const hystGpu = { ...refEdgeCurve.HysteresisConfig };
  const hystSsdSlow = { ...hystGpu, ResponseTimeDown: 6, HysteresisValueUp: 0.5, HysteresisValueDown: 2.0 };
  const topSsdCurve = byName.get('B4 top exhaust · SSD');
  if (topSsdCurve) topSsdCurve.HysteresisConfig = { ...hystSsdSlow };

  bottomControl.NickName = 'Inner Front Intake - ARCTIC P12 Pro Reverse';
  bottomControl.MinimumPercent = curves.bottomMinPercent;

  setPoints(byName, 'P12 Pro Reverse bottom intake · GPU edge', curves.bottomGpuEdge);
  setPoints(byName, 'P12 Pro Reverse bottom intake · GPU hotspot', curves.bottomGpuHotspot);
  setPoints(byName, 'P12 Pro Reverse bottom intake · GPU VRAM', curves.bottomGpuVram);
  setPoints(byName, 'P12 Pro Reverse bottom intake · CPU assist', curves.bottomCpuAssist);
  setPoints(byName, 'P12 Pro Reverse bottom intake · SSD assist', curves.bottomSsdAssist);
  const botSsdCurve = byName.get('P12 Pro Reverse bottom intake · SSD assist');
  if (botSsdCurve) botSsdCurve.HysteresisConfig = { ...hystSsdSlow };
  const refSsdFallback = byName.get('Bottom intake · SSD telemetry fallback duty');
  if (refSsdFallback) refSsdFallback.Percent = curves.bottomSsdFallbackDuty;

  // 3. Outer Vertical AeroDeck 3x ARCTIC P12 Pro PST CO on control/3 + fan/3
  const newCurves = [];
  const adMixChildren = [];

  const adEdge = makeGraphCurve('Vertical AeroDeck intake · GPU edge', 'ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU', curves.aerodeckGpuEdge, hystGpu);
  const adHot = makeGraphCurve('Vertical AeroDeck intake · GPU hotspot', 'ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot', curves.aerodeckGpuHotspot, hystGpu);
  newCurves.push(adEdge, adHot);
  adMixChildren.push(adEdge.Name, adHot.Name);

  if (!isLite) {
    const adVram = makeGraphCurve('Vertical AeroDeck intake · GPU VRAM', 'ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory', curves.aerodeckGpuVram, hystGpu);
    const adCpu = makeGraphCurve('Vertical AeroDeck intake · CPU assist', '/amdcpu/0/temperature/2', curves.aerodeckCpuAssist, hystGpu);
    const adSsd = makeGraphCurve('Vertical AeroDeck intake · SSD assist', '/nvme/0/temperature/0', curves.aerodeckSsdAssist, hystSsdSlow);
    newCurves.push(adVram, adCpu, adSsd);
    adMixChildren.push(adVram.Name, adCpu.Name, adSsd.Name);
  } else {
    const adCpu = makeGraphCurve('Vertical AeroDeck intake · CPU assist', '/amdcpu/0/temperature/2', curves.aerodeckCpuAssist, hystGpu);
    newCurves.push(adCpu);
    adMixChildren.push(adCpu.Name);
  }

  if (byName.has('GPU edge · high-temperature hold')) adMixChildren.push('GPU edge · high-temperature hold');
  if (byName.has('GPU hotspot · high-temperature hold')) adMixChildren.push('GPU hotspot · high-temperature hold');
  if (!isLite && byName.has('GPU VRAM · high-temperature hold')) adMixChildren.push('GPU VRAM · high-temperature hold');

  const adSsdDuty = makeFlatCurve('AeroDeck intake · SSD telemetry fallback duty', curves.aerodeckSsdFallbackDuty);
  const adSsdFallback = makeMixCurve('AeroDeck intake · SSD telemetry fallback', ['SSD · telemetry fallback', adSsdDuty.Name], 3, true);
  newCurves.push(adSsdDuty, adSsdFallback);
  adMixChildren.push('GPU · telemetry fallback', adSsdFallback.Name);

  const adMainMix = makeMixCurve('Vertical AeroDeck intake', adMixChildren, 0, false);
  newCurves.push(adMainMix);

  const rootMixIdx = fc.FanCurves.findIndex((c) => c.Name === 'RS120 radiator intake');
  const leafCurves = newCurves.slice(0, -1);
  if (rootMixIdx >= 0) {
    fc.FanCurves.splice(rootMixIdx, 0, ...leafCurves);
    fc.FanCurves.push(adMainMix);
  } else {
    fc.FanCurves.push(...newCurves);
  }

  const adControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/3');
  adControl.NickName = 'Vertical AeroDeck Intake - ARCTIC P12 Pro PST CO';
  adControl.IsHidden = false;
  adControl.Enable = true;
  adControl.SelectedFanCurve = { Name: adMainMix.Name };
  adControl.SelectedOffset = 0;
  adControl.PairedFanSensor = { Identifier: '/lpc/it8696e/fan/3' };
  adControl.SelectedStart = 0;
  adControl.SelectedStop = 0;
  adControl.MinimumPercent = curves.aerodeckMinPercent;
  adControl.MaximumPercent = 100;
  adControl.SelectedCommandStepUp = bottomStepUp;
  adControl.SelectedCommandStepDown = bottomStepDown;
  adControl.Calibration = [];

  const adFanSensor = fc.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/3');
  if (adFanSensor) {
    adFanSensor.IsHidden = false;
    adFanSensor.NickName = 'Vertical AeroDeck 3x P12 Pro PST CO RPM';
  }

  return config;
}

export function writeAeroDeck115Profiles(
  fullCurves = AERODECK_115_CURVE_SETS,
  liteCurves = AERODECK_115_LITE_CURVE_SETS,
) {
  const variants = [
    {
      name: '1.1.5-aerodeck',
      label: '1.1.5-aerodeck',
      baseProfileId: 'stable110',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/1.1.5-aerodeck'),
      isLite: false,
      curves: fullCurves,
    },
    {
      name: '1.1.5-lite-aerodeck',
      label: '1.1.5-lite-aerodeck',
      baseProfileId: 'stable110Lite',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/1.1.5-lite-aerodeck'),
      isLite: true,
      curves: liteCurves,
    },
  ];

  const written = [];
  for (const variant of variants) {
    const config = buildAeroDeck115Config(variant.sourcePath, variant.curves, variant.isLite);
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
        fans: {
          top: 'arcticP12SlimPwmPst',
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
  for (const w of writeAeroDeck115Profiles()) {
    console.log(`${w.name}: wrote ${w.curves} curves -> ${w.outPath}`);
  }
}
