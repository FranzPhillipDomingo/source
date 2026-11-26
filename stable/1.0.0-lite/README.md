# 1.0.0-lite (Stable Lite) — Compact 38-Curve Release

`1.0.0-lite` distills [`1.0.0`](../1.0.0/README.md) from `70` curves down to **`38` curves** (~46% fewer curves) while keeping every core thermal curve, positive-pressure floor (`28% / 18% / 20% / 75%`), burst guard, fast cooldown deceleration, and all `128` sensor-loss fallback protections intact.

## What Was Streamlined from `1.0.0` (`70 → 38` curves)

- **Removed redundant latches & duplicate mixes:** Drops the `9` high-temperature trigger holds (whose `2 s` release already matches the direct graph curves), `6` simultaneous-load sub-mixes, duplicate `Top · harsh-filter` and `Radiator · CPU telemetry fallback` wrapper curves, and flat idle-only `Bottom · CPU assist`.
- **Consolidated fallback duties:** Shares a single `GPU · fallback duty` (`48%`) across GPU edge/hotspot/VRAM fallbacks and a shared `34%` flat duty across DIMM 1/3 fallbacks while preserving independent sensor-presence graphs (`0 s` unsafe fallback across all `128` loss combinations).
- **Focused thermal curves:** Keeps dual `GPU edge` + `GPU hotspot` control across radiator/top/bottom plus `CPU` + `harsh-filter` (`RS120`) and `pump` curves without inactive peripheral-assist clutter.
- **Paired RX 9070 GRE Adrenalin curve:** Matches [`rx-9070-gre-adrenalin.md`](rx-9070-gre-adrenalin.md) and [`rx-9070-gre-adrenalin.csv`](rx-9070-gre-adrenalin.csv).

## Verified Benchmark Summary ([Full 12-profile report](../../results.md) · [Lite report](../../testing/1.0.0-lite/results.md))
- **Full Diagnostic Suite (`35 °C`, `0%` base dust):** Ranked **#2** immediately behind full `1.0.0` (`50.75` score, `91.05 s` overrun, `366.5 °C·s` severity, `39.13 / 43.68 dBA`, `0.312 mg / 20.20 CFM`, **`0` reversals**, `4` findings — beating `Beta.3` across every metric with 38 vs 70 curves).
- **Room Warming and Dust (`25 °C / 0%` → `30 °C / 55%`):** `65.21` score, `11.69 s` overrun, `2.7 °C·s` severity.

## Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json): Compact 38-curve Fan Control V286 config built via [`../../testing/1.0.0-lite/build-profile.mjs`](../../testing/1.0.0-lite/build-profile.mjs).
- [`environment.mjs`](./environment.mjs): Room-temperature and dust compensation (`stableLiteCurveShift`).
- [`rx-9070-gre-adrenalin.md`](./rx-9070-gre-adrenalin.md) · [`rx-9070-gre-adrenalin.csv`](./rx-9070-gre-adrenalin.csv): Paired GPU Adrenalin curve.
