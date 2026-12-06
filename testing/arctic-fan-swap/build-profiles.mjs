import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_ROOT, validateProfileConfig } from '../1.0.0.1/build-profile.mjs';

const RADIATOR = 'RS120 radiator intake';
const TOP = 'B4 top exhaust';
const ARCTIC_RADIATOR = 'P12 Pro PST CO radiator intake';
const ARCTIC_TOP = 'P12 Slim PWM PST top exhaust';

// Keep the parent temperature knees and delays. Change only the fan-specific duty requests.
// The Pro makes more pressure at higher duty. The Slim needs more duty for the same exhaust load.
const RADIATOR_DUTY = [[28, 16], [34, 20], [48, 28], [54, 34], [64, 44], [80, 58], [96, 77], [100, 82]];
const TOP_DUTY = [[0, 0], [18, 24], [24, 30], [33, 42], [46, 57], [55, 68], [60, 74], [68, 85], [100, 100]];
const VERSIONS = { '1.1.0': 'stable110', '1.1.0-lite': 'stable110Lite' };

function remapDuty(table, duty) {
  const end = table.findIndex(([pwm]) => pwm >= duty);
  if (end <= 0) return (end === 0 ? table[0] : table.at(-1))[1];
  const [lo, lowDuty] = table[end - 1];
  const [hi, highDuty] = table[end];
  return Number((lowDuty + (highDuty - lowDuty) * (duty - lo) / (hi - lo)).toFixed(1));
}

function remapGraph(curve, table) {
  curve.Points = curve.Points.map((point) => {
    const [temperature, duty] = point.split(',');
    return `${temperature},${remapDuty(table, Number(duty))}`;
  });
}

function renameCurves(fanControl, byName) {
  for (const curve of fanControl.FanCurves) {
    curve.Name = byName.get(curve.Name) ?? curve.Name;
    for (const child of curve.SelectedFanCurves ?? []) child.Name = byName.get(child.Name) ?? child.Name;
  }
  for (const { SelectedFanCurve: curve } of fanControl.Controls) {
    if (curve) curve.Name = byName.get(curve.Name) ?? curve.Name;
  }
}

export function buildArcticProfile(version) {
  const profilePath = path.join(REPO_ROOT, 'stable', version, 'fancontrol-b4-matx.json');
  const config = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
  const { FanControl: fc } = config;
  const radiator = fc.Controls.find(({ Identifier }) => Identifier === '/lpc/it8696e/control/0');
  const top = fc.Controls.find(({ Identifier }) => Identifier === '/lpc/it8696e/control/1');
  const recovery = fc.FanCurves.find(({ Name }) => Name.startsWith(RADIATOR) && Name.endsWith('post-load recovery'));
  if (!radiator || !top || !recovery) throw new Error(`Missing fan headers or recovery trigger in ${version}`);

  for (const [control, label, floor] of [
    [radiator, 'Side Intake - ARCTIC P12 Pro PST CO', 16],
    [top, 'Top Exhaust - ARCTIC P12 Slim PWM PST', 24],
  ]) {
    control.NickName = label;
    control.MinimumPercent = floor;
    control.Calibration = [];
    const tach = fc.FanSensors.find(({ Identifier }) => Identifier === control.PairedFanSensor.Identifier);
    tach.NickName = `${label} RPM`;
  }

  for (const curve of fc.FanCurves) {
    // Keep the graph names that the parent profile's environmental compensation uses.
    if (curve.Points && curve.Name.startsWith(`${RADIATOR} · `)) {
      if (curve.Name.endsWith('harsh-filter thermal protection')) {
        curve.Points = ['25,16', '74.5,16', '75.5,64', '76.2,82', '78,100'];
      } else {
        remapGraph(curve, RADIATOR_DUTY);
      }
    }
    if (curve.Points && (curve.Name.startsWith(`${TOP} · `) ||
      /^Top exhaust · (CPU|GPU) contribution to simultaneous load$/.test(curve.Name))) {
      remapGraph(curve, TOP_DUTY);
    }
    if (curve.Name === 'Exhaust · CPU telemetry fallback duty') curve.Percent = 74;
    if (curve.Name === 'Exhaust · CPU high-temperature hold') curve.LoadFanSpeed = 74;
  }
  recovery.LoadFanSpeed = 24;
  renameCurves(fc, new Map([
    [RADIATOR, ARCTIC_RADIATOR],
    [TOP, ARCTIC_TOP],
    [recovery.Name, `${ARCTIC_RADIATOR} · post-load recovery`],
  ]));
  validateProfileConfig(config);
  return config;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [version, baseProfileId] of Object.entries(VERSIONS)) {
    const dir = path.join(REPO_ROOT, 'test-profiles', `${version}-arctic`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'fancontrol-b4-matx.json'), JSON.stringify(buildArcticProfile(version), null, 2) + '\n');
    fs.writeFileSync(path.join(dir, 'fancontrol-b4-matx.hardware.json'), JSON.stringify({
      label: `${version} · ARCTIC swap`,
      baseProfileId,
      fans: { top: 'arcticP12SlimPwmPst', radiator: 'arcticP12ProPstCo' },
    }, null, 2) + '\n');
  }
}
