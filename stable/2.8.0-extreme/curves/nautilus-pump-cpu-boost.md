# Nautilus pump · CPU boost

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: CPU (Ryzen 7 9800X3D) (`/amdcpu/0/temperature/2`)
- **Website Thermal Limit**: 95 °C
- **Curve Ceiling**: 94 °C → 100% PWM (1.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.25`, `dust: 14`
- **Hysteresis / Response**: Up 4s / 0.8 °C, Down 6s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 0% |
| 76.6 °C | 0% |
| 76.9 °C | 46.9% |
| 79.9 °C | 89.8% |
| 91.5 °C | 90% |
| 94 °C | 100% |

## Referenced By

- [Nautilus pump](./nautilus-pump.md)
