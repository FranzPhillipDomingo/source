# `3.0.0 - extreme`

Stable release profile for the **Lian Li B4-mATX (Vertical AeroDeck)** rig with **full ARCTIC P12 Pro PST 120mm PWM** integration on the 360 mm side radiator (`control/0`), zero `RS120` naming, 100% full-RPM utilization across all 5 controllable banks, and strict adherence to all website `COOLING_TARGETS` thermal limits.

## Website Hardware Thermal Limits

| Sensor | Hardware | Website Limit |
| --- | --- | ---: |
| CPU | AMD Ryzen 7 9800X3D | 95 °C |
| GPU Hotspot | Gigabyte RX 9070 GRE | 110 °C |
| GPU Edge | Gigabyte RX 9070 GRE | 83 °C |
| GPU VRAM | 12 GB GDDR6 | 92 °C |
| SSD | Samsung 9100 PRO | 70 °C |
| DIMM A2 / B2 | DDR5-6000 | 85 °C |
| AIO Coolant | Corsair Nautilus 360 RS | 50 °C |

## Documentation

- **Fan Hardware (7 banks + index)**: [fans/README.md](./fans/README.md)
- **Fan Curves (54 curves + Adrenalin + index)**: [curves/README.md](./curves/README.md)
- **Physical Ceiling Analysis**: [limitation.md](../../limitation.md)

## Verified 41-Stage Full CFD Benchmark

| Condition | Profile | Score | Grade | Thermal | Acoustic | Dust | Stability | Over-Target |
| --- | --- | ---: | :---: | ---: | ---: | ---: | ---: | ---: |
| `30 °C / 5% dust` | `2.7.0 - extreme` | 80.14 | A | 72.3 | 62.9 | 97.9 | 99.3 | 0.0 s |
| `30 °C / 5% dust` | `2.8.0 - extreme` | 79.57 | A | 71.7 | 63.5 | 97.6 | 99.3 | 0.0 s |
| `30 °C / 5% dust` | **`3.0.0 - extreme`** | **80.16** | **A** | **72.0** | **64.5** | **97.8** | **99.3** | **0.0 s** |
| `25 °C / 0% dust` | **`3.0.0 - extreme`** | **82.13** | **A** | **73.6** | **69.4** | **98.0** | **99.6** | **0.0 s** |
