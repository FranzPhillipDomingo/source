# SSD · reading present

- **Type**: Graph
- **Hidden**: Yes
- **Sensor**: SSD (Samsung 9100 PRO) (`/nvme/0/temperature/0`)
- **Website Thermal Limit**: 70 °C
- **Curve Ceiling**: 120 °C → 42% PWM (-50.0 °C margin)
- **Hysteresis / Response**: Up 0s / 0 °C, Down 0s / 0 °C

## Curve Points

| Temp (°C) | Duty (%) |
| ---: | ---: |
| 0 °C | 0% |
| 4 °C | 0% |
| 12 °C | 42% |
| 120 °C | 42% |

## Referenced By

- [SSD · telemetry fallback](./ssd-telemetry-fallback.md)
