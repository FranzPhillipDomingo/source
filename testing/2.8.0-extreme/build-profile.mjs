import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SOURCE_ROOT = join(HERE, '..', '..');

const BASE_PROFILE_DIR = join(SOURCE_ROOT, 'stable', '2.7.0-extreme-p12-pro-pst');
const OUT_DIR = join(SOURCE_ROOT, 'stable', '2.8.0-extreme');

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

export const EXTREME_280_CURVES = {
  radMinPercent: 5,
  radStepDown: 8,
  radCpuFallbackDuty: 60,
  gpuFallbackDuty: 46,
  // Radiator (3x ARCTIC P12 Pro PST, 600-3,000 RPM) — matches/beats RS120 RPM at -0.51 dBA & 1/3 W, full 3,000 RPM at 95 C
  radCpu: [[25, 5], [59.3, 5], [63.3, 8], [73.8, 8], [77.3, 15], [86.3, 42], [91.5, 62], [93.5, 76], [95, 100]],
  radHighTempGuard: [[25, 5], [90.2, 5], [91.2, 16], [92.2, 34], [93.2, 58], [94.2, 76], [95, 100]],
  radGpuHotspot: [[25, 5], [84, 5], [89.5, 20], [95, 32], [100.5, 54], [106, 100]],
  radSsd: [[25, 5], [49, 5], [54, 19], [59, 32], [64, 53], [69, 100]],
  // B4 Top Exhaust (2x Lian Li B4 Stock Slim, 277-2,009 RPM) — stays flat at 10% through normal/warm loads, 100% at COOLING_TARGETS
  topCpu: [[25, 10], [88, 10], [92, 10], [94.2, 10], [94.7, 35], [95, 100]],
  topGpuEdge: [[25, 10], [71, 10], [77, 10], [81, 10], [82, 30], [83, 100]],
  topGpuHotspot: [[25, 10], [75, 10], [82, 10], [88.5, 10], [96, 10], [104, 10], [110, 100]],
  topGpuVram: [[25, 10], [70, 10], [82, 10], [89, 10], [90.5, 28], [92, 100]],
  topSsd: [[25, 10], [54, 10], [58, 10], [62, 10], [66, 10], [70, 100]],
  topDimm1: [[25, 10], [55, 10], [62.5, 10], [70, 10], [77.5, 10], [85, 100]],
  topDimm3: [[25, 10], [55, 10], [62.5, 10], [70, 10], [77.5, 10], [85, 100]],
  // Inner Front Intake (3x ARCTIC P12 Pro Reverse, 500-3,000 RPM)
  bottomGpuEdge: [[25, 5], [69, 5], [75.5, 5], [81, 5], [82, 28], [83, 100]],
  bottomGpuHotspot: [[25, 5], [72, 5], [78, 5], [84, 5], [91, 5], [100.5, 5], [110, 100]],
  bottomGpuVram: [[25, 5], [74, 5], [82, 5], [89, 5], [90.5, 25], [92, 100]],
  bottomCpuAssist: [[25, 5], [91, 5], [93, 5], [94.6, 5], [94.85, 40], [95, 100]],
  bottomSsdAssist: [[25, 5], [57, 5], [60.25, 5], [63.5, 5], [66.75, 5], [70, 100]],
  // Vertical AeroDeck Intake (3x ARCTIC P12 Pro PST CO, 600-3,000 RPM) — matches 2.7.0 optimal GPU curves, <= COOLING_TARGETS
  aerodeckGpuEdge: [[25, 8], [62, 8], [69.5, 19.4], [77, 31.6], [80.5, 52], [83, 100]],
  aerodeckGpuHotspot: [[25, 8], [70, 8], [72, 21.5], [79, 29.4], [85, 35], [89, 37], [98.5, 43.4], [108, 100]],
  aerodeckGpuVram: [[25, 8], [67, 8], [73.25, 19.4], [79.5, 31.6], [85.75, 43.8], [92, 100]],
  aerodeckCpuAssist: [[25, 8], [91, 8], [93.8, 8], [94.4, 28], [94.8, 62], [95, 100]],
  aerodeckSsdAssist: [[25, 8], [53, 8], [56.88, 17.9], [60.75, 30.1], [64.63, 43], [68.5, 100]],
  // AIO Pump (Nautilus 360 RS, 1,554-3,184 RPM) — full 100% ceiling <= 95 C
  pumpCpuBoost: [[25, 0], [76.6, 0], [76.9, 46.9], [79.9, 89.8], [91.5, 90], [94.0, 100]],
};

export const EXTREME_280_ENV_SHIFTS = {
  'P12 Pro PST radiator intake · CPU': { room: 0.02, dust: 0.4 },
  'P12 Pro PST radiator intake · high-temp guard': { room: 0.02, dust: 0.4 },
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
  'Nautilus pump · CPU boost': { room: 0.25, dust: 14.0 },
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

export function buildExtreme280Profile(curves = EXTREME_280_CURVES) {
  const sourcePath = join(BASE_PROFILE_DIR, 'fancontrol-b4-matx.json');
  const config = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const fc = config.FanControl;

  // Rename all RS120 leaf curves to P12 Pro PST
  for (const curve of fc.FanCurves) {
    if (curve.Name.startsWith('RS120 radiator intake')) {
      curve.Name = curve.Name.replace(/^RS120 radiator intake/, 'P12 Pro PST radiator intake');
    }
    if (Array.isArray(curve.SelectedFanCurves)) {
      for (const child of curve.SelectedFanCurves) {
        if (child.Name.startsWith('RS120 radiator intake')) {
          child.Name = child.Name.replace(/^RS120 radiator intake/, 'P12 Pro PST radiator intake');
        }
      }
    }
  }

  // Insert 2 modular radiator CPU fallback curves right after 'CPU · telemetry fallback'
  const cpuTelIdx = fc.FanCurves.findIndex((c) => c.Name === 'CPU · telemetry fallback');
  if (cpuTelIdx === -1) throw new Error('Missing CPU · telemetry fallback');
  fc.FanCurves.splice(
    cpuTelIdx + 1,
    0,
    {
      Name: 'Radiator · CPU fallback duty',
      IsHidden: true,
      CommandMode: 0,
      Percent: curves.radCpuFallbackDuty,
    },
    {
      Name: 'Radiator · CPU telemetry fallback',
      IsHidden: true,
      CommandMode: 0,
      SelectedFanCurves: [
        { Name: 'CPU · telemetry fallback' },
        { Name: 'Radiator · CPU fallback duty' },
      ],
      SelectedMixFunction: 3,
    },
  );

  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));

  // Wire P12 Pro PST radiator intake to Radiator · CPU telemetry fallback
  const radMix = byName.get('P12 Pro PST radiator intake');
  if (!radMix) throw new Error('Missing P12 Pro PST radiator intake');
  radMix.SelectedFanCurves = radMix.SelectedFanCurves.map((c) =>
    c.Name === 'CPU · telemetry fallback' ? { Name: 'Radiator · CPU telemetry fallback' } : c,
  );

  // Update radiator control & calibration
  const radControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0');
  if (!radControl) throw new Error('Missing radiator control /lpc/it8696e/control/0');
  radControl.NickName = 'Side Intake - ARCTIC P12 Pro PST';
  radControl.SelectedFanCurve = { Name: 'P12 Pro PST radiator intake' };
  radControl.MinimumPercent = curves.radMinPercent;
  radControl.MaximumPercent = 100;
  radControl.SelectedCommandStepUp = 100;
  radControl.SelectedCommandStepDown = curves.radStepDown;
  radControl.Calibration = P12_PRO_PST_CALIBRATION;

  const radSensor = fc.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/0');
  if (radSensor) radSensor.NickName = 'Side Intake - ARCTIC P12 Pro PST RPM';

  // Update GPU fallback duty and matching reading present curves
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

  validateProfileConfig(config);

  // Enforce zero RS120, monotonicity, 100% endpoints, and COOLING_TARGETS limits
  const rawStr = JSON.stringify(config);
  if (/rs120/i.test(rawStr)) {
    throw new Error('Found leftover RS120 string in 2.8.0 - extreme config!');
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

export function buildEnvironmentText(shifts = EXTREME_280_ENV_SHIFTS) {
  const entries = Object.entries(shifts)
    .map(([name, { room, dust }]) => `  [${JSON.stringify(name)}, { room: ${room}, dust: ${dust} }],`)
    .join('\n');
  return `const REFERENCE_ROOM_C = 25;
const MAX_WARMING_C = 12;

/**
 * Environmental temperature-shift factors (°C effective curve advance) for 2.8.0 - extreme.
 * Tuned for ARCTIC P12 Pro PST on the 360 mm side radiator while respecting all hardware ceilings
 * (CPU <= 95 °C, GPU hotspot <= 110 °C, GPU edge <= 83 °C, GPU VRAM <= 92 °C, SSD <= 70 °C, DIMM <= 85 °C).
 */
const extreme280Compensation = new Map([
${entries}
]);

export function extreme280CurveShift(curveName, environment = {}) {
  const factors = extreme280Compensation.get(curveName);
  if (!factors) return 0;
  const { ambientC, dustBuildup = 0 } = environment;
  const warmingC = Number.isFinite(ambientC)
    ? Math.max(0, Math.min(MAX_WARMING_C, ambientC - REFERENCE_ROOM_C))
    : 0;
  const dust = Number.isFinite(dustBuildup) ? Math.max(0, Math.min(1, dustBuildup)) : 0;
  return warmingC * factors.room + dust * factors.dust;
}

export default extreme280CurveShift;
`;
}

export function writeExtreme280Bundle(curves = EXTREME_280_CURVES, shifts = EXTREME_280_ENV_SHIFTS) {
  const config = buildExtreme280Profile(curves);
  mkdirSync(OUT_DIR, { recursive: true });

  const jsonPath = join(OUT_DIR, 'fancontrol-b4-matx.json');
  writeFileSync(jsonPath, JSON.stringify(config, null, 2) + '\n', 'utf8');

  const hardwarePath = join(OUT_DIR, 'fancontrol-b4-matx.hardware.json');
  writeFileSync(
    hardwarePath,
    JSON.stringify(
      {
        label: '2.8.0 - extreme',
        baseProfileId: 'stable270ExtremeP12ProPst',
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
  const res = writeExtreme280Bundle();
  console.log(`Wrote ${res.curveCount} curves -> ${res.jsonPath}`);
}
