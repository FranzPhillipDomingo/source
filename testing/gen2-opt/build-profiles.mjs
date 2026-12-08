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
  radGpuHotspot: [[25, 20], [72, 20], [79, 26], [83.5, 46], [87.0, 74], [90.0, 94]],
  radSsd: [[25, 20], [44.0, 20], [48.5, 38], [53.0, 48], [57.5, 56], [62.0, 62]],
  radPostLoadRecovery: { idleTemp: 58, idleSpeed: 0, loadTemp: 72, loadSpeed: 22, upDelay: 0, downDelay: 8 },

  // Back Exhaust: 2x Lian Li B4 stock 120x15mm slim (10-100%, 277-2,009 RPM; capped <= 26% for positive pressure)
  topCpu: [[25, 10], [80.5, 10], [85.0, 18], [89.5, 24], [93.0, 26]],
  topGpuHotspot: [[25, 10], [80, 10], [89, 13], [95, 16]],
  topSsd: [[25, 10], [45.0, 10], [49.0, 16], [53.0, 21], [57.0, 25], [62.0, 26]],
  topDimm: [[25, 10], [54, 10], [60, 16], [65, 20], [70, 22]],

  // Inner Front Intake: 3x ARCTIC P12 Pro Reverse (5-100%, 500-3,000 RPM; strictly behind AeroDeck)
  bottomGpuEdge: [[25, 5], [58, 5], [63, 14], [68, 28], [73, 38], [78, 46], [83, 52]],
  bottomGpuHotspot: [[25, 5], [66, 5], [74, 15], [80, 27], [85, 37], [90, 47], [96, 52]],
  bottomGpuVram: [[25, 5], [68, 5], [74, 14], [80, 26], [85, 38], [90, 46], [94, 52]],
  bottomCpuAssist: [[25, 5], [80, 5], [86, 12], [92, 20], [97, 26]],
  bottomSsdAssist: [[25, 5], [49.0, 5], [53.5, 15], [57.5, 22], [61.5, 28]],

  // Outer Vertical AeroDeck: 3x ARCTIC P12 Pro PST CO (8-100%, 630-3,000 RPM; primary front lead)
  aerodeckGpuEdge: [[25, 8], [55, 8], [61, 20], [66, 36], [71, 48], [76, 56], [82, 62]],
  aerodeckGpuHotspot: [[25, 8], [64, 8], [72, 21], [78, 35], [83, 47], [89, 57], [95, 62]],
  aerodeckGpuVram: [[25, 8], [66, 8], [72, 20], [78, 34], [84, 48], [89, 56], [93, 62]],
  aerodeckCpuAssist: [[25, 8], [78, 8], [84, 16], [90, 24], [95, 32]],
  aerodeckSsdAssist: [[25, 8], [48.0, 8], [52.5, 22], [56.5, 32], [60.5, 40]],

  // AIO Pump: Corsair Nautilus 360 RS (0% = 1,554 RPM, 100% = 3,169 RPM)
  pumpCpuBoost: [[25, 0], [72.5, 0], [75.8, 70], [78.8, 100]],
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
    SelectedCommandStepDown: 11,
  });
  setCtrl('/lpc/it8696e/control/3', {
    NickName: 'Vertical AeroDeck Intake - ARCTIC P12 Pro PST CO',
    SelectedFanCurve: { Name: 'Vertical AeroDeck intake' },
    MinimumPercent: curves.aerodeckMinPercent,
    MaximumPercent: 100,
    SelectedCommandStepUp: 100,
    SelectedCommandStepDown: 11,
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
  const hystTopCpu = { ResponseTimeUp: 6, ResponseTimeDown: 3, HysteresisValueUp: 1.0, HysteresisValueDown: 1.5, IgnoreHysteresisAtLimits: false };
  const hystGpu = { ResponseTimeUp: 0, ResponseTimeDown: 4, HysteresisValueUp: 0.2, HysteresisValueDown: 1.5, IgnoreHysteresisAtLimits: false };
  const hystSsd = { ResponseTimeUp: 0, ResponseTimeDown: 8, HysteresisValueUp: 1.0, HysteresisValueDown: 2.5, IgnoreHysteresisAtLimits: false };
  const hystRadSsd = { ResponseTimeUp: 6, ResponseTimeDown: 8, HysteresisValueUp: 1.0, HysteresisValueDown: 2.5, IgnoreHysteresisAtLimits: false };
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
    makeGraphCurve('B4 top exhaust · GPU hotspot', SENSORS.hotspot, curves.topGpuHotspot, hystGpu),
    makeGraphCurve('B4 top exhaust · SSD', SENSORS.ssd, curves.topSsd, hystSsd),
    makeGraphCurve('B4 top exhaust · DIMM 1', SENSORS.dimm1, curves.topDimm, hystDimm),
    makeGraphCurve('B4 top exhaust · DIMM 3', SENSORS.dimm3, curves.topDimm, hystDimm),
    makeMixCurve('B4 top exhaust', [
      'B4 top exhaust · CPU',
      'B4 top exhaust · GPU hotspot',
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
    makeGraphCurve('P12 Pro Reverse bottom intake · CPU assist', SENSORS.cpu, curves.bottomCpuAssist, hystCpuSlow),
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
    makeGraphCurve('Vertical AeroDeck intake · CPU assist', SENSORS.cpu, curves.aerodeckCpuAssist, hystCpuSlow),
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

export function writeGen2OptProfile(curves = GEN2_OPT_CURVE_SETS, includeRecovery = false) {
  const outDir = join(SOURCE_ROOT, 'stable/2.0.2-gen2-opt');
  const config = buildGen2OptConfig(
    join(SOURCE_ROOT, 'stable/2.0.0-aerodeck/fancontrol-b4-matx.json'),
    curves,
    includeRecovery,
  );
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, 'fancontrol-b4-matx.json');
  const sidecarPath = join(outDir, 'fancontrol-b4-matx.hardware.json');
  writeFileSync(outPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
  writeFileSync(
    sidecarPath,
    JSON.stringify(
      {
        label: '2.0.2-gen2-opt',
        baseProfileId: 'stable110',
        layout: 'verticalAerodeck',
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

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const written = writeGen2OptProfile();
  console.log(`2.0.2-gen2-opt: wrote ${written.curves} curves -> ${written.outPath}`);
}
