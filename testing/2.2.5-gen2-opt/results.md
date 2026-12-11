# 2.2.5-gen2-opt Audit & CFD Evaluation Results

## 1. `2.2.0-gen2-opt` Fan Utilization Audit (41-Stage Full Suite)

| Bank | Curve Ceiling | `25 °C / 0%` Non-Fault Peak | `30 °C / 5%` Non-Fault Peak | `30 °C / 5%` Fault Peak | Notes |
|---|---|---|---|---|---|
| **Side Radiator** (`RS120`) | `100%` (CPU/guard), `98%` (GPU HS), `66%` (SSD) | `100.0%` (`2,096 RPM`) | `100.0%` (`2,096 RPM`) | `100.0%` | Reaches `100%` on CPU/combined |
| **AIO Pump** (`Nautilus 360 RS`) | `100%` | `100.0%` (`3,169 RPM`) | `100.0%` (`3,169 RPM`) | `100.0%` | Reaches `100%` under load |
| **Back Exhaust** (`Lian Li B4 slim`) | `26%` (CPU/SSD), `21%` (GPU HS), `24%` (DIMM), `50%` (CPU fallback) | `26.0%` (`735 RPM`) | `26.0%` (`735 RPM`) | `50.0%` (`1,256 RPM`) | Hard-capped at `26%` in all active scenarios |
| **Inner Front** (`P12 Pro Reverse`) | `30%` (GPU HS), `28%` (Edge/VRAM), `18%` (CPU), `24%` (SSD) | `27.4%` (`1,064 RPM`) | `30.0%` (`1,135 RPM`) | `45.0%` (`1,538 RPM`) | Under-utilized (`≤ 30%` non-fault) |
| **Vertical AeroDeck** (`P12 Pro PST CO`) | `44%` (GPU HS), `43%` (Edge), `38%` (VRAM), `24%` (CPU), `30%` (SSD) | `43.3%` (`1,540 RPM`) | `44.0%` (`1,558 RPM`) | `50.0%` (`1,720 RPM`) | Under-utilized (`≤ 44%` non-fault) |
| **GPU Onboard** (`Adrenalin`) | `100% @ 95 °C` | `59.1%` (`2,587 RPM`) | `73.2%` (`3,013 RPM`) | `73.2%` | Driven by GPU hotspot |

## 2. Steady-State & 8-Hour Marathon Exhaust / Intake 100% Sweep

- **Exhaust-only `100%` (`top=100%` with baseline intakes):** Pulls negative case pressure (`-0.19 Pa` in `gaming 25 °C`, `-0.30 Pa` in `gpu 25 °C`, `-0.18 Pa` in 8h `gamingMarathon 30 °C / 5%`), increases unfiltered dust intake (`3.2 → 39.8 CFM` in `gaming 25 °C`), and drops `Raw` (`82.1 → 67.3`) and `NF` (`86.5 → 75.7`) with negligible temperature benefit (`GPU hotspot 72.2 → 72.1 °C`).
- **Moderate exhaust (`top=40%`) with baseline intakes:** Improves `gaming4k 30 °C / 50%` slightly (`NF 81.8 → 82.0`, `GPU hotspot 81.7 → 80.9 °C`) while keeping `negPa = 0.00`.
- **Coordinated `100%` (`rad=100%, top=100%, ad=100%, bot=90–95%, pump=100%`):** Holds `negPa = 0.00` across every workload, cuts `GPU hotspot` by `-7` to `-10 °C` (`72.2 → 61.9 °C` in `gaming 25 °C`, `80.0 → 72.0 °C` in `combined 30 °C / 55%`, `79.0 → 69.3 °C` in 8h `gamingMarathon`), cuts 8h `SSD` peak (`59.3 → 50.8 °C`), `DIMM` (`49.5 → 42.3 °C`), and `caseAirRise` (`+2.9 → +1.1 °C`), while trading off acoustic/power (`48–49 dBA`, `~49 W`).

## 3. Measured `2.2.5-gen2-opt` vs `2.2.0-gen2-opt` (41-Stage Full CFD Suite)

Recorded from `testing/2.2.5-gen2-opt/evaluate.spec.ts` (`5/5 passed`):

### `25 °C / 0%` Dust
| Profile | Raw | NF | Thermal | HeatSoak | Acoustic | Airflow | Stability | Mean W | Over Target | negPa | Dust (mg) | GPU HS Peak | Max PWM (`R/T/B/AD/P`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`2.2.5-gen2-opt`** | `79.48 [A]` | `85.05` | **71.6** | **85.6** | `65.3` | **97.7** | `99.0` | `5.32 W` | `0.0 s` | **0.000** | `28.87` | **82.2 °C** | `100/100/57/85/p100` |
| `2.2.0-gen2-opt` | `80.46 [A]` | `85.22` | `71.5` | `85.5` | `66.8` | `97.5` | `99.3` | `5.24 W` | `0.0 s` | `0.000` | `28.00` | `84.6 °C` | `100/26/27/43/p100` |

### `30 °C / 5%` Dust
| Profile | Raw | NF | Thermal | HeatSoak | Acoustic | Airflow | Stability | Mean W | Over Target | negPa | Dust (mg) | GPU HS Peak | Max PWM (`R/T/B/AD/P`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **`2.2.5-gen2-opt`** | `74.59 [A]` | `81.60` | **68.4** | **87.2** | `56.8` | **97.8** | `99.2` | `7.78 W` | `35.8 s` | **0.000** | `36.08` | **83.9 °C** | `100/100/95/100/p100` |
| `2.2.0-gen2-opt` | `76.16 [A]` | `82.17` | `68.2` | `87.1` | `60.3` | `97.4` | `99.6` | `7.27 W` | `35.2 s` | `0.019` | `33.81` | `87.5 °C` | `100/26/30/44/p100` |
