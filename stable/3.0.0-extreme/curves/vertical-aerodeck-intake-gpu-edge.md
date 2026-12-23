# Vertical AeroDeck intake · GPU edge

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU Edge (RX 9070 GRE) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU`)
- **Website Thermal Limit**: 83 °C
- **Curve Ceiling**: 83 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.1`, `dust: 5.4`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 3s / 0.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 64 °C | 8% |
| 71 °C | 16% |
| 77 °C | 24% |
| 80.8 °C | 45% |
| 83 °C | 100% |

## Referenced By

- [Vertical AeroDeck intake](./vertical-aerodeck-intake.md)
