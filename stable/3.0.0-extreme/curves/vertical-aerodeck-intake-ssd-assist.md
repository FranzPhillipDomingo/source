# Vertical AeroDeck intake · SSD assist

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: SSD (Samsung 9100 PRO) (`/nvme/0/temperature/0`)
- **Website Thermal Limit**: 70 °C
- **Curve Ceiling**: 69 °C → 100% PWM (1.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.25`, `dust: 4`
- **Hysteresis / Response**: Up 0s / 0.8 °C, Down 6s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 61 °C | 8% |
| 63 °C | 16% |
| 65 °C | 28% |
| 67 °C | 50% |
| 69 °C | 100% |

## Referenced By

- [Vertical AeroDeck intake](./vertical-aerodeck-intake.md)
