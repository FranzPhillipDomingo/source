# Nautilus pump · CPU boost

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: CPU (Ryzen 7 9800X3D) (`/amdcpu/0/temperature/2`)
- **Website Thermal Limit**: 95 °C
- **Curve Ceiling**: 94 °C → 100% PWM (1.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.25`, `dust: 10`
- **Hysteresis / Response**: Up 4s / 0.6 °C, Down 4s / 0.8 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 0% |
| 74 °C | 0% |
| 76.5 °C | 45% |
| 80 °C | 75% |
| 88 °C | 90% |
| 94 °C | 100% |

## Referenced By

- [Nautilus pump](./nautilus-pump.md)
