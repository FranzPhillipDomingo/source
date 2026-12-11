# `2.3.0 - extreme` (`testing/2.3.0-extreme/` & `test-profiles/2.3.0-extreme/`)

`2.3.0 - extreme` is a 52-curve V287 test profile built on `2.2.0-gen2-opt` (`baseProfileId: 'stable110'`, `verticalAerodeck` layout) that unlocks **100% RPM** across **all 5 controllable fan banks** and restores the baseline (`main.json`) **7-sensor `B4 top exhaust` mix**, while **strictly outscoring `2.2.0-gen2-opt`** on both Raw and Noise-Free full 41-stage CFD benchmarks at `25 °C / 0%` and `30 °C / 5%`.

## Key Changes vs `2.2.0-gen2-opt`
- **7-sensor `B4 top exhaust` (`Mix(Max)` -> 100% / 2,009 RPM):** Adds `B4 top exhaust · GPU edge` and `B4 top exhaust · GPU VRAM` alongside `CPU`, `GPU hotspot`, `SSD`, `DIMM 1`, and `DIMM 3` (50 -> 52 curves). Every active exhaust curve scales smoothly to `100%` under thermal saturation instead of capping at `26%`.
- **`Bottom intake` (`3× ARCTIC P12 Pro Reverse`) -> 100% / 3,000 RPM:** All 5 active curves (`GPU edge`, `GPU hotspot`, `GPU VRAM`, `CPU assist`, `SSD assist`) unlock from `18–30%` caps to `100%`.
- **`Vertical AeroDeck intake` (`3× ARCTIC P12 Pro PST CO`) -> 100% / 3,000 RPM:** All 5 active curves unlock from `24–44%` caps to `100%`, maintaining a `>= +130 RPM` series lead below saturation and `3,000 === 3,000 RPM` at saturation (`0.0 s` `series-fan-interference`).
- **`Side Radiator` (`3× Corsair RS120`) & `AIO Pump` (`Nautilus 360 RS`) -> 100%:** `radGpuHotspot` and `radSsd` unlock to `100%` alongside `radCpu` and `radHighTempGuard`; `pumpCpuBoost` shifts to `[77.2→0, 80.0→70, 82.5→100]` to eliminate wasted pump wattage during `70 °C` gaming stages.
- **Environment compensation (`environment.mjs`):** `extreme230CurveShift` registered in `src/lib/fanProfiles.ts` for `custom:test-profiles/2.3.0-extreme/fancontrol-b4-matx.json` under `Test profiles`.
