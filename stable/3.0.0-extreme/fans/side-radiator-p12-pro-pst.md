# Side Radiator Intake — 3× ARCTIC P12 Pro PST 120mm PWM

- **Model**: ARCTIC P12 Pro PST (ACFAN00306A) (×3)
- **Control Identifier**: `/lpc/it8696e/control/0`
- **Fan Sensor Identifier**: `/lpc/it8696e/fan/0`
- **RPM Range**: 600 – 3,000 RPM (0 RPM < 5% PWM)
- **Max Airflow**: 77.0 CFM (131 m³/h) per fan
- **Max Static Pressure**: 6.90 mmH₂O
- **Rated Power**: 0.33 A per fan (11.88 W bank max at 12 V)
- **Individual Rotors**: Top Radiator Rotor (`side-0`), Middle Radiator Rotor (`side-1`), Bottom Radiator Rotor (`side-2`)

## Control Settings

- **Nickname**: Side Intake - ARCTIC P12 Pro PST
- **Selected Curve**: [P12 Pro PST radiator intake](../curves/p12-pro-pst-radiator-intake.md)
- **Min / Max %**: 8% – 100%
- **Step Up / Down**: 100%/s / 8%/s
- **Calibration Points**: 12

## PWM → RPM Calibration Table

| PWM % | RPM |
| ---: | ---: |
| 1% | 0 RPM |
| 5% | 600 RPM |
| 10% | 650 RPM |
| 20% | 925 RPM |
| 30% | 1,170 RPM |
| 40% | 1,450 RPM |
| 50% | 1,720 RPM |
| 60% | 1,980 RPM |
| 70% | 2,250 RPM |
| 80% | 2,520 RPM |
| 90% | 2,775 RPM |
| 100% | 3,000 RPM |

## Engineering Notes

Filtered side intake pushing through the 360 mm Corsair Nautilus 360 RS radiator. Populated with full 12-point hardware tach calibration, 16–28% gaming pre-cooling, smoothed 89.5–95 °C high-temp guard, and modular 60% CPU-loss fallback.
