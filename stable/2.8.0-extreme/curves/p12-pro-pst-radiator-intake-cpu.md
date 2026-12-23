# P12 Pro PST radiator intake · CPU

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: CPU (Ryzen 7 9800X3D) (`/amdcpu/0/temperature/2`)
- **Website Thermal Limit**: 95 °C
- **Curve Ceiling**: 95 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.02`, `dust: 0.4`
- **Hysteresis / Response**: Up 6s / 1 °C, Down 3s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 5% |
| 59.3 °C | 5% |
| 63.3 °C | 8% |
| 73.8 °C | 8% |
| 77.3 °C | 15% |
| 86.3 °C | 42% |
| 91.5 °C | 62% |
| 93.5 °C | 76% |
| 95 °C | 100% |

## Referenced By

- [P12 Pro PST radiator intake](./p12-pro-pst-radiator-intake.md)
