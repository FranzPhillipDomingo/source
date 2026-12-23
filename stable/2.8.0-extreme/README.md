# `2.8.0 - extreme`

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

## Verified 41-Stage Full CFD Benchmark (`30 °C / 5% dust`)

| Profile | Score | Grade | Thermal | Acoustic | Dust | Stability | Over-Target |
| --- | ---: | :---: | ---: | ---: | ---: | ---: | ---: |
| `2.7.0 - extreme` | 80.15 | A | 72.3 | 63.1 | 97.7 | 99.4 | 0.0 s |
| `2.7.0 - extreme (P12 Pro PST Rad)` | 78.56 | A | 72.6 | 61.0 | 97.7 | 99.4 | 0.0 s |
| **`2.8.0 - extreme`** | **79.63** | **A** | **71.7** | **63.8** | **97.5** | **99.3** | **0.0 s** |
