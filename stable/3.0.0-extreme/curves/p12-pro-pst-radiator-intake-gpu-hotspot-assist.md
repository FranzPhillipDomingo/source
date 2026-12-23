# P12 Pro PST radiator intake · GPU hotspot assist

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: GPU Hotspot (RX 9070 GRE) (`ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot`)
- **Website Thermal Limit**: 110 °C
- **Curve Ceiling**: 106 °C → 100% PWM (4.0 °C margin)
- **Environment Shift (`environment.mjs`)**: `room: 0.15`, `dust: 4`
- **Hysteresis / Response**: Up 0s / 0.4 °C, Down 2s / 0.5 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 25 °C | 8% |
| 84 °C | 8% |
| 89.5 °C | 20% |
| 95 °C | 32% |
| 100.5 °C | 54% |
| 106 °C | 100% |

## Referenced By

- [P12 Pro PST radiator intake](./p12-pro-pst-radiator-intake.md)
