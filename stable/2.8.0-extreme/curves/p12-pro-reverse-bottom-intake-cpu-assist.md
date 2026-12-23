# P12 Pro Reverse bottom intake · CPU assist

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
| 25 °C | 5% |
| 91 °C | 5% |
| 93 °C | 5% |
| 94.6 °C | 5% |
| 94.85 °C | 40% |
| 95 °C | 100% |

## Referenced By

- [P12 Pro Reverse bottom intake](./p12-pro-reverse-bottom-intake.md)
