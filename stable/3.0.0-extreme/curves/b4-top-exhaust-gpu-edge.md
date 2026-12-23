# B4 top exhaust · GPU edge

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU Edge (RX 9070 GRE) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU`)
- **Website Thermal Limit**: 83 °C
- **Curve Ceiling**: 83 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0`, `dust: 0`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 3s / 0.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 10% |
| 71 °C | 10% |
| 77 °C | 10% |
| 81 °C | 10% |
| 82.2 °C | 35% |
| 83 °C | 100% |

## Referenced By

- [B4 top exhaust](./b4-top-exhaust.md)
