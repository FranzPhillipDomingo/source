# 1.0.0.1-lite (Stable Lite) — Compact 38-Curve Release with Refined Pump Ramp

`1.0.0.1-lite` brings the refined pump curve from `testing/1.0.0-lite/stable-lite-pump-test.json` to the compact 38-curve configuration:

## What Was Streamlined & Refined
- **Refined Pump Ramp:** Smoothed `Nautilus pump · CPU boost` points from `54 °C -> 100%` to `[49 °C, 95%] -> [60 °C, 99%] -> [61 °C, 100%]`.
- **Streamlined 38 Curves:** Drops redundant trigger holds and duplicate mixes while preserving all 128 sensor-loss fallback protections.

## Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json): Compact 38-curve Fan Control V286 config.
- [`environment.mjs`](./environment.mjs): Room-temperature and dust compensation (`stableLiteCurveShift`).
- [`rx-9070-gre-adrenalin.md`](./rx-9070-gre-adrenalin.md) · [`rx-9070-gre-adrenalin.csv`](./rx-9070-gre-adrenalin.csv): Paired GPU Adrenalin curve.
- [`../../stable/1.0.0.1/README.md`](../1.0.0.1/README.md): Full 70-curve release.
