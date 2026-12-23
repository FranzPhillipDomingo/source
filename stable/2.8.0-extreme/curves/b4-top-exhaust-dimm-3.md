# B4 top exhaust · DIMM 3

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: DIMM B2 (DDR5-6000) (`/memory/dimm/3/temperature/0`)
- **Website Thermal Limit**: 85 °C
- **Curve Ceiling**: 85 °C → 100% PWM (0.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.2`, `dust: 3`
- **Hysteresis / Response**: Up 2s / 1 °C, Down 2s / 1.2 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 10% |
| 55 °C | 10% |
| 62.5 °C | 10% |
| 70 °C | 10% |
| 77.5 °C | 10% |
| 85 °C | 100% |

## Referenced By

- [B4 top exhaust](./b4-top-exhaust.md)
