# 1.1.5-aerodeck & 1.1.5-lite-aerodeck Series-Intake Calibration & Benchmark Results

## Scope & Hardware Alignment

1. **Vertical AeroDeck 3D / CFD Chassis Alignment (`isVertical` in `B4-mATX`):**
   - Scaled the AeroDeck external shell height (`407 × 400 / 420 = 387.6 mm`) top-flush with the vertical chassis (`y = 12.381..400 mm`), leaving a `5 mm` lower lip (`12.381..17.381`), unscaled `3 × 120 mm` fans centered at `y = [77.381, 197.381, 317.381] mm` (`+32.381 mm` staggered above the inner front `BOTTOM_FAN_CENTERS = [45, 165, 285]`), and the relocated roof I/O housing at `y = 377.381..400 mm`.
   - Added porous inner front mesh cells (`CELL_POROUS_MESH`) above `y = 345 mm` in `cfdSolver.ts` so the staggered top AeroDeck fan exhausts naturally into the upper chamber while keeping the sealed front plenum coupled.
   - Aligned the `'aerodeck'` probe in `TemperatureProbe.tsx` to `AERODECK_FAN_CENTERS[1]`.

2. **Dual-Stage Series Intake Coordination (`control/3` AeroDeck -> `control/2` Inner Front):**
   - Registered `ARCTIC P12 Pro Reverse` (`arcticP12ProReverse`, `500–3,000 RPM`, `4.5 mmH₂O`, `73 CFM`, `0.40 A`) on `control/2` behind the outer `ARCTIC P12 Pro PST CO` (`arcticP12ProPstCo`, `600–3,000 RPM`, `6.9 mmH₂O`, `77 CFM`, `0.33 A`) on `control/3`.
   - Calibrated `aerodeck` floor (`13%`, `733 RPM`) ahead of `bottom` (`10%`, `594 RPM`), maintaining a `+139` to `+245 RPM` upstream lead across all workloads to keep the plenum pressurized, prevent filter starvation and beat resonance, and absorb dust fouling ahead of the inner stage (`room: 0.30, dust: 5.5` on GPU curves).
   - Preserved `bottomCpuAssist` and `aerodeckCpuAssist` flat below `87 °C` CPU so CPU-heavy workloads do not over-pressurize the side RS120 radiator.
   - Added gentle RS120 (`61.5 °C → 42%`) and top exhaust (`64 °C → 19%`) mid-band cooling in `1.1.5-lite-aerodeck` (`45` curves, no dedicated SSD/DIMM sub-curves) to hold `M2A_CPU` SSD peaks under `61 °C` in `gamingMarathon1080p`.

## Steady-State Series Coordination (28s Equilibration, 25 °C Room)

Command: `npx vitest run --config testing/aerodeck-1.1.5/vitest.eval.config.ts`

| Workload | Profile | CPU (°C) | HS (°C) | SSD (°C) | Noise (dBA) | Plenum (Pa) | Bot Flow (CFM) | AD Flow (CFM) | Bot RPM | AD RPM | Lead (AD−Bot) | PWM (R/T/B/AD) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `idle` (22W / 18W) | `1.1.0-aerodeck` | 53.9 | 29.1 | 30.5 | 26.4 | 0.75 | 39.2 | 45.3 | 665 | 650 | `-15` | `28/13/14/10` |
| `idle` (22W / 18W) | **`1.1.5-aerodeck`** | 53.9 | 29.2 | 30.5 | 26.5 | 0.71 | 37.7 | 50.4 | 594 | 733 | **`+139`** | `28/13/10/13` |
| `light` (48W / 45W) | `1.1.0-aerodeck` | 60.2 | 35.2 | 30.6 | 26.6 | 0.52 | 41.6 | 47.2 | 665 | 650 | `-15` | `32/13/14/10` |
| `light` (48W / 45W) | **`1.1.5-aerodeck`** | 60.2 | 35.2 | 30.6 | 26.8 | 0.52 | 39.6 | 52.6 | 594 | 733 | **`+139`** | `32/13/10/13` |
| `light` (48W / 45W) | **`1.1.5-lite-aerodeck`** | 59.6 | 35.2 | 30.5 | 27.3 | 0.53 | 39.7 | 52.5 | 594 | 733 | **`+139`** | `38/13/10/13` |
| `valorant` (55W / 75W) | `1.1.0-aerodeck` | 58.5 | 41.9 | 30.4 | 26.5 | 0.52 | 41.7 | 47.2 | 665 | 650 | `-15` | `30/13/14/10` |
| `valorant` (55W / 75W) | **`1.1.5-aerodeck`** | 58.5 | 42.0 | 30.4 | 26.6 | 0.52 | 39.8 | 52.6 | 594 | 733 | **`+139`** | `30/13/10/13` |
| `tarkov` (80W / 165W) | `1.1.0-aerodeck` | 63.6 | 59.8 | 30.4 | 28.5 | 0.26 | 43.9 | 47.2 | 665 | 650 | `-15` | `40/15/14/10` |
| `tarkov` (80W / 165W) | **`1.1.5-aerodeck`** | 63.4 | 59.8 | 30.4 | 28.6 | 0.25 | 42.0 | 52.7 | 594 | 733 | **`+139`** | `39/15/10/13` |
| `gaming` (76W / 235W) | `1.1.0-aerodeck` | 62.7 | 72.7 | 30.4 | 30.1 | 0.22 | 46.2 | 52.9 | 668 | 735 | `+67` | `44/18/14/13` |
| `gaming` (76W / 235W) | **`1.1.5-aerodeck`** | 62.6 | 72.7 | 30.4 | 30.4 | 0.30 | 47.6 | 61.6 | 611 | 856 | **`+245`** | `44/18/11/18` |
| `gaming4k` (72W / 270W) | `1.1.0-aerodeck` | 61.7 | 78.9 | 30.3 | 32.9 | 0.21 | 52.0 | 58.9 | 763 | 810 | `+47` | `53/21/17/16` |
| `gaming4k` (72W / 270W) | **`1.1.5-aerodeck`** | 61.6 | 78.7 | 30.3 | 33.0 | 0.25 | 52.8 | 67.3 | 702 | 930 | **`+228`** | `51/22/14/20` |
| `combined` (138W / 255W) | `1.1.0-aerodeck` | 83.1 | 76.5 | 30.1 | 39.8 | 0.30 | 49.0 | 56.0 | 732 | 781 | `+49` | `100/47/16/15` |
| `combined` (138W / 255W) | **`1.1.5-aerodeck`** | 83.1 | 76.5 | 30.1 | 39.8 | 0.37 | 49.0 | 64.5 | 668 | 903 | **`+235`** | `100/47/13/19` |

## Full Benchmark Suite Comparison (`1.1.5` vs `1.1.0`)

| Suite | #1 (Winner) | #2 | #3 | #4 | Key Improvement |
|---|---|---|---|---|---|
| **`standard`** | `1.1.5-lite-aerodeck` `[A]` **78.66** | `1.1.5-aerodeck` `[A]` **78.63** | `1.1.0-lite-aerodeck` `[A]` 78.44 | `1.1.0-aerodeck` `[A]` 78.42 | `HSmax 83.4 vs 84.1 °C`, `Air 98.0 vs 96.9`, same `35.6 dBA` |
| **`gaming1080p`** | `1.1.5-aerodeck` `[A]` **83.95** | `1.1.0-aerodeck` `[A]` 83.95 | `1.1.0-lite-aerodeck` `[A]` 83.95 | `1.1.5-lite-aerodeck` `[A]` 83.94 | `CPUmax 65.7 vs 66.0 °C`, `Air 99.3 vs 98.8`; Lite `CPUmax 65.2 °C` |
| **`gamingMarathon`** (8h 4K) | `1.1.5-lite-aerodeck` `[A]` **76.50** | `1.1.5-aerodeck` `[A]` **76.14** | `1.1.0-lite-aerodeck` `[A]` 75.94 | `1.1.0-aerodeck` `[A]` 75.91 | `HSmax 79.3 vs 79.8 °C`, `Noise 32.9 vs 33.2 dBA`, `Air 95.7 vs 93.3` |
| **`gamingMarathon1080p`** (8h 1080p) | `1.1.5-aerodeck` `[A]` **81.26** | `1.1.0-aerodeck` `[A]` 81.03 | `1.1.5-lite-aerodeck` `[A]` **80.92** | `1.1.0-lite-aerodeck` `[A]` 80.91 | **Cleared Lite `warn:low-margin`** (`SSDmax 60.8 °C` vs `62.1 °C`); **0 findings** on both 1.1.5 profiles |
| **`environment`** | `1.1.5-aerodeck` `[D]` **61.71** | `1.1.0-aerodeck` `[D]` 61.67 | `1.1.5-lite-aerodeck` `[D]` **61.65** | `1.1.0-lite-aerodeck` `[D]` 61.59 | `HSmax 86.9 vs 87.5 °C`, `Air 93.7 vs 91.8`, matched `39.8 / 39.7 dBA` |
| **`stress`** | `1.1.5-lite-aerodeck` **`[A]` 74.04** | `1.1.5-aerodeck` `[B]` **73.92** | `1.1.0-lite-aerodeck` `[B]` 73.89 | `1.1.0-aerodeck` `[B]` 73.82 | Lite promoted to **Grade A**, `HSmax 84.7 vs 85.4 °C`, `Air 97.2 vs 96.4` |
