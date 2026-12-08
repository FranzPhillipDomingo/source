# 2.0.2-gen2-opt CFD Evaluation Results

Recorded from `testing/gen2-opt/topology.spec.ts` (`2/2 passed`) and `testing/gen2-opt/evaluate.spec.ts` (`4/4 passed`).

## 1. Curve Consolidation & Cooldown Parity

- Curve count: **50 curves** (`83` -> `50`, `-39.8%` vs `2.0.0-aerodeck`).
- Active telemetry sources: all 7 physical sources (`cpu`, `edge`, `hotspot`, `vram`, `ssd`, `dimm1`, `dimm3`) actively control cooling; `all 128` sensor telemetry-loss combinations (`2^7`) verified safe via `topology.spec.ts`.
- Hysteresis-only (`50` curves) vs post-load recovery (`51` curves) after 30 s idle cooldown from `combined`:
  - `50`-curve: `cpuTail = 56.67 °C`, `coolTail = 29.11 °C`
  - `51`-curve: `cpuTail = 56.66 °C`, `coolTail = 29.09 °C` (`0.01 °C` CPU / `0.02 °C` coolant parity)

## 2. Steady-State Series Lead, Positive Pressure & Burst Checks

| Workload | CPU (°C) | HS (°C) | Edge (°C) | SSD (°C) | DIMM (°C) | pMean (Pa) | negPa | PWM (`R/T/B/AD/P`) | Power (W) | airflowDust | NF |
|---|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|
| `idle` (25 °C, 0%) | 55.2 | 29.2 | 28.3 | 30.6 | 30.3 | 0.18 | 0.00 | `20/10/5/8/p0` | 2.7 | 100.0 | 92.3 |
| `light` (25 °C, 0%) | 63.4 | 35.4 | 33.1 | 30.7 | 30.5 | 0.14 | 0.00 | `26/10/5/8/p0` | 2.9 | 100.0 | 89.8 |
| `valorant` (25 °C, 0%) | 61.2 | 42.4 | 38.5 | 30.5 | 30.2 | 0.14 | 0.00 | `20/10/5/8/p0` | 2.7 | 99.9 | 90.7 |
| `dota2` (25 °C, 0%) | 63.9 | 50.4 | 44.8 | 30.6 | 30.2 | 0.18 | 0.00 | `28/10/5/8/p0` | 3.0 | 98.4 | 89.3 |
| `tarkov` (25 °C, 0%) | 67.4 | 60.4 | 51.4 | 30.5 | 30.0 | 0.21 | 0.00 | `36/10/5/8/p0` | 4.3 | 98.4 | 87.7 |
| `gaming` (25 °C, 0%) | 66.4 | 72.9 | 60.1 | 30.6 | 30.1 | 0.35 | 0.00 | `36/10/13/22/p0` | 5.3 | 98.3 | 86.7 |
| `gaming4k` (25 °C, 0%) | 65.6 | 78.4 | 63.4 | 30.7 | 30.2 | 0.48 | 0.00 | `36/10/23/35/p0` | 7.2 | 99.0 | 85.6 |
| `cpu` (25 °C, 0%) | 85.6 | 29.7 | 28.6 | 30.3 | 29.7 | 0.73 | 0.00 | `83/19/11/18/p100` | 15.5 | 100.0 | 82.3 |
| `combined` (25 °C, 0%) | 84.2 | 76.3 | 62.2 | 30.3 | 29.8 | 0.86 | 0.00 | `78/16/19/30/p100` | 16.8 | 99.0 | 80.6 |
| `gaming4k` (30 °C, 50%) | 67.1 | 82.5 | 67.4 | 35.2 | 34.5 | 1.40 | 0.00 | `92/12/37/53/p48` | 21.9 | 94.0 | 79.9 |
| `combined` (30 °C, 55%) | 88.8 | 80.7 | 66.5 | 35.2 | 34.6 | 1.45 | 0.00 | `100/26/34/50/p100` | 27.1 | 93.3 | 71.8 |

- `32 °C` CPU burst gate: `maxChassisBurstDelta = 130.1 RPM` (`< 150 RPM`), `maxPumpDelta = 0.0 RPM` (`< 50 RPM`).
- Post-combined cooldown leak check: `idle-fallback-leak = false`.

## 3. Full 41-Stage CFD Benchmark Suites (Noise-Free PFPS & Raw Scores)

### 25 °C / 0% Dust
| Profile | NF Score | NF Thermal | NF Airflow/Dust | Mean Power (W) | Raw Score | Over Target (s) | SSD Max (°C) | CPU Max (°C) | Max negPa | Jitter (/min) |
|---|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|
| **`2.0.2-gen2-opt`** | **84.75** | **70.5** | **98.2** | **6.26** | 79.37 `[A]` | **8.6** | 56.8 | 90.3 | **0.00** | 0.05 |
| `2.0.0-aerodeck` | 84.63 | 70.3 | 96.6 | 5.19 | 79.93 `[A]` | 9.3 | 55.6 | 90.3 | — | — |
| `2.0.2-lite-aerodeck` | 82.35 | 68.5 | 96.4 | 8.21 | 77.11 `[A]` | 834.0 | 70.5 | 90.3 | — | — |

Raw suite breakdown (`25 °C / 0%`): `standard = 80.37`, `sustained = 80.19`, `gaming1080p = 85.45`, `gamingMarathon = 81.70`, `gamingMarathon1080p = 83.49`, `environment = 69.47`, `stress = 74.90`.
All non-Stage-29 stages (`0..28, 30..40`) record `0.0 s` over-target time; Stage 29 physical Layout A floor under `B4 top <= 26%` is `8.6 s` (`90.3 °C`, beating both `2.0.0-aerodeck` at `9.3 s` and `2.0.2-lite-aerodeck` at `834.0 s`).

### 30 °C / 5% Dust
| Profile | NF Score | NF Thermal | NF Airflow/Dust | Mean Power (W) | Raw Score | Over Target (s) | SSD Max (°C) | CPU Max (°C) | Max negPa | Jitter (/min) |
|---|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|
| **`2.0.2-gen2-opt`** | **78.70** | **65.9** | **98.2** | **8.27** | 72.44 `[C]` | **360.8** | 58.4 | 95.3 | **0.00** | 0.04 |
| `2.0.0-aerodeck` | 78.61 | 65.9 | 96.5 | 7.78 | 73.16 `[C]` | 362.1 | 57.0 | 95.2 | — | — |
| `2.0.2-lite-aerodeck` | 77.27 | 64.6 | 96.5 | 10.06 | 71.60 `[C]` | 909.3 | 67.1 | 95.2 | — | — |

Raw suite breakdown (`30 °C / 5%`): `standard = 76.23`, `sustained = 66.60`, `gaming1080p = 84.22`, `gamingMarathon = 79.57`, `gamingMarathon1080p = 81.78`, `environment = 51.18`, `stress = 67.48`.
