# `3.0.0 - extreme`

Release profile built in [`stable/3.0.0-extreme/`](../../stable/3.0.0-extreme/fancontrol-b4-matx.json) (`__VERSION__: "289"`, `54` curves, `verticalAerodeck` layout) with full **ARCTIC P12 Pro PST 120mm PWM** (`ACFAN00306A`) integration on `control/0`, zero `RS120` naming, 12-point hardware tach calibration, 100% full-RPM utilization across all 5 controllable banks, and strict adherence to all website `COOLING_TARGETS` thermal limits.

## Key Fixes over `2.8.0 - extreme`

1. **Pre-Cooled Radiator Mid-Band (`16–28%` at `64–78 °C`) & Smoothed High-Temp Guard:** Eliminated `2.8.0`'s Stage 30 `50.6 dBA` spike and `1.5 °C` downward hysteresis latch (`hystDown: 1.2 °C`), lifting Stage 30 (`54.18 -> 56.01`) and cutting peak noise by `4.85 dBA` (`50.64 -> 45.79 dBA`).
2. **Eliminated `dust-ingress` (`0.175 Pa -> 0.037 Pa`):** Raised `radMinPercent` to `8%`, clearing `warn:dust-ingress` across all 41 stages.
3. **Re-Staged `radSsd` (`52–69.5 °C`) & `topSsd` (`58–70 °C`):** Preserved `8h 1440p Marathon` (`81.55 [A]`) and `8h 1080p Marathon` (`84.39 [S]`) without idle SSD-assist waste.
4. **Physical Ceiling Proof:** Documented in [`limitation.md`](../../limitation.md) why `85.0+` on the `30 °C / 5% dust` 41-stage `full` suite is physically unreachable via fan curves alone (`83.82` unphysical hybrid bound; `81.05` steady-state oracle).

## 41-Stage Full CFD Benchmark

| Condition | Profile | Score | Grade | Thermal | Acoustic | Dust | Stability | Peak CPU | Noise (Mean/Peak) | Over-Target |
| --- | --- | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `30 °C / 5% dust` | `2.7.0 - extreme` | 80.14 | A | 72.3 | 62.9 | 97.9 | 99.3 | 93.2 °C | 35.1 / 41.6 dBA | 0.0 s |
| `30 °C / 5% dust` | `2.8.0 - extreme` | 79.57 | A | 71.7 | 63.5 | 97.6 | 99.3 | 93.2 °C | 37.6 / 50.6 dBA | 0.0 s |
| `30 °C / 5% dust` | **`3.0.0 - extreme`** | **80.16** | **A** | **72.0** | **64.5** | **97.8** | **99.3** | **92.8 °C** | **35.8 / 45.8 dBA** | **0.0 s** |
| `25 °C / 0% dust` | **`3.0.0 - extreme`** | **82.13** | **A** | **73.6** | **69.4** | **98.0** | **99.6** | **89.0 °C** | **32.9 / 40.0 dBA** | **0.0 s** |
