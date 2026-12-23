# `2.7.0 - extreme (P12 Pro PST Rad)`

Profile derived from [`stable/2.7.0-extreme`](../../stable/2.7.0-extreme/fancontrol-b4-matx.json) (`__VERSION__: "289"`, `52` curves, `verticalAerodeck` layout) with the **3× side radiator intake** (`control/0`) swapped from **Corsair RS120** to **ARCTIC P12 Pro PST 120mm PWM** (Fluid Dynamic Bearing, `ACFAN00306A`) and all CPU-sensor curves tightened to `≤ 95.0 °C`. Registered as a **Stable release** (`stable270ExtremeP12ProPst`) in [`stable/2.7.0-extreme-p12-pro-pst/`](../../stable/2.7.0-extreme-p12-pro-pst/fancontrol-b4-matx.json).

## Fan Specification Comparison (3× Side Radiator Intake)

| Metric | Corsair RS120 (Old) | ARCTIC P12 Pro PST (New) | Delta |
| --- | ---: | ---: | --- |
| Dimensions | 120 × 120 × 25 mm | 120 × 120 × 25 mm | Drop-in |
| Bearing | Magnetic Dome | Fluid Dynamic Bearing (FDB) | — |
| PWM Spin Range | 20% – 100% (0 RPM < 20%) | 5% – 100% (0 RPM < 5%) | −15% min duty |
| RPM Range | 425 – 2,096 RPM | 600 – 3,000 RPM | +904 RPM ceiling |
| Max Free-Air Flow | 72.8 CFM | 77.0 CFM (131 m³/h) | +5.8% |
| Max Static Pressure | 4.15 mmH₂O | 6.90 mmH₂O | +66.3% |
| Rated Current (3×) | 0.40 A (14.40 W) | 0.33 A (11.88 W) | −17.5% |

## Control & Curve Recalibration (`≤ 95 °C` CPU Ceilings)

- **Radiator control (`control/0`)**: `MinimumPercent: 8` (`630 RPM`, +3% above 5% zero-RPM cutoff, `32.2 CFM` matching RS120 `27%` = `31.8 CFM`), `SelectedCommandStepDown: 5` (`%/s`), `Calibration: []` (cleared RS120 tach table).
- **Radiator curves**:
  - `RS120 radiator intake · CPU`: `[[25, 8], [59.3, 8], [63.3, 14.5], [73.8, 14.5], [77.3, 24.2], [86.3, 48.8], [90.8, 72.6], [94, 100]]`
  - `RS120 radiator intake · high-temp guard`: `[[25, 8], [90, 8], [91, 19.2], [92, 32.7], [93, 54], [94, 100]]`
  - `RS120 radiator intake · GPU hotspot assist`: `[[25, 8], [84, 8], [89.5, 24.5], [95, 37.4], [100.5, 59.2], [106, 100]]`
  - `RS120 radiator intake · SSD assist`: `[[25, 8], [49, 8], [54, 23.6], [59, 36.6], [64, 58.3], [69, 100]]`
- **Case-bank CPU curves (`≤ 95 °C`)**:
  - `B4 top exhaust · CPU`: `[[25, 10], [83, 10], [87, 10], [91, 10], [93, 10], [95, 100]]`
  - `P12 Pro Reverse bottom intake · CPU assist`: `[[25, 5], [90, 5], [91.5, 5], [92.5, 5], [93.5, 5.9], [95, 100]]`
  - `Vertical AeroDeck intake · CPU assist`: `[[25, 8], [91, 8], [92.5, 28.8], [93.5, 51], [94.5, 80.2], [95, 100]]`

## 41-Stage Full CFD Benchmark vs `2.7.0 - extreme`

| Environment | Profile | Score | Grade | Thermal | Acoustic | Dust | Stability | Peak CPU | Noise (Mean/Peak) | Over-Target |
| --- | --- | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `30 °C / 5% dust` | `2.7.0 - extreme` | 79.79 | A | 72.2 | 62.8 | 97.2 | 99.3 | 93.9 °C | 35.5 / 43.2 dBA | 0.0 s |
| `30 °C / 5% dust` | `P12 Pro PST Rad` | 78.06 | A | 72.6 | 60.3 | 97.3 | 99.4 | 92.6 °C | 39.2 / 49.1 dBA | 0.0 s |
| `25 °C / 0% dust` | `2.7.0 - extreme` | 81.58 | A | 73.7 | 68.5 | 97.4 | 99.2 | 89.4 °C | 33.4 / 41.7 dBA | 0.0 s |
| `25 °C / 0% dust` | `P12 Pro PST Rad` | 80.90 | A | 74.0 | 67.0 | 97.4 | 99.2 | 88.9 °C | 36.2 / 46.8 dBA | 0.0 s |
