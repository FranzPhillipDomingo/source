# Vertical AeroDeck intake · GPU VRAM

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU VRAM (12 GB GDDR6) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory`)
- **Website Thermal Limit**: 92 °C
- **Curve Ceiling**: 92 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.08`, `dust: 4.2`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 4s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 67 °C | 8% |
| 73.25 °C | 19.4% |
| 79.5 °C | 31.6% |
| 85.75 °C | 43.8% |
| 92 °C | 100% |

## Referenced By

- [Vertical AeroDeck intake](./vertical-aerodeck-intake.md)
