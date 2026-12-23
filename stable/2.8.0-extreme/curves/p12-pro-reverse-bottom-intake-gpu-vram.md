# P12 Pro Reverse bottom intake · GPU VRAM

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU VRAM (12 GB GDDR6) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory`)
- **Website Thermal Limit**: 92 °C
- **Curve Ceiling**: 92 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.064`, `dust: 3.15`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 4s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 5% |
| 74 °C | 5% |
| 82 °C | 5% |
| 89 °C | 5% |
| 90.5 °C | 25% |
| 92 °C | 100% |

## Referenced By

- [P12 Pro Reverse bottom intake](./p12-pro-reverse-bottom-intake.md)
