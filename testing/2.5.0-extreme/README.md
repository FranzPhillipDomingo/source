# `2.5.0 - extreme` (`testing/2.5.0-extreme/` & `test-profiles/2.5.0-extreme/`)

`2.5.0 - extreme` is a **52-curve Fan Control V287** testing profile derived from [`2.3.0 - extreme`](../../stable/2.3.0-extreme/README.md) (`baseProfileId: 'stable110'`, `verticalAerodeck` layout, `Test profiles` category) that eliminates the abrupt upper-end RPM spike by giving **every active cooling curve across all 5 controllable fan/pump banks** an **even 50/50 RPM split**:

- **Bottom half** `[T_start, T_mid]` covers **`idle floor → 50% max RPM`**
- **Top half** `[T_mid, T_max]` covers **`50% → 75% → 100% max RPM`** linearly (no abrupt afterburner jump)

## 50/50 RPM Split Curve Table

| Bank & Sensor | `T_start` (Idle) | `T_mid` (50% RPM / PWM) | `T_max` (100% RPM) | `50–100%` Width (`2.5.0` vs `2.3.0`) |
| --- | --- | --- | --- | --- |
| **Side Radiator** (`3× Corsair RS120`, `20% / 425 RPM → 100% / 2,096 RPM`) | | | | |
| CPU | `59.0 °C` | `77.0 °C` (`1,048 RPM / 50.0%`) | `95.0 °C` | `18.0 °C` (was `16.8 °C`) |
| High-temp guard | `89.0 °C` | `91.0 °C` (`1,048 RPM / 50.0%`) | `93.0 °C` | `2.0 °C` (was `1.4 °C`) |
| GPU hotspot assist | `84.0 °C` | `95.0 °C` (`1,048 RPM / 50.0%`) | `106.0 °C` | `11.0 °C` (was `8.0 °C`) |
| SSD assist | `49.0 °C` | `59.0 °C` (`1,048 RPM / 50.0%`) | `69.0 °C` | `10.0 °C` (was `9.5 °C`) |
| **Back Exhaust** (`2× Lian Li B4 slim`, `10% / 277 RPM → 100% / 2,009 RPM`) | | | | |
| CPU | `79.0 °C` | `87.0 °C` (`1,005 RPM / 37.2%`) | `95.0 °C` | `8.0 °C` (was `2.3 °C`) |
| GPU edge | `71.0 °C` | `83.0 °C` (`1,005 RPM / 37.2%`) | `95.0 °C` | `12.0 °C` (was `2.2 °C`) |
| GPU hotspot | `70.0 °C` | `90.0 °C` (`1,005 RPM / 37.2%`) | `110.0 °C` | `20.0 °C` (was `9.5 °C`) |
| GPU VRAM | `67.0 °C` | `81.0 °C` (`1,005 RPM / 37.2%`) | `95.0 °C` | `14.0 °C` (was `3.0 °C`) |
| SSD | `54.0 °C` | `62.0 °C` (`1,005 RPM / 37.2%`) | `70.0 °C` | `8.0 °C` (was `4.5 °C`) |
| DIMM 1 & DIMM 3 | `55.0 °C` | `70.0 °C` (`1,005 RPM / 37.2%`) | `85.0 °C` | `15.0 °C` (was `10.0 °C`) |
| **Inner Front Bottom** (`3× P12 Pro Reverse`, `5% / 500 RPM → 100% / 3,000 RPM`) | | | | |
| GPU edge | `69.0 °C` | `82.0 °C` (`1,500 RPM / 43.6%`) | `95.0 °C` | `13.0 °C` (was `2.5 °C`) |
| GPU hotspot | `72.0 °C` | `91.0 °C` (`1,500 RPM / 43.6%`) | `110.0 °C` | `19.0 °C` (was `5.7 °C`) |
| GPU VRAM | `71.0 °C` | `83.0 °C` (`1,500 RPM / 43.6%`) | `95.0 °C` | `12.0 °C` (was `2.3 °C`) |
| CPU assist | `89.0 °C` | `92.0 °C` (`1,500 RPM / 43.6%`) | `95.0 °C` | `3.0 °C` (was `0.3 °C`) |
| SSD assist | `57.0 °C` | `63.5 °C` (`1,500 RPM / 43.6%`) | `70.0 °C` | `6.5 °C` (was `3.0 °C`) |
| **Vertical AeroDeck** (`3× P12 Pro PST CO`, `8% / 630 RPM → 100% / 3,000 RPM`) | | | | |
| GPU edge | `62.0 °C` | `77.0 °C` (`1,500 RPM / 41.9%`) | `92.0 °C` | `15.0 °C` (was `7.0 °C`) |
| GPU hotspot | `70.0 °C` | `89.0 °C` (`1,500 RPM / 41.9%`) | `108.0 °C` | `19.0 °C` (was `7.5 °C`) |
| GPU VRAM | `67.0 °C` | `79.5 °C` (`1,500 RPM / 41.9%`) | `92.0 °C` | `12.5 °C` (was `3.5 °C`) |
| CPU assist | `88.0 °C` | `91.0 °C` (`1,500 RPM / 41.9%`) | `94.0 °C` | `3.0 °C` (was `0.6 °C`) |
| SSD assist | `53.0 °C` | `60.75 °C` (`1,500 RPM / 41.9%`) | `68.5 °C` | `7.75 °C` (was `3.5 °C`) |
| **AIO Pump** (`Corsair Nautilus 360 RS`, `0% / 1,554 RPM → 100% / 3,169 RPM`) | | | | |
| CPU boost | `76.5 °C` | `79.5 °C` (`50.0%`) | `82.5 °C` | `3.0 °C` (was `4.0 °C`) |

- **Smooth intake ramp-down:** `SelectedCommandStepDown: 3` (`3%/s`) on `Bottom` (`control/2`) and `Vertical AeroDeck` (`control/3`) prevents transient negative-pressure spikes when radiator fans stall.

## Companion `2.5.0 - extreme cooling` Profile (`fancontrol-b4-matx-cooling.json`)

`2.5.0 - extreme cooling` is the max-cooling variant of `2.5.0 - extreme` (`52` V287 curves, `baseProfileId: 'stable110'`, `verticalAerodeck` layout, `Test profiles` category), keeping the exact same hardware headers, calibrations, and 128-mask telemetry-loss structure while pinning **all 5 controllable banks** (`RS120` radiator, `Lian Li B4` slim back exhaust, `P12 Pro Reverse` inner front intake, `P12 Pro PST CO` Vertical AeroDeck intake, and `Corsair Nautilus 360 RS` AIO pump) and **all 128 sensor-loss fallbacks** to **`100%`** from `25 °C` up (including idle and light loads), with the installed Adrenalin GPU curve left unchanged.

## Companion Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json) — Fan Control V287 configuration (`52` curves).
- [`fancontrol-b4-matx.hardware.json`](./fancontrol-b4-matx.hardware.json) — Hardware header metadata (`Test profiles` category).
- [`fancontrol-b4-matx-cooling.json`](./fancontrol-b4-matx-cooling.json) — Max-cooling Fan Control V287 configuration (`52` curves, all 5 banks pinned to `100%`).
- [`fancontrol-b4-matx-cooling.hardware.json`](./fancontrol-b4-matx-cooling.hardware.json) — Hardware header metadata for `2.5.0 - extreme cooling` (`Test profiles` category).
- [`environment.mjs`](./environment.mjs) — Environmental temperature & dust compensation factors (`extreme250CurveShift`).
- [`evaluate.spec.ts`](./evaluate.spec.ts) — Full 5-test CFD, 50/50-split, and 128-mask verification suite.
- [`evaluate-cooling.spec.ts`](./evaluate-cooling.spec.ts) — Full 5-test CFD and 128-mask verification suite for `2.5.0 - extreme cooling` vs `2.5.0 - extreme`.
- [`results.md`](./results.md) — Recorded 41-stage CFD benchmark comparison vs `2.3.0 - extreme`, `2.2.0-gen2-opt`, and `2.5.0 - extreme cooling`.
- Loadable Workbench/Benchmarker mirrors: [`test-profiles/2.5.0-extreme/`](../../test-profiles/2.5.0-extreme/fancontrol-b4-matx.json) and [`fancontrol-b4-matx-cooling.json`](../../test-profiles/2.5.0-extreme/fancontrol-b4-matx-cooling.json).
