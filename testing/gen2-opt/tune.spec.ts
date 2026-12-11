import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import { registerProfiles, type ProfileDefinition } from '@/lib/fanProfiles';
import {
  BENCHMARK_SUITES,
  runBenchmark,
  type BenchmarkSuiteId,
} from '@/lib/physics/benchmark';
import { DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES } from '@/lib/physics/cfdSolver';
import { noiseFreeReadingScore, noiseFreeSuiteSummary } from './scorer';

const AMBIENT_C = Number(process.env.TUNE_AMBIENT ?? 25);
const DUST = Number(process.env.TUNE_DUST ?? 0);
const SUITE = (process.env.TUNE_SUITE ?? 'full') as BenchmarkSuiteId;
const PROFILES = (process.env.TUNE_PROFILES ?? 'stable220Gen2Opt,stable202Gen2Opt,stable200Aerodeck').split(',');

async function loadRegisteredProfiles() {
  const { profiles } = (await (await listProfiles()).json()) as { profiles: ProfileDefinition[] };
  registerProfiles(profiles);
  return profiles;
}

describe('tune 2.0.2-gen2-opt noise-free PFPS objective', { timeout: 900000 }, () => {
  it('benchmarks and prints stage-by-stage noise-free and unmodified scores', async () => {
    await loadRegisteredProfiles();
    const stages = BENCHMARK_SUITES[SUITE].stages;
    const results = runBenchmark(
      {
        inputs: {
          profileId: PROFILES[0],
          ambientC: AMBIENT_C,
          cpuWatts: 76,
          gpuWatts: 235,
          gpuZeroRpm: true,
          uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: DUST },
          faults: DEFAULT_FAULTS,
        },
        profiles: PROFILES,
        suiteId: SUITE,
      },
      () => {},
      stages,
    );

    for (const res of results) {
      const nf = noiseFreeSuiteSummary(res.readings, stages);
      console.log(
        `\n### ${res.profileId} (${AMBIENT_C}C, ${Math.round(DUST * 100)}% dust, ${SUITE}) | NF=${nf.weightedScore.toFixed(2)} (th=${nf.thermal.toFixed(1)}, af=${nf.airflowDust.toFixed(1)}, meanW=${nf.meanPowerW.toFixed(2)}) | Raw=${res.averageScore.toFixed(2)} [${res.grade}] over=${res.overTargetSec.toFixed(1)}s ssdMax=${res.peakTemps.ssd.toFixed(1)}C cpuMax=${res.peakTemps.cpu.toFixed(1)}C negPa=${res.maxNegativePressurePa?.toFixed(2)}`,
      );
      if (res.profileId === 'stable202Gen2Opt' || process.env.TUNE_DETAIL === '1') {
        console.log('idx | label | nf | raw | th | soak | airfl | stab | meanW | noise | cpuC | hsC | ssdC | negPa | overS');
        res.readings.forEach((r, i) => {
          const s = stages[i];
          const meanW = r.coolingJ / Math.max(1e-6, s.seconds);
          console.log(
            [
              i,
              s.label ?? s.workload,
              noiseFreeReadingScore(r, s).toFixed(1),
              r.score.toFixed(1),
              r.subScores.thermal.toFixed(1),
              r.subScores.heatSoak.toFixed(1),
              r.subScores.airflowDust.toFixed(1),
              r.subScores.stability.toFixed(1),
              meanW.toFixed(2),
              r.noiseMeanDba.toFixed(1),
              r.cpuPeakC.toFixed(1),
              r.hotspotPeakC.toFixed(1),
              r.ssdPeakC.toFixed(1),
              r.maxNegativePressurePa.toFixed(4),
              r.overTargetSec.toFixed(1),
            ].join(' | '),
          );
        });
      }
    }

    if (process.env.TUNE_DUMP) writeFileSync(process.env.TUNE_DUMP, JSON.stringify(results));
    expect(results.length).toBe(PROFILES.length);
  });
});
