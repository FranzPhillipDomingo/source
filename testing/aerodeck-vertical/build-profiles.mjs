import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SOURCE_ROOT = join(HERE, '..', '..');

const fmtPoint = ([t, d]) => `${t},${d}`;

export const AERODECK_CURVE_SETS = {
  // Side 360mm RS120 radiator: preserves 1.1.0 low-noise acoustic discipline while stepping pump/filter protection cleanly
  radMinPercent: 28,
  radCpu: [[25, 28], [56, 28], [62, 34], [67, 54], [72, 80], [77, 96], [79.5, 100]],
  radHarshFilter: [[25, 28], [72.5, 28], [75, 98], [77.5, 100]],
  pumpCpuBoost: [[25, 75], [68, 75], [78, 100]],

  // Back 2x ARCTIC P12 Slim PWM PST (9-100%, 200-2100 RPM, 0.12 A each = 2.88 W max total)
  // Quiet 13% (~320 RPM) at idle, ~18% in 1080p/1440p gaming (keeps 8h SSD < 60C), balanced ~48-52% combined, 76% at thermal limits
  topMinPercent: 12,
  topCpu: [[25, 13], [61, 13], [69, 20], [76, 31], [81.5, 44], [86, 54], [89.5, 58], [95, 62]],
  topGpuEdge: [[25, 13], [54, 13], [63, 17], [72, 22], [77.5, 33], [81, 48], [83, 64], [84.5, 76]],
  topGpuHotspot: [[25, 13], [63, 13], [71, 17], [81, 22], [87.5, 33], [92, 48], [94.5, 64], [97, 76]],
  topGpuVram: [[25, 13], [68, 13], [76, 21], [82, 33], [87, 48], [91, 64], [93, 76]],
  topSsd: [[25, 13], [54, 13], [58.5, 26], [61.5, 46], [63.5, 64], [65, 76]],
  topDimm: [[25, 13], [53, 13], [59, 28], [63.5, 44], [67, 62], [71, 76]],
  topHarshFilter: [[25, 13], [83.5, 13], [86, 56], [89, 66]],
  topSimCpu: [[25, 0], [74, 0], [79, 36], [83.5, 48], [88, 56], [93, 62]],
  topSimGpu: [[25, 0], [72, 0], [77, 36], [83, 48], [89, 58], [94, 70]],

  // Inner front 3x ARCTIC P12 Pro Reverse (paired in series behind AeroDeck -> ultra-calm 14% idle/gaming)
  bottomMinPercent: 14,
  bottomGpuEdge: [[25, 14], [64, 14], [73, 18], [78.5, 24], [82, 36], [84, 52], [85.5, 72]],
  bottomGpuHotspot: [[25, 14], [72, 14], [82, 18], [89, 24], [92.5, 36], [95, 52], [97, 72]],
  bottomGpuVram: [[25, 14], [68, 14], [77, 18], [84, 24], [89, 36], [91.5, 50], [93, 70]],
  bottomCpuAssist: [[25, 14], [87, 14], [91, 22], [95, 30]],
  bottomSsdAssist: [[25, 14], [58.5, 14], [62, 24], [65, 36]],

  // Outer Vertical AeroDeck 3x ARCTIC P12 Pro PST CO (6.9 mmH2O @ 0.33 A -> quiet 10% (~650 RPM) idle, leads series boost)
  aerodeckMinPercent: 10,
  aerodeckGpuEdge: [[25, 10], [56, 10], [64, 13], [72, 17], [78, 25], [81.5, 40], [84, 56], [85.5, 76]],
  aerodeckGpuHotspot: [[25, 10], [64, 10], [72, 13], [81, 17], [88.5, 25], [92, 40], [94.5, 56], [97, 76]],
  aerodeckGpuVram: [[25, 10], [68, 10], [76, 16], [83, 25], [88.5, 39], [91, 54], [93, 74]],
  aerodeckCpuAssist: [[25, 10], [87, 10], [91, 20], [95, 28]],
  aerodeckSsdAssist: [[25, 10], [58.5, 10], [62, 24], [65, 36]],
};

// Retuned single-AeroDeck (no inner bottom fans): 1.1.0 single-intake topology moved onto control/3 (P12 Pro PST CO)
// and calibrated for open-front single-bank airflow + P12 Slim back exhaust balance.
export const AERODECK_NO_BOTTOM_CURVE_SETS = {
  ...AERODECK_CURVE_SETS,

  // Back 2x ARCTIC P12 Slim PWM PST: nudged slightly earlier on mid/high GPU heat and 1080p CPU/edge
  // to eliminate GPU intake recirculation and keep Lite 8h 1080p SSD temperature safely away from 65 C
  topCpu: [[25, 13], [59, 13], [67, 21], [75, 31], [81.5, 44], [86, 54], [89.5, 58], [95, 62]],
  topGpuEdge: [[25, 13], [53, 13], [61, 18], [70, 25], [76, 36], [80.5, 50], [83, 66], [84.5, 78]],
  topGpuHotspot: [[25, 13], [62, 13], [70, 18], [79, 25], [86, 36], [91, 50], [94.5, 66], [97, 78]],
  topGpuVram: [[25, 13], [66, 13], [75, 22], [82, 35], [87, 50], [91, 66], [93, 78]],
  topSimGpu: [[25, 0], [71, 0], [76, 38], [82, 50], [88, 60], [94, 72]],

  // Outer Vertical AeroDeck 3x ARCTIC P12 Pro PST CO acting alone (no inner P12 Pro Reverse bank)
  // Quiet 10% (~650 RPM) at idle/1080p, firmer 4K/combined static-pressure ramp to prevent GPU plenum recirculation
  aerodeckMinPercent: 10,
  aerodeckGpuEdge: [[25, 10], [56, 10], [63, 14], [70, 22], [75, 31], [79, 44], [82.5, 62], [85, 80]],
  aerodeckGpuHotspot: [[25, 10], [64, 10], [72, 14], [79, 22], [85, 33], [90, 48], [94, 65], [97, 80]],
  aerodeckGpuVram: [[25, 10], [66, 10], [74, 16], [81, 26], [87, 42], [91, 60], [93, 78]],
  aerodeckCpuAssist: [[25, 10], [86, 10], [90, 22], [95, 32]],
  aerodeckSsdAssist: [[25, 10], [58, 10], [61.5, 26], [65, 40]],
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

export function buildVariantConfig(sourcePath, curves = AERODECK_CURVE_SETS, isLite = false, removeBottom = false) {
  const config = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const fc = config.FanControl;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));

  // 0. Side 360mm RS120 radiator + Nautilus pump curves calibrated for vertical stack
  const radControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0');
  radControl.MinimumPercent = curves.radMinPercent;
  setPoints(byName, 'RS120 radiator intake · CPU', curves.radCpu);
  setPoints(byName, 'RS120 radiator intake · harsh-filter thermal protection', curves.radHarshFilter);
  setPoints(byName, 'Nautilus pump · CPU boost', curves.pumpCpuBoost);

  // 1. Swapped top/back 2x ARCTIC P12 Slim PWM PST on control/1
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

  // 2. Inner front 3x ARCTIC P12 Pro Reverse on control/2 (kept or removed)
  const bottomControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/2');
  const bottomStepUp = bottomControl.SelectedCommandStepUp;
  const bottomStepDown = bottomControl.SelectedCommandStepDown;
  const refEdgeCurve = byName.get('P12 Pro Reverse bottom intake · GPU edge');
  const hystGpu = { ...refEdgeCurve.HysteresisConfig };
  const hystSsdSlow = { ...hystGpu, ResponseTimeDown: 6, HysteresisValueUp: 0.5, HysteresisValueDown: 2.0 };
  const topSsdCurve = byName.get('B4 top exhaust · SSD');
  if (topSsdCurve) topSsdCurve.HysteresisConfig = { ...hystSsdSlow };
  const refSsdFallback = byName.get('Bottom intake · SSD telemetry fallback duty');
  const ssdFallbackPercent = refSsdFallback?.Percent ?? 28;

  if (!removeBottom) {
    bottomControl.NickName = 'Inner Front Intake - ARCTIC P12 Pro Reverse';
    bottomControl.MinimumPercent = curves.bottomMinPercent;

    setPoints(byName, 'P12 Pro Reverse bottom intake · GPU edge', curves.bottomGpuEdge);
    setPoints(byName, 'P12 Pro Reverse bottom intake · GPU hotspot', curves.bottomGpuHotspot);
    setPoints(byName, 'P12 Pro Reverse bottom intake · GPU VRAM', curves.bottomGpuVram);
    setPoints(byName, 'P12 Pro Reverse bottom intake · CPU assist', curves.bottomCpuAssist);
    setPoints(byName, 'P12 Pro Reverse bottom intake · SSD assist', curves.bottomSsdAssist);
    const botSsdCurve = byName.get('P12 Pro Reverse bottom intake · SSD assist');
    if (botSsdCurve) botSsdCurve.HysteresisConfig = { ...hystSsdSlow };
  } else {
    bottomControl.NickName = 'Unassigned ITE Control 2';
    bottomControl.IsHidden = true;
    bottomControl.Enable = false;
    bottomControl.SelectedFanCurve = null;
    bottomControl.SelectedOffset = 0;
    bottomControl.PairedFanSensor = null;
    bottomControl.SelectedStart = 0;
    bottomControl.SelectedStop = 0;
    bottomControl.MinimumPercent = 0;
    bottomControl.MaximumPercent = 100;
    bottomControl.SelectedCommandStepUp = 8;
    bottomControl.SelectedCommandStepDown = 8;
    bottomControl.Calibration = [];

    const bottomFanSensor = fc.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/2');
    if (bottomFanSensor) {
      bottomFanSensor.IsHidden = true;
      bottomFanSensor.NickName = 'Unassigned ITE Control 2 RPM';
    }
    fc.FanCurves = fc.FanCurves.filter(
      (c) => !c.Name.startsWith('P12 Pro Reverse bottom intake') && !c.Name.startsWith('Bottom intake · '),
    );
  }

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

  const adSsdDuty = makeFlatCurve('AeroDeck intake · SSD telemetry fallback duty', ssdFallbackPercent);
  const adSsdFallback = makeMixCurve('AeroDeck intake · SSD telemetry fallback', ['SSD · telemetry fallback', adSsdDuty.Name], 3, true);
  newCurves.push(adSsdDuty, adSsdFallback);
  adMixChildren.push('GPU · telemetry fallback', adSsdFallback.Name);

  const adMainMix = makeMixCurve('Vertical AeroDeck intake', adMixChildren, 0, false);
  newCurves.push(adMainMix);

  // Insert AeroDeck leaf curves before final root mixes, and root mix at end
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

export function writeAeroDeckProfiles(
  curves = AERODECK_CURVE_SETS,
  noBottomCurves = AERODECK_NO_BOTTOM_CURVE_SETS,
) {
  const variants = [
    {
      name: '1.1.0-aerodeck',
      label: '1.1.0-aerodeck',
      baseProfileId: 'stable110',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/1.1.0-aerodeck'),
      isLite: false,
      removeBottom: false,
      curves,
    },
    {
      name: '1.1.0-lite-aerodeck',
      label: '1.1.0-lite-aerodeck',
      baseProfileId: 'stable110Lite',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/1.1.0-lite-aerodeck'),
      isLite: true,
      removeBottom: false,
      curves,
    },
    {
      name: '1.1.0-aerodeck-no-bottom',
      label: '1.1.0 · AeroDeck (No Bottom Fans)',
      baseProfileId: 'stable110',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'test-profiles/1.1.0-aerodeck-no-bottom'),
      isLite: false,
      removeBottom: true,
      curves: noBottomCurves,
    },
    {
      name: '1.1.0-lite-aerodeck-no-bottom',
      label: '1.1.0-lite · AeroDeck (No Bottom Fans)',
      baseProfileId: 'stable110Lite',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'test-profiles/1.1.0-lite-aerodeck-no-bottom'),
      isLite: true,
      removeBottom: true,
      curves: noBottomCurves,
    },
  ];

  const written = [];
  for (const variant of variants) {
    const config = buildVariantConfig(variant.sourcePath, variant.curves, variant.isLite, variant.removeBottom);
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
  for (const w of writeAeroDeckProfiles()) {
    console.log(`${w.name}: wrote ${w.curves} curves -> ${w.outPath}`);
  }
}
