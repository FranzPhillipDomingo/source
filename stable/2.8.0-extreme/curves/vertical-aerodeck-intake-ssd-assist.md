# Vertical AeroDeck intake · SSD assist

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: SSD (Samsung 9100 PRO) (`/nvme/0/temperature/0`)
- **Website Thermal Limit**: 70 °C
- **Curve Ceiling**: 68.5 °C → 100% PWM (1.5 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.25`, `dust: 4`
- **Hysteresis / Response**: Up 0s / 1 °C, Down 8s / 2.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 53 °C | 8% |
| 56.88 °C | 17.9% |
| 60.75 °C | 30.1% |
| 64.63 °C | 43% |
| 68.5 °C | 100% |

## Referenced By

- [Vertical AeroDeck intake](./vertical-aerodeck-intake.md)
