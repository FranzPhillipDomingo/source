# P12 Pro PST radiator intake · SSD assist

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: SSD (Samsung 9100 PRO) (`/nvme/0/temperature/0`)
- **Website Thermal Limit**: 70 °C
- **Curve Ceiling**: 69 °C → 100% PWM (1.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.15`, `dust: 3`
- **Hysteresis / Response**: Up 0s / 1 °C, Down 8s / 2.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 5% |
| 49 °C | 5% |
| 54 °C | 19% |
| 59 °C | 32% |
| 64 °C | 53% |
| 69 °C | 100% |

## Referenced By

- [P12 Pro PST radiator intake](./p12-pro-pst-radiator-intake.md)
