import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SOURCE_ROOT = join(HERE, '..', '..');

const fmtPoint = ([t, d]) => `${t},${d}`;

// Initial calibrated baseline for swapped Vertical AeroDeck:
// - Side 360mm Radiator (control/0): 3x ARCTIC P12 Pro PST CO (5-100%, 600-3000 RPM, 6.9 mmH2O, 0.33 A)
// - Back Exhaust (control/1): 2x ARCTIC P12 Slim PWM PST (9-100%, 200-2100 RPM, 1.33 mmH2O, 0.12 A)
// - Inner Front Intake (control/2): 3x ARCTIC P12 Pro Reverse (10-100%, 600-3000 RPM, 4.5 mmH2O)
// - Outer Vertical AeroDeck (control/3): 3x Corsair RS120 (20-100%, 425-2096 RPM, 4.15 mmH2O, 0.40 A)
export const SWAPPED_AERODECK_CURVE_SETS = {
  // Side 360mm P12 Pro PST CO radiator (5-100%, 600-3000 RPM, 6.9 mmH2O):
  // Quiet 11% (~675 RPM) idle floor, crisp mid-gaming assist (19-30%), ~67-75% (~2170-2385 RPM) at 25C full load,
  // ~78-80% under 28C dusty stress (<43 dBA peak), and 94-100% reserved for 30-35C+dust emergency protection.
  radMinPercent: 11,
  radRecoverySpeed: 22,
  radCpuFallbackDuty: 76,
  radCpu: [[25, 11], [56, 11], [62, 19], [67, 30], [72, 42], [77, 54], [82, 65], [85.8, 72], [93.8, 77], [95.0, 100]],
  radHarshFilter: [[25, 11], [83.0, 11], [85.6, 72], [93.8, 76], [95.0, 96], [96.5, 100]],
  radGpuEdge: [[25, 11], [56, 11], [64, 17], [71, 23], [76, 30], [80, 39], [83, 50]],
  radGpuHotspot: [[25, 11], [60, 11], [68, 17], [76, 23], [84, 30], [90, 39], [95, 50]],
  radGpuVram: [[25, 11], [64, 11], [73, 16], [81, 22], [88, 31], [92, 41]],
  radSsd: [[25, 11], [51, 11], [56, 18], [60, 27], [63, 38], [65, 48]],
  radDimm: [[25, 11], [51, 11], [57, 17], [62, 25], [67, 36], [71, 46]],
  pumpCpuBoost: [[25, 75], [68, 75], [78, 100]],

  // Back 2x ARCTIC P12 Slim PWM PST on control/1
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

  // Inner front 3x ARCTIC P12 Pro Reverse on control/2
  bottomMinPercent: 14,
  bottomGpuEdge: [[25, 14], [64, 14], [73, 18], [78.5, 24], [82, 36], [84, 52], [85.5, 72]],
  bottomGpuHotspot: [[25, 14], [72, 14], [82, 18], [89, 24], [92.5, 36], [95, 52], [97, 72]],
  bottomGpuVram: [[25, 14], [68, 14], [77, 18], [84, 24], [89, 36], [91.5, 50], [93, 70]],
  bottomCpuAssist: [[25, 14], [87, 14], [91, 22], [95, 30]],
  bottomSsdAssist: [[25, 14], [58.5, 14], [62, 24], [65, 36]],

  // Outer Vertical AeroDeck 3x Corsair RS120 (min 20% = 425 RPM; 24% = 507 RPM verified startup floor)
  aerodeckMinPercent: 20,
  aerodeckGpuEdge: [[25, 24], [55, 24], [62, 30], [70, 39], [76, 52], [80, 68], [83, 84], [85, 96]],
  aerodeckGpuHotspot: [[25, 24], [63, 24], [71, 30], [79, 39], [87, 52], [91, 68], [94, 84], [97, 96]],
  aerodeckGpuVram: [[25, 24], [66, 24], [74, 33], [81, 46], [87, 62], [91, 80], [93, 94]],
  aerodeckCpuAssist: [[25, 24], [87, 24], [91, 36], [95, 48]],
  aerodeckSsdAssist: [[25, 24], [58, 24], [61.5, 38], [65, 56]],
};

// Lite profile omits dedicated SSD/DIMM sub-curves, so gently nudge back exhaust in the 61-72C CPU
// 1080p gaming band to keep 8h M2A_CPU SSD temperature below 61 C (4+ C margin under 65 C target).
export const SWAPPED_AERODECK_LITE_CURVE_SETS = {
  ...SWAPPED_AERODECK_CURVE_SETS,
  topCpu: [[25, 13], [59, 13], [65, 24], [71, 30], [80, 44], [86, 54], [89.5, 58], [95, 62]],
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

function renameCurves(fanControl, byName) {
  for (const curve of fanControl.FanCurves) {
    curve.Name = byName.get(curve.Name) ?? curve.Name;
    for (const child of curve.SelectedFanCurves ?? []) {
      child.Name = byName.get(child.Name) ?? child.Name;
    }
  }
  for (const { SelectedFanCurve: curve } of fanControl.Controls) {
    if (curve) curve.Name = byName.get(curve.Name) ?? curve.Name;
  }
}

export function buildSwappedAeroDeckConfig(sourcePath, curves = SWAPPED_AERODECK_CURVE_SETS, isLite = false) {
  const config = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const fc = config.FanControl;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));

  // 0. Side 360mm radiator -> 3x ARCTIC P12 Pro PST CO on control/0 + fan/0
  const radControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0');
  radControl.NickName = 'Side Intake - ARCTIC P12 Pro PST CO';
  radControl.MinimumPercent = curves.radMinPercent;
  radControl.Calibration = [];
  const radFanSensor = fc.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/0');
  if (radFanSensor) radFanSensor.NickName = 'Side Intake - ARCTIC P12 Pro PST CO RPM';

  // Keep leaf graph names ('RS120 radiator intake · ...') so inherited environment compensation matches cleanly
  setPoints(byName, 'RS120 radiator intake · CPU', curves.radCpu);
  setPoints(byName, 'RS120 radiator intake · harsh-filter thermal protection', curves.radHarshFilter);
  setPoints(byName, 'RS120 radiator intake · GPU edge assist', curves.radGpuEdge);
  setPoints(byName, 'RS120 radiator intake · GPU hotspot assist', curves.radGpuHotspot);
  setPoints(byName, 'RS120 radiator intake · GPU VRAM assist', curves.radGpuVram);
  setPoints(byName, 'RS120 radiator intake · SSD assist', curves.radSsd);
  setPoints(byName, 'RS120 radiator intake · DIMM 1 assist', curves.radDimm);
  setPoints(byName, 'RS120 radiator intake · DIMM 3 assist', curves.radDimm);
  const recovery = fc.FanCurves.find(
    (c) => c.Name.startsWith('RS120 radiator intake') && c.Name.endsWith('post-load recovery'),
  );
  if (!recovery) throw new Error('Missing radiator post-load recovery curve');
  recovery.LoadFanSpeed = curves.radRecoverySpeed;

  if (curves.radCpuFallbackDuty !== undefined) {
    // Keep CPU · fallback duty at 100% so Nautilus pump hits 100% on CPU loss, while capping radiator fallback separately.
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
  const cpuHold = byName.get('CPU · high-temperature hold');
  if (cpuHold) {
    cpuHold.LoadTemperature = 88.5;
    cpuHold.IdleTemperature = 84;
  }

  setPoints(byName, 'Nautilus pump · CPU boost', curves.pumpCpuBoost);

  // 1. Back exhaust -> 2x ARCTIC P12 Slim PWM PST on control/1 + fan/1
  const topControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/1');
  topControl.NickName = 'Back Exhaust - ARCTIC P12 Slim PWM PST';
  topControl.MinimumPercent = curves.topMinPercent;
  topControl.Calibration = [];
  const topFanSensor = fc.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/1');
  if (topFanSensor) topFanSensor.NickName = 'Back Exhaust - ARCTIC P12 Slim PWM PST RPM';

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

  // 2. Inner front -> 3x ARCTIC P12 Pro Reverse on control/2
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

  bottomControl.NickName = 'Inner Front Intake - ARCTIC P12 Pro Reverse';
  bottomControl.MinimumPercent = curves.bottomMinPercent;

  setPoints(byName, 'P12 Pro Reverse bottom intake · GPU edge', curves.bottomGpuEdge);
  setPoints(byName, 'P12 Pro Reverse bottom intake · GPU hotspot', curves.bottomGpuHotspot);
  setPoints(byName, 'P12 Pro Reverse bottom intake · GPU VRAM', curves.bottomGpuVram);
  setPoints(byName, 'P12 Pro Reverse bottom intake · CPU assist', curves.bottomCpuAssist);
  setPoints(byName, 'P12 Pro Reverse bottom intake · SSD assist', curves.bottomSsdAssist);
  const botSsdCurve = byName.get('P12 Pro Reverse bottom intake · SSD assist');
  if (botSsdCurve) botSsdCurve.HysteresisConfig = { ...hystSsdSlow };

  // 3. Outer Vertical AeroDeck -> 3x Corsair RS120 on control/3 + fan/3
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

  const adMainMix = makeMixCurve('Vertical AeroDeck RS120 intake', adMixChildren, 0, false);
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
  adControl.NickName = 'Vertical AeroDeck Intake - Corsair RS120';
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
    adFanSensor.NickName = 'Vertical AeroDeck 3x Corsair RS120 RPM';
  }

  // Rename root curves & recovery trigger cleanly for Fan Control V286 display while keeping leaf graph names intact
  renameCurves(fc, new Map([
    ['RS120 radiator intake', 'P12 Pro PST CO radiator intake'],
    [recovery.Name, 'P12 Pro PST CO radiator intake · post-load recovery'],
    ['B4 top exhaust', 'P12 Slim PWM PST back exhaust'],
  ]));

  validateProfileConfig(config);
  return config;
}

export function writeSwappedAeroDeckProfiles(
  curves = SWAPPED_AERODECK_CURVE_SETS,
  liteCurves = SWAPPED_AERODECK_LITE_CURVE_SETS,
) {
  const variants = [
    {
      name: '1.1.0-aerodeck-rs120-pro-rad',
      label: '1.1.0 · AeroDeck (RS120 Deck · P12 Pro Rad)',
      baseProfileId: 'stable110',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'test-profiles/1.1.0-aerodeck-rs120-pro-rad'),
      isLite: false,
      curves,
    },
    {
      name: '1.1.0-lite-aerodeck-rs120-pro-rad',
      label: '1.1.0-lite · AeroDeck (RS120 Deck · P12 Pro Rad)',
      baseProfileId: 'stable110Lite',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'test-profiles/1.1.0-lite-aerodeck-rs120-pro-rad'),
      isLite: true,
      curves: liteCurves,
    },
  ];

  const written = [];
  for (const variant of variants) {
    const config = buildSwappedAeroDeckConfig(variant.sourcePath, variant.curves, variant.isLite);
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
          radiator: 'arcticP12ProPstCo',
          top: 'arcticP12SlimPwmPst',
          aerodeck: 'corsairRs120',
        },
      }, null, 2) + '\n',
      'utf8',
    );
    written.push({ ...variant, outPath, curves: config.FanControl.FanCurves.length });
  }
  return written;
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  for (const w of writeSwappedAeroDeckProfiles()) {
    console.log(`${w.name}: wrote ${w.curves} curves -> ${w.outPath}`);
  }
}
