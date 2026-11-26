import { expect, it } from 'vitest';
import { BENCHMARK_SUITES, runBenchmark, STANDARD_BENCHMARK_STAGES } from './benchmark';
import { DEFAULT_UNCERTAINTIES, DEFAULT_FAULTS } from './cfdSolver';

it('resets each beta to the same temperature and applies the same dust during stage changes', () => {
  const stages = BENCHMARK_SUITES.environment.stages.map((stage) => ({ ...stage, seconds: 0.25 }));
  const inputs = {
    ambientC: 27, profileId: 'beta2', cpuWatts: 22, gpuWatts: 18, gpuZeroRpm: true,
    uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup: 0.2 }, faults: DEFAULT_FAULTS,
  };
  const profiles = ['beta2', 'profileAlpha'];
  const dustByProfile = new Map<string, number[]>();
  const results = runBenchmark({ inputs, profiles }, ({ profileId, samples }) => {
    if (!samples.length) return;
    const dustSamples = dustByProfile.get(profileId) ?? [];
    dustSamples.push(samples[0].metrics.diagnostics.dustBuildup);
    dustByProfile.set(profileId, dustSamples);
  }, stages);

  for (const result of results) {
    expect(result.readings[0].cpuStartC).toBe(inputs.ambientC);
    expect(dustByProfile.get(result.profileId)).toEqual([0.2, 0.2, 0.55, 0.55]);
  }
  const reversed = runBenchmark({ inputs, profiles: [...profiles].reverse() }, () => {}, stages);
  expect(reversed).toEqual([...results].reverse());
});

it.skipIf(process.env.BETA2_BENCHMARK !== '1')('runs the full beta.2 environment comparison', () => {
  const profiles = ['beta2', 'profileAlpha', 'alpha4', 'alpha3', 'main', 'average', 'basic', 'amateur'];
  for (const [ambientC, dustBuildup] of [[22, 0], [25, 0], [30, 0], [25, 0.55], [30, 0.55], [34, 0.75]]) {
    const results = runBenchmark({
      profiles,
      inputs: { ambientC, profileId: 'beta2', cpuWatts: 22, gpuWatts: 18, gpuZeroRpm: true,
        uncertainties: { ...DEFAULT_UNCERTAINTIES, dustBuildup }, faults: DEFAULT_FAULTS },
    }, () => {}, STANDARD_BENCHMARK_STAGES);
    console.log(JSON.stringify({ ambientC, dustBuildup, results: results.map(
      ({ profileId, averageScore, overTargetSec, noiseMeanDba }) => [profileId, +averageScore.toFixed(2), +overTargetSec.toFixed(2), +noiseMeanDba.toFixed(2)],
    ) }));
  }
}, 7_200_000);
