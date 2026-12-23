# Vertical AeroDeck intake · CPU assist

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: CPU (Ryzen 7 9800X3D) (`/amdcpu/0/temperature/2`)
- **Website Thermal Limit**: 95 °C
- **Curve Ceiling**: 95 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0`, `dust: 0`
- **Hysteresis / Response**: Up 6s / 0.8 °C, Down 3s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 91 °C | 8% |
| 93.8 °C | 8% |
| 94.4 °C | 28% |
| 94.8 °C | 62% |
| 95 °C | 100% |

## Referenced By

- [Vertical AeroDeck intake](./vertical-aerodeck-intake.md)
