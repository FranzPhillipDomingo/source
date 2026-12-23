# Vertical AeroDeck intake · GPU hotspot

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU Hotspot (RX 9070 GRE) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot`)
- **Website Thermal Limit**: 110 °C
- **Curve Ceiling**: 108 °C → 100% PWM (2.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.1`, `dust: 6`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 3s / 0.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 70 °C | 8% |
| 72 °C | 21.5% |
| 79 °C | 29.4% |
| 85 °C | 35% |
| 89 °C | 37% |
| 98.5 °C | 43.4% |
| 108 °C | 100% |

## Referenced By

- [Vertical AeroDeck intake](./vertical-aerodeck-intake.md)
