# Back / Top Exhaust — 2× Lian Li B4 Stock 120×15 mm Slim

- **Model**: Lian Li B4 Stock 120×15 mm Slim PWM (×2)
- **Control Identifier**: `/lpc/it8696e/control/1`
- **Fan Sensor Identifier**: `/lpc/it8696e/fan/1`
- **RPM Range**: 277 – 2,009 RPM (stops < 10% PWM)
- **Max Airflow**: 64.2 CFM per fan
- **Max Static Pressure**: 2.40 mmH₂O
- **Rated Power**: 0.18 A per fan (4.32 W bank max at 12 V)
- **Individual Rotors**: Upper-Rear Exhaust (`top-0`), Lower-Rear Exhaust (`top-1`)

## Control Settings

- **Nickname**: Back Exhaust - Lian Li B4 Stock Slim Fans
- **Selected Curve**: [B4 top exhaust](../curves/b4-top-exhaust.md)
- **Min / Max %**: 10% – 100%
- **Step Up / Down**: 100%/s / 13%/s
- **Calibration Points**: 11

## PWM → RPM Calibration Table

| PWM % | RPM |
| ---: | ---: |
| 1% | 0 RPM |
| 10% | 277 RPM |
| 20% | 577 RPM |
| 30% | 840 RPM |
| 40% | 1,070 RPM |
| 50% | 1,256 RPM |
| 60% | 1,438 RPM |
| 70% | 1,600 RPM |
| 80% | 1,745 RPM |
| 90% | 1,872 RPM |
| 100% | 2,009 RPM |

## Engineering Notes

Held at 10% (277 RPM) during clean/warm workloads to preserve positive case pressure (0.000 Pa negative pressure) and minimize unfiltered dust ingress, ramping to 100% (2,009 RPM) at any hardware thermal limit.
