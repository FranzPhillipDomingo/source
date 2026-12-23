import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SOURCE_ROOT = join(HERE, '..', '..');

const BASE_PROFILE_DIR = join(SOURCE_ROOT, 'stable', '2.8.0-extreme');
const OUT_DIR = join(SOURCE_ROOT, 'stable', '3.0.0-extreme');

const fmtPoint = ([t, d]) => `${t},${d}`;

export const P12_PRO_PST_CALIBRATION = [
  [1, 0, false],
  [5, 600, false],
  [10, 650, false],
  [20, 925, false],
  [30, 1170, false],
  [40, 1450, false],
  [50, 1720, false],
  [60, 1980, false],
  [70, 2250, false],
  [80, 2520, false],
  [90, 2775, false],
  [100, 3000, false],
];

export const EXTREME_300_CURVES = {
  radMinPercent: 8,
  radStepDown: 8,
  topMinPercent: 10,
  topStepDown: 13,
  bottomMinPercent: 5,
  bottomStepDown: 3,
  aerodeckMinPercent: 8,
  aerodeckStepDown: 3,
  pumpMinPercent: 0,
  pumpStepDown: 4,
  radCpuFallbackDuty: 60,
  gpuFallbackDuty: 48,
  // Radiator (3x ARCTIC P12 Pro PST, 600-3,000 RPM)
  radCpu: [[25, 8], [60, 8], [64, 16], [74, 22], [78, 28], [86, 48], [91.5, 62], [93.8, 72], [95, 100]],
  radHighTempGuard: [[25, 8], [89.5, 8], [91, 42], [92.5, 58], [94, 72], [94.6, 80], [95, 100]],
  radGpuHotspot: [[25, 8], [84, 8], [89.5, 20], [95, 32], [100.5, 54], [106, 100]],
  radSsd: [[25, 8], [52, 8], [56, 18], [61, 32], [66, 58], [69.5, 100]],
  // B4 Top Exhaust (2x Lian Li B4 Stock Slim, 277-2,009 RPM)
  topCpu: [[25, 10], [88, 10], [92, 10], [94.5, 10], [94.8, 38], [95, 100]],
  topGpuEdge: [[25, 10], [71, 10], [77, 10], [81, 10], [82.2, 35], [83, 100]],
  topGpuHotspot: [[25, 10], [75, 10], [82, 10], [88.5, 10], [96, 10], [104, 10], [110, 100]],
  topGpuVram: [[25, 10], [70, 10], [82, 10], [89, 10], [90.8, 35], [92, 100]],
  topSsd: [[25, 10], [58, 10], [62, 16], [65, 24], [67.5, 45], [70, 100]],
  topDimm1: [[25, 10], [55, 10], [62.5, 10], [70, 10], [77.5, 10], [85, 100]],
  topDimm3: [[25, 10], [55, 10], [62.5, 10], [70, 10], [77.5, 10], [85, 100]],
  // Inner Front Intake (3x ARCTIC P12 Pro Reverse, 500-3,000 RPM)
  bottomGpuEdge: [[25, 5], [69, 5], [75.5, 5], [81, 5], [82, 28], [83, 100]],
  bottomGpuHotspot: [[25, 5], [72, 5], [78, 5], [84, 5], [91, 5], [100.5, 5], [110, 100]],
  bottomGpuVram: [[25, 5], [74, 5], [82, 5], [89, 5], [90.5, 25], [92, 100]],
  bottomCpuAssist: [[25, 5], [91, 5], [94.6, 5], [94.85, 35], [95, 100]],
  bottomSsdAssist: [[25, 5], [60, 5], [62.5, 5], [65, 5], [67.5, 18], [70, 100]],
  // Vertical AeroDeck Intake (3x ARCTIC P12 Pro PST CO, 600-3,000 RPM)
  aerodeckGpuEdge: [[25, 8], [64, 8], [71, 16], [77, 24], [80.8, 45], [83, 100]],
  aerodeckGpuHotspot: [[25, 8], [70, 8], [72, 21.5], [79, 29.4], [85, 35], [89, 37], [98.5, 43.4], [108, 100]],
  aerodeckGpuVram: [[25, 8], [68, 8], [75, 16], [82, 24], [88, 42], [92, 100]],
  aerodeckCpuAssist: [[25, 8], [91, 8], [94.5, 8], [94.8, 45], [95, 100]],
  aerodeckSsdAssist: [[25, 8], [61, 8], [63, 16], [65, 28], [67, 50], [69, 100]],
  // AIO Pump (Nautilus 360 RS, 1,554-3,184 RPM)
  pumpCpuBoost: [[25, 0], [74, 0], [76.5, 45], [80, 75], [88, 90], [94, 100]],
  hysteresis: {
    'P12 Pro PST radiator intake · CPU': { upDelay: 5, downDelay: 2, hystUp: 0.8, hystDown: 1.2 },
    'P12 Pro PST radiator intake · high-temp guard': { upDelay: 0, downDelay: 2, hystUp: 0.4, hystDown: 1.2 },
    'P12 Pro PST radiator intake · GPU hotspot assist': { upDelay: 0, downDelay: 2, hystUp: 0.4, hystDown: 0.5 },
    'P12 Pro PST radiator intake · SSD assist': { upDelay: 0, downDelay: 6, hystUp: 0.8, hystDown: 1.5 },
    'B4 top exhaust · CPU': { upDelay: 4, downDelay: 2, hystUp: 0.6, hystDown: 0.5 },
    'B4 top exhaust · GPU edge': { upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 0.5 },
    'B4 top exhaust · GPU hotspot': { upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 0.5 },
    'B4 top exhaust · GPU VRAM': { upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 0.5 },
    'B4 top exhaust · SSD': { upDelay: 0, downDelay: 6, hystUp: 0.8, hystDown: 1.5 },
    'P12 Pro Reverse bottom intake · CPU assist': { upDelay: 4, downDelay: 2, hystUp: 0.6, hystDown: 0.5 },
    'Vertical AeroDeck intake · CPU assist': { upDelay: 4, downDelay: 2, hystUp: 0.6, hystDown: 0.5 },
    'Vertical AeroDeck intake · GPU edge': { upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 0.5 },
    'Vertical AeroDeck intake · GPU hotspot': { upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 0.5 },
    'Vertical AeroDeck intake · GPU VRAM': { upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 0.5 },
    'Vertical AeroDeck intake · SSD assist': { upDelay: 0, downDelay: 6, hystUp: 0.8, hystDown: 1.5 },
    'Nautilus pump · CPU boost': { upDelay: 4, downDelay: 4, hystUp: 0.6, hystDown: 0.8 },
  },
};

export const EXTREME_300_ENV_SHIFTS = {
  'P12 Pro PST radiator intake · CPU': { room: 0.04, dust: 0.6 },
  'P12 Pro PST radiator intake · high-temp guard': { room: 0.04, dust: 0.6 },
  'P12 Pro PST radiator intake · GPU hotspot assist': { room: 0.15, dust: 4.0 },
  'P12 Pro PST radiator intake · SSD assist': { room: 0.15, dust: 3.0 },
  'B4 top exhaust · CPU': { room: 0, dust: 0 },
  'B4 top exhaust · GPU edge': { room: 0, dust: 0 },
  'B4 top exhaust · GPU hotspot': { room: 0, dust: 0 },
  'B4 top exhaust · GPU VRAM': { room: 0, dust: 0 },
  'B4 top exhaust · SSD': { room: 0.15, dust: 3.0 },
  'B4 top exhaust · DIMM 1': { room: 0.20, dust: 3.0 },
  'B4 top exhaust · DIMM 3': { room: 0.20, dust: 3.0 },
  'Vertical AeroDeck intake · GPU edge': { room: 0.10, dust: 5.4 },
  'Vertical AeroDeck intake · GPU hotspot': { room: 0.10, dust: 6.0 },
  'Vertical AeroDeck intake · GPU VRAM': { room: 0.08, dust: 4.2 },
  'Vertical AeroDeck intake · CPU assist': { room: 0, dust: 0 },
  'Vertical AeroDeck intake · SSD assist': { room: 0.25, dust: 4.0 },
  'P12 Pro Reverse bottom intake · GPU edge': { room: 0.08, dust: 4.05 },
  'P12 Pro Reverse bottom intake · GPU hotspot': { room: 0.08, dust: 4.5 },
  'P12 Pro Reverse bottom intake · GPU VRAM': { room: 0.064, dust: 3.15 },
  'P12 Pro Reverse bottom intake · CPU assist': { room: 0, dust: 0 },
  'P12 Pro Reverse bottom intake · SSD assist': { room: 0.20, dust: 3.5 },
  'Nautilus pump · CPU boost': { room: 0.25, dust: 10.0 },
};

const SENSOR_LIMITS = {
  '/amdcpu/0/temperature/2': 95,
  'ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot': 110,
  'ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU': 83,
  'ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory': 92,
  '/nvme/0/temperature/0': 70,
  '/memory/dimm/1/temperature/0': 85,
  '/memory/dimm/3/temperature/0': 85,
};

export function buildExtreme300Profile(curves = EXTREME_300_CURVES) {
  const sourcePath = join(BASE_PROFILE_DIR, 'fancontrol-b4-matx.json');
  const config = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const fc = config.FanControl;

  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));

  const radControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0');
  if (!radControl) throw new Error('Missing radiator control /lpc/it8696e/control/0');
  radControl.MinimumPercent = curves.radMinPercent;
  radControl.MaximumPercent = 100;
  radControl.SelectedCommandStepUp = 100;
  radControl.SelectedCommandStepDown = curves.radStepDown;
  radControl.Calibration = P12_PRO_PST_CALIBRATION;

  const topControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/1');
  if (topControl) {
    topControl.MinimumPercent = curves.topMinPercent;
    topControl.SelectedCommandStepDown = curves.topStepDown;
  }
  const botControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/2');
  if (botControl) {
    botControl.MinimumPercent = curves.bottomMinPercent;
    botControl.SelectedCommandStepDown = curves.bottomStepDown;
  }
  const adControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/3');
  if (adControl) {
    adControl.MinimumPercent = curves.aerodeckMinPercent;
    adControl.SelectedCommandStepDown = curves.aerodeckStepDown;
  }
  const pumpControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/4');
  if (pumpControl) {
    pumpControl.MinimumPercent = curves.pumpMinPercent;
    pumpControl.SelectedCommandStepDown = curves.pumpStepDown;
  }

  const radFallback = byName.get('Radiator · CPU fallback duty');
  if (radFallback) radFallback.Percent = curves.radCpuFallbackDuty;

  const gpuFallback = byName.get('GPU · fallback duty');
  if (gpuFallback) gpuFallback.Percent = curves.gpuFallbackDuty;
  for (const rpName of ['GPU edge · reading present', 'GPU hotspot · reading present', 'GPU VRAM · reading present']) {
    const rp = byName.get(rpName);
    if (rp) rp.Points = ['0,0', '4,0', `12,${curves.gpuFallbackDuty}`, `120,${curves.gpuFallbackDuty}`];
  }

  const setPoints = (name, points) => {
    const curve = byName.get(name);
    if (!curve) throw new Error(`Missing curve "${name}"`);
    curve.Points = points.map(fmtPoint);
  };

  setPoints('P12 Pro PST radiator intake · CPU', curves.radCpu);
  setPoints('P12 Pro PST radiator intake · high-temp guard', curves.radHighTempGuard);
  setPoints('P12 Pro PST radiator intake · GPU hotspot assist', curves.radGpuHotspot);
  setPoints('P12 Pro PST radiator intake · SSD assist', curves.radSsd);
  setPoints('B4 top exhaust · CPU', curves.topCpu);
  setPoints('B4 top exhaust · GPU edge', curves.topGpuEdge);
  setPoints('B4 top exhaust · GPU hotspot', curves.topGpuHotspot);
  setPoints('B4 top exhaust · GPU VRAM', curves.topGpuVram);
  setPoints('B4 top exhaust · SSD', curves.topSsd);
  setPoints('B4 top exhaust · DIMM 1', curves.topDimm1);
  setPoints('B4 top exhaust · DIMM 3', curves.topDimm3);
  setPoints('P12 Pro Reverse bottom intake · GPU edge', curves.bottomGpuEdge);
  setPoints('P12 Pro Reverse bottom intake · GPU hotspot', curves.bottomGpuHotspot);
  setPoints('P12 Pro Reverse bottom intake · GPU VRAM', curves.bottomGpuVram);
  setPoints('P12 Pro Reverse bottom intake · CPU assist', curves.bottomCpuAssist);
  setPoints('P12 Pro Reverse bottom intake · SSD assist', curves.bottomSsdAssist);
  setPoints('Vertical AeroDeck intake · GPU edge', curves.aerodeckGpuEdge);
  setPoints('Vertical AeroDeck intake · GPU hotspot', curves.aerodeckGpuHotspot);
  setPoints('Vertical AeroDeck intake · GPU VRAM', curves.aerodeckGpuVram);
  setPoints('Vertical AeroDeck intake · CPU assist', curves.aerodeckCpuAssist);
  setPoints('Vertical AeroDeck intake · SSD assist', curves.aerodeckSsdAssist);
  setPoints('Nautilus pump · CPU boost', curves.pumpCpuBoost);

  if (curves.hysteresis) {
    for (const [name, h] of Object.entries(curves.hysteresis)) {
      const curve = byName.get(name);
      if (!curve?.HysteresisConfig) continue;
      if (h.upDelay !== undefined) curve.HysteresisConfig.ResponseTimeUp = h.upDelay;
      if (h.downDelay !== undefined) curve.HysteresisConfig.ResponseTimeDown = h.downDelay;
      if (h.hystUp !== undefined) curve.HysteresisConfig.HysteresisValueUp = h.hystUp;
      if (h.hystDown !== undefined) curve.HysteresisConfig.HysteresisValueDown = h.hystDown;
    }
  }

  validateProfileConfig(config);

  const rawStr = JSON.stringify(config);
  if (/rs120/i.test(rawStr)) {
    throw new Error('Found leftover RS120 string in 3.0.0 - extreme config!');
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

export function buildEnvironmentText(shifts = EXTREME_300_ENV_SHIFTS) {
  const entries = Object.entries(shifts)
    .map(([name, { room, dust }]) => `  [${JSON.stringify(name)}, { room: ${room}, dust: ${dust} }],`)
    .join('\n');
  return `const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 3.0.0 - extreme.
 * Tuned for ARCTIC P12 Pro PST on the 360 mm side radiator while respecting all hardware ceilings
 * (CPU <= 95 °C, GPU hotspot <= 110 °C, GPU edge <= 83 °C, GPU VRAM <= 92 °C, SSD <= 70 °C, DIMM <= 85 °C).
 */
const extreme300Compensation = new Map([
${entries}
]);

export function extreme300CurveShift(curveName, environment = {}) {
  const factors = extreme300Compensation.get(curveName);
  if (!factors) return 0;
  const { ambientC, dustBuildup = 0 } = environment;
  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default extreme300CurveShift;
`;
}

export function writeExtreme300Bundle(curves = EXTREME_300_CURVES, shifts = EXTREME_300_ENV_SHIFTS) {
  const config = buildExtreme300Profile(curves);
  mkdirSync(OUT_DIR, { recursive: true });

  const jsonPath = join(OUT_DIR, 'fancontrol-b4-matx.json');
  writeFileSync(jsonPath, JSON.stringify(config, null, 2) + '\n', 'utf8');

  const hardwarePath = join(OUT_DIR, 'fancontrol-b4-matx.hardware.json');
  writeFileSync(
    hardwarePath,
    JSON.stringify(
      {
        label: '3.0.0 - extreme',
        baseProfileId: 'stable280Extreme',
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
  writeFileSync(envDst, buildEnvironmentText(shifts), 'utf8');

  return { jsonPath, hardwarePath, envDst, curveCount: config.FanControl.FanCurves.length };
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const res = writeExtreme300Bundle();
  console.log(`Wrote ${res.curveCount} curves -> ${res.jsonPath}`);
}
