# P12 Pro PST radiator intake · high-temp guard

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: CPU (Ryzen 7 9800X3D) (`/amdcpu/0/temperature/2`)
- **Website Thermal Limit**: 95 °C
- **Curve Ceiling**: 95 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.04`, `dust: 0.6`
- **Hysteresis / Response**: Up 0s / 0.4 °C, Down 2s / 1.2 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 89.5 °C | 8% |
| 91 °C | 42% |
| 92.5 °C | 58% |
| 94 °C | 72% |
| 94.6 °C | 80% |
| 95 °C | 100% |

## Referenced By

- [P12 Pro PST radiator intake](./p12-pro-pst-radiator-intake.md)
