# 2.0.0-aerodeck & 2.0.0-lite-aerodeck Benchmark & Calibration Results

## Hardware Configuration & Physics Notes

1. **Stock-Radiator Vertical AeroDeck Layout (`RS120` Radiator + `P12 Pro PST CO` AeroDeck):**
   - **Side 360 mm AIO Intake (`control/0`):** Stock Nautilus `3 × CORSAIR RS120` (`425–2,096 RPM`, `4.15 mmH₂O`, `0.40 A`) + `Nautilus pump` (`control/4`, `0%` `1,554 RPM` quiet idle floor ramping to `100%` `3,169 RPM` across `65.5–71.0 °C` CPU).
   - **Back Exhaust (`control/1`):** `2 × Lian Li B4 stock 120 × 15 mm slim fans` (`10%` / `277 RPM` floor, calm `≤ 36%` CPU / `≤ 22–24%` harsh-filter & simultaneous caps, `28%` high-temp hold, `50%` CPU fallback, `45%` capped GPU fallback). The pair is modeled from the installed Fan Control PWM/RPM calibration (`277 RPM` at `10%`, `577` at `20%`, `1,438` at `60%`, `2,009` at `100%`; stops below `10%`) and Lian Li's published `64.2 CFM` / `2.4 mmH₂O` endpoints. The earlier `ARCTIC P12 Slim PWM PST` top-exhaust assumption was removed — those fans were never installed on the top tray.
   - **Inner Front Intake (`control/2`):** `3 × ARCTIC P12 Pro Reverse` (`500–3,000 RPM`, `4.5 mmH₂O`, `0.40 A`) at a `5%` (`500 RPM`) idle floor, calm below `90 °C` CPU / `59 °C` SSD, `45%` capped GPU fallback.
   - **Outer Vertical AeroDeck (`control/3` / `fan/3`):** `3 × ARCTIC P12 Pro PST CO` (`600–3,000 RPM`, `6.9 mmH₂O`, `0.33 A`) at an `8%` (`630 RPM`) idle floor, keeping an uninterrupted `+130` to `+430 RPM` steady lead ahead of inner `P12 Pro Reverse` and a `50%` (`1,720 RPM`) GPU fallback (`+182 RPM` above bottom `45%` to eliminate series-fan beat noise).

2. **Key Improvements Kept From the `2.0.0` Calibration:**
   - **Removed `1.1.0` Legacy `28%` Rad Pinning & Over-Aggressive GPU Edge Assist:** `radGpuEdge` / `radGpuVram` / `radDimm` floors stay at `20%` with `radGpuEdge` (`84 °C → 52%`, `room: 0.20, dust: 6.5`).
   - **Tamed Exhaust Scream:** `topCpu` (`≤ 36%`), `topHarshFilter` (`≤ 22%`), `topSimCpu`/`topSimGpu` (`≤ 24%`), and `Exhaust · CPU high-temperature hold` (`28%`).
   - **High-Threshold Pump Boost (`65.5–71.0 °C`) & Fast `8 s` Recovery.**
   - **Dust & Warm-Room Balance (`environment.mjs`):** The warm/dusty shifts stay deliberately aggressive (`radCpu` `room: 0.55, dust: 10.0`; `radHarshFilter` `room: 1.05, dust: 14.0`): in the full diagnostic the preceding gaming stages pre-cool the loop for the radiator-limited combined stages, and softening them traded `+5.9` on stage 28 for `−4.7` on stage 35 (net `−0.05` full-suite), so the aggressive table was restored.
   - **Series GPU Telemetry Fallback (`50% / 45% / 45%`):** `P12 Pro PST CO` (`50%`) stays more than `120 RPM` ahead of `P12 Pro Reverse` (`45%`).

## Steady-State Series Coordination (`28 s` Equilibration)

Command: `npx vitest run --config testing/aerodeck-2.0.0/vitest.eval.config.ts testing/aerodeck-2.0.0/evaluate.spec.ts`

Iteration harness: `TUNE_AMBIENT=30 TUNE_DUST=0.05 npx vitest run --config testing/aerodeck-2.0.0/vitest.eval.config.ts --reporter=verbose testing/aerodeck-2.0.0/tune.spec.ts` — `--reporter=verbose` is required because the default reporter hides the per-stage `console.log` tables.

| Workload | Profile | CPU (°C) | HS (°C) | SSD (°C) | Noise (dBA) | Plenum (Pa) | Bot RPM (CFM) | AD RPM (CFM) | Lead (AD−Bot) | PWM (`R/T/B/AD/P`) |
|---|---|---:|---:|---:|---:|---:|---|---|---:|---|
| `idle` (25 °C, 0%) | `2.0.0-aerodeck` | 55.1 | 29.2 | 30.5 | 22.6 | 0.39 | 500 (34) | 630 (45) | **`+130`** | `22/11/5/8/p0` |
| `idle` (25 °C, 0%) | `2.0.0-lite-aerodeck` | 55.2 | 29.2 | 30.6 | 22.5 | 0.52 | 500 (31) | 630 (42) | **`+130`** | `20/10/5/8/p0` |
| `light` (25 °C, 0%) | `2.0.0-aerodeck` | 62.1 | 35.4 | 30.5 | 24.1 | 0.41 | 500 (33) | 630 (45) | **`+130`** | `35/11/5/8/p0` |
| `valorant` (25 °C, 0%) | `2.0.0-aerodeck` | 61.0 | 42.3 | 30.4 | 23.5 | 0.41 | 500 (33) | 630 (45) | **`+130`** | `31/11/5/8/p0` |
| `dota2` (25 °C, 0%) | `2.0.0-aerodeck` | 63.4 | 50.4 | 30.4 | 24.2 | 0.41 | 500 (33) | 630 (45) | **`+130`** | `35/11/5/8/p0` |
| `tarkov` (25 °C, 0%) | `2.0.0-aerodeck` | 67.2 | 60.3 | 30.4 | 26.2 | 0.15 | 500 (36) | 630 (45) | **`+130`** | `37/11/5/8/p0` |
| `gaming` (25 °C, 0%) | `2.0.0-aerodeck` | 66.2 | 73.2 | 30.4 | 28.3 | 0.17 | 505 (42) | 745 (53) | **`+240`** | `36/14/5/13/p0` |
| `gaming4k` (25 °C, 0%) | `2.0.0-aerodeck` | 65.2 | 79.2 | 30.5 | 31.6 | 0.15 | 556 (48) | 864 (62) | **`+308`** | `36/17/8/18/p0` |
| `gaming4k` (30 °C, 50%) | `2.0.0-aerodeck` | 67.8 | 84.1 | 35.4 | 35.9 | 0.26 | 629 (57) | 1059 (74) | **`+430`** | `53/21/11/25/p50` |
| `gaming4k` (30 °C, 50%) | `2.0.0-lite-aerodeck` | 67.8 | 84.1 | 35.4 | 35.9 | 0.26 | 629 (57) | 1059 (74) | **`+430`** | `53/21/11/25/p49` |
| `combined` (25 °C, 0%) | `2.0.0-aerodeck` | 84.1 | 76.9 | 30.3 | 35.3 | 0.33 | 536 (44) | 817 (58) | **`+281`** | `74/20/7/16/p100` |

> `32 °C` CPU-burst gate (`< 150 RPM` chassis delta): `2.0.0-aerodeck` passes at **`130.9 RPM`**. `2.0.0-lite-aerodeck` measures **`360.9 RPM`** — a known, pre-existing lite-topology issue (it measured `368.9 RPM` with the old `ARCTIC P12 Slim` top model as well): its early `topCpu` knee (`60 °C → 10%`, `63 °C → 20%`) commits a `+10%` step right after the 3 s burst at warm light load. Left unchanged for this release because flattening that knee reintroduces the `gamingMarathon1080p` SSD margin warning it was tuned to fix.

## Benchmark Suite Comparison (`full` suite, 2026-12-02 revision)

Suite decomposition uses the redesigned balanced `full` weighting (each of the 7 scenarios contributes `1/7`). Columns are per-scenario scores extracted from the full-suite readings.

### Clean Room (`25 °C`, `0%` dust)

| Profile | `full` | `standard` | `sustained` | `gaming1080p` | `gamingMarathon` | `gamingMarathon1080p` | `environment` | `stress` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **`2.0.0-aerodeck`** | **`79.35` `[A]`** | `80.03` | `79.84` | `85.17` | `80.75` | `83.81` | `71.07` | `74.75` |
| **`2.0.0-lite-aerodeck`** | **`78.95` `[A]`** | `80.01` | `79.21` | `84.88` | `80.05` | `82.67` | `71.07` | `74.75` |
| Over-target / Noise | `9.3 s · 30.1/42.1 dBA` | | | | | | | |

### Warm Room (`30 °C`, `0%` dust — saved `07:51Z` reference conditions)

| Profile | `full` | `standard` | `sustained` | `gaming1080p` | `gamingMarathon` | `gamingMarathon1080p` | `environment` | `stress` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **`2.0.0-aerodeck`** | **`71.98` `[C]`** | `76.27` | `68.07` | `84.09` | `79.36` | `82.65` | `52.23` | `61.23` |
| **`2.0.0-lite-aerodeck`** | **`71.90` `[C]`** | `76.26` | `67.82` | `83.80` | `79.53` | `82.30` | `52.22` | `61.35` |
| Previous saved run (`ARCTIC P12 Slim` top model) | `71.81` / `71.69` | — | — | — | — | — | — | — |

### Warm Dusty Suite (`30 °C`, `5%` dust)

| Profile | `full` | `standard` | `sustained` | `gaming1080p` | `gamingMarathon` | `gamingMarathon1080p` | `environment` | `stress` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **`2.0.0-aerodeck`** | **`71.68` `[C]`** | `75.68` | `67.31` | `83.87` | `79.22` | `82.66` | `52.06` | `60.96` |
| **`2.0.0-lite-aerodeck`** | **`71.49` `[C]`** | `75.67` | `67.01` | `83.58` | `79.20` | `81.85` | `52.06` | `61.04` |

## Physical Ceiling at `30 °C` / `5%` dust (why `80` is not achievable)

The `full` diagnostic at `30 °C` / `5%` dust weighs seven scenarios equally, so the three combined-load scenarios (`sustained`, `environment`, `stress`) pin the score. On those stages the stock `Corsair RS120` radiator on the side intake is already saturated:

- **All-fans-`100%` oracle** (every chassis bank, the pump, and both series intakes full speed): `Stage 29` (`35 °C` + `55%` dust combined load, `3.94%` of the score) holds **`CPU 94.9 °C`** — statistically identical to the tuned profile's `94.8 °C` — and scores `0.00` either way.
- The same holds for `Stage 10` (`30 °C` sustained CPU, `3.57%`): `90.5 °C` tuned vs `91.0 °C` all-max (`+42 dB` of extra noise for nothing), and `Stage 35` (`33 °C` / `60%` dust combined, `2.86%`): `92.9 °C` in both cases.
- Case fans do move GPU temperatures (`Stage 28` hotspot `90.2 → 82.7 °C` at full speed) but not the coolant loop; the CPU-locked stages together carry ~`16%` of the score at `0–62` points.
- A localized warm/dusty retune (softer `environment.mjs` shifts + raised GPU intakes) lifted `Stage 28` by `+5.9` but gave back `−4.7` on `Stage 35` through lost loop pre-cooling — a net `−0.05`, so it was reverted.
- Independent per-stage optimistic sweeps and the all-`100%` run cap this hardware at roughly **`72–73`** on `30 °C` / `5%` dust (`all-100%` overall: `50.7 [F]`).

**Conclusion:** with the stock `RS120` radiator the practical `30 °C` / `5%` dust optimum is **`71.7`–`72.8`**. Reaching `80` requires a cooling-hardware change (e.g. a stronger radiator fan bank — the `1.7.0` swapped-radiator build still measured ~`71.2` under the redesigned scoring) or a relaxed benchmark condition, not curve tuning.
