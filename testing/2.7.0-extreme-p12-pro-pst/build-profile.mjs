import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SOURCE_ROOT = join(HERE, '..', '..');

const BASE_PROFILE_DIR = join(SOURCE_ROOT, 'stable', '2.7.0-extreme');
const OUT_DIR = join(SOURCE_ROOT, 'stable', '2.7.0-extreme-p12-pro-pst');

const fmtPoint = ([t, d]) => `${t},${d}`;

export const P12_PRO_PST_RAD_CURVES = {
  radMinPercent: 8,
  radStepDown: 5,
  radCpu: [[25, 8], [59.3, 8], [63.3, 14.5], [73.8, 14.5], [77.3, 24.2], [86.3, 48.8], [90.8, 72.6], [94, 100]],
  radHighTempGuard: [[25, 8], [90, 8], [91, 19.2], [92, 32.7], [93, 54], [94, 100]],
  radGpuHotspot: [[25, 8], [84, 8], [89.5, 24.5], [95, 37.4], [100.5, 59.2], [106, 100]],
  radSsd: [[25, 8], [49, 8], [54, 23.6], [59, 36.6], [64, 58.3], [69, 100]],
  topCpu: [[25, 10], [83, 10], [87, 10], [91, 10], [93, 10], [95, 100]],
  bottomCpuAssist: [[25, 5], [90, 5], [91.5, 5], [92.5, 5], [93.5, 5.9], [95, 100]],
  aerodeckCpuAssist: [[25, 8], [91, 8], [92.5, 28.8], [93.5, 51], [94.5, 80.2], [95, 100]],
};

export function buildP12ProPstProfile(curves = P12_PRO_PST_RAD_CURVES) {
  const sourcePath = join(BASE_PROFILE_DIR, 'fancontrol-b4-matx.json');
  const config = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const fc = config.FanControl;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));

  const radControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0');
  if (!radControl) throw new Error('Missing radiator control /lpc/it8696e/control/0');
  radControl.NickName = 'Side Intake - ARCTIC P12 Pro PST';
  radControl.SelectedFanCurve = { Name: 'P12 Pro PST radiator intake' };
  radControl.MinimumPercent = curves.radMinPercent;
  radControl.MaximumPercent = 100;
  radControl.SelectedCommandStepUp = 100;
  radControl.SelectedCommandStepDown = curves.radStepDown;
  radControl.Calibration = [];

  const radSensor = fc.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/0');
  if (radSensor) radSensor.NickName = 'Side Intake - ARCTIC P12 Pro PST RPM';

  const setPoints = (name, points) => {
    const curve = byName.get(name);
    if (!curve) throw new Error(`Missing curve "${name}"`);
    curve.Points = points.map(fmtPoint);
  };

  // Keep leaf graph names ('RS120 radiator intake · ...') unchanged for ProfileDiffInspector & environment.mjs
  setPoints('RS120 radiator intake · CPU', curves.radCpu);
  setPoints('RS120 radiator intake · high-temp guard', curves.radHighTempGuard);
  setPoints('RS120 radiator intake · GPU hotspot assist', curves.radGpuHotspot);
  setPoints('RS120 radiator intake · SSD assist', curves.radSsd);
  setPoints('B4 top exhaust · CPU', curves.topCpu);
  setPoints('P12 Pro Reverse bottom intake · CPU assist', curves.bottomCpuAssist);
  setPoints('Vertical AeroDeck intake · CPU assist', curves.aerodeckCpuAssist);

  const rootMix = byName.get('RS120 radiator intake');
  if (!rootMix) throw new Error('Missing root mix curve "RS120 radiator intake"');
  rootMix.Name = 'P12 Pro PST radiator intake';

  validateProfileConfig(config);
  for (const curve of fc.FanCurves) {
    if (
      Array.isArray(curve.Points) &&
      curve.SelectedTempSource?.Identifier === '/amdcpu/0/temperature/2' &&
      !curve.Name.endsWith('reading present')
    ) {
      const maxTemp = Number(curve.Points.at(-1).split(',')[0]);
      if (maxTemp > 95) {
        throw new Error(`CPU curve "${curve.Name}" exceeds 95 C ceiling (${maxTemp} C)`);
      }
    }
  }
  return config;
}

export function writeP12ProPstBundle(curves = P12_PRO_PST_RAD_CURVES) {
  const config = buildP12ProPstProfile(curves);
  mkdirSync(OUT_DIR, { recursive: true });

  const jsonPath = join(OUT_DIR, 'fancontrol-b4-matx.json');
  writeFileSync(jsonPath, JSON.stringify(config, null, 2) + '\n', 'utf8');

  const hardwarePath = join(OUT_DIR, 'fancontrol-b4-matx.hardware.json');
  writeFileSync(
    hardwarePath,
    JSON.stringify(
      {
        label: '2.7.0 - extreme (P12 Pro PST Rad)',
        baseProfileId: 'stable270Extreme',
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

  const envSrc = join(BASE_PROFILE_DIR, 'environment.mjs');
  const envDst = join(OUT_DIR, 'environment.mjs');
  const envText = readFileSync(envSrc, 'utf8')
    .replaceAll('extreme260Compensation', 'extreme270P12ProPstCompensation')
    .replaceAll('extreme260CurveShift', 'extreme270P12ProPstCurveShift');
  writeFileSync(envDst, envText, 'utf8');

  return { jsonPath, hardwarePath, envDst, curveCount: config.FanControl.FanCurves.length };
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const res = writeP12ProPstBundle();
  console.log(`Wrote ${res.curveCount} curves -> ${res.jsonPath}`);
}
