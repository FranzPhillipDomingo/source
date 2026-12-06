# 2.0.2-lite-aerodeck (Stable Lite AeroDeck Profile)

**Hardware Target:** Lian Li B4-mATX in **Vertical Orientation + Vertical AeroDeck** (`B4-1X` / `B4-1W`) + **RX 9070 GRE**

2.0.2-lite-aerodeck pairs the stock-radiator Vertical AeroDeck calibration from [2.0.0-lite-aerodeck](../2.0.0-lite-aerodeck/README.md) (`51` curves, `20%` `RS120` mid-band cooling, calm `≤ 36%` `2 × Lian Li B4 stock 120 × 15 mm slim` exhaust, `8%` / `630 RPM` AeroDeck leading `5%` / `500 RPM` bottom intake, and `98% / 50%` CPU and `50% / 45% / 45%` GPU telemetry fallbacks) with the **`1.7.0` `75%–100%` AIO pump setup** (`MinimumPercent: 75` / `~2,744 RPM` continuous floor, `Nautilus pump · CPU boost` ramping `61 °C → 75%` to `70 °C → 100%` / `3,184 RPM`).

## Highlights (`51` curves, 2026-12-04 Benchmark)

- **Clean Room (`25 °C`, `0%` dust) `full`:** **`77.99` `[A]`** (`Noise 30.9 / 42.1 dBA`, `overTargetSec 9.1 s`, `acousticPower 62.45`)
- **Warm (`30 °C`, `0%` dust) `full`:** **`71.06` `[C]`** (`Noise 32.5 / 43.3 dBA`, `overTargetSec 366.1 s`)
- **Warm & Slightly Dusty (`30 °C`, `5%` dust) `full`:** **`70.70` `[C]`** (`Noise 32.7 / 43.3 dBA`, `overTargetSec 367.1 s`)
- **32 °C CPU-burst gate (`< 150 RPM` delta):** Passes (`1.7.0` `75%` pump floor keeps warm light-load CPU slightly cooler before the Lite `topCpu` step)
- Generator: [build-profiles.mjs](../../testing/aerodeck-2.0.0/build-profiles.mjs)
- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)
- Pre-Windows BIOS curve: [bios-smart-fan-6.md](bios-smart-fan-6.md)
