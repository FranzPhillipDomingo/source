import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';
import { SOURCE_ROOT } from '../aerodeck-1.1.5/build-profiles.mjs';
import { AERODECK_200_CURVE_SETS, buildAeroDeck200Config } from '../aerodeck-2.0.0/build-profiles.mjs';

const fmtPoint = ([t, d]) => `${t},${d}`;

export const AERODECK_210_CURVE_SETS = {
  ...AERODECK_200_CURVE_SETS,
  // Side 360mm radiator: 3x ARCTIC P12 Pro PST CO (control/0, 5-100%, 600-3,000 RPM, 6.9 mmH2O, 0.33 A)
  radMinPercent: 6,
  radCpu: [[25, 6], [55.5, 6], [60.0, 14], [71.5, 19], [75.5, 36], [79.5, 48], [83.5, 58], [86.5, 64], [90.0, 67], [94.0, 72], [96.2, 84], [98.2, 100]],
  radHarshFilter: [[25, 6], [89.5, 6], [91.5, 66], [94.5, 73], [96.5, 86], [98.5, 100]],
  radGpuEdge: [[25, 6], [65, 6], [73, 10], [79, 18], [82.5, 26], [85, 36]],
  radGpuHotspot: [[25, 6], [70, 6], [78, 10], [85, 16], [90, 23], [94, 34], [97, 48]],
  radGpuVram: [[25, 6], [70, 6], [78, 10], [85, 14], [90, 22], [93.5, 30]],
  radSsd: [[25, 6], [50.5, 15], [56, 29], [60.5, 43], [64.5, 56]],
  radDimm: [[25, 6], [54, 6], [60, 12], [64.5, 20], [68, 30], [71, 42]],
  radCpuFallbackDuty: 65,
  radPostLoadRecovery: { idleTemp: 58, idleSpeed: 0, loadTemp: 72, loadSpeed: 12, downDelay: 8 },
  cpuHighTempHold: { loadTemp: 94.0, idleTemp: 90.0, exhaustLoadSpeed: 28 },
};

export const AERODECK_210_LITE_CURVE_SETS = {
  ...AERODECK_210_CURVE_SETS,
};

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

function injectCurveBeforeParent(fc, parentName, curve, insertAfterSubName) {
  const parent = fc.FanCurves.find((c) => c.Name === parentName);
  if (!parent?.SelectedFanCurves) throw new Error(`Missing parent mix curve "${parentName}"`);
  if (fc.FanCurves.some((c) => c.Name === curve.Name)) return;
  const parentIdx = fc.FanCurves.indexOf(parent);
  fc.FanCurves.splice(parentIdx, 0, curve);
  const afterIdx = insertAfterSubName
    ? parent.SelectedFanCurves.findIndex((c) => c.Name === insertAfterSubName)
    : -1;
  if (afterIdx >= 0) parent.SelectedFanCurves.splice(afterIdx + 1, 0, { Name: curve.Name });
  else parent.SelectedFanCurves.push({ Name: curve.Name });
}

export function buildAeroDeck210Config(sourcePath, curves = AERODECK_210_CURVE_SETS, isLite = false) {
  const config = buildAeroDeck200Config(sourcePath, curves, isLite);
  const fc = config.FanControl;

  // Replace side 360mm radiator hardware (control/0 + fan/0): 3x ARCTIC P12 Pro PST CO (5-100%, 600-3,000 RPM)
  const radControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0');
  if (radControl) {
    radControl.NickName = 'Side Intake - ARCTIC P12 Pro PST CO';
    radControl.MinimumPercent = curves.radMinPercent;
    radControl.Calibration = [];
    if (curves.radStepDown !== undefined) radControl.SelectedCommandStepDown = curves.radStepDown;
    const tach = fc.FanSensors.find(({ Identifier }) => Identifier === radControl.PairedFanSensor?.Identifier);
    if (tach) tach.NickName = 'Side Radiator 3x P12 Pro PST CO RPM';
  }

  // Rename all RS120 radiator curve names and references cleanly to P12 Pro PST CO
  renameCurveRefs(fc, (name) =>
    name
      .replace(/^RS120 radiator intake\s*(?:·|\?)\s*post-load recovery$/, 'P12 Pro PST CO radiator intake · post-load recovery')
      .replace(/^RS120 radiator intake\b/, 'P12 Pro PST CO radiator intake'),
  );

  // For Lite topology, add compact live NVMe SSD curves so Lite keeps SSD < 65 C at idle/gaming without early CPU ramps.
  if (isLite) {
    if (curves.radSsd) {
      injectCurveBeforeParent(
        fc,
        'P12 Pro PST CO radiator intake',
        makeGraphCurve('P12 Pro PST CO radiator intake · SSD assist', '/nvme/0/temperature/0', curves.radSsd, {
          ResponseTimeUp: 2,
          ResponseTimeDown: 8,
          HysteresisValueUp: 1,
          HysteresisValueDown: 2.5,
          IgnoreHysteresisAtLimits: false,
        }),
        'P12 Pro PST CO radiator intake · GPU hotspot assist',
      );
    }
    if (curves.topSsd) {
      injectCurveBeforeParent(
        fc,
        'B4 top exhaust',
        makeGraphCurve('B4 top exhaust · SSD', '/nvme/0/temperature/0', curves.topSsd, {
          ResponseTimeUp: 0,
          ResponseTimeDown: 8,
          HysteresisValueUp: 1,
          HysteresisValueDown: 2.5,
          IgnoreHysteresisAtLimits: false,
        }),
        'B4 top exhaust · GPU hotspot',
      );
    }
  }

  validateProfileConfig(config);
  return config;
}

export function writeAeroDeck210Profiles(
  fullCurves = AERODECK_210_CURVE_SETS,
  liteCurves = AERODECK_210_LITE_CURVE_SETS,
) {
  const variants = [
    {
      name: '2.1.0-aerodeck',
      label: '2.1.0-aerodeck',
      baseProfileId: 'stable110',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/2.1.0-aerodeck'),
      isLite: false,
      curves: fullCurves,
    },
    {
      name: '2.1.0-lite-aerodeck',
      label: '2.1.0-lite-aerodeck',
      baseProfileId: 'stable110Lite',
      sourcePath: join(SOURCE_ROOT, 'stable/1.1.0-lite/fancontrol-b4-matx.json'),
      outDir: join(SOURCE_ROOT, 'stable/2.1.0-lite-aerodeck'),
      isLite: true,
      curves: liteCurves,
    },
  ];

  const written = [];
  for (const variant of variants) {
    const config = buildAeroDeck210Config(variant.sourcePath, variant.curves, variant.isLite);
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
  for (const w of writeAeroDeck210Profiles()) {
    console.log(`${w.name}: wrote ${w.curves} curves -> ${w.outPath}`);
  }
}
