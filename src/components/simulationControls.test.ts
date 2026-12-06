import { describe, expect, it } from 'vitest';
import { BENCHMARK_SUITES, benchmarkStageEnvironment } from '@/lib/physics/benchmark';
import { DEFAULT_UNCERTAINTIES } from '@/lib/physics/cfdSolver';
import { BENCHMARK_ROOM_TEMPERATURE_PRESETS, DEFAULT_BENCHMARK_CONDITIONS } from './simulationControls';

describe('benchmark default conditions', () => {
  it('defaults to tropical daytime (30 C) and 5% dust while keeping live defaults clean', () => {
    const tropicalDaytime = BENCHMARK_ROOM_TEMPERATURE_PRESETS.find((preset) => /tropical daytime/i.test(preset.label));
    expect(tropicalDaytime?.ambientC).toBe(30);
    expect(DEFAULT_BENCHMARK_CONDITIONS.ambientC).toBe(tropicalDaytime?.ambientC);
    expect(DEFAULT_BENCHMARK_CONDITIONS.uncertainties.dustBuildup).toBe(0.05);
    expect(DEFAULT_UNCERTAINTIES.dustBuildup).toBe(0);
  });

  it('applies tropical daytime and 5% dust to nominal benchmark stages and preserves stress overrides', () => {
    const [nominal] = BENCHMARK_SUITES.environment.stages;
    const stress = BENCHMARK_SUITES.environment.stages[2];
    expect(benchmarkStageEnvironment(DEFAULT_BENCHMARK_CONDITIONS, nominal)).toEqual({
      ambientC: 30,
      dustBuildup: 0.05,
    });
    expect(benchmarkStageEnvironment(DEFAULT_BENCHMARK_CONDITIONS, stress)).toEqual({
      ambientC: 35,
      dustBuildup: 0.55,
    });
  });
});
