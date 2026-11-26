import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildProfile as buildBeta1 } from '../0.1.0-beta.1/build-profile.mjs';
import { beta2CurveShift } from '../../beta/0.1.0-beta.2/environment.mjs';

export const profilePath = fileURLToPath(new URL('../../beta/0.1.0-beta.2/fancontrol-b4-matx.json', import.meta.url));

export function buildProfile(environment = { ambientC: 25, dustBuildup: 0 }) {
  const profile = buildBeta1();
  const curves = new Map(profile.FanControl.FanCurves.map((curve) => [curve.Name, curve]));
  const setPoints = (name, points) => {
    const graph = curves.get(name);
    if (!graph?.Points) throw new Error(`Missing graph ${name}`);
    graph.Points = points.map((point) => point.join(','));
  };

  // Cool the CPU through the radiator and pump before the high-temperature hold trips.
  setPoints('RS120 radiator intake · CPU', [
    [25, 24], [43, 24], [49, 28], [56, 32], [62, 40], [66, 48],
    [72, 61], [78, 76], [83, 90], [86, 96], [87.5, 100],
  ]);
  setPoints('RS120 radiator intake · harsh-filter thermal protection', [[25, 24], [83.8, 24], [85.1, 89], [86.5, 100]]);
  setPoints('Nautilus pump · CPU boost', [[25, 75], [70, 75], [74, 90], [78, 100]]);

  // Favor the filtered side intake over high exhaust duty on CPU-only loads.
  setPoints('B4 top exhaust · CPU', [
    [25, 24], [42, 24], [48, 28], [55, 30.5], [63, 34],
    [71, 39], [78, 45], [83, 52], [86.2, 64], [87.5, 96], [89, 100],
  ]);

  // Share GPU cooling with the side intake so the louder bottom bank needs less duty
  // at moderate temperatures. Keep the high-temperature points and holds available.
  setPoints('RS120 radiator intake · GPU edge assist', [
    [25, 24], [52, 24], [60, 31], [66, 40], [72, 48], [78, 54], [83, 60],
  ]);
  setPoints('RS120 radiator intake · GPU hotspot assist', [
    [25, 24], [59, 24], [67, 31], [75, 41], [81, 49], [89, 56], [97, 65],
  ]);
  setPoints('B4 top exhaust · GPU edge', [
    [25, 24], [43, 24], [51, 28], [58, 33], [65, 40], [70, 48], [75, 62], [80, 81], [83, 100],
  ]);
  setPoints('B4 top exhaust · GPU hotspot', [
    [25, 24], [54, 24], [63, 28], [71, 35], [78, 44], [84, 54], [89, 66], [94, 85], [97, 100],
  ]);
  setPoints('B4 top exhaust · GPU VRAM', [
    [25, 24], [52, 24], [60, 28], [68, 35], [76, 45], [82, 55], [88, 71], [92, 100],
  ]);
  setPoints('P12 Pro Reverse bottom intake · GPU edge', [
    [25, 18], [49, 18], [56, 27], [62, 40], [68, 55], [73, 68], [78, 85], [83, 100],
  ]);
  setPoints('P12 Pro Reverse bottom intake · GPU hotspot', [
    [25, 18], [58, 18], [66, 29], [73, 40], [80, 54], [86, 68], [91, 84], [97, 100],
  ]);
  setPoints('P12 Pro Reverse bottom intake · GPU VRAM', [
    [25, 18], [55, 18], [63, 29], [70, 42], [77, 55], [84, 70], [88, 84], [92, 100],
  ]);

  for (const curve of curves.values()) {
    const shift = beta2CurveShift(curve.Name, environment);
    if (!shift) continue;

    curve.Points = curve.Points.map((point) => {
      const [temperature, duty] = point.split(',');
      return `${Number((Number(temperature) - shift).toFixed(6))},${duty}`;
    });
  }

  return profile;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(dirname(profilePath), { recursive: true });
  const args = process.argv.slice(2);
  if (args.length === 0) {
    writeFileSync(profilePath, JSON.stringify(buildProfile(), null, 2) + '\n');
  } else {
    const [room, dust, destination] = args;
    const ambientC = Number(room);
    const dustPercent = Number(dust);
    if (args.length !== 3 || !room.trim() || !dust.trim() || !destination.trim() ||
      !Number.isFinite(ambientC) ||
      !Number.isFinite(dustPercent) || dustPercent < 0 || dustPercent > 100) {
      throw new Error('Usage: node build-profile.mjs <room °C> <dust 0–100%> <output.json>');
    }
    const profile = buildProfile({ ambientC, dustBuildup: dustPercent / 100 });
    writeFileSync(resolve(destination), JSON.stringify(profile, null, 2) + '\n', { flag: 'wx' });
  }
}
