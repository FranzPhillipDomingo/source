# 2.0.2-gen2-opt (Gen 2 Consolidated PFPS Profile)

Canonical noise-free PFPS (Dust Exclusion + Cooling + Power Efficiency) release for **Layout A**, consolidated down to **50 Fan Control V287 curves** (`-39.8%` vs [`2.0.0-aerodeck`](../2.0.0-aerodeck/README.md)) without dropping a single thermal sensor or telemetry-loss safety net.

## Hardware & Bank Mapping (`Layout A`, `__VERSION__: "287"`)

| Control ID | Role | Fans / Pump | Safe PWM Range | Active Mix Cap / Notes |
|---|---|---|---:|---|
| `/lpc/it8696e/control/0` | Side Intake (360mm Radiator) | `3 × Corsair RS120` | `20%–100%` | Ramps to `100%` under CPU/hot-ambient load; paired with `4 s`-immune light-burst plateau |
| `/lpc/it8696e/control/1` | Back Exhaust | `2 × Lian Li B4 120×15 slim` | `10%–26%` (fallback `<= 50%`) | Capped `<= 26%` active across all workloads so case remains strictly positive-pressure (`negPa = 0.00`) |
| `/lpc/it8696e/control/2` | Inner Front Intake | `3 × ARCTIC P12 Pro Reverse` | `5%–100%` | Trails AeroDeck strictly across every curve & `{ room, dust }` shift |
| `/lpc/it8696e/control/3` | Outer Vertical AeroDeck | `3 × ARCTIC P12 Pro PST CO` | `8%–100%` | Leads Inner Front across all steady & transient states (`AeroDeck RPM > Bottom RPM`) |
| `/lpc/it8696e/control/4` | AIO Pump | `Corsair Nautilus 360 RS` | `0%–100%` | Runs silent at `0%` (`1,554 RPM`) below `72.5 °C`, ramps `70%–100%` (`3,169 RPM`) by `78.8 °C` (`upDelay: 4 s`) |

## Key Consolidation Highlights (`83` → `50` Curves)

1. **Shared 25-curve Telemetry-Loss Safety Layer (`all 128 fault masks verified`):**
   - Consolidated duplicated per-control reading-present & fallback graphs into shared `Subtract` (`4`) / `Min` (`3`) / `Max` (`0`) fallback buses:
     - `CPU · telemetry fallback` (`100%` on Radiator & Pump; `Exhaust · CPU telemetry fallback` capped at `50%` on Top Exhaust).
     - `GPU · telemetry fallback` (`Max` over `GPU edge`, `GPU hotspot`, `GPU VRAM` -> `50%` on AeroDeck; `Chassis · GPU telemetry fallback` `45%` on Bottom & Top).
     - `SSD · telemetry fallback` (`42%` on AeroDeck & Top; `Bottom · SSD telemetry fallback` `28%` on Bottom).
     - `DIMM 1 · telemetry fallback` & `DIMM 3 · telemetry fallback` (`30%` on Top).
2. **Zero Dropped Sensors:**
   - All **7 physical sensors** (`cpu`, `edge`, `hotspot`, `vram`, `ssd`, `dimm1`, `dimm3`) remain active in cooling control, including active `GPU VRAM` curves on both `Vertical AeroDeck intake` and `P12 Pro Reverse bottom intake` plus both `DIMM 1` & `DIMM 3` on `B4 top exhaust`.
3. **Hysteresis-Only Cooldown (Removed Post-Load Recovery Trigger):**
   - Replaces trigger curves with tuned asymmetric hysteresis (`50`-curve `cpuTail = 56.69 °C`, `coolTail = 29.15 °C` vs `51`-curve `56.67 °C` / `29.12 °C` after `30 s` cooldown).
4. **Dual-Slope CPU Radiator Strategy (`6 s` plateau + `0 s` high-temp guard):**
   - `RS120 radiator intake · CPU` absorbs desktop & `32 °C` `3 s` CPU micro-bursts smoothly (`maxChassisBurstDelta = 130.1 RPM < 150 RPM`, `maxPumpDelta = 0.0 RPM`), while `RS120 radiator intake · high-temp guard` (`85–91 °C`, `0 s` upDelay) kicks in ahead of thermal throttling and Stage 29 saturation.

## Benchmark Performance (`Noise-Free PFPS` & Full CFD Suites)

Full CFD results recorded in [results.md](../../testing/gen2-opt/results.md):

| Condition | Profile | NF Score | Thermal | Airflow/Dust | Mean Power (W) | Raw Score | Over Target | SSD Max | Max negPa |
|---|---|---:|---:|---:|---:|---|---:|---:|---:|
| `25 °C / 0%` | **`2.0.2-gen2-opt`** | **84.72** | **70.4** | **97.8** | 5.49 | `79.80 [A]` | **9.1 s** | `56.3 °C` | **0.00 Pa** |
| `25 °C / 0%` | `2.0.0-aerodeck` | 84.63 | 70.3 | 96.6 | 5.19 | `79.93 [A]` | 9.3 s | `55.6 °C` | `0.07 Pa` |
| `30 °C / 5%` | **`2.0.2-gen2-opt`** | **78.68** | **65.9** | **98.0** | 8.98 | `72.66 [C]` | 362.5 s | `58.0 °C` | **0.00 Pa** |
| `30 °C / 5%` | `2.0.0-aerodeck` | 78.61 | 65.9 | 96.5 | 7.78 | `73.16 [C]` | 362.1 s | `57.0 °C` | `0.19 Pa` |

The profile beats the benchmark-history high (`2.0.0-aerodeck`, `79.22`) by `0.58` and wins the noise-free PFPS objective at both conditions. A fresh `2.0.0-aerodeck` run on the current 41-stage build measures `79.93`, i.e. `0.13` raw ahead at 25 °C (`0.50` at 30 °C; the 30 °C gap is the spec-documented radiator wall + top-exhaust dust ceiling, see results.md §6): the residual is the spec's `B4 top exhaust <= 26%` dust ceiling (aerodeck runs `30–34%` in the idle/marathon SSD stages and accepts negative pressure). See [results.md §5](../../testing/gen2-opt/results.md) for the trade-off.

### Steady-State Bank Power Breakdown (Total 5-Bank Fan + Pump)
- `idle (25 °C, 0%)`: `2.7 W` (`pwm=20/10/5/8/p0`, `pMean=0.18 Pa`, `neg=0.00`, `airflowDust=100.0`).
- `gaming4k (25 °C, 0%)`: `6.7 W` (`pwm=36/17/18/28/p0`, `pMean=0.37 Pa`, `neg=0.00`, `airflowDust=97.8`).
- `combined (30 °C, 55% dust)`: `26.8 W` (`pwm=100/26/32/48/p100`, `cpu=88.8 °C < 90 °C`, `pMean=1.41 Pa`, `neg=0.00`, `airflowDust=93.3`).

## Companion Files

- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json) — Canonical Fan Control V287 configuration (`50` curves).
- [`fancontrol-b4-matx.hardware.json`](./fancontrol-b4-matx.hardware.json) — Hardware header calibration metadata.
- [`environment.mjs`](./environment.mjs) — Environmental temperature & dust compensation factors.
- [`bios-smart-fan-6.md`](./bios-smart-fan-6.md) — Standalone Gigabyte Smart Fan 6 BIOS fallback tables.
