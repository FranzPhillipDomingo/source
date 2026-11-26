import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

function formatPoints(points) {
  return points.map(([temp, duty]) => `${temp},${duty}`);
}

export function validateProfileConfig(config) {
  const names = new Set();
  for (const curve of config.FanControl.FanCurves) {
    if (names.has(curve.Name)) throw new Error(`Duplicate curve name "${curve.Name}"`);
    names.add(curve.Name);
    if (Array.isArray(curve.Points)) {
      const pts = curve.Points.map((entry) => entry.split(',').map(Number));
      for (let i = 1; i < pts.length; i++) {
        if (pts[i][0] <= pts[i - 1][0]) throw new Error(`Non-increasing temperature in "${curve.Name}"`);
        if (pts[i][1] < pts[i - 1][1]) throw new Error(`Negative slope in "${curve.Name}"`);
      }
    }
  }
  for (const curve of config.FanControl.FanCurves) {
    for (const child of curve.SelectedFanCurves ?? []) {
      if (!names.has(child.Name)) throw new Error(`Broken child ref "${child.Name}" in "${curve.Name}"`);
    }
  }
  // Ensure every Mix evaluates after all of its children in array order.
  const indexByName = new Map(config.FanControl.FanCurves.map((c, idx) => [c.Name, idx]));
  for (const curve of config.FanControl.FanCurves) {
    const parentIdx = indexByName.get(curve.Name);
    for (const child of curve.SelectedFanCurves ?? []) {
      const childIdx = indexByName.get(child.Name);
      if (childIdx > parentIdx) {
        throw new Error(`Topological order violation: "${child.Name}" (${childIdx}) appears after "${curve.Name}" (${parentIdx})`);
      }
    }
  }
}

export function buildStableConfig() {
  const sourcePath = path.join(REPO_ROOT, 'beta', '0.1.0-beta.3', 'fancontrol-b4-matx.json');
  const config = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
  const byName = new Map(config.FanControl.FanCurves.map((c) => [c.Name, c]));

  const getCurve = (name) => {
    const curve = byName.get(name);
    if (!curve) throw new Error(`Missing curve "${name}"`);
    return curve;
  };
  const updateControl = (index, { minPercent, maxPercent = 100, stepUp = 100, stepDown }) => {
    const control = config.FanControl.Controls[index];
    control.MinimumPercent = minPercent;
    control.MaximumPercent = maxPercent;
    control.SelectedStart = 0;
    control.SelectedStop = 0;
    control.SelectedCommandStepUp = stepUp;
    control.SelectedCommandStepDown = stepDown;
  };
  const updateGraph = (name, points, { upDelay, downDelay, hystUp, hystDown, ignoreAtLimits = false }) => {
    const curve = getCurve(name);
    curve.Points = formatPoints(points);
    curve.HysteresisConfig.ResponseTimeUp = upDelay;
    curve.HysteresisConfig.ResponseTimeDown = downDelay;
    curve.HysteresisConfig.HysteresisValueUp = hystUp;
    curve.HysteresisConfig.HysteresisValueDown = hystDown;
    curve.HysteresisConfig.IgnoreHysteresisAtLimits = ignoreAtLimits;
  };
  const updateTrigger = (name, { loadTemp, loadSpeed, idleTemp, idleSpeed = 0, upDelay = 0, downDelay }) => {
    const curve = getCurve(name);
    curve.LoadTemperature = loadTemp;
    curve.LoadFanSpeed = loadSpeed;
    curve.IdleTemperature = idleTemp;
    curve.IdleFanSpeed = idleSpeed;
    curve.ResponseTimeConfig.ResponseTimeUp = upDelay;
    curve.ResponseTimeConfig.ResponseTimeDown = downDelay;
  };
  const updateFlat = (name, percent) => {
    getCurve(name).Percent = percent;
  };
  const updateFallbackPair = (prefix, duty) => {
    updateFlat(`${prefix} · fallback duty`, duty);
    updateGraph(`${prefix} · reading present`, [[0, 0], [4, 0], [12, duty], [120, duty]], {
      upDelay: 0,
      downDelay: 0,
      hystUp: 0,
      hystDown: 0,
    });
  };

  // Controls: 6 %/s Radiator shed keeps S6 dust-free & zero-reversal; Top & Bottom unload quickly.
  updateControl(0, { minPercent: 28, stepUp: 100, stepDown: 6 });
  updateControl(1, { minPercent: 18, stepUp: 100, stepDown: 13 });
  updateControl(2, { minPercent: 20, stepUp: 100, stepDown: 11 });
  updateControl(4, { minPercent: 75, stepUp: 100, stepDown: 4 });

  // Holds & fallbacks (60% top CPU cap matches optimal Stage 10-11 headroom while staying <= Radiator)
  updateTrigger('Exhaust · CPU high-temperature hold', { loadTemp: 87, loadSpeed: 60, idleTemp: 82.5, downDelay: 2 });
  updateFlat('Exhaust · CPU telemetry fallback duty', 60);
  updateFallbackPair('GPU edge', 48);
  updateFallbackPair('GPU hotspot', 48);
  updateFallbackPair('GPU VRAM', 48);

  // RS120 radiator intake: 3 s downDelay prevents Stage 6 dust-ingress spikes while clear 55/59 °C
  // knees and 6 %/s decay eliminate Stage 6-8 reversals; harsh guard & 67-79 °C ramp beat Beta.3 overruns.
  updateGraph('RS120 radiator intake · CPU', [[25, 28], [56, 28], [62, 34], [67, 54], [72, 80], [77, 96], [79.5, 100]], {
    upDelay: 6, downDelay: 3, hystUp: 1, hystDown: 1.5,
  });
  updateGraph('RS120 radiator intake · harsh-filter thermal protection', [[25, 28], [74.5, 28], [76.2, 98], [78.0, 100]], {
    upDelay: 0, downDelay: 3, hystUp: 0.5, hystDown: 1.5,
  });
  updateGraph('RS120 radiator intake · GPU edge assist', [[25, 28], [55, 28], [63, 38], [70, 48], [75, 59], [79, 71], [82, 84]], {
    upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 1.5,
  });
  updateGraph('RS120 radiator intake · GPU hotspot assist', [[25, 28], [59, 28], [67, 38], [75, 48], [83, 59], [89, 70], [95, 84]], {
    upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 1.5,
  });
  updateGraph('RS120 radiator intake · GPU VRAM assist', [[25, 28], [63, 28], [72, 34], [81, 44], [88, 56], [92, 68]], {
    upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 1.5,
  });

  // Top exhaust: <= 60% on CPU, restrained in 4K gaming, gradual GPU knees eliminate Stage 8 reversal
  updateGraph('B4 top exhaust · CPU', [[25, 18], [58, 18], [66, 24], [74, 33], [81, 46], [86, 55], [89.5, 60], [95, 60]], {
    upDelay: 6, downDelay: 2, hystUp: 1, hystDown: 1.5,
  });
  updateGraph('B4 top exhaust · harsh-filter thermal protection', [[25, 18], [83.5, 18], [86, 54], [89, 60]], {
    upDelay: 1, downDelay: 2, hystUp: 0.5, hystDown: 1.5,
  });
  updateGraph('Top exhaust · CPU contribution to simultaneous load', [[25, 0], [72, 0], [77, 36], [83, 46], [88, 56], [93, 62]], {
    upDelay: 2, downDelay: 2, hystUp: 1.2, hystDown: 1.5,
  });
  updateGraph('Top exhaust · GPU contribution to simultaneous load', [[25, 0], [71, 0], [76, 35], [83, 43], [89, 51], [94, 62]], {
    upDelay: 2, downDelay: 2, hystUp: 1.2, hystDown: 1.5,
  });
  updateGraph('B4 top exhaust · GPU edge', [[25, 18], [60, 18], [70, 23], [76, 29], [80, 39], [82.5, 54], [84, 68]], {
    upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
  });
  updateGraph('B4 top exhaust · GPU hotspot', [[25, 18], [68, 18], [79, 23], [87, 29], [92, 39], [94.5, 54], [97, 68]], {
    upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
  });
  updateGraph('B4 top exhaust · GPU VRAM', [[25, 18], [64, 18], [73, 24], [81, 30], [87, 39], [91, 54], [93, 68]], {
    upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
  });

  // Bottom intake: whisper quiet through 87 °C GPU hotspot, firm protection approaching limits
  updateGraph('P12 Pro Reverse bottom intake · GPU edge', [[25, 20], [63, 20], [72, 23], [78, 28], [82, 41], [84, 60], [85, 78]], {
    upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
  });
  updateGraph('P12 Pro Reverse bottom intake · GPU hotspot', [[25, 20], [71, 20], [81, 23], [89, 28], [92.5, 41], [95, 60], [97, 78]], {
    upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
  });
  updateGraph('P12 Pro Reverse bottom intake · GPU VRAM', [[25, 20], [66, 20], [76, 24], [84, 29], [89, 39], [91.5, 55], [93, 74]], {
    upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
  });

  // Pump: preserves 75% at <= 44 °C idle, shifts to 95% at 49 °C, 99% at 60 °C, and 100% by 61 °C
  updateGraph('Nautilus pump · CPU boost', [[25, 75], [44, 75], [49, 95], [60, 99], [61, 100]], {
    upDelay: 0, downDelay: 10, hystUp: 0.5, hystDown: 1.5,
  });

  validateProfileConfig(config);
  return config;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = buildStableConfig();
  const targetDir = path.join(REPO_ROOT, 'stable', '1.0.0.1');
  const targetPath = path.join(targetDir, 'fancontrol-b4-matx.json');
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(targetPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  console.log(`Built ${path.relative(REPO_ROOT, targetPath)} (${config.FanControl.FanCurves.length} curves, ${config.FanControl.Controls.length} controls).`);
}
