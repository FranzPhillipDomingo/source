# B4 top exhaust · SSD

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: SSD (Samsung 9100 PRO) (`/nvme/0/temperature/0`)
- **Website Thermal Limit**: 70 °C
- **Curve Ceiling**: 70 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.15`, `dust: 3`
- **Hysteresis / Response**: Up 0s / 0.8 °C, Down 6s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 10% |
| 58 °C | 10% |
| 62 °C | 16% |
| 65 °C | 24% |
| 67.5 °C | 45% |
| 70 °C | 100% |

## Referenced By

- [B4 top exhaust](./b4-top-exhaust.md)
