# 1.0.0.1 (Stable) — Positive-Pressure, Silent-Gaming & Reversal-Free Control with Refined Pump Ramp

`1.0.0.1` refines `1.0.0` by smoothing the Nautilus AIO pump curve tested in `testing/1.0.0-lite/stable-lite-pump-test.json`:

## Improvements over `1.0.0`

1. **Refined Pump Ramp:** Smoothed `Nautilus pump · CPU boost` points from `54 °C -> 100%` to `[49 °C, 95%] -> [60 °C, 99%] -> [61 °C, 100%]`. This avoids premature 100% pump ramp while maintaining full 100% cooling duty and lower loop delta at high CPU loads.
2. **Maintains Reversal-Free and Positive-Pressure Balance:** Preserves all 70 curves, full triggers, and sensor-loss fallbacks.

## Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json): Fan Control V286 config (70 curves, full triggers & fault fallbacks).
- [`environment.mjs`](./environment.mjs): Room-temperature and dust compensation (`stableCurveShift`).
- [`rx-9070-gre-adrenalin.md`](./rx-9070-gre-adrenalin.md) · [`rx-9070-gre-adrenalin.csv`](./rx-9070-gre-adrenalin.csv): Paired GPU Adrenalin curve.
- [`../../stable/1.0.0.1-lite/README.md`](../1.0.0.1-lite/README.md): Compact 38-curve lite build.
