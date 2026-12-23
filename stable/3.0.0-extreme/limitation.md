# Physical & Mathematical Ceiling Analysis (`limitation.md`)

## Executive Summary

On the **41-stage Full Diagnostic Suite (`full`)** at **`30 °C` ambient / `5%` dust**, **`3.0.0 - extreme`** achieves **`80.16 [A]`** (`82.13 [A]` at `25 °C / 0% dust`), outperforming both `2.8.0 - extreme` (`79.57 [A]`) and `2.7.0 - extreme` (`80.14 [A]`) with `0.00 s` over-target and `0` burst waste.

Reaching **`85.0+` on the `30 °C / 5% dust` 41-stage `full` suite** via fan-curve tuning alone is **physically impossible** on this hardware and scoring model. Even an **unphysical hybrid upper bound**—combining all-100%-RPM temperatures with quiet-curve acoustics and zero stability/airflow penalties—caps at **`83.82 < 85.00`**, while the steady-state per-stage oracle ceiling is **`81.05`**.

*(Note: Individual focused suites **do** clear `85.0+`, including `1080p Games` at **`85.41 [S]`** (`30 °C / 5%`) and **`86.46 [S]`** (`25 °C / 0%`), and `8h 1080p Marathon` at **`85.43 [S]`** (`25 °C / 0%`).)*

---

## Verified Hardware Thermal Limits

All active cooling curves in `3.0.0 - extreme` reach **`100%` PWM** at or below the verified hardware limits (`src/lib/physics/coolingComparison.ts` `COOLING_TARGETS` and vendor specifications):

| Component | Hardware | Website / Spec Limit |
| --- | --- | ---: |
| **CPU** | AMD Ryzen 7 9800X3D | **95 °C** (AMD TjMax) |
| **GPU Hotspot** | Gigabyte RX 9070 GRE GAMING OC 12G | **110 °C** (RDNA 4 junction limit) |
| **GPU Edge** | Gigabyte RX 9070 GRE GAMING OC 12G | **83 °C** (website control target) |
| **GPU VRAM** | 12 GB GDDR6 | **92 °C** (website protective setpoint) |
| **SSD** | Samsung 9100 PRO PCIe 5.0 NVMe | **70 °C** (Samsung S.M.A.R.T. max) |
| **DIMM A2 / B2** | DDR5-6000 | **85 °C** (JEDEC JESD79-5 base max) |
| **AIO Coolant** | Corsair Nautilus 360 RS | **50 °C** (website limit; 60 °C Corsair max) |

---

## Mathematical & CFD Ceiling Proof (`30 °C / 5% dust`, `full` suite)

The `full` suite weights 7 scenarios equally (`1/7` each) using `COOLING_SCORE_WEIGHTS`:
- `thermal`: **34%**
- `acousticPower`: **22%**
- `airflowDust`: **18%**
- `stability`: **14%**
- `heatSoak`: **12%**

### 1. Hard Thermal & Heat-Soak Ceilings (All-100% RPM Proof)
Even with **all 5 controllable banks pinned to `100%` PWM from `25 °C` up** (verified in `benchmark-history/2026-12-10T04-21-19-143Z_full.json`, `2.5.0 - extreme cooling`):
- **`thermal <= 77.22`** (costs **`>= 7.75 pts`** at `0.34` weight):
  - At idle/light (`22–48 W`), Ryzen 9800X3D package correction (`cpuPackageCorrectionC` in `src/lib/physics/thermalModel.ts`) holds idle CPU at `~57–58 °C` at `30 °C` ambient (`~42%` of the `30→95 °C` burden).
  - At `138–142 W` sustained CPU / combined loads (Stages 5, 7, 11, 12, 30, 40), coldplate + pump thermal resistance (`0.285 + 0.105 / pumpRatio^0.65 = 0.381 K/W`) creates an irreducible `>= 52.5 °C` CPU-to-coolant `ΔT` on top of `38–43 °C` coolant.
- **`heatSoak <= 90.65`** (costs **`>= 1.12 pts`** at `0.12` weight):
  - `35 °C` ambient + `20%` dust stress stages (`Room & Dust`, `Fault Stress`) and `138–270 W` heat loads raise case air, shell, coolant, and PSU temperatures above `30 °C` baseline regardless of fan speed.

### 2. Hard Acoustic & Power Floor
- **`acousticPower <= ~66–68`** (costs **`>= 7.04 pts`** at `0.22` weight):
  - **Uncontrollable GPU fans:** AMD Adrenalin `installedGpuCurve` (`28–36 dBA`) runs independently of FanControl on gaming, 4K, and combined stages.
  - **Hardware-managed PSU fan:** Spins up automatically above `340 W` DC load.
  - **AIO pump floor:** `1,554 RPM` minimum (`0%` PWM) and `2,800–3,184 RPM` required under `138–142 W` CPU loads.
  - **Mandatory sensor-loss fallback floors** (`coolingComparison.ts:373-392`): Stages 32–35 require `radiator >= 60%`, `top >= 50/45/42/30%`, `bottom >= 45%`, `aerodeck >= 45%`, `pump >= 80%`.
  - **Thermal-limit radiator RPM:** Keeping `CPU < 95 °C` on Stages 5, 7, 11, 12, 30, 40 requires `60–80%` radiator duty (`38–45 dBA`).

### 3. Hard Airflow & Dust Floor
- **`airflowDust <= ~98.5`** (costs **`>= 0.27 pts`** at `0.18` weight):
  - `5%` baseline dust (`-0.6 pts`) and `20%` dust stress stages (`-2.4 pts`), plus unavoidable GPU recirculation/bypass.

### 4. Unphysical Hybrid Upper Bound vs. Steady-State Oracle
| Metric | Unphysical Hybrid Bound | Steady-State Oracle | `3.0.0 - extreme` | `2.8.0 - extreme` | `2.7.0 - extreme` |
| --- | ---: | ---: | ---: | ---: | ---: |
| `thermal` (34%) | 77.22 | — | 72.00 | 71.66 | 72.27 |
| `heatSoak` (12%) | 90.65 | — | 86.34 | 85.33 | 86.57 |
| `acousticPower` (22%) | 68.00 | — | 64.49 | 63.47 | 62.94 |
| `airflowDust` (18%) | 98.50 | — | 97.83 | 97.64 | 97.87 |
| `stability` (14%) | 100.00 | — | 99.29 | 99.30 | 99.34 |
| **Total Score** | **83.82** | **81.05** | **80.16 [A]** | **79.57 [A]** | **80.14 [A]** |

Because `83.82 < 85.00` even when combining mutually exclusive extremes, **no fan curve can reach `85.0` on the `30 °C / 5% dust` `full` suite** without:
1. Lowering room ambient temperature (`25 °C / 0% dust` reaches `82.13 [A]`, still bounded by `CPU` package correction & `GPU` Adrenalin noise),
2. Hardware changes (e.g., thicker/push-pull radiator, lower-resistance coldplate, or quieter GPU cooler), or
3. Adjusting benchmark scoring weights/targets.

---

## Tuning Convergence Log (`30 °C / 5% dust`, 41-stage `full` suite)

| Round | Key Changes | Score | Grade | Thermal | Acoustic | Dust | Stability | HeatSoak |
| --- | --- | ---: | :---: | ---: | ---: | ---: | ---: | ---: |
| `2.8.0 - extreme` | Baseline | 79.57 | A | 71.66 | 63.47 | 97.64 | 99.30 | 85.33 |
| **Round 1** | Delayed `radSsd` (`60 °C`), `top` `20–24%` mid-band, `rad` `room:0.12/dust:2.0` | 79.61 | A | 71.04 | 64.34 | 96.99 | 99.53 | 86.07 |
| **Round 2** | Restored `top` `10%` flat, `radSsd` `52–69.5 °C`, `rad` `room:0.04/dust:0.6` | 79.88 | A | 71.57 | 65.18 | 97.18 | 98.72 | 85.48 |
| **Round 3** | Smoothed `radHighTempGuard` (`hystDown: 1.2 °C`), `radCpu` `64–78 °C` `16–28%`, restored `aerodeckGpuHotspot` | **80.16** | **A** | **72.00** | **64.49** | **97.83** | **99.29** | **86.34** |
| **Round 4** | `radMinPercent: 10`, `radHighTempGuard` `94.5->70%` | 80.13 | A | 72.02 | 64.40 | 97.84 | 99.16 | 86.35 |
