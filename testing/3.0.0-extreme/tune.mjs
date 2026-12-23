import path from 'node:path';
import { createServer } from 'vite';
import { SOURCE_ROOT, writeExtreme300Bundle } from './build-profile.mjs';

const args = process.argv.slice(2);
const ambientC = args.includes('--25') ? 25 : 30;
const dustBuildup = args.includes('--25') ? 0 : 0.05;

if (args.includes('--write')) {
  writeExtreme300Bundle();
}

const srv = await createServer({
  root: SOURCE_ROOT,
  server: { middlewareMode: true, watch: null },
  resolve: { alias: { '@': path.resolve(SOURCE_ROOT, 'src') } },
  logLevel: 'error',
});

try {
  const bm = await srv.ssrLoadModule('/src/lib/physics/benchmark.ts');
  const cfd = await srv.ssrLoadModule('/src/lib/physics/cfdSolver.ts');

  const r = bm.runBenchmark(
    {
      profiles: ['stable300Extreme'],
      inputs: {
        profileId: 'stable300Extreme',
        ambientC,
        cpuWatts: 76,
        gpuWatts: 235,
        gpuZeroRpm: true,
        uncertainties: { ...cfd.DEFAULT_UNCERTAINTIES, dustBuildup },
        faults: cfd.DEFAULT_FAULTS,
      },
    },
    () => {},
    bm.BENCHMARK_SUITES.full.stages,
  )[0];

  console.log(`\n=== 3.0.0 - extreme (${ambientC}C / ${Math.round(dustBuildup * 100)}% dust) ===`);
  console.log(`Score: ${r.averageScore.toFixed(5)} [${r.grade}]`);
  console.log(
    'SubScores:',
    Object.fromEntries(Object.entries(r.subScores).map(([k, v]) => [k, v !== null ? Number(v.toFixed(2)) : null])),
  );
  console.log(
    'Peaks:',
    Object.fromEntries(Object.entries(r.peakTemps).map(([k, v]) => [k, Number(v.toFixed(1))])),
  );
  console.log(
    `Noise: ${r.noiseMeanDba.toFixed(2)} / ${r.noisePeakDba.toFixed(2)} dBA | negPa: ${r.maxNegativePressurePa?.toFixed(3)} | overSec: ${r.overTargetSec.toFixed(2)} | rev: ${r.rpmReversals} | burst: ${r.maxBurstWasteRpm?.toFixed(0)}`,
  );
  console.log(
    'Findings:',
    r.badFindings.map((f) => `${f.severity}:${f.id}(${f.label})`),
  );

  const scenarios = bm.partitionBenchmarkScenarios(bm.BENCHMARK_SUITES.full.stages);
  for (const sc of scenarios) {
    const sum = bm.summarizeScenarioScore(r.readings, bm.BENCHMARK_SUITES.full.stages, sc.indices);
    console.log(`  ${sc.label.padEnd(20)} ${sum.score.toFixed(2)} [${sum.grade}]`);
  }

  console.log('Worst 10 stages:');
  r.readings
    .map((rd, i) => ({
      i: i + 1,
      lbl: bm.BENCHMARK_SUITES.full.stages[i].label || bm.BENCHMARK_SUITES.full.stages[i].workload,
      score: rd.score,
      cpu: rd.cpuPeakC,
      hs: rd.hotspotPeakC,
      ssd: rd.ssdPeakC,
      cool: rd.coolantPeakC,
      dba: rd.noiseMeanDba,
      pk: rd.noisePeakDba,
      neg: rd.maxNegativePressurePa,
      iss: rd.issues.map((x) => x.id).join(','),
    }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 10)
    .forEach((x) =>
      console.log(
        `  ${String(x.i).padStart(2)} ${x.lbl.padEnd(36)} ${x.score.toFixed(2)} cpu=${x.cpu.toFixed(1)} hs=${x.hs.toFixed(1)} ssd=${x.ssd.toFixed(1)} cool=${x.cool.toFixed(1)} dba=${x.dba.toFixed(1)}(${x.pk.toFixed(1)}) neg=${x.neg.toFixed(2)} ${x.iss}`,
      ),
    );
} finally {
  await srv.close();
}
