# P12 Pro Reverse bottom intake · GPU hotspot

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU Hotspot (RX 9070 GRE) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot`)
- **Website Thermal Limit**: 110 °C
- **Curve Ceiling**: 110 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.08`, `dust: 4.5`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 4s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 5% |
| 72 °C | 5% |
| 78 °C | 5% |
| 84 °C | 5% |
| 91 °C | 5% |
| 100.5 °C | 5% |
| 110 °C | 100% |

## Referenced By

- [P12 Pro Reverse bottom intake](./p12-pro-reverse-bottom-intake.md)
