# AIO Pump — Corsair Nautilus 360 RS

- **Model**: Corsair Nautilus 360 RS Integrated Pump (×1)
- **Control Identifier**: `/lpc/it8696e/control/4`
- **Fan Sensor Identifier**: `/lpc/it8696e/fan/4`
- **RPM Range**: 1,554 – 3,184 RPM
- **Max Airflow**: N/A (liquid loop)
- **Max Static Pressure**: N/A (liquid loop)
- **Rated Power**: 5.0 W max at 12 V
- **Individual Rotors**: Pump Impeller (`pump`)

## Control Settings

- **Nickname**: AIO Pump - Nautilus 360 RS
- **Selected Curve**: [Nautilus pump](../curves/nautilus-pump.md)
- **Min / Max %**: 0% – 100%
- **Step Up / Down**: 100%/s / 4%/s
- **Calibration Points**: 12

## PWM → RPM Calibration Table

| PWM % | RPM |
| ---: | ---: |
| 0% | 1,554 RPM |
| 1% | 1,574 RPM |
| 10% | 1,720 RPM |
| 20% | 1,896 RPM |
| 30% | 2,052 RPM |
| 40% | 2,215 RPM |
| 50% | 2,377 RPM |
| 60% | 2,516 RPM |
| 70% | 2,671 RPM |
| 80% | 2,833 RPM |
| 90% | 3,030 RPM |
| 100% | 3,184 RPM |

## Engineering Notes

Idles silently at 0% (1,554 RPM) through desktop and gaming loads, ramps through 46.9–90% under sustained CPU loads, and reaches full 100% (3,184 RPM) by 94 °C raw CPU (upgraded from 2.7.0’s 89.8% cap).
