# GPU Fans — 3× Gigabyte Radeon RX 9070 GRE GAMING OC 12G

- **Model**: Gigabyte Windforce Triple-Fan (Zero RPM) (×3)
- **Control Identifier**: `ADLX/AMD Radeon RX 9070 GRE/768/control`
- **Fan Sensor Identifier**: `ADLX/AMD Radeon RX 9070 GRE/768/fan`
- **RPM Range**: 0 – 3,843 RPM (Zero RPM < 50 °C hotspot)
- **Max Airflow**: GPU-integrated
- **Max Static Pressure**: GPU-integrated
- **Rated Power**: 9.0 W max
- **Individual Rotors**: GPU Left (`gpu-0`), GPU Center (`gpu-1`), GPU Right (`gpu-2`)

## Control Settings

- **Nickname**: GPU Fans - RX 9070 GRE
- **Selected Curve**: Managed by AMD Adrenalin ([adrenalin-gpu-rx-9070-gre.md](../curves/adrenalin-gpu-rx-9070-gre.md))
- **Min / Max %**: 0% – 100%
- **Step Up / Down**: 30%/s / 6%/s
- **Calibration Points**: 12

## PWM → RPM Calibration Table

| PWM % | RPM |
| ---: | ---: |
| 0% | 0 RPM |
| 1% | 1,062 RPM |
| 10% | 1,062 RPM |
| 20% | 1,062 RPM |
| 30% | 1,489 RPM |
| 40% | 1,919 RPM |
| 50% | 2,240 RPM |
| 60% | 2,621 RPM |
| 70% | 2,935 RPM |
| 80% | 3,176 RPM |
| 90% | 3,448 RPM |
| 100% | 3,843 RPM |

## Engineering Notes

Managed by AMD Adrenalin software with Zero RPM enabled. See [adrenalin-gpu-rx-9070-gre.md](../curves/adrenalin-gpu-rx-9070-gre.md) for the paired Adrenalin curve.
