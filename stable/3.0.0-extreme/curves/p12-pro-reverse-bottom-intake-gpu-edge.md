# P12 Pro Reverse bottom intake · GPU edge

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU Edge (RX 9070 GRE) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU`)
- **Website Thermal Limit**: 83 °C
- **Curve Ceiling**: 83 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.08`, `dust: 4.05`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 4s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 5% |
| 69 °C | 5% |
| 75.5 °C | 5% |
| 81 °C | 5% |
| 82 °C | 28% |
| 83 °C | 100% |

## Referenced By

- [P12 Pro Reverse bottom intake](./p12-pro-reverse-bottom-intake.md)
