# 1.0.0 (Stable) Benchmark Report

Verified against the built [`stable/1.0.0/fancontrol-b4-matx.json`](../../stable/1.0.0/fancontrol-b4-matx.json) (70 curves, 7 controls), [`stable/1.0.0/environment.mjs`](../../stable/1.0.0/environment.mjs), and paired [`stable/1.0.0/rx-9070-gre-adrenalin.csv`](../../stable/1.0.0/rx-9070-gre-adrenalin.csv) GPU curve (`ADRENALIN_GPU_CURVE.stable`) using the 3D MAC CFD solver (`dt = 0.25 s`, `fluidSubsteps = 4`).

## 1. Full Diagnostic Suite · `35 °C` room, `0%` base dust (365 s, 14 stages, all 12 profiles)

Recorded in [`source/results.md`](../../results.md).

| Rank | Profile | Score | Over target | Severity | Mean / Peak dBA | Dust / Unfilt | Rev / Jitter | Findings |
|---:|---|---:|---:|---:|---:|---:|---:|---|
| 1 | **Stable (`1.0.0`)** | **50.74** | **91.05 s** | **366.4 °C·s** | **39.16 / 43.68** | **0.312 mg / 20.32 CFM** | **0 / 0.10 /min** | 4 (`high-noise, over-target, low-margin, hot-coolant`) |
| 2 | **Stable Lite (`1.0.0-lite`)** | **50.75** | **91.05 s** | **366.5 °C·s** | **39.13 / 43.68** | **0.312 mg / 20.20 CFM** | **0 / 0.10 /min** | 4 (`high-noise, over-target, low-margin, hot-coolant`) |
| 3 | Beta.3 | 50.90 | 91.14 s | 368.5 °C·s | 39.14 / 43.74 | 0.326 mg / 21.44 CFM | 2 / 0.11 /min | 4 |
| 4 | Beta.2 | 48.15 | 92.65 s | 395.9 °C·s | 41.30 / 46.60 | 0.397 mg / 29.68 CFM | 6 / 0.36 /min | 8 |
| 5 | Basic | 44.36 | 93.96 s | 400.7 °C·s | 42.82 / 46.87 | 0.433 mg / 32.08 CFM | 10 / 0.29 /min | 8 |
| 6 | Alpha 4 | 47.89 | 94.37 s | 433.4 °C·s | 40.98 / 44.99 | 0.371 mg / 28.11 CFM | 6 / 0.14 /min | 6 |
| 7 | Beta.1 · alpha | 47.93 | 95.12 s | 433.3 °C·s | 41.11 / 45.89 | 0.386 mg / 30.01 CFM | 8 / 0.36 /min | 7 |
| 8 | Alpha 3 | 48.07 | 95.25 s | 457.2 °C·s | 40.93 / 44.87 | 0.374 mg / 28.63 CFM | 5 / 0.14 /min | 6 |
| 9 | Amateur | 41.54 | 93.49 s | 409.6 °C·s | 43.55 / 47.77 | 0.398 mg / 30.84 CFM | 13 / 0.49 /min | 12 |
| 10 | Baseline | 47.91 | 95.58 s | 443.4 °C·s | 40.91 / 45.19 | 0.390 mg / 30.33 CFM | 6 / 0.25 /min | 8 |
| 11 | Intermediate | 47.49 | 95.58 s | 442.1 °C·s | 41.26 / 45.66 | 0.382 mg / 29.48 CFM | 5 / 0.23 /min | 8 |
| 12 | Custom (`0.1.0-alpha.2` arctic) | 45.63 | 100.42 s | 557.0 °C·s | 40.88 / 45.34 | 0.385 mg / 33.65 CFM | 5 / 0.20 /min | 8 |

## 2. Room Warming and Dust · `25 °C` room, `0%` base dust (`environment` suite)

| Profile | Score | Over target | Severity | Mean / Peak dBA | Dust | CPU / HS peak |
|---|---:|---:|---:|---:|---:|---:|
| **Stable (`1.0.0`)** | **65.31** | **11.63 s** | **2.7 °C·s** | 39.63 / 42.47 | **0.111 mg** | 90.4 / 87.7 °C |
| **Stable Lite (`1.0.0-lite`)** | **65.21** | **11.69 s** | **2.7 °C·s** | 39.61 / 42.47 | **0.111 mg** | 90.4 / 87.7 °C |
| Beta.3 | 63.11 | 13.33 s | 3.7 °C·s | 39.50 / 42.38 | 0.119 mg | 90.5 / 86.6 °C |
| Beta.2 | 52.45 | 25.69 s | 12.9 °C·s | 41.68 / 45.21 | 0.145 mg | 90.7 / 82.4 °C |
| Amateur | 46.58 | 18.97 s | 6.5 °C·s | 44.36 / 46.61 | 0.152 mg | 90.6 / 78.5 °C |
