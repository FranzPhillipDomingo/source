# 1.0.0.2-lite (Stable Lite) — Compact 38-Curve Release (>80 °C Pump 100% Threshold)

`1.0.0.2-lite` updates the pump control profile in the compact 38-curve configuration:

## What Was Refined
- **Pump 75% at 70 °C → 100% at 80 °C:** `Nautilus pump · CPU boost` points configured as `[ '25,75', '70,75', '80,100' ]`. Runs at 75% duty up to 70 °C, then ramps to 100% duty at 80 °C.
- **Streamlined 38 Curves:** Preserves positive-pressure floors and all 128 sensor-loss fallback protections.

## Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json): Compact 38-curve Fan Control V286 config.
- [`environment.mjs`](./environment.mjs): Room-temperature and dust compensation (`stableLiteCurveShift`).
- [`rx-9070-gre-adrenalin.md`](./rx-9070-gre-adrenalin.md) · [`rx-9070-gre-adrenalin.csv`](./rx-9070-gre-adrenalin.csv): Paired GPU Adrenalin curve.
- [`../../stable/1.0.0.2/README.md`](../1.0.0.2/README.md): Full 70-curve release.
