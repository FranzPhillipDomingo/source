# 1.0.0.2 (Stable) — Positive-Pressure & Reversal-Free Control (>80 °C Pump 100% Threshold)

`1.0.0.2` updates the pump control profile so 100% pump duty is only engaged when temperatures exceed 80 °C:

## Improvements over `1.0.0.1`

1. **Pump 75% at 70 °C → 100% at 80 °C:** `Nautilus pump · CPU boost` points configured as `[ '25,75', '70,75', '80,100' ]`. Runs at constant 75% duty up to 70 °C, then ramps smoothly to 100% duty at 80 °C.
2. **Maintains Full Protection and Acoustics:** Retains all 70 curves, positive-pressure intake bias, and telemetry-loss fallback protection.

## Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json): Fan Control V286 config (70 curves, full triggers & fault fallbacks).
- [`environment.mjs`](./environment.mjs): Room-temperature and dust compensation (`stableCurveShift`).
- [`rx-9070-gre-adrenalin.md`](./rx-9070-gre-adrenalin.md) · [`rx-9070-gre-adrenalin.csv`](./rx-9070-gre-adrenalin.csv): Paired GPU Adrenalin curve.
- [`../../stable/1.0.0.2-lite/README.md`](../1.0.0.2-lite/README.md): Compact 38-curve lite build.
