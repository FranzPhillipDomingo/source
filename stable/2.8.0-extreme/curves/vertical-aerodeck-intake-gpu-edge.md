# Vertical AeroDeck intake · GPU edge

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU Edge (RX 9070 GRE) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU`)
- **Website Thermal Limit**: 83 °C
- **Curve Ceiling**: 83 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.1`, `dust: 5.4`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 4s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 62 °C | 8% |
| 69.5 °C | 19.4% |
| 77 °C | 31.6% |
| 80.5 °C | 52% |
| 83 °C | 100% |

## Referenced By

- [Vertical AeroDeck intake](./vertical-aerodeck-intake.md)
