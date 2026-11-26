# Beta.2 verification

The **Room warming and dust** suite runs the same 4K gaming load at the starting conditions, at +5 °C, then at the warmer temperature with at least 55% modeled dust buildup. A combined CPU/GPU load follows. Each profile starts at the same temperature and carries its thermal state across the stages. The benchmark uses the same CFD solver, workloads, scoring, and ranking rules for every profile.

## Workbench runs with all nine profiles

| Conditions | Beta.2 rank | Beta.1 rank | Beta.2 score | Beta.1 score | Beta.2 over target | Beta.1 over target |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 25 → 30 °C, 0 → 55% dust | 2 | 6 | 52.45 | 51.67 | 25.69 s | 31.75 s |
| 28 → 33 °C, 20 → 55% dust | 2 | 4 | 49.49 | 49.17 | 32.68 s | 34.39 s |
| 22 °C, 0% dust, standard workloads | 1 (tie) | 1 (tie) | 78.54 | 78.13 | 0 s | 0 s |

The ranking prioritizes thermal overruns ahead of mean score. The Amateur curve spent the least time over target in both warming runs and ranked first.

## Gaming stages in the warming runs

| Starting conditions | Profile | Starting 4K score | Warm-room 4K score | Warm-room 4K score at 55% dust |
| --- | --- | ---: | ---: | ---: |
| 25 °C, 0% dust | Beta.2 | 80.65 | 73.25 | 63.39 |
| 25 °C, 0% dust | Beta.1 | 79.84 | 71.33 | 62.87 |
| 28 °C, 20% dust | Beta.2 | 78.69 | 67.35 | 58.99 |
| 28 °C, 20% dust | Beta.1 | 77.77 | 66.17 | 59.75 |

Both betas exceeded the 90 °C CPU target during the combined stage. Beta.2 and beta.1 peaked at 90.72 °C and 91.22 °C in the 30 °C room, and 93.64 °C and 93.83 °C in the 33 °C room. These are modeled results.

## Checks

- Browser verification covered selecting both betas, changing the room and dust sliders, running the benchmark in workers, and exporting the per-stage conditions with the results.
- Offline Fan Control validation loaded the nominal JSON and a 30 °C, 55% dust preset with the installed `FanControl.Library.dll`. Both reproduced the expected duty commands. The warm preset retained the 100% CPU emergency commands and all-sensor-loss fallback.
- `npm test`, `npm run typecheck`, and `npm run build` passed. The six-condition offline sweep can also be run with `$env:BETA2_BENCHMARK = '1'` and `npm test -- src/lib/physics/beta2-benchmark.test.ts`.
