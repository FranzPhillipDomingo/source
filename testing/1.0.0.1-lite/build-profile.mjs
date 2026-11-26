import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildStableConfig, REPO_ROOT, validateProfileConfig } from '../1.0.0.1/build-profile.mjs';

const KEEP_CURVES = new Set([
  'CPU · fallback duty',
  'CPU · reading present',
  'CPU · telemetry fallback',
  'Exhaust · CPU telemetry fallback duty',
  'Exhaust · CPU telemetry fallback',
  'GPU · fallback duty',
  'GPU edge · reading present',
  'GPU edge · telemetry fallback',
  'GPU hotspot · reading present',
  'GPU hotspot · telemetry fallback',
  'GPU VRAM · reading present',
  'GPU VRAM · telemetry fallback',
  'GPU · telemetry fallback',
  'SSD · fallback duty',
  'SSD · reading present',
  'SSD · telemetry fallback',
  'Bottom intake · SSD telemetry fallback duty',
  'Bottom intake · SSD telemetry fallback',
  'DIMM 1 · fallback duty',
  'DIMM 1 · reading present',
  'DIMM 1 · telemetry fallback',
  'DIMM 3 · reading present',
  'DIMM 3 · telemetry fallback',
  'RS120 radiator intake · CPU',
  'RS120 radiator intake · harsh-filter thermal protection',
  'RS120 radiator intake · GPU edge assist',
  'RS120 radiator intake · GPU hotspot assist',
  'RS120 radiator intake',
  'B4 top exhaust · CPU',
  'B4 top exhaust · GPU edge',
  'B4 top exhaust · GPU hotspot',
  'B4 top exhaust',
  'P12 Pro Reverse bottom intake · GPU edge',
  'P12 Pro Reverse bottom intake · GPU hotspot',
  'P12 Pro Reverse bottom intake',
  'Nautilus pump · constant floor',
  'Nautilus pump · CPU boost',
  'Nautilus pump',
]);

export function buildStableLiteConfig() {
  const config = buildStableConfig();
  const curves = config.FanControl.FanCurves;
  const byName = new Map(curves.map((c) => [c.Name, c]));

  // Insert shared GPU fallback flat duty before GPU edge · fallback duty so Mix topological order holds.
  const gpuEdgeFlat = byName.get('GPU edge · fallback duty');
  const sharedGpuFlat = structuredClone(gpuEdgeFlat);
  sharedGpuFlat.Name = 'GPU · fallback duty';
  sharedGpuFlat.Percent = 48;
  curves.splice(curves.indexOf(gpuEdgeFlat), 0, sharedGpuFlat);
  byName.set(sharedGpuFlat.Name, sharedGpuFlat);

  for (const sensor of ['GPU edge', 'GPU hotspot', 'GPU VRAM']) {
    byName.get(`${sensor} · telemetry fallback`).SelectedFanCurves[0] = { Name: 'GPU · fallback duty' };
  }
  byName.get('DIMM 3 · telemetry fallback').SelectedFanCurves[0] = { Name: 'DIMM 1 · fallback duty' };

  const setChildren = (mixName, childNames) => {
    byName.get(mixName).SelectedFanCurves = childNames.map((Name) => ({ Name }));
  };

  setChildren('RS120 radiator intake', [
    'RS120 radiator intake · CPU',
    'RS120 radiator intake · harsh-filter thermal protection',
    'RS120 radiator intake · GPU edge assist',
    'RS120 radiator intake · GPU hotspot assist',
    'CPU · telemetry fallback',
  ]);
  setChildren('B4 top exhaust', [
    'B4 top exhaust · CPU',
    'B4 top exhaust · GPU edge',
    'B4 top exhaust · GPU hotspot',
    'Exhaust · CPU telemetry fallback',
    'GPU · telemetry fallback',
    'SSD · telemetry fallback',
    'DIMM 1 · telemetry fallback',
    'DIMM 3 · telemetry fallback',
  ]);
  setChildren('P12 Pro Reverse bottom intake', [
    'P12 Pro Reverse bottom intake · GPU edge',
    'P12 Pro Reverse bottom intake · GPU hotspot',
    'GPU · telemetry fallback',
    'Bottom intake · SSD telemetry fallback',
  ]);
  setChildren('Nautilus pump', [
    'Nautilus pump · constant floor',
    'Nautilus pump · CPU boost',
    'CPU · telemetry fallback',
  ]);

  config.FanControl.FanCurves = curves.filter((c) => KEEP_CURVES.has(c.Name));
  validateProfileConfig(config);
  return config;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = buildStableLiteConfig();
  const targetDir = path.join(REPO_ROOT, 'stable', '1.0.0.1-lite');
  const targetPath = path.join(targetDir, 'fancontrol-b4-matx.json');
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(targetPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  console.log(`Built ${path.relative(REPO_ROOT, targetPath)} (${config.FanControl.FanCurves.length} curves, ${config.FanControl.Controls.length} controls).`);
}
