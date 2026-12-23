# B4 top exhaust · GPU hotspot

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU Hotspot (RX 9070 GRE) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot`)
- **Website Thermal Limit**: 110 °C
- **Curve Ceiling**: 110 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0`, `dust: 0`
- **Hysteresis / Response**: Up 0s / 0.2 °C, Down 4s / 1.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 10% |
| 75 °C | 10% |
| 82 °C | 10% |
| 88.5 °C | 10% |
| 96 °C | 10% |
| 104 °C | 10% |
| 110 °C | 100% |

## Referenced By

- [B4 top exhaust](./b4-top-exhaust.md)
