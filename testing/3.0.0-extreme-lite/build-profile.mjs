import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SOURCE_ROOT = join(HERE, '..', '..');

const BASE_PROFILE_DIR = join(SOURCE_ROOT, 'stable', '3.0.0-extreme');
const OUT_DIR = join(SOURCE_ROOT, 'stable', '3.0.0-extreme-lite');

const SRC = {
  cpu: '/amdcpu/0/temperature/2',
  edge: 'ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU',
  hotspot: 'ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot',
  ssd: '/nvme/0/temperature/0',
  dimm1: '/memory/dimm/1/temperature/0',
  dimm3: '/memory/dimm/3/temperature/0',
};

const SENSOR_LIMITS = {
  [SRC.cpu]: 95,
  [SRC.hotspot]: 110,
  [SRC.edge]: 83,
  'ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory': 92,
  [SRC.ssd]: 70,
  [SRC.dimm1]: 85,
  [SRC.dimm3]: 85,
};

const fmtPoint = ([t, d]) => `${t},${d}`;

function mkGraph(name, src, points, { upDelay, downDelay, hystUp, hystDown, ignoreAtLimits = false }, isHidden = true) {
  return {
    Name: name,
    IsHidden: isHidden,
    CommandMode: 0,
    SelectedTempSource: { Identifier: src },
    Points: points.map(fmtPoint),
    MaximumTemperature: 120,
    MinimumTemperature: 0,
    MaximumCommand: 100,
    HysteresisConfig: {
      ResponseTimeUp: upDelay,
      ResponseTimeDown: downDelay,
      HysteresisValueUp: hystUp,
      HysteresisValueDown: hystDown,
      IgnoreHysteresisAtLimits: ignoreAtLimits,
    },
  };
}

function mkPresent(name, src, duty) {
  return mkGraph(
    name,
    src,
    [
      [0, 0],
      [4, 0],
      [12, duty],
      [120, duty],
    ],
    { upDelay: 0, downDelay: 0, hystUp: 0, hystDown: 0, ignoreAtLimits: false },
    true,
  );
}

function mkFlat(name, percent, isHidden = true) {
  return {
    Name: name,
    IsHidden: isHidden,
    CommandMode: 0,
    Percent: percent,
  };
}

function mkMix(name, operation, children, isHidden = true) {
  return {
    Name: name,
    IsHidden: isHidden,
    CommandMode: 0,
    SelectedFanCurves: children.map((Name) => ({ Name })),
    SelectedMixFunction: operation,
  };
}

export const EXTREME_300_LITE_ENV_SHIFTS = {
  'P12 Pro PST radiator intake · CPU': { room: 0.04, dust: 0.6 },
  'P12 Pro PST radiator intake · high-temp guard': { room: 0.04, dust: 0.6 },
  'P12 Pro PST radiator intake · SSD assist': { room: 0.15, dust: 3 },
  'Vertical AeroDeck intake · GPU hotspot': { room: 0.1, dust: 6 },
  'Nautilus pump · CPU boost': { room: 0.25, dust: 10 },
};

export function buildExtreme300LiteProfile() {
  const sourcePath = join(BASE_PROFILE_DIR, 'fancontrol-b4-matx.json');
  const config = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const fc = config.FanControl;

  const botControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/2');
  if (!botControl) throw new Error('Missing bottom control /lpc/it8696e/control/2');
  botControl.SelectedFanCurve = { Name: 'GPU · telemetry fallback' };

  fc.CustomSensors = [
    {
      NickName: 'Overall Temperature (Avg)',
      Identifier: 'Mix/Overall Temperature (Avg)',
      IsHidden: false,
      AllowMissingSensor: false,
      SelectedMixFunction: 0,
      SelectedSensors: [
        { Identifier: SRC.cpu },
        { Identifier: SRC.edge },
        { Identifier: SRC.ssd },
        { Identifier: SRC.dimm1 },
        { Identifier: SRC.dimm3 },
      ],
    },
  ];

  fc.FanCurves = [
    // 1–5: Active thermal graph curves
    mkGraph(
      'P12 Pro PST radiator intake · CPU',
      SRC.cpu,
      [[25, 8], [60, 8], [64, 16], [74, 22], [78, 28], [86, 48], [91.5, 62], [93.8, 72], [95, 100]],
      { upDelay: 5, downDelay: 2, hystUp: 0.8, hystDown: 1.2 },
    ),
    mkGraph(
      'P12 Pro PST radiator intake · high-temp guard',
      SRC.cpu,
      [[25, 8], [89.5, 8], [91, 42], [92.5, 58], [94, 72], [94.6, 80], [95, 100]],
      { upDelay: 0, downDelay: 2, hystUp: 0.4, hystDown: 1.2 },
    ),
    mkGraph(
      'P12 Pro PST radiator intake · SSD assist',
      SRC.ssd,
      [[25, 8], [52, 8], [56, 18], [61, 32], [66, 58], [69.5, 100]],
      { upDelay: 0, downDelay: 6, hystUp: 0.8, hystDown: 1.5 },
    ),
    mkGraph(
      'Vertical AeroDeck intake · GPU hotspot',
      SRC.hotspot,
      [[25, 8], [70, 8], [72, 21.5], [79, 29.4], [85, 35], [89, 37], [98.5, 43.4], [108, 100]],
      { upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 0.5 },
    ),
    mkGraph(
      'Nautilus pump · CPU boost',
      SRC.cpu,
      [[25, 0], [74, 0], [76.5, 45], [80, 75], [88, 90], [94, 100]],
      { upDelay: 4, downDelay: 4, hystUp: 0.6, hystDown: 0.8 },
    ),
    // 6–10: CPU telemetry fallback (100% pump, 60% radiator/top)
    mkFlat('CPU · fallback duty', 100),
    mkPresent('CPU · reading present', SRC.cpu, 100),
    mkMix('CPU · telemetry fallback', 4, ['CPU · fallback duty', 'CPU · reading present']),
    mkFlat('Radiator · CPU fallback duty', 60),
    mkMix('Radiator · CPU telemetry fallback', 3, ['CPU · telemetry fallback', 'Radiator · CPU fallback duty']),
    // 11–13: GPU telemetry fallback (45% bottom/aerodeck/top; directly assigned to control/2)
    mkFlat('GPU · fallback duty', 45),
    mkPresent('GPU hotspot · reading present', SRC.hotspot, 45),
    mkMix('GPU · telemetry fallback', 4, ['GPU · fallback duty', 'GPU hotspot · reading present'], false),
    // 14–16: SSD & DIMM combined telemetry fallback (0% healthy, 45% SSD loss, 55% DIMM loss, 100% both)
    mkPresent('SSD · reading present', SRC.ssd, 45),
    mkPresent('DIMM · reading present', SRC.dimm1, 55),
    mkMix('SSD & DIMM · telemetry fallback', 4, ['CPU · fallback duty', 'SSD · reading present', 'DIMM · reading present']),
    // 17–20: Root Mix curves for Radiator, Top, AeroDeck, and Pump
    mkMix(
      'P12 Pro PST radiator intake',
      0,
      [
        'P12 Pro PST radiator intake · CPU',
        'P12 Pro PST radiator intake · high-temp guard',
        'P12 Pro PST radiator intake · SSD assist',
        'Radiator · CPU telemetry fallback',
      ],
      false,
    ),
    mkMix(
      'B4 top exhaust',
      0,
      ['Radiator · CPU telemetry fallback', 'GPU · telemetry fallback', 'SSD & DIMM · telemetry fallback'],
      false,
    ),
    mkMix(
      'Vertical AeroDeck intake',
      0,
      ['Vertical AeroDeck intake · GPU hotspot', 'GPU · telemetry fallback'],
      false,
    ),
    mkMix('Nautilus pump', 0, ['Nautilus pump · CPU boost', 'CPU · telemetry fallback'], false),
  ];

  validateProfileConfig(config);

  if (fc.FanCurves.length !== 20) {
    throw new Error(`Expected 20 curves, got ${fc.FanCurves.length}`);
  }
  if (fc.CustomSensors.length !== 1 || fc.CustomSensors[0].Identifier !== 'Mix/Overall Temperature (Avg)') {
    throw new Error(`Expected only Mix/Overall Temperature (Avg) in CustomSensors`);
  }

  const rawStr = JSON.stringify(config);
  if (/rs120/i.test(rawStr)) {
    throw new Error('Found leftover RS120 string in 3.0.0 - extreme lite config!');
  }

  for (const curve of fc.FanCurves) {
    if (!Array.isArray(curve.Points) || curve.Name.endsWith('reading present')) continue;
    const pts = curve.Points.map((p) => p.split(',').map(Number));
    for (let i = 1; i < pts.length; i++) {
      if (pts[i][0] <= pts[i - 1][0]) throw new Error(`Non-increasing temp in "${curve.Name}"`);
      if (pts[i][1] < pts[i - 1][1]) throw new Error(`Non-monotonic duty in "${curve.Name}"`);
    }
    if (pts.at(-1)[1] !== 100) {
      throw new Error(`Curve "${curve.Name}" does not reach 100% PWM (ends at ${pts.at(-1)[1]}%)`);
    }
    const srcId = curve.SelectedTempSource?.Identifier;
    const limit = srcId ? SENSOR_LIMITS[srcId] : undefined;
    if (limit !== undefined && pts.at(-1)[0] > limit) {
      throw new Error(`Curve "${curve.Name}" exceeds limit ${limit} C (${pts.at(-1)[0]} C)`);
    }
  }

  return config;
}

export function buildEnvironmentText(shifts = EXTREME_300_LITE_ENV_SHIFTS) {
  const entries = Object.entries(shifts)
    .map(([name, { room, dust }]) => `  [${JSON.stringify(name)}, { room: ${room}, dust: ${dust} }],`)
    .join('\n');
  return `const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 3.0.0 - extreme lite.
 * Compressed 20-curve profile derived from 3.0.0 - extreme with identical active thermal response.
 */
const extreme300LiteCompensation = new Map([
${entries}
]);

export function extreme300LiteCurveShift(curveName, environment = {}) {
  const factors = extreme300LiteCompensation.get(curveName);
  if (!factors) return 0;
  const { ambientC, dustBuildup = 0 } = environment;
  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default extreme300LiteCurveShift;
`;
}

export function writeExtreme300LiteBundle() {
  const config = buildExtreme300LiteProfile();
  mkdirSync(OUT_DIR, { recursive: true });

  const jsonPath = join(OUT_DIR, 'fancontrol-b4-matx.json');
  writeFileSync(jsonPath, JSON.stringify(config, null, 2) + '\n', 'utf8');

  const hardwarePath = join(OUT_DIR, 'fancontrol-b4-matx.hardware.json');
  writeFileSync(
    hardwarePath,
    JSON.stringify(
      {
        label: '3.0.0 - extreme lite',
        baseProfileId: 'stable300Extreme',
        layout: 'verticalAerodeck',
        category: 'Stable releases',
        fans: {
          radiator: 'arcticP12ProPst',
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

  const envDst = join(OUT_DIR, 'environment.mjs');
  writeFileSync(envDst, buildEnvironmentText(), 'utf8');

  return {
    jsonPath,
    hardwarePath,
    envDst,
    curveCount: config.FanControl.FanCurves.length,
    customSensorCount: config.FanControl.CustomSensors.length,
  };
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const res = writeExtreme300LiteBundle();
  console.log(`Wrote ${res.curveCount} curves, ${res.customSensorCount} custom sensor -> ${res.jsonPath}`);
}
