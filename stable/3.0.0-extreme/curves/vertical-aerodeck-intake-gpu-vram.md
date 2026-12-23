# Vertical AeroDeck intake · GPU VRAM

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU VRAM (12 GB GDDR6) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory`)
- **Website Thermal Limit**: 92 °C
- **Curve Ceiling**: 92 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.08`, `dust: 4.2`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 3s / 0.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 68 °C | 8% |
| 75 °C | 16% |
| 82 °C | 24% |
| 88 °C | 42% |
| 92 °C | 100% |

## Referenced By

- [Vertical AeroDeck intake](./vertical-aerodeck-intake.md)
