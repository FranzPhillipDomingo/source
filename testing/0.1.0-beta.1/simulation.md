# Simulation & 3D CFD Benchmarks (`0.1.0-beta.1 · profile alpha`)

All offline Fan Control curve invariants ([simulate.mjs](simulate.mjs)), 44×29×19 3D MAC CFD simulations, and V286 `FanControl.Library.dll` checks ([audit-v286.cs](../0.1.0-alpha.4/audit-v286.cs)) pass for `0.1.0-beta.1` (`profile alpha`). **These tables represent modeled controller requests and 3D CFD thermal predictions**, not closed-case live runs. [Profile builder](build-profile.mjs) · [V286 audit output](native-audit.txt)

## 290 s 9-Stage 3D CFD Benchmark (Nominal vs Harsh Stress)

Evaluated with `runBenchmark()` across 9 consecutive dynamic stages (`290 s`, starting from ambient, carrying coolant and hardware thermal state across every workload switch):

| Condition | Profile | Mean score | Over target | Cooling eff. | Notes |
|---|---|---:|---:|---:|---|
| Nominal (`25°C`, `8 mm` gap, `1.0×` drag) | **`0.1.0-beta.1` (`profile alpha`)** | **54.58** | **0.00 s** | **19.30 J/J** | **#1 overall** |
| Nominal (`25°C`) | `main.json` | 53.94 | 0.00 s | 16.28 J/J | Higher baseline fan power |
| Nominal (`25°C`) | `0.1.0-alpha.3` | 53.90 | 0.00 s | 18.34 J/J | Lower GPU bottom authority |
| Nominal (`25°C`) | `0.1.0-alpha.4` | 53.73 | 0.00 s | 16.98 J/J | GPU hotspot runs hotter |
| Harsh stress (`30°C`, `5 mm` gap, `1.8×` filter, `1.5×` hose) | **`0.1.0-beta.1` (`profile alpha`)** | **50.27** | 19.50 s | **14.08 J/J** | **Highest mean score & eff.; 4K hs `80.7°C` vs `84.5°C` `alpha.4`** |
| Harsh stress | `main.json` | 49.94 | 11.25 s | 13.47 J/J | Shortest high-ambient overheat |
| Harsh stress | `0.1.0-alpha.4` | 49.16 | 29.50 s | 13.02 J/J | Slower CPU/GPU ramp under soak |
| Harsh stress | `0.1.0-alpha.3` | 49.16 | 37.50 s | 13.30 J/J | Longest high-ambient overheat |

### Nominal Stage Breakdown (Score / CPU peak / GPU hotspot peak)

| Stage | `0.1.0-beta.1` (`profile alpha`) | `main.json` | `0.1.0-alpha.4` |
|---|---|---|---|
| 1. Warm idle (`20 s`) | **88.4** (`34.6°C / 28.3°C`) | 88.0 (`34.6°C / 28.3°C`) | 88.4 (`34.6°C / 28.3°C`) |
| 2. Light desktop (`25 s`) | 75.2 (`47.5°C / 35.2°C`) | 75.1 (`47.3°C / 35.0°C`) | 75.2 (`47.6°C / 35.2°C`) |
| 3. 1440p gaming (`35 s`) | **55.0** (`62.2°C / 72.4°C`) | 55.1 (`61.7°C / 72.9°C`) | 54.9 (`63.0°C / 75.3°C`) |
| 4. 4K gaming (`35 s`) | **42.1** (`62.2°C / 77.9°C`) | 41.2 (`61.7°C / 78.7°C`) | 40.1 (`63.0°C / 80.8°C`) |
| 5. Combined full load (`40 s`) | **23.6** (`86.4°C / 77.9°C`) | 21.8 (`85.6°C / 78.7°C`) | 23.3 (`86.8°C / 80.8°C`) |
| 6. Cooldown after full load (`30 s`) | 60.9 (`85.8→37.4°C`) | 61.0 (`84.9→37.4°C`) | 55.6 (`85.6→36.4°C`) |
| 7. Sustained CPU (`35 s`) | 30.4 (`86.7°C / 38.5°C`) | 27.9 (`86.1°C / 36.7°C`) | 30.1 (`86.6°C / 37.3°C`) |
| 8. GPU compute (`35 s`) | **52.6** (`86.7→39.5°C / 69.7°C`) | 50.5 (`86.1→38.5°C / 69.5°C`) | 50.4 (`86.6→38.5°C / 70.3°C`) |
| 9. Cooldown after GPU (`35 s`) | 63.1 (`39.6→37.5°C`) | 65.0 (`38.5→36.5°C`) | 65.6 (`38.1→36.0°C`) |

## Steady-State 60-Iteration 3D CFD Presets (`25°C` Room)

| Workload (CPU / GPU W) | Profile | Score | Cooling W | CPU °C | Hotspot °C | VRAM °C | Settled PWM (rad/top/bot/pump/gpu) |
|---|---|---:|---:|---:|---:|---:|---|
| Idle (`22 / 18 W`) | `main.json` | 78.41 | 6.30 | 36.0 | 30.0 | 29.0 | `30.0 / 27.0 / 21.0 / 75.0 / 0.0` |
| Idle (`22 / 18 W`) | `0.1.0-alpha.4` | 78.34 | 5.73 | 36.3 | 30.1 | 29.1 | `24.0 / 24.0 / 18.0 / 75.0 / 0.0` |
| Idle (`22 / 18 W`) | **`0.1.0-beta.1`** | **78.34** | **5.73** | 36.3 | 30.1 | 29.1 | `24.0 / 24.0 / 18.0 / 75.0 / 0.0` |
| Light (`45 / 22 W`) | `0.1.0-alpha.4` | 70.23 | 5.73 | 49.6 | 37.7 | 35.2 | `24.0 / 24.0 / 18.0 / 75.0 / 0.0` |
| Light (`45 / 22 W`) | **`0.1.0-beta.1`** | **70.38** | 6.08 | **49.2** | 37.7 | 35.2 | `28.0 / 28.4 / 18.0 / 75.0 / 0.0` |
| GPU compute (`45 / 225 W`) | `main.json` | 49.47 | 9.80 | 39.2 | 71.1 | 60.1 | `33.2 / 42.9 / 40.8 / 75.0 / 27.8` |
| GPU compute (`45 / 225 W`) | `0.1.0-alpha.4` | 47.57 | 8.24 | 39.5 | 74.0 | 62.9 | `29.4 / 34.8 / 29.0 / 75.0 / 30.7` |
| GPU compute (`45 / 225 W`) | **`0.1.0-beta.1`** | **50.40** | 9.55 | 39.7 | **70.3** | **59.3** | `26.5 / 38.4 / 44.5 / 75.0 / 28.0` |
| Sustained CPU (`145 / 18 W`) | `main.json` | 20.00 | 24.50 | 86.1 | 30.0 | 28.9 | `95.3 / 90.8 / 31.1 / 100.0 / 0.0` |
| Sustained CPU (`145 / 18 W`) | `0.1.0-alpha.4` | 21.34 | 21.03 | 86.7 | 29.9 | 28.8 | `87.0 / 80.5 / 33.5 / 96.2 / 0.0` |
| Sustained CPU (`145 / 18 W`) | **`0.1.0-beta.1`** | **22.09** | **20.01** | **86.6** | 30.7 | 29.7 | `88.4 / 73.5 / 19.9 / 100.0 / 0.0` |
| 1440p gaming (`78 / 235 W`) | `main.json` | 45.91 | 11.04 | 62.1 | 74.1 | 62.0 | `39.8 / 46.8 / 45.1 / 75.0 / 29.6` |
| 1440p gaming (`78 / 235 W`) | `0.1.0-alpha.4` | 44.30 | 9.10 | 63.2 | 76.9 | 64.8 | `32.1 / 39.4 / 32.8 / 75.0 / 32.9` |
| 1440p gaming (`78 / 235 W`) | **`0.1.0-beta.1`** | **46.84** | 10.93 | 62.6 | **73.2** | **61.1** | `36.3 / 42.2 / 48.5 / 75.0 / 30.1` |
| 4K gaming (`65 / 270 W`) | `main.json` | 40.20 | 13.21 | 60.5 | 78.6 | 64.8 | `37.5 / 56.5 / 53.7 / 75.0 / 33.5` |
| 4K gaming (`65 / 270 W`) | `0.1.0-alpha.4` | 39.19 | 11.40 | 60.6 | 80.8 | 67.0 | `36.6 / 46.6 / 38.6 / 75.0 / 42.6` |
| 4K gaming (`65 / 270 W`) | **`0.1.0-beta.1`** | **41.24** | 13.07 | 61.0 | **77.7** | **63.9** | `33.9 / 49.0 / 57.5 / 75.0 / 34.7` |
| Combined (`138 / 255 W`) | `main.json` | 20.07 | 26.72 | 84.9 | 76.9 | 63.8 | `92.1 / 88.7 / 50.3 / 97.1 / 31.3` |
| Combined (`138 / 255 W`) | `0.1.0-alpha.4` | 22.29 | 21.47 | 85.6 | 79.1 | 66.1 | `82.8 / 74.4 / 36.1 / 92.8 / 38.4` |
| Combined (`138 / 255 W`) | **`0.1.0-beta.1`** | **22.32** | 21.48 | **85.6** | **76.3** | **63.2** | `80.3 / 62.4 / 51.7 / 100.0 / 32.4` |

## Reproduce checks

```powershell
node testing/0.1.0-beta.1/build-profile.mjs
node testing/0.1.0-beta.1/simulate.mjs
```

## Controller output comparison (`simulate.mjs` steady PWM %)

| Inputs | `main.json` PWM | `0.1.0-alpha.3` PWM | `0.1.0-alpha.4` PWM | `0.1.0-beta.1` PWM |
| --- | ---: | ---: | ---: | ---: |
| Cold idle (`42°C` CPU) | 30.0 / 27.0 / 21.0 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 |
| Warm idle (`55°C` CPU) | 32.5 / 35.8 / 21.8 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 | 28.9 / 30.7 / 18.0 / 75.0 |
| Light desktop (`62°C` CPU / `52°C` SSD) | 39.7 / 44.2 / 25.7 / 75.0 | 26.0 / 26.7 / 19.1 / 75.0 | 26.4 / 25.0 / 18.6 / 75.0 | 35.0 / 34.4 / 24.3 / 75.0 |
| CPU-heavy gaming (`75°C` CPU / `71°C` hs) | 64.0 / 63.0 / 40.7 / 79.4 | 42.4 / 39.0 / 28.6 / 75.7 | 48.6 / 36.7 / 26.0 / 75.0 | 62.0 / 45.0 / 46.0 / 86.1 |
| GPU compute / 1440p (`58°C` CPU / `79°C` hs) | 35.8 / 57.3 / 54.4 / 75.0 | 28.6 / 41.7 / 39.1 / 75.0 | 34.6 / 43.3 / 36.0 / 75.0 | 35.3 / 51.5 / 64.0 / 75.0 |
| Hot GPU & VRAM (`72°C` CPU / `93°C` hs) | 57.0 / 94.8 / 84.8 / 77.5 | 47.3 / 79.2 / 78.4 / 75.0 | 51.5 / 82.4 / 77.6 / 75.0 | 56.0 / 88.0 / 94.0 / 75.0 |
| Sustained CPU render (`84°C` CPU) | 90.0 / 87.3 / 29.7 / 95.0 | 69.5 / 62.3 / 29.0 / 87.8 | 76.8 / 65.5 / 29.2 / 88.8 | 77.7 / 58.5 / 18.0 / 100.0 |
| Combined (`75°C` CPU / `79°C` hs) | 64.0 / 63.0 / 54.4 / 79.4 | 42.4 / 41.7 / 39.1 / 75.7 | 48.6 / 43.3 / 36.0 / 75.0 | 62.0 / 53.3 / 64.0 / 86.1 |
| SSD transfer (`62°C` SSD) | 36.5 / 85.2 / 38.0 / 75.0 | 45.5 / 73.3 / 38.8 / 75.0 | 44.0 / 67.0 / 36.0 / 75.0 | 53.3 / 79.0 / 33.0 / 75.0 |
| DIMM hot (`66°C` DIMM) | 32.5 / 85.0 / 21.8 / 75.0 | 45.0 / 77.5 / 18.0 / 75.0 | 47.0 / 73.0 / 18.0 / 75.0 | 54.0 / 78.0 / 18.0 / 75.0 |

