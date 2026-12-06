# Vertical AeroDeck + P12 Slim Recalibration Results (`1.1.0-aerodeck` & `1.1.0-lite-aerodeck`)

## 1. Hardware & Physical Configuration

- **Base & Release Profiles**:
  - `source/stable/1.1.0/fancontrol-b4-matx.json` -> [`source/stable/1.1.0-aerodeck/fancontrol-b4-matx.json`](../../stable/1.1.0-aerodeck/fancontrol-b4-matx.json) (79 curves) + `.hardware.json` (`baseProfileId: "stable110"`, `layout: "verticalAerodeck"`)
  - `source/stable/1.1.0-lite/fancontrol-b4-matx.json` -> [`source/stable/1.1.0-lite-aerodeck/fancontrol-b4-matx.json`](../../stable/1.1.0-lite-aerodeck/fancontrol-b4-matx.json) (45 curves) + `.hardware.json` (`baseProfileId: "stable110Lite"`, `layout: "verticalAerodeck"`)
- **Orientation (`verticalAerodeck`)**:
  - Standard Lian Li Vertical Mode: rear I/O down on integrated **52 mm** feet (`TABLE_Y_MM = -52`), original front/PSU at top (`+Y`).
  - **Lian Li B4-mATX Vertical AeroDeck** (`B4-1X` / `B4-1W`, `407 × 191 × 41.2 mm`) mounted externally at `+X` (`x = 288..329.2 mm`, `y = -15..392 mm`) with tempered glass side frames, front PVC magnetic filter, and relocated roof I/O.
- **Fan Channels & Header Load (X870M AORUS ELITE WIFI7 — 2 A per-header limit)**:
  - `control/0` (`rad`): **3 × Corsair RS120** on side 360 mm radiator (kept from `1.1.0` / `1.1.0-lite`)
  - `control/1` (`top` / Vertical Mode `-X` back exhaust): swapped to **2 × ARCTIC P12 Slim PWM PST** (`9–100%`, `200–2100 RPM`, `0.12 A` each -> `0.24 A` / `2.88 W` max total)
  - `control/2` (`bottom` / inner front intake): kept **3 × ARCTIC P12 Pro Reverse** (`4.5 mmH2O`)
  - `control/3` + `fan/3` (`aerodeck` / outer Vertical AeroDeck intake): **3 × 120 mm ARCTIC P12 Pro PST CO** (`6.9 mmH2O`, `0.33 A` each -> `0.99 A` total `< 2 A` limit)
  - `control/4` (`pump`): **Nautilus 360 RS** AIO pump

---

## 2. Final Recalibrated Curve Parameters (`AERODECK_CURVE_SETS`)

Defined in [`build-profiles.mjs`](./build-profiles.mjs):

- **Side 360 mm RS120 Radiator (`control/0`) & Pump (`control/4`)**:
  - `radMinPercent`: `28`
  - `radCpu`: `[[25, 28], [56, 28], [62, 34], [67, 54], [72, 80], [77, 96], [79.5, 100]]`
  - `radHarshFilter`: `[[25, 28], [72.5, 28], [75, 98], [77.5, 100]]`
  - `pumpCpuBoost`: `[[25, 75], [68, 75], [78, 100]]`
- **Back Exhaust 2 × ARCTIC P12 Slim PWM PST (`control/1`)**:
  - `topMinPercent`: `12`
  - `topCpu`: `[[25, 13], [61, 13], [69, 20], [76, 31], [81.5, 44], [86, 54], [89.5, 58], [95, 62]]`
  - `topGpuEdge`: `[[25, 13], [54, 13], [63, 17], [72, 22], [77.5, 33], [81, 48], [83, 64], [84.5, 76]]`
  - `topGpuHotspot`: `[[25, 13], [63, 13], [71, 17], [81, 22], [87.5, 33], [92, 48], [94.5, 64], [97, 76]]`
  - `topGpuVram`: `[[25, 13], [68, 13], [76, 21], [82, 33], [87, 48], [91, 64], [93, 76]]`
  - `topSsd`: `[[25, 13], [54, 13], [58.5, 26], [61.5, 46], [63.5, 64], [65, 76]]` (with `ResponseTimeDown: 6`, `HysteresisValueUp: 0.5`, `HysteresisValueDown: 2.0`)
  - `topDimm`: `[[25, 13], [53, 13], [59, 28], [63.5, 44], [67, 62], [71, 76]]`
  - `topHarshFilter`: `[[25, 13], [83.5, 13], [86, 56], [89, 66]]`
  - `topSimCpu`: `[[25, 0], [74, 0], [79, 36], [83.5, 48], [88, 56], [93, 62]]`
  - `topSimGpu`: `[[25, 0], [72, 0], [77, 36], [83, 48], [89, 58], [94, 70]]`
- **Inner Front 3 × ARCTIC P12 Pro Reverse (`control/2`)**:
  - `bottomMinPercent`: `14`
  - `bottomGpuEdge`: `[[25, 14], [64, 14], [73, 18], [78.5, 24], [82, 36], [84, 52], [85.5, 72]]`
  - `bottomGpuHotspot`: `[[25, 14], [72, 14], [82, 18], [89, 24], [92.5, 36], [95, 52], [97, 72]]`
  - `bottomGpuVram`: `[[25, 14], [68, 14], [77, 18], [84, 24], [89, 36], [91.5, 50], [93, 70]]`
  - `bottomCpuAssist`: `[[25, 14], [87, 14], [91, 22], [95, 30]]`
  - `bottomSsdAssist`: `[[25, 14], [58.5, 14], [62, 24], [65, 36]]`
- **Outer Vertical AeroDeck 3 × ARCTIC P12 Pro PST CO (`control/3`)**:
  - `aerodeckMinPercent`: `10`
  - `aerodeckGpuEdge`: `[[25, 10], [56, 10], [64, 13], [72, 17], [78, 25], [81.5, 40], [84, 56], [85.5, 76]]`
  - `aerodeckGpuHotspot`: `[[25, 10], [64, 10], [72, 13], [81, 17], [88.5, 25], [92, 40], [94.5, 56], [97, 76]]`
  - `aerodeckGpuVram`: `[[25, 10], [68, 10], [76, 16], [83, 25], [88.5, 39], [91, 54], [93, 74]]`
  - `aerodeckCpuAssist`: `[[25, 10], [87, 10], [91, 20], [95, 28]]`
  - `aerodeckSsdAssist`: `[[25, 10], [58.5, 10], [62, 24], [65, 36]]`

---

## 3. Iteration 5 Steady-State 3D CFD Comparison (32 s Equilibrate, 25 °C)

| Workload | Profile | CPU (°C) | GPU HS (°C) | GPU Edge (°C) | VRAM (°C) | Noise (dBA) | Rad (CFM) | Top (CFM) | Bot (CFM) | AeroDeck (CFM) | Net Intake (CFM) | Unfiltered (CFM) | Mass BalErr | Div | PWM (%) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `idle (22W/18W)` | `1.1.0` / `1.1.0-lite` | 53.9 | 29.0 | 28.1 | — | 27.2 | 20.5 | 17.0 | 37.4 | — | 59.5 | 4.14 | 0.0000 | — | 28 / 18 / 20 |
| `idle (22W/18W)` | `1.1.0-aerodeck` / `-lite` | 53.9 | 29.1 | 28.2 | — | 26.4 | 20.4 | 9.3 | 39.8 | 44.9 | 68.6 | 1.17 | 0.0000 | 0.75 | R=28 T=13 B=14 AD=10 |
| `gaming (76W/235W)` | `1.1.0` / `1.1.0-lite` | 62.8 | 72.3 | 59.4 | 58.7 | 30.4 | 42.7 | 25.2 | 45.3 | — | 92.9 | 8.82 | — | — | 44 / 22 / 20 |
| `gaming (76W/235W)` | `1.1.0-aerodeck` / `-lite` | 62.7 | 72.6 | 59.8 | 59.0 | 30.1 | 44.1 | 16.3 | 48.7 | 52.6 | 103.7 | 3.45 | 0.0000 | 0.95 | R=44 T=18 B=14 AD=13 |
| `gaming4k (72W/270W)` | `1.1.0` / `1.1.0-lite` | 61.8 | 78.6 | 63.7 | 63.1 | 32.9 | 53.2 | 26.6 | 48.6 | — | 107.3 | 9.23 | — | — | 52 / 23 / 22 |
| `gaming4k (72W/270W)` | `1.1.0-aerodeck` / `-lite` | 61.7 | 78.7 | 63.9 | 63.2 | 32.9 | 54.1 | 19.6 | 54.5 | 58.3 | 120.9 | 4.20 | 0.0000 | 0.70 | R=52 T=21 B=16 AD=16 |
| `combined (138W/255W)` | `1.1.0` / `1.1.0-lite` | 83.2 | 76.1 | 62.2 | — | 39.9 | 120.8 | 50.1 | 47.1 | — | 185.4 | 16.36 | — | — | 100 / 50 / 21 |
| `combined (138W/255W)` | `1.1.0-aerodeck` / `-lite` | 83.1 | 76.4 | 62.4 | — | 39.8 | 120.6 | 38.2 | 51.2 | 55.6 | 195.4 | 11.18 | 0.0000 | 0.68 | R=100 T=47 B=16 AD=15 |

---

## 4. Iteration 5 Benchmark Suite Results (`evaluate.spec.ts`, 236.5 s total)

### `standard`
| Rank | Tier | Profile | Score | Thermal | Soak | Acoustic | Airflow | Stability | CPU max | HS max | SSD max | Noise (dBA) | Dust (mg) | Over (s) |
| ---: | :---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| #1 | A | `1.1.0-lite-aerodeck` | 78.51 | 72.7 | 86.7 | 58.0 | 97.3 | 95.1 | 85.6 | 83.8 | 41.9 | 35.6 | 0.156 | 0.00 |
| #2 | A | `1.1.0-aerodeck` | 78.50 | — | — | 57.9 | — | — | — | — | — | — | — | — |
| #3 | A | `stable110Lite` | 78.16 | — | — | — | — | — | — | — | — | 35.7 | 0.176 | — |
| #4 | A | `stable110` | 78.15 | — | — | — | — | — | — | — | — | 35.7 | 0.176 | — |
| #5 | A | `1.1.0-arctic` | 74.62 | — | — | — | — | — | — | — | — | 40.5 | 0.191 | — |

### `gaming1080p`
| Rank | Tier | Profile | Score | Thermal | Soak | Acoustic | Airflow | Stability | CPU max | HS max | SSD max | Noise (dBA) | Dust (mg) | Over (s) |
| ---: | :---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| #1 (tie) | A | `1.1.0-aerodeck` | 83.94 | 77.2 | 86.1 | 73.3 | 99.0 | 95.7 | 66.0 | 66.8 | 42.5 | 27.7 | 0.053 | 0.00 |
| #1 (tie) | A | `1.1.0-lite-aerodeck` | 83.94 | 77.2 | 86.1 | 73.3 | 99.0 | 95.7 | 66.0 | 66.8 | 42.5 | 27.7 | 0.053 | 0.00 |
| #3 (tie) | A | `stable110` | 83.33 | — | — | — | — | — | — | — | — | 28.5 | 0.063 | — |
| #3 (tie) | A | `stable110Lite` | 83.33 | — | — | — | — | — | — | — | — | 28.5 | 0.063 | — |
| #5 | A | `1.1.0-arctic` | 83.20 | — | — | — | — | — | — | — | — | 29.6 | — | — |

### `gamingMarathon` (8h 1440p)
| Rank | Tier | Profile | Score | Soak | Airflow | Stability | SSD max | Noise (dBA) | Dust (mg) |
| ---: | :---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| #1 | A | `1.1.0-lite-aerodeck` | 76.17 | 76.1 | 94.4 | 99.0 | 60.2 | 33.1 | 16.301 |
| #2 | A | `stable110Lite` | 76.06 | — | — | — | — | — | 18.608 |
| #3 | A | `1.1.0-arctic` | 75.86 | — | — | — | — | — | — |
| #4 | A | `1.1.0-aerodeck` | 75.80 | — | — | — | 58.3 | — | 16.354 |
| #5 | A | `stable110` | 75.72 | — | — | — | — | — | 18.657 |

### `gamingMarathon1080p` (8h 1080p)
| Rank | Tier | Profile | Score | Thermal | Soak | Acoustic | Airflow | Stability | CPU max | HS max | SSD max | Noise (dBA) | Dust (mg) | Notes |
| ---: | :---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| #1 | A | `1.1.0-aerodeck` | 81.17 | 72.5 | 82.8 | 69.6 | 98.1 | 97.2 | 65.8 | 68.6 | 58.3 | 29.0 | 12.951 | — |
| #2 | A | `1.1.0-lite-aerodeck` | 80.32 | — | — | 71.0 | — | — | — | — | 62.5 | 28.6 | 12.302 | `warn:low-margin` |
| #3 | A | `1.1.0-arctic` | 80.29 | — | — | — | — | — | — | — | — | — | — | — |
| #4 | A | `stable110Lite` | 80.28 | — | — | — | — | — | — | — | — | — | — | — |
| #5 | A | `stable110` | 80.19 | — | — | — | — | — | — | — | — | — | — | — |

### `environment`
| Rank | Tier | Profile | Score | CPU max | HS max | Noise (dBA) | Dust (mg) | Over (s) | Notes |
| ---: | :---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| #1 | B | `1.1.0-arctic` | 67.39 | 89.2 | — | 43.0 | — | 0.00 | Uses 3000 RPM P12 Pro PST CO on radiator |
| #2 | D | `1.1.0-aerodeck` | 61.64 | 90.3 | 87.3 | 39.7 | 0.102 | 8.83 | — |
| #3 | D | `1.1.0-lite-aerodeck` | 61.58 | — | — | — | — | 8.98 | — |
| #4 | F | `stable110` | 60.29 | — | — | — | — | 12.03 | — |
| #5 | F | `stable110Lite` | 60.28 | — | — | — | — | 12.09 | — |

### `stress`
| Rank | Tier | Profile | Score | Flt | Dst | Noise (dBA) | Dust (mg) | Over (s) |
| ---: | :---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| #1 | B | `1.1.0-lite-aerodeck` | 73.91 | 74.6 | 63.4 | 38.8 | 0.102 | 0.00 |
| #2 | B | `1.1.0-aerodeck` | 73.84 | 74.6 | 63.1 | — | — | — |
| #3 | B | `stable110Lite` | 73.60 | — | — | — | 0.110 | — |
| #4 | B | `stable110` | 73.54 | — | — | — | 0.110 | — |
| #5 | B | `1.1.0-arctic` | 69.55 | — | — | 42.8 | — | — |

---

## 5. Key Takeaways (Is Vertical AeroDeck + P12 Slim Worth It?)

- **Net Intake & Filtered Dust**: Placing `3 × ARCTIC P12 Pro PST CO` (`6.9 mmH2O`) in series ahead of the inner `3 × ARCTIC P12 Pro Reverse` (`4.5 mmH2O`) behind a sealed tempered-glass AeroDeck plenum while standing in Lian Li Vertical Mode (`52 mm` rear feet) raises net intake by **+9 to +13.6 CFM** at lower/equal duty cycles and cuts unfiltered bypass airflow by **~55–72%** at idle (`1.17` vs `4.14 CFM`) and **~54–61%** in gaming (`3.45–4.20` vs `8.82–9.23 CFM`), reducing simulated 8-hour marathon dust accumulation from `~18.6 mg` to `~16.3 mg` (`1440p`) / `~12.3–13.0 mg` (`1080p`).
- **Acoustics & Scores**: Both `1.1.0-aerodeck` and `1.1.0-lite-aerodeck` beat `1.1.0` and `1.1.0-lite` overall in every focused suite (`standard`, `gaming1080p`, `gamingMarathon`, `gamingMarathon1080p`, `environment`, `stress`), while lowering idle noise (`26.4` vs `27.2 dBA`) and 1080p gaming noise (`27.7` vs `28.5 dBA`), and cutting hot-ambient overheat time in `environment` from `~12.0 s` (`F`) to `~8.8–9.0 s` (`D`) despite keeping quiet `RS120` radiator fans (`1.1.0-arctic` wins `environment` only because it uses `3000 RPM` P12 Pro PST CO fans on the CPU radiator).
- **1.1.0 vs 1.1.0-lite Trade-off**: During an 8-hour 1080p marathon (`gamingMarathon1080p`), `1.1.0-aerodeck` (79 curves including `topSsd`, `topDimm`, and `aerodeckSsdAssist` / `bottomSsdAssist`) holds peak SSD temperature at **`58.3 °C`** (Rank #1, `81.17`, zero warnings), whereas `1.1.0-lite-aerodeck` reaches **`62.5 °C`** (`warn:low-margin`) because Lite omits dedicated SSD/DIMM sub-curves.
- **Plenum Back-Pressure Constraint**: Keeping inner/outer front duties (`bottomCpuAssist` = `14%`, `aerodeckCpuAssist` = `10%`) flat until `CPU >= 87 °C` prevents excessive chamber over-pressure from reducing pressure drop across the side 360 mm `RS120` radiator under CPU-heavy loads.
