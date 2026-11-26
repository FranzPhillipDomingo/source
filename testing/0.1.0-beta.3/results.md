# 0.1.0-beta.3 Benchmark & Controller Verification

All benchmarks below were executed using `runBenchmark` (3D MAC CFD + thermal network, `dt = 0.25 s`, `fluidSubsteps = 4`) against the built [`beta/0.1.0-beta.3/fancontrol-b4-matx.json`](../../beta/0.1.0-beta.3/fancontrol-b4-matx.json) configuration and [`beta/0.1.0-beta.3/environment.mjs`](../../beta/0.1.0-beta.3/environment.mjs).

## 1. Full Diagnostic Suite · `35 °C` room, `10%` base dust (365 s, 14 stages, all 9 profiles)

Recorded in [`source/results.md`](../../results.md).

| Rank | Profile | Score | Over target | Severity | Mean / Peak dBA | Dust / Unfilt | Rev / Jitter | Findings |
|---:|---|---:|---:|---:|---:|---:|---:|---|
| 1 | **Beta.3** | **50.27** | **91.46 s** | **378.1 °C·s** | **39.42 / 43.74** | **0.326 mg / 21.81 CFM** | **2 / 0.11 /min** | 4 (`high-noise, over-target, low-margin, hot-coolant`) |
| 2 | Beta.2 | 47.43 | 93.04 s | 406.9 °C·s | 41.56 / 46.61 | 0.398 mg / 30.33 CFM | 6 / 0.35 /min | 8 (incl. `burst-overreaction`, `idle-fallback-leak`, `dust-ingress`, `fan-hunting`) |
| 3 | Basic | 43.76 | 94.38 s | 411.6 °C·s | 42.99 / 46.87 | 0.431 mg / 32.54 CFM | 10 / 0.28 /min | 8 |
| 4 | Alpha 4 | 47.55 | 94.82 s | 446.9 °C·s | 41.15 / 45.00 | 0.368 mg / 28.50 CFM | 6 / 0.13 /min | 6 |
| 5 | Beta.1 · alpha | 47.36 | 95.62 s | 448.0 °C·s | 41.30 / 45.90 | 0.384 mg / 30.44 CFM | 6 / 0.35 /min | 7 |
| 6 | Alpha 3 | 47.56 | 95.69 s | 472.5 °C·s | 41.10 / 44.89 | 0.372 mg / 29.02 CFM | 5 / 0.14 /min | 6 |
| 7 | Baseline | 47.34 | 96.02 s | 456.7 °C·s | 41.09 / 45.21 | 0.388 mg / 30.75 CFM | 8 / 0.25 /min | 7 |
| 8 | Amateur | 41.01 | 94.01 s | 423.0 °C·s | 43.75 / 47.77 | 0.396 mg / 31.18 CFM | 12 / 0.41 /min | 12 |
| 9 | Intermediate | 46.89 | 96.02 s | 455.3 °C·s | 41.43 / 45.68 | 0.379 mg / 29.87 CFM | 5 / 0.23 /min | 8 |

### Stage-by-Stage Pathology Elimination (`Beta.2` → `Beta.3` at 35 °C / 10% dust)
- **Stage 2 (`Light desktop + 3 s CPU bursts`)**: Burst waste cut from `+660 RPM` (`warn:burst-overreaction`) down to `+21 RPM`; stage score `82.6 → 85.4`.
- **Stage 6 (`Cooldown after full load`)**: Eliminated `warn:idle-fallback-leak` (`96%` leak -> clean release) and Stage 6 `dust-ingress`; unfiltered intake `40.2 → 21.9 CFM`, noise `42.0 → 35.4 dBA`, stage score `62.3 → 77.4`.
- **Stage 8 (`GPU compute`) & Stage 9 (`Cooldown after GPU compute`)**: Noise `41.1 → 35.9 dBA` (Stage 8) and `34.6 → 31.5 dBA` (Stage 9), unfiltered intake `34.8 → 19.9 CFM` / `31.2 → 17.0 CFM`, scores `68.4 → 75.4` and `75.8 → 80.2`.
- **Stage 10 (`CPU sensor lost`) & Stage 11 (`GPU hotspot lost`)**: Raising `Radiator · CPU telemetry fallback duty` (`70% → 100%`) and aligning `Exhaust · CPU high-temperature hold` (`60%`) dropped CPU peak `96.3 → 95.1 °C` and eliminated Stage 11 reversals (`2 → 0`), raising Stage 11 score `61.5 → 68.3`.
- **Stage 13 (`Top slim fans stalled`)**: GPU fallback alignment (`50%`) eliminated Stage 13 reversal (`1 → 0`) while cutting noise `41.5 → 38.8 dBA` and lifting score `66.6 → 70.9`.

## 2. Room Warming and Dust · `25 °C` room, `0%` base dust (`environment` suite)

| Rank | Profile | Score | Over target | Severity | Mean / Peak dBA | Dust | CPU / HS peak |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | **Beta.3** | **63.11** | **13.33 s** | **3.7 °C·s** | **39.50 / 42.38** | **0.119 mg** | 90.5 / 86.6 °C |
| 2 | Amateur | 46.58 | 18.97 s | 6.5 °C·s | 44.36 / 46.61 | 0.152 mg | 90.6 / 78.5 °C |
| 3 | Beta.2 | 52.45 | 25.69 s | 12.9 °C·s | 41.68 / 45.21 | 0.145 mg | 90.7 / 82.4 °C |

## 3. Room Warming and Dust · `28 °C` room, `20%` base dust (`environment` suite)

| Rank | Profile | Score | Over target | Severity | Mean / Peak dBA | Dust | CPU / HS peak |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | **Beta.3** | **51.20** | **30.89 s** | **78.9 °C·s** | **40.54 / 42.93** | **0.130 mg** | 93.5 / 87.6 °C |
| 2 | Amateur | 42.78 | 31.60 s | 84.0 °C·s | 45.43 / 47.24 | 0.168 mg | 93.5 / 80.6 °C |
| 3 | Beta.2 | 49.49 | 32.68 s | 94.7 °C·s | 42.94 / 45.87 | 0.160 mg | 93.6 / 84.0 °C |
