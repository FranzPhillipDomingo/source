# Inner Front Intake — 3× ARCTIC P12 Pro Reverse 120mm PWM

- **Model**: ARCTIC P12 Pro Reverse (×3)
- **Control Identifier**: `/lpc/it8696e/control/2`
- **Fan Sensor Identifier**: `/lpc/it8696e/fan/2`
- **RPM Range**: 500 – 3,000 RPM
- **Max Airflow**: 73.0 CFM per fan
- **Max Static Pressure**: 4.50 mmH₂O
- **Rated Power**: 0.40 A per fan (14.40 W bank max at 12 V)
- **Individual Rotors**: Upper Inner Front (`bottom-0`), Middle Inner Front (`bottom-1`), Lower Inner Front (`bottom-2`)

## Control Settings

- **Nickname**: Inner Front Intake - ARCTIC P12 Pro Reverse
- **Selected Curve**: [P12 Pro Reverse bottom intake](../curves/p12-pro-reverse-bottom-intake.md)
- **Min / Max %**: 5% – 100%
- **Step Up / Down**: 100%/s / 3%/s
- **Calibration Points**: 11

## PWM → RPM Calibration Table

| PWM % | RPM |
| ---: | ---: |
| 1% | 0 RPM |
| 10% | 594 RPM |
| 20% | 864 RPM |
| 30% | 1,135 RPM |
| 40% | 1,407 RPM |
| 50% | 1,668 RPM |
| 60% | 1,938 RPM |
| 70% | 2,195 RPM |
| 80% | 2,466 RPM |
| 90% | 2,736 RPM |
| 100% | 3,013 RPM |

## Engineering Notes

Secondary stage of the Vertical AeroDeck series intake. Strictly trails Vertical AeroDeck RPM across all workloads and telemetry-loss states to prevent series fan interference.
