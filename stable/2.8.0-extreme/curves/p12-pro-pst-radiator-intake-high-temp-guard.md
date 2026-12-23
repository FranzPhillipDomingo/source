# P12 Pro PST radiator intake · high-temp guard

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: CPU (Ryzen 7 9800X3D) (`/amdcpu/0/temperature/2`)
- **Website Thermal Limit**: 95 °C
- **Curve Ceiling**: 95 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.02`, `dust: 0.4`
- **Hysteresis / Response**: Up 0s / 0.5 °C, Down 3s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 5% |
| 90.2 °C | 5% |
| 91.2 °C | 16% |
| 92.2 °C | 34% |
| 93.2 °C | 58% |
| 94.2 °C | 76% |
| 95 °C | 100% |

## Referenced By

- [P12 Pro PST radiator intake](./p12-pro-pst-radiator-intake.md)
