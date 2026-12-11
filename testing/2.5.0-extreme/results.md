# `2.5.0 - extreme` Evaluation Results

Measured with `npx vitest run --config testing/2.5.0-extreme/vitest.eval.config.ts --reporter=verbose` (`5/5 passed`).

## Full 41-Stage CFD Benchmark Head-to-Head

### `25 °C / 0%` Dust
| Profile | Raw Score | Noise-Free | Mean Power | Over-Target | Max Neg Pa | `maxPWM` (`R/T/B/AD/P`) | Findings |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **`2.5.0 - extreme`** | **81.38 [A]** | **86.13** | **5.26 W** | **0.0 s** | **0.000** | `100/62/28/46/p100` | `high-noise` |
| `2.5.0 - extreme cooling` | 54.72 [C] | 76.21 | 50.38 W | **0.0 s** | 0.232 (faults) | `100/100/100/100/p100` | `high-noise,idle-fallback-leak,dust-ingress,fan-backflow` |
| `2.3.0 - extreme` | 81.46 [A] | 86.15 | 5.28 W | 0.0 s | 0.000 | `100/30/27/42/p100` | `high-noise` |
| `2.2.0-gen2-opt` | 81.32 [A] | 86.10 | 5.24 W | 0.0 s | 0.000 | `100/26/27/43/p100` | `high-noise,fan-backflow,stagnant-hot` |

### `30 °C / 5%` Dust
| Profile | Raw Score | Noise-Free | Mean Power | Over-Target | Max Neg Pa | `maxPWM` (`R/T/B/AD/P`) | Findings |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **`2.5.0 - extreme`** | **78.77 [A]** | **84.97** | 7.33 W | **0.0 s** | **0.000** | **`100/100/100/100/p100`** | `high-noise,low-margin` |
| `2.5.0 - extreme cooling` | 53.97 [C] | 75.31 | 50.47 W | **0.0 s** | 0.265 (faults) | `100/100/100/100/p100` | `high-noise,idle-fallback-leak,low-margin,dust-ingress,fan-backflow` |
| `2.3.0 - extreme` | 79.45 [A] | 85.26 | 6.94 W | 0.0 s | 0.000 | `100/100/100/100/p100` | `high-noise,low-margin` |
| `2.2.0-gen2-opt` | 79.37 [A] | 85.19 | 7.27 W | 0.0 s | 0.019 | `100/26/30/44/p100` | `high-noise,low-margin,fan-backflow,stagnant-hot` |

## Peak Temperatures Comparison (`2.5.0 - extreme cooling` vs `2.5.0 - extreme`, 41-Stage Full Suite)

| Condition | Profile | CPU | GPU Hotspot | GPU Edge | GPU VRAM | SSD | DIMM | Coolant | Case Air | Case Shell |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `25 °C / 0%` | **`2.5.0 - extreme cooling`** | **88.3 °C** | **76.9 °C** | **61.2 °C** | **63.0 °C** | **45.6 °C** | **39.8 °C** | **37.8 °C** | **31.8 °C** | **28.9 °C** |
| `25 °C / 0%` | `2.5.0 - extreme` | 88.7 °C | 84.5 °C | 68.8 °C | 70.7 °C | 58.8 °C | 50.2 °C | 39.1 °C | 33.0 °C | 29.3 °C |
| `30 °C / 5%` | **`2.5.0 - extreme cooling`** | **93.3 °C** | **81.5 °C** | **65.9 °C** | **67.7 °C** | **50.7 °C** | **44.8 °C** | **42.9 °C** | **36.8 °C** | **33.9 °C** |
| `30 °C / 5%` | `2.5.0 - extreme` | 93.5 °C | 86.4 °C | 70.7 °C | 72.6 °C | 59.9 °C | 50.9 °C | 43.0 °C | 37.5 °C | 34.1 °C |

## Safety, Utilization & Invariants
- **50/50 RPM split:** All 21 active cooling curves hit `50.0% ± 0.6%` max RPM at `T_mid = (T_start + T_max)/2` and `75.0% ± 0.6%` max RPM at `T_q3 = (T_mid + T_max)/2` (`100%` active ceilings within real hardware limits).
- **128 telemetry-loss masks:** All 128 bitmasks passed safe fallback floors (`unsafeFallbackSec = 0`).
- **Series-intake invariant:** `>= +125 RPM` AeroDeck lead below `100%` across all 4 environments × 7 sensors; `0.0 s` `series-fan-interference`.
- **30 °C clean idle floor:** Exact `{ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 0 }`.
- **32 °C burst & cooldown:** `maxBurstDelta < 150 RPM`, `maxPumpDelta < 50 RPM`, `idle-fallback-leak = false`.
- **Zero airflow/pressure faults:** `0` `fan-backflow`, `0` `stagnant-hot`, `0` `dust-ingress`, `0` `fan-hunting`, `0.000 Pa` negative pressure across both 41-stage suites and all 12 steady-state workloads.
