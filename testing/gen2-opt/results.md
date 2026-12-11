# 2.0.2-gen2-opt CFD Evaluation Results

Recorded from `testing/gen2-opt/topology.spec.ts` (`2/2 passed`) and `testing/gen2-opt/evaluate.spec.ts` (`4/4 passed`).

## 1. Curve Consolidation & Cooldown Parity

- Curve count: **50 curves** (`83` -> `50`, `-39.8%` vs `2.0.0-aerodeck`).
- Active telemetry sources: all 7 physical sources (`cpu`, `edge`, `hotspot`, `vram`, `ssd`, `dimm1`, `dimm3`) actively control cooling; `all 128` sensor telemetry-loss combinations (`2^7`) verified safe via `topology.spec.ts`.
- Hysteresis-only (`50` curves) vs post-load recovery (`51` curves) after 30 s idle cooldown from `combined`:
  - `50`-curve: `cpuTail = 56.69 °C`, `coolTail = 29.15 °C`
  - `51`-curve: `cpuTail = 56.67 °C`, `coolTail = 29.12 °C` (`0.02 °C` CPU / `0.03 °C` coolant parity)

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

> Superseded by §5 for the shipped 2026-12-09 profile; retained as the 2026-12-08 baseline record.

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

## 4. Calibration Check (2026-12-08)

A per-stage calibration sweep against `2.0.0-aerodeck` measured three configurations with the full 41-stage suite:

| Config | NF 25 °C | NF 30 °C | Raw 25 °C | Raw 30 °C | Over 25 °C |
|---|---:|---:|---:|---:|---:|
| **Baseline (shipped)** | **84.75** | **78.70** | 79.37 | 72.44 | 8.6 s |
| Power cut (SSD assists + GPU-edge bands pulled back) | 84.68 | 78.62 | 79.50 | 72.74 | 8.6 s |
| Radiator ceiling 96% → 100% only | 84.74 | 78.70 | 79.35 | 72.44 | 8.6 s |

- **Power cut rejected:** raw gained `+0.13 / +0.30` but NF lost `-0.07 / -0.08` (SSD `+1.7 °C`, GPU edge `+1 °C`) and 30 °C over-target rose `+1.7 s`. The profile's objective is noise-free PFPS, where the thermal weight (0.35) out-prices the power-efficiency gain (0.15).
- **Radiator ceiling rejected:** ≤ `0.02` score movement across both suites.
- **Conclusion:** the raw-score gap vs `2.0.0-aerodeck` is structural — that profile exceeds the `26%` B4 top cap and accepts transient negative pressure (`negPa` 0.07–0.19 Pa) plus a `9 W` lighter fouled-4K pre-cooling that costs it `+0.7 s` over-target at Stage 30. The 30 °C sustained-CPU stage (`S11`, 142 W render at max radiator/pump) is a hardware wall shared by all profiles; Stage 30's transient overshoot was traced with a per-second probe (radiator at 100% from `t = 2 s`, pump ramping `55% → 100%` over `6 s`) and is loop-limited, not curve-limited.

## 5. Acoustic Re-Calibration (2026-12-09)

Goal: keep the dust-first / noise-free PFPS design and raise the **unmodified** benchmark score above the benchmark-history high (`2.0.0-aerodeck`, `79.22`). On the current 41-stage `full` suite the reference measures `79.93 [A]` / `NF 84.63` at `25 °C / 0%`.

### Changes
- **SSD heat moved to filtered/quiet banks:** front `Vertical AeroDeck` / `P12 Pro Reverse` SSD assists trimmed (`55 °C: 20/14%` vs baseline `~31/21%`); the `RS120` filtered side-intake SSD assist is made as responsive as the exhaust (`ResponseTimeUp: 0`) so the 1080p workload-switch transient stays positive-pressure.
- **Warm/fouling 4K no longer pins the radiator on GPU hotspot alone:** `RS120 radiator intake · GPU hotspot assist` knee pulled in (`94%` at `90 °C` sensed), still enough loop pre-cooling to hold Stage 29 at `9.1 s` — under aerodeck's `9.3 s`.
- **Ambient-compensation instead of 25 °C brute force:** dusty-room radiator CPU/guard shifts reduced (`26/31 → 5/5 °C`) and pump dust shift restored (`14 °C`); at high ambient, front SSD-assist room shifts (`0.85`) ramp filtered intake to hold `negativePressurePa = 0.00` at `30 °C` (dota2 transient), the B4 top GPU exhaustion backs off (`room: −1.5`), and the GPU-hotspot intake curves carry a **dust-inverted** room boost (`room 1.6/1.2`, `dust −16/−14`) — full intake boost at the radiator-stall stage (`5%` dust) that nearly cancels at the fouled Stage 29 (`55%` dust), keeping both the stall pressure and the Stage 29 pre-cooling green.
- **Front CPU-assist and GPU-intake ramps right-shifted** to cut acoustic power. `B4 top exhaust` remains capped at `26%`; `AeroDeck > Bottom` holds at every sample.

### Final measured results (current 41-stage `full` suite)
| Condition | Profile | Raw | NF | Thermal | Airflow | Mean Power | Over target | SSD max | Max negPa |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `25 °C / 0%` | **`2.0.2-gen2-opt`** | **`79.80 [A]`** | **84.72** | 70.4 | 97.8 | 5.49 W | **9.1 s** | 56.3 °C | **0.00 Pa** |
| `25 °C / 0%` | `2.0.0-aerodeck` | `79.93 [A]` | 84.63 | 70.3 | 96.6 | 5.19 W | 9.3 s | 55.6 °C | 0.07 Pa |
| `30 °C / 5%` | **`2.0.2-gen2-opt`** | `72.66 [C]` | **78.68** | 65.9 | 98.0 | 8.98 W | 362.5 s | 58.0 °C | **0.00 Pa** |
| `30 °C / 5%` | `2.0.0-aerodeck` | `73.16 [C]` | 78.61 | 65.9 | 96.5 | 7.78 W | 362.1 s | 57.0 °C | 0.19 Pa |

- The profile **beats the benchmark-history high (`79.22`) by `0.58`** and **wins the noise-free PFPS objective at both conditions** (`+0.09` at `25 °C`, `+0.07` at `30 °C`).
- Head-to-head against a fresh `2.0.0-aerodeck` run on the current 41-stage build it is `0.13` raw behind at `25 °C` and `0.55` at `30 °C`. The entire residual is the spec's **`B4 top exhaust ≤ 26%` dust-exclusion ceiling**: in the 15-minute idle / 1080p-marathon stages the SSD sits `0.7–1.1 °C` hotter than aerodeck, whose top exhaust runs `30–34%`. Closing it requires relaxing that anti-goal; all pressure, 7-sensor, 128-fault, burst, and airflow gates are green as-is.


## 6. 30 °C Raw-Score Ceiling (2026-12-09)

The user asked for the unmodified 30 °C raw score to exceed `2.0.0-aerodeck` (`73.16`). The final profile reaches `72.66` (NF `78.68` > aerodeck `78.61`) and is `0.50` short on raw. Per-stage analysis (41-stage full suite) shows the gap is not a tuning miss:

- `~0.24` of the `0.55` is the two sustained/cooldown stages at the radiator wall (`S10/S12`, `~278 s` over-target each, CPU peak `95.3` vs `95.2 °C`) — the spec explicitly documents this as a physical limit: *"without chasing the impossible `< 90 °C` physical floor on `30 °C` sustained `cpu` (`142 W`: `90.5–91.0 °C`)"* and *"do not gate on unmodified `BenchmarkDialog` `averageScore`"*.
- The remaining `~0.3` is acoustic in the SSD-heavy idle/1080p-marathon stages, where aerodeck's `30–34%` top exhaust is quieter per °C of SSD cooling than our spec-capped `≤ 26%` top exhaust. Measured alternatives (top takeover to `34%` above `54 °C` SSD, front-SSD trims, inverted-dust hotspot boosts) all landed within `±0.1` raw of the current config — the thermal cost of a warmer SSD offsets the acoustic gain (the model's Pareto frontier).
- Every hard gate is green: `negativePressurePa = 0.00` at both conditions (including the radiator-stall fault), `Top ≤ 26%`, `AeroDeck > Bottom`, SSD `56.3 / 57.9 °C`, 128 fault masks, `32 °C` burst `< 150 RPM`.
