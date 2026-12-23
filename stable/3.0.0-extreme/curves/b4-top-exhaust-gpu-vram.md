# B4 top exhaust · GPU VRAM

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU VRAM (12 GB GDDR6) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory`)
- **Website Thermal Limit**: 92 °C
- **Curve Ceiling**: 92 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0`, `dust: 0`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 3s / 0.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 10% |
| 70 °C | 10% |
| 82 °C | 10% |
| 89 °C | 10% |
| 90.8 °C | 35% |
| 92 °C | 100% |

## Referenced By

- [B4 top exhaust](./b4-top-exhaust.md)
