# `2.8.0 - extreme`

Release profile built in [`stable/2.8.0-extreme/`](../../stable/2.8.0-extreme/fancontrol-b4-matx.json) (`__VERSION__: "289"`, `54` curves, `verticalAerodeck` layout) with full **ARCTIC P12 Pro PST 120mm PWM** (`ACFAN00306A`) integration on `control/0`, zero `RS120` naming, 12-point hardware tach calibration, 100% full-RPM utilization across all 5 controllable banks, and strict adherence to all website `COOLING_TARGETS` thermal limits (`CPU <= 95 °C`, `GPU Hotspot <= 110 °C`, `GPU Edge <= 83 °C`, `GPU VRAM <= 92 °C`, `SSD <= 70 °C`, `DIMM <= 85 °C`).

## Key Improvements over `2.7.0 - extreme (P12 Pro PST Rad)`

1. **Zero `RS120` Naming**: All radiator curves, controls, sensors, and `environment.mjs` keys renamed to `P12 Pro PST radiator intake ...`.
2. **12-Point P12 Pro PST Calibration**: Populated `[[1,0,false],[5,600,false],...,[100,3000,false]]` on `/lpc/it8696e/control/0`.
3. **Full 100% RPM Utilization**: Every active cooling curve across all 5 banks (including `Nautilus pump · CPU boost`, previously capped at `89.8%`) reaches `100%` PWM approaching throttling.
4. **Website Thermal Limits Enforced**: Fixed `2.7.0`'s `92–95 °C` GPU edge and `97 °C` GPU VRAM ceilings down to `<= 83 °C` and `<= 92 °C` respectively.
5. **Modular CPU-Loss Radiator Fallback**: Added `Radiator · CPU fallback duty` (`60%`, `1,980 RPM`) and `Radiator · CPU telemetry fallback` (`Mix Min`), recovering `+1.90 pts` on Stage 31 (`Fail sensor · CPU lost`) vs `2.7.0-extreme`.

## 41-Stage Full CFD Benchmark (`30 °C / 5% dust`)

| Profile | Score | Grade | Thermal | Acoustic | Dust | Stability | Peak CPU | Noise (Mean/Peak) | Over-Target |
| --- | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `2.7.0 - extreme` | 80.15 | A | 72.3 | 63.1 | 97.7 | 99.4 | 93.1 °C | 35.1 / 41.6 dBA | 0.0 s |
| `2.7.0 - extreme (P12 Pro PST Rad)` | 78.56 | A | 72.6 | 61.0 | 97.7 | 99.4 | 92.3 °C | 38.3 / 47.4 dBA | 0.0 s |
| **`2.8.0 - extreme`** | **79.63** | **A** | **71.7** | **63.8** | **97.5** | **99.3** | **93.1 °C** | **37.5 / 50.4 dBA** | **0.0 s** |
