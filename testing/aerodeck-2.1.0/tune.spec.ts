import { describe, expect, it } from 'vitest';
import { GET as listProfiles } from '@/app/api/profiles/route';
import { registerProfiles, type ProfileDefinition } from '@/lib/fanProfiles';
import { BENCHMARK_SUITES, runBenchmark, type BenchmarkSuiteId } from '@/lib/physics/benchmark';
import { DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES } from '@/lib/physics/cfdSolver';

const AMBIENT_C = Number(process.env.TUNE_AMBIENT ?? 25);
const DUST = Number(process.env.TUNE_DUST ?? 0);
const SUITE = (process.env.TUNE_SUITE ?? 'full') as BenchmarkSuiteId;
const PROFILES = (process.env.TUNE_PROFILES ?? 'stable210Aerodeck,stable210LiteAerodeck,stable200Aerodeck').split(',');
const TARGET = Number(process.env.TUNE_TARGET ?? 80);

async function loadRegisteredProfiles() {
  const { profiles } = (await (await listProfiles()).json()) as { profiles: ProfileDefinition[] };
  registerProfiles(profiles);
  return profiles;
}

describe('tune 2.1.0 aerodeck', { timeout: 900000 }, () => {
  it('benchmarks the selected profiles', async () => {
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
      console.log(`\n### ${res.profileId}  ${AMBIENT_C}C ${Math.round(DUST * 100)}% dust  ${SUITE}  score=${res.averageScore.toFixed(2)} [${res.grade}]  over=${res.overTargetSec.toFixed(1)}s noise=${res.noiseMeanDba.toFixed(1)}/${res.noisePeakDba.toFixed(1)}dBA`);
      console.log('subscores', JSON.stringify(res.subScores, (_k, v) => typeof v === 'number' ? Number(v.toFixed(2)) : v));
      console.log('idx | label | category | score | therm | soak | acous | airfl | stab | cpuC | hsC | ssdC | noise | overS');
      res.readings.forEach((r, i) => {
        const s = stages[i];
        console.log([
          i,
          s.label ?? s.workload,
          s.category ?? '-',
          r.score.toFixed(2),
          r.subScores.thermal.toFixed(1),
          r.subScores.heatSoak.toFixed(1),
          r.subScores.acousticPower.toFixed(1),
          r.subScores.airflowDust.toFixed(1),
          r.subScores.stability.toFixed(1),
          r.cpuPeakC.toFixed(1),
          r.hotspotPeakC.toFixed(1),
          r.ssdPeakC.toFixed(1),
          r.noiseMeanDba.toFixed(1),
          r.overTargetSec.toFixed(1),
        ].join(' | '));
      });
    }

    console.log(`\nTUNE_RESULT ${results.map((r) => `${r.profileId}=${r.averageScore.toFixed(2)}`).join(' ')} target=${TARGET}`);
    expect(results.length).toBe(PROFILES.length);
  });
});
