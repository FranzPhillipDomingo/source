# 1.5.0-aerodeck & 1.5.0-lite-aerodeck Swapped-Radiator Evaluation Results (Target ≥ 65)

## Root Cause Diagnosis & Hardware Re-Mounting

In the `30 °C` room (`5%` dust) 36-stage full diagnostic report (`benchmark-history/2026-12-01T13-37-53-489Z_full.json`), `1.1.5-aerodeck` scored `59.71 [F]` (`overTargetSec = 350.4 s`) and `1.1.5-lite-aerodeck` scored `59.78 [F]` (`overTargetSec = 350.8 s`). Even with `radiator = 100%`, `pump = 100%`, and `top = 100%`, `Corsair RS120` (`2,096 RPM`, `4.15 mmH₂O`) on the side radiator physically equilibrated at `91.11 °C` on a `142 W` CPU load at `30 °C` (`5%` dust).

Swapping the already-owned fans—**`3 × ARCTIC P12 Pro PST CO` (`600–3,000 RPM`, `6.9 mmH₂O`) onto the side 360 mm radiator (`control/0`)** and **`3 × Corsair RS120` (`425–2,096 RPM`, `4.15 mmH₂O`) onto the Vertical AeroDeck (`control/3`)**—overcomes the radiator static-pressure limit with **zero new fan purchases**, clearing `>= 65.0` cleanly on both the `30 °C` full diagnostic and every `25 °C` focused suite.

- **Radiator Calibration (`P12 Pro PST CO`):** `10%` floor (`650 RPM`), full `100%` CPU telemetry fallback, `24%` (`45 s`) post-load cooldown trigger, and recalibrated sub-curves (`radCpu`, `radHarshFilter`, `radGpuEdge/Hotspot/Vram`, `radSsd`, `radDimm`) across all `79` (`1.5.0-aerodeck`) / `45` (`1.5.0-lite-aerodeck`) curves.
- **Series Intake Coordination (`Corsair RS120` → `ARCTIC P12 Pro Reverse`):** Keeps `aerodeck` at `32%` idle (`670 RPM`, safely above `RS120`'s `20%` spin floor) leading `bottom` at `8%` (`556 RPM`), scaling `+114` to `+379 RPM` ahead of inner `P12 Pro Reverse` (`<= 60%`) across all workloads.

## Steady-State Series Coordination (28s Equilibration, 25 °C Room)

Command: `npx vitest run --config testing/aerodeck-1.5.0/vitest.eval.config.ts`

| Workload | Profile | CPU (°C) | HS (°C) | Noise (dBA) | Plenum (Pa) | Rad RPM | Bot RPM | AD RPM | Lead (AD−Bot) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `idle` (22W / 18W) | `1.5.0-aerodeck` | 53.8 | 29.2 | 26.6 | 0.66 | 701 | 556 | 670 | **`+114`** |
| `light` (48W / 45W) | `1.5.0-aerodeck` | 59.9 | 35.2 | 27.2 | 0.55 | 830 | 556 | 670 | **`+114`** |
| `valorant` (55W / 75W) | `1.5.0-aerodeck` | 58.3 | 41.8 | 26.9 | 0.57 | 776 | 556 | 670 | **`+114`** |
| `dota2` (65W / 110W) | `1.5.0-aerodeck` | 60.4 | 49.7 | 27.3 | 0.58 | 843 | 556 | 670 | **`+114`** |
| `tarkov` (80W / 165W) | `1.5.0-aerodeck` | 63.4 | 59.8 | 29.0 | 0.32 | 964 | 556 | 670 | **`+114`** |
| `gaming` (76W / 235W) | `1.5.0-aerodeck` | 62.7 | 72.3 | 30.3 | 0.60 | 927 | 556 | 877 | **`+321`** |
| `gaming4k` (72W / 270W) | `1.5.0-aerodeck` | 61.9 | 78.0 | 32.6 | 0.80 | 990 | 657 | 1036 | **`+379`** |
| `combined` (138W / 255W) | `1.5.0-aerodeck` | 82.9 | 76.2 | 43.8 | 0.83 | 2734 | 617 | 984 | **`+367`** |

## Full Benchmark (`30 °C` Room, `5%` Dust — 36 Stages)

| Profile | Score | Grade | Over-Target | Thermal | Soak | Acoustic | Airflow | Stability | Fault Res | Dust Res | Mean dBA | CPU / HS / SSD Max |
|---|---:|:---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `1.1.5-aerodeck` (baseline report) | 59.71 | F | 350.4 s | 64.2 | 89.0 | 51.9 | 97.8 | 96.2 | 52.8 | 22.8 | 34.9 | 95.2 / 88.4 / 60.4 °C |
| **`1.5.0-aerodeck`** | **70.00** | F | **54.0 s** | 66.9 | 89.6 | 48.9 | 98.7 | 96.2 | 56.3 | 22.8 | 35.2 | 94.1 / 87.2 / 59.9 °C |
| **`1.5.0-lite-aerodeck`** | **69.98** | F | **52.1 s** | 67.1 | 89.8 | 48.2 | 98.7 | 96.2 | 56.9 | 22.9 | 35.5 | 94.1 / 87.2 / 60.5 °C |

## Focused Suite Benchmarks (`25 °C` Room — Every Suite ≥ 65.0)

| Suite | `1.5.0-aerodeck` | `1.5.0-lite-aerodeck` | `1.1.5-aerodeck` | `1.1.5-lite-aerodeck` | Notes |
|---|---|---|---|---|---|
| `standard` | **76.64** `[A]` | **76.67** `[A]` | 78.63 `[A]` | 78.66 `[A]` | `CPUmax 85.0 vs 85.6 °C`, `HSmax 81.3 vs 83.4 °C` |
| `gaming1080p` | **84.03** `[S]` `#1` | **83.88** `[A]` | 83.95 `[A]` | 83.94 `[A]` | **Grade `S`**, `Air 99.4`, `HSmax 66.2 °C` |
| `gamingMarathon` | **77.28** `[A]` | **77.63** `[A]` `#1` | 76.14 `[A]` | 76.50 `[A]` | `+1.1` points over `1.1.5`, `32.1–32.6 dBA` |
| `gamingMarathon1080p` | **81.09** `[A]` | **81.07** `[A]` | 81.26 `[A]` | 80.92 `[A]` | **`0` findings** on both; Lite `SSDmax 59.2 °C` |
| `environment` | **69.16** `[B]` | **69.17** `[B]` `#1` | 61.71 `[D]` | 61.65 `[D]` | Eliminates `8.89–9.05 s` over-target (`CPU 89.1` vs `90.3 °C`) |
| `stress` | **70.46** `[B]` | **70.47** `[B]` | 73.92 `[B]` | 74.04 `[A]` | `0.00 s` over-target, `CPU 86.8–86.9 °C` |
