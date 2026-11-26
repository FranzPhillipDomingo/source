import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const sourcePath = path.join(repoRoot, 'beta', '0.1.0-beta.2', 'fancontrol-b4-matx.json');
const targetDir = path.join(repoRoot, 'beta', '0.1.0-beta.3');
const targetPath = path.join(targetDir, 'fancontrol-b4-matx.json');

const config = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
const curves = config.FanControl.FanCurves;
const byName = new Map(curves.map((curve) => [curve.Name, curve]));

function formatPoints(points) {
  return points.map(([temp, duty]) => `${temp},${duty}`);
}

function getCurve(name) {
  const curve = byName.get(name);
  if (!curve) throw new Error(`Missing curve "${name}"`);
  return curve;
}

function updateControl(index, { minPercent, maxPercent = 100, stepUp = 100, stepDown }) {
  const control = config.FanControl.Controls[index];
  if (!control) throw new Error(`Missing control ${index}`);
  control.MinimumPercent = minPercent;
  control.MaximumPercent = maxPercent;
  control.SelectedStart = 0;
  control.SelectedStop = 0;
  control.SelectedCommandStepUp = stepUp;
  control.SelectedCommandStepDown = stepDown;
}

function updateGraph(name, points, { upDelay, downDelay, hystUp, hystDown, ignoreAtLimits = false }) {
  const curve = getCurve(name);
  for (let i = 1; i < points.length; i++) {
    if (points[i][0] <= points[i - 1][0]) throw new Error(`Non-increasing temperature in "${name}"`);
    if (points[i][1] < points[i - 1][1]) throw new Error(`Negative slope in "${name}"`);
  }
  curve.Points = formatPoints(points);
  curve.HysteresisConfig.ResponseTimeUp = upDelay;
  curve.HysteresisConfig.ResponseTimeDown = downDelay;
  curve.HysteresisConfig.HysteresisValueUp = hystUp;
  curve.HysteresisConfig.HysteresisValueDown = hystDown;
  curve.HysteresisConfig.IgnoreHysteresisAtLimits = ignoreAtLimits;
}

function updateTrigger(name, { loadTemp, loadSpeed, idleTemp, idleSpeed = 0, upDelay = 0, downDelay }) {
  const curve = getCurve(name);
  curve.LoadTemperature = loadTemp;
  curve.LoadFanSpeed = loadSpeed;
  curve.IdleTemperature = idleTemp;
  curve.IdleFanSpeed = idleSpeed;
  curve.ResponseTimeConfig.ResponseTimeUp = upDelay;
  curve.ResponseTimeConfig.ResponseTimeDown = downDelay;
}

function updateFlat(name, percent) {
  getCurve(name).Percent = percent;
}

function updateFallbackPair(prefix, duty) {
  updateFlat(`${prefix} · fallback duty`, duty);
  updateGraph(`${prefix} · reading present`, [[0, 0], [4, 0], [12, duty], [120, duty]], {
    upDelay: 0,
    downDelay: 0,
    hystUp: 0,
    hystDown: 0,
    ignoreAtLimits: false,
  });
}

// 1. Hardware bank floors & asymmetric ramp-down rates (slow intake decay cushions pressure;
// fast exhaust/bottom shed eliminates idle-fallback-leak and keeps case pressure positive).
updateControl(0, { minPercent: 28, stepUp: 100, stepDown: 6 });
updateControl(1, { minPercent: 18, stepUp: 100, stepDown: 13 });
updateControl(2, { minPercent: 20, stepUp: 100, stepDown: 11 });
updateControl(4, { minPercent: 75, stepUp: 100, stepDown: 4 });

// 2. Insert a dedicated capped CPU hold for Top exhaust so pure CPU workloads and CPU
// telemetry restoration do not surge Top exhaust above Radiator or spike 60% -> 100% -> 85%.
const cpuHold = getCurve('CPU · high-temperature hold');
const topCpuHoldName = 'Exhaust · CPU high-temperature hold';
if (!byName.has(topCpuHoldName)) {
  const cloned = structuredClone(cpuHold);
  cloned.Name = topCpuHoldName;
  const idx = curves.indexOf(cpuHold) + 1;
  curves.splice(idx, 0, cloned);
  byName.set(topCpuHoldName, cloned);
}
const topMix = getCurve('B4 top exhaust');
topMix.SelectedFanCurves = topMix.SelectedFanCurves.map((entry) => (
  entry.Name === 'CPU · high-temperature hold' ? { Name: topCpuHoldName } : entry
));

// 3. Cooldown holds (clear well before Stage 6 allHealthyCool while retaining quick protection)
updateTrigger('CPU · high-temperature hold', { loadTemp: 87, loadSpeed: 100, idleTemp: 82.5, downDelay: 2 });
updateTrigger(topCpuHoldName, { loadTemp: 87, loadSpeed: 60, idleTemp: 82.5, downDelay: 2 });
updateTrigger('GPU edge · high-temperature hold', { loadTemp: 80.5, loadSpeed: 100, idleTemp: 75, downDelay: 2 });
updateTrigger('GPU hotspot · high-temperature hold', { loadTemp: 94.5, loadSpeed: 100, idleTemp: 88, downDelay: 2 });
updateTrigger('GPU VRAM · high-temperature hold', { loadTemp: 89.5, loadSpeed: 100, idleTemp: 84, downDelay: 2 });
updateTrigger('SSD · high-temperature hold', { loadTemp: 63, loadSpeed: 100, idleTemp: 58, downDelay: 2 });
updateTrigger('DIMM 1 · high-temperature hold', { loadTemp: 69, loadSpeed: 100, idleTemp: 63, downDelay: 2 });
updateTrigger('DIMM 3 · high-temperature hold', { loadTemp: 69, loadSpeed: 100, idleTemp: 63, downDelay: 2 });
updateTrigger('Nautilus pump · high-temperature boost hold', { loadTemp: 84, loadSpeed: 100, idleTemp: 76, downDelay: 10 });

// 4. Sensor-loss fallback alignment
updateFallbackPair('CPU', 100);
updateFlat('Radiator · CPU telemetry fallback duty', 100);
updateFlat('Exhaust · CPU telemetry fallback duty', 60);
updateFallbackPair('GPU edge', 50);
updateFallbackPair('GPU hotspot', 50);
updateFallbackPair('GPU VRAM', 50);
updateFallbackPair('SSD', 47);
updateFlat('Bottom intake · SSD telemetry fallback duty', 28);
updateFallbackPair('DIMM 1', 34);
updateFallbackPair('DIMM 3', 34);

// 5. RS120 radiator intake curves (28% quiet positive-pressure floor, buffered <= 56 °C burst guard,
//    0.2 °C GPU hysteresis / 0 s GPU upDelay for reversal-free transitions, 3 s smooth cooldown)
updateGraph('RS120 radiator intake · CPU', [[25, 28], [56, 28], [62, 34], [67, 54], [72, 80], [77, 96], [80, 100]], {
  upDelay: 6, downDelay: 3, hystUp: 1, hystDown: 1.5,
});
updateGraph('RS120 radiator intake · harsh-filter thermal protection', [[25, 28], [79, 28], [80.6, 95], [82.5, 100]], {
  upDelay: 1, downDelay: 3, hystUp: 0.5, hystDown: 1.5,
});
updateGraph('RS120 radiator intake · GPU edge assist', [[25, 28], [50, 28], [58, 37], [64, 47], [70, 57], [76, 68], [81, 82]], {
  upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 1.5,
});
updateGraph('RS120 radiator intake · GPU hotspot assist', [[25, 28], [57, 28], [66, 38], [74, 48], [82, 58], [89, 69], [95, 82]], {
  upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 1.5,
});
updateGraph('RS120 radiator intake · GPU VRAM assist', [[25, 28], [61, 28], [70, 34], [79, 44], [87, 56], [92, 68]], {
  upDelay: 0, downDelay: 3, hystUp: 0.2, hystDown: 1.5,
});
updateGraph('RS120 radiator intake · SSD assist', [[25, 28], [48, 28], [54, 34], [59, 48], [62.5, 62], [65, 74]], {
  upDelay: 2, downDelay: 3, hystUp: 1, hystDown: 1.2,
});
updateGraph('RS120 radiator intake · DIMM 1 assist', [[25, 28], [49, 28], [56, 34], [62, 46], [67, 58], [71, 72]], {
  upDelay: 2, downDelay: 3, hystUp: 1, hystDown: 1.2,
});
updateGraph('RS120 radiator intake · DIMM 3 assist', [[25, 28], [49, 28], [56, 34], [62, 46], [67, 58], [71, 72]], {
  upDelay: 2, downDelay: 3, hystUp: 1, hystDown: 1.2,
});

// 6. B4 top exhaust curves (18% idle floor, strictly <= Radiator across operating band, fast 2 s shed)
updateGraph('B4 top exhaust · CPU', [[25, 18], [58, 18], [65, 25], [73, 34], [80, 46], [85, 55], [89, 60], [95, 60]], {
  upDelay: 6, downDelay: 2, hystUp: 1, hystDown: 1.5,
});
updateGraph('B4 top exhaust · harsh-filter thermal protection', [[25, 18], [83.5, 18], [86, 54], [89, 60]], {
  upDelay: 1, downDelay: 2, hystUp: 0.5, hystDown: 1.5,
});
updateGraph('Top exhaust · CPU contribution to simultaneous load', [[25, 0], [72, 0], [77, 40], [83, 50], [88, 60], [93, 66]], {
  upDelay: 2, downDelay: 2, hystUp: 1.2, hystDown: 1.5,
});
updateGraph('Top exhaust · GPU contribution to simultaneous load', [[25, 0], [70, 0], [75, 38], [82, 46], [88, 54], [94, 66]], {
  upDelay: 2, downDelay: 2, hystUp: 1.2, hystDown: 1.5,
});
updateGraph('B4 top exhaust · GPU edge', [[25, 18], [57, 18], [66, 26], [72, 32], [77, 40], [80, 50], [83, 68]], {
  upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
});
updateGraph('B4 top exhaust · GPU hotspot', [[25, 18], [65, 18], [75, 26], [83, 32], [89, 40], [93, 52], [96, 68]], {
  upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
});
updateGraph('B4 top exhaust · GPU VRAM', [[25, 18], [62, 18], [71, 26], [79, 32], [86, 42], [90, 56], [92, 68]], {
  upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
});
updateGraph('B4 top exhaust · SSD', [[25, 18], [50, 18], [56, 28], [60, 40], [63, 54], [65, 66]], {
  upDelay: 2, downDelay: 2, hystUp: 0.8, hystDown: 1.2,
});
updateGraph('B4 top exhaust · DIMM 1', [[25, 18], [51, 18], [58, 28], [63, 40], [67, 54], [71, 66]], {
  upDelay: 2, downDelay: 2, hystUp: 1, hystDown: 1.2,
});
updateGraph('B4 top exhaust · DIMM 3', [[25, 18], [51, 18], [58, 28], [63, 40], [67, 54], [71, 66]], {
  upDelay: 2, downDelay: 2, hystUp: 1, hystDown: 1.2,
});

// 7. P12 Pro Reverse bottom intake curves (restrained in mid-gaming for low dBA/unfiltered seam draw;
//    flat 20% during pure CPU workloads so CPU->GPU switches never dip and rebound)
updateGraph('P12 Pro Reverse bottom intake · GPU edge', [[25, 20], [60, 20], [68, 25], [74, 32], [79, 41], [82, 58], [84, 80]], {
  upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
});
updateGraph('P12 Pro Reverse bottom intake · GPU hotspot', [[25, 20], [68, 20], [77, 25], [85, 32], [90, 42], [94, 58], [97, 80]], {
  upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
});
updateGraph('P12 Pro Reverse bottom intake · GPU VRAM', [[25, 20], [64, 20], [73, 25], [81, 32], [87, 42], [90, 58], [93, 80]], {
  upDelay: 0, downDelay: 2, hystUp: 0.2, hystDown: 1.5,
});
updateGraph('P12 Pro Reverse bottom intake · CPU assist', [[25, 20], [105, 20]], {
  upDelay: 4, downDelay: 4, hystUp: 1.2, hystDown: 1.5,
});
updateGraph('P12 Pro Reverse bottom intake · SSD assist', [[25, 20], [57, 20], [61, 26], [65, 36]], {
  upDelay: 2, downDelay: 2, hystUp: 1, hystDown: 1.2,
});

// 8. Nautilus RS pump (25.5 dBA at full speed: early 100% ramp for minimum CPU-to-coolant delta)
updateFlat('Nautilus pump · constant floor', 75);
updateGraph('Nautilus pump · CPU boost', [[25, 75], [50, 75], [56, 92], [61, 100]], {
  upDelay: 1, downDelay: 6, hystUp: 1, hystDown: 1.5,
});

// Integrity checks before writing
const names = new Set();
for (const curve of curves) {
  if (names.has(curve.Name)) throw new Error(`Duplicate curve name "${curve.Name}"`);
  names.add(curve.Name);
}
for (const curve of curves) {
  for (const child of curve.SelectedFanCurves ?? []) {
    if (!names.has(child.Name)) throw new Error(`Broken child ref "${child.Name}" in "${curve.Name}"`);
  }
}

fs.mkdirSync(targetDir, { recursive: true });
fs.writeFileSync(targetPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
console.log(`Built ${path.relative(repoRoot, targetPath)} (${curves.length} curves, ${config.FanControl.Controls.length} controls).`);
