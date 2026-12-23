# Vertical AeroDeck Intake — 3× ARCTIC P12 Pro PST CO 120mm PWM

- **Model**: ARCTIC P12 Pro PST CO (×3)
- **Control Identifier**: `/lpc/it8696e/control/3`
- **Fan Sensor Identifier**: `/lpc/it8696e/fan/3`
- **RPM Range**: 600 – 3,000 RPM
- **Max Airflow**: 77.0 CFM per fan
- **Max Static Pressure**: 6.90 mmH₂O
- **Rated Power**: 0.33 A per fan (11.88 W bank max at 12 V)
- **Individual Rotors**: Upper AeroDeck (`aerodeck-0`), Middle AeroDeck (`aerodeck-1`), Lower AeroDeck (`aerodeck-2`)

## Control Settings

- **Nickname**: Vertical AeroDeck Intake - ARCTIC P12 Pro PST CO
- **Selected Curve**: [Vertical AeroDeck intake](../curves/vertical-aerodeck-intake.md)
- **Min / Max %**: 8% – 100%
- **Step Up / Down**: 100%/s / 3%/s
- **Calibration Points**: 11

## PWM → RPM Calibration Table

| PWM % | RPM |
| ---: | ---: |
| 1% | 0 RPM |
| 10% | 607 RPM |
| 20% | 885 RPM |
| 30% | 1,146 RPM |
| 40% | 1,410 RPM |
| 50% | 1,670 RPM |
| 60% | 1,938 RPM |
| 70% | 2,199 RPM |
| 80% | 2,468 RPM |
| 90% | 2,730 RPM |
| 100% | 3,000 RPM |

## Engineering Notes

Primary filtered GPU/chassis intake stage. Leads Inner Front P12 Pro Reverse RPM at all temperatures and sensor-loss states (including 46% vs 45% GPU fallback).
