import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { SOURCE_ROOT } from './build-profile.mjs';

const args = process.argv.slice(2);
const save = args.includes('--save');
const PROFILE_ID = 'stable300ExtremeLite';

const srv = await createServer({
  root: SOURCE_ROOT,
  server: { middlewareMode: true, watch: null, hmr: false },
  resolve: { alias: { '@': path.resolve(SOURCE_ROOT, 'src') } },
  logLevel: 'error',
});

try {
  const fp = await srv.ssrLoadModule('/src/lib/fanProfiles.ts');
  const bm = await srv.ssrLoadModule('/src/lib/physics/benchmark.ts');
  const bh = await srv.ssrLoadModule('/src/lib/benchmarkHistory.ts');
  const cfd = await srv.ssrLoadModule('/src/lib/physics/cfdSolver.ts');

  const profile = fp.getProfile(PROFILE_ID);

  for (const env of [
    { label: '30 °C / 5% dust', ambientC: 30, dustBuildup: 0.05, saveReport: save },
    { label: '25 °C / 0% dust', ambientC: 25, dustBuildup: 0, saveReport: false },
  ]) {
    const inputs = {
      profileId: PROFILE_ID,
      ambientC: env.ambientC,
      cpuWatts: 76,
      gpuWatts: 235,
      gpuZeroRpm: true,
      uncertainties: { ...cfd.DEFAULT_UNCERTAINTIES, dustBuildup: env.dustBuildup },
      faults: cfd.DEFAULT_FAULTS,
    };
    const started = performance.now();
    const results = bm.runBenchmark(
      { profiles: [PROFILE_ID], inputs },
      () => {},
      bm.BENCHMARK_SUITES.full.stages,
    );
    const wallMs = Math.round(performance.now() - started);
    const r = results[0];

    console.log(`\n=== 3.0.0 - extreme lite (${env.label}) ===`);
    console.log(`Score: ${r.averageScore.toFixed(5)} [${r.grade}]`);
    console.log(
      'SubScores:',
      Object.fromEntries(Object.entries(r.subScores).map(([k, v]) => [k, v !== null ? Number(v.toFixed(2)) : null])),
    );
    console.log(
      `Peaks: CPU=${r.peakTemps.cpu.toFixed(1)}C HS=${r.peakTemps.hotspot.toFixed(1)}C Edge=${r.peakTemps.edge.toFixed(1)}C VRAM=${r.peakTemps.vram.toFixed(1)}C SSD=${r.peakTemps.ssd.toFixed(1)}C DIMM=${r.peakTemps.dimm.toFixed(1)}C Cool=${r.peakTemps.coolant.toFixed(1)}C`,
    );
    console.log(
      `Noise: ${r.noiseMeanDba.toFixed(2)} / ${r.noisePeakDba.toFixed(2)} dBA | Dust: ${r.dustIngressMg.toFixed(3)} mg | negPa: ${r.maxNegativePressurePa?.toFixed(3)} | overSec: ${r.overTargetSec.toFixed(2)} | unsafeSec: ${r.unsafeFallbackSec.toFixed(2)} | rev: ${r.rpmReversals} | burst: ${r.maxBurstWasteRpm?.toFixed(0)}`,
    );

    if (env.saveReport) {
      const savedAt = new Date().toISOString();
      const report = bh.buildBenchmarkReport({
        results,
        suiteId: 'full',
        inputs,
        speed: 'instant',
        wallMs,
        fromCache: false,
        profileName: (id) => fp.getProfile(id).label,
        profiles: [profile],
        savedAt,
      });
      const historyDir = path.join(SOURCE_ROOT, 'benchmark-history');
      mkdirSync(historyDir, { recursive: true });
      const safeStamp = savedAt.replace(/[:.]/g, '-').replace(/[^a-zA-Z0-9_-]/g, '');
      const fileName = `${safeStamp}_full.json`;
      const outPath = path.join(historyDir, fileName);
      writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
      console.log(`Saved FDS report -> benchmark-history/${fileName}`);
    }
  }
} finally {
  await srv.close();
}
