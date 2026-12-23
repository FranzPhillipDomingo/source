# P12 Pro Reverse bottom intake · SSD assist

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: SSD (Samsung 9100 PRO) (`/nvme/0/temperature/0`)
- **Website Thermal Limit**: 70 °C
- **Curve Ceiling**: 70 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.2`, `dust: 3.5`
- **Hysteresis / Response**: Up 0s / 1 °C, Down 8s / 2.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 5% |
| 57 °C | 5% |
| 60.25 °C | 5% |
| 63.5 °C | 5% |
| 66.75 °C | 5% |
| 70 °C | 100% |

## Referenced By

- [P12 Pro Reverse bottom intake](./p12-pro-reverse-bottom-intake.md)
