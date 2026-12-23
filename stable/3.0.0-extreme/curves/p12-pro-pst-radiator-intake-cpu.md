# P12 Pro PST radiator intake · CPU

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: CPU (Ryzen 7 9800X3D) (`/amdcpu/0/temperature/2`)
- **Website Thermal Limit**: 95 °C
- **Curve Ceiling**: 95 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.04`, `dust: 0.6`
- **Hysteresis / Response**: Up 5s / 0.8 °C, Down 2s / 1.2 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 60 °C | 8% |
| 64 °C | 16% |
| 74 °C | 22% |
| 78 °C | 28% |
| 86 °C | 48% |
| 91.5 °C | 62% |
| 93.8 °C | 72% |
| 95 °C | 100% |

## Referenced By

- [P12 Pro PST radiator intake](./p12-pro-pst-radiator-intake.md)
