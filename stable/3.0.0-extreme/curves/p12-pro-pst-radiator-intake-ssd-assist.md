# P12 Pro PST radiator intake · SSD assist

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: SSD (Samsung 9100 PRO) (`/nvme/0/temperature/0`)
- **Website Thermal Limit**: 70 °C
- **Curve Ceiling**: 69.5 °C → 100% PWM (0.5 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.15`, `dust: 3`
- **Hysteresis / Response**: Up 0s / 0.8 °C, Down 6s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 52 °C | 8% |
| 56 °C | 18% |
| 61 °C | 32% |
| 66 °C | 58% |
| 69.5 °C | 100% |

## Referenced By

- [P12 Pro PST radiator intake](./p12-pro-pst-radiator-intake.md)
