# `2.3.0 - extreme` Evaluation Results

Measured with `npx vitest run --config testing/2.3.0-extreme/vitest.eval.config.ts --reporter=verbose` against updated hardware thermal targets (`CPU 95 °C`, `GPU hotspot 110 °C`, `GPU edge 83 °C`, `GPU VRAM 92 °C`, `SSD 70 °C`, `DIMM 85 °C`).

## Full 41-Stage CFD Benchmark Head-to-Head vs `2.2.0-gen2-opt`

| Condition | Profile | Raw Score | Noise-Free | Mean Power | Over-Target | Max Neg Pa | `maxPWM` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `25 °C / 0%` | **`2.3.0 - extreme`** | **81.46 [A]** | **86.15** | 5.28 W | 0.0 s | **0.000** | `100/30/27/42/p100` |
| `25 °C / 0%` | `2.2.0-gen2-opt` | 81.32 [A] | 86.10 | 5.24 W | 0.0 s | 0.000 | `100/26/27/43/p100` |
| `30 °C / 5%` | **`2.3.0 - extreme`** | **79.45 [A]** | **85.26** | **6.94 W** | 0.0 s | **0.000** | **`100/100/100/100/p100`** |
| `30 °C / 5%` | `2.2.0-gen2-opt` | 79.37 [A] | 85.19 | 7.27 W | 0.0 s | 0.019 | `100/26/30/44/p100` |

## Safety, Utilization & Invariants
- **All 5 banks reach `100%` by `95 °C` CPU TjMax (`0` shift):** `{ radiator: 100, top: 100, bottom: 100, aerodeck: 100, pump: 100 }`.
- **128 telemetry-loss masks:** All 128 bitmasks passed safe fallback floors (`unsafeFallbackSec = 0`).
- **Series-intake invariant:** `>= +130 RPM` AeroDeck lead below 100% across all 4 environments × 7 sensors; `0.0 s` `series-fan-interference`.
- **30 °C clean idle floor:** Exact `{ radiator: 20, top: 10, bottom: 5, aerodeck: 8, pump: 0 }`.
