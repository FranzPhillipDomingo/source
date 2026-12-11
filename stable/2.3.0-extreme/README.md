# 2.3.0 - extreme (Stable All-100% 7-Sensor Exhaust Release)

Stable **52-curve Fan Control V287** release for **Layout A (`verticalAerodeck`)**, promoted from [`2.2.0-gen2-opt`](../2.2.0-gen2-opt/README.md) with **100% RPM unlocked across all 5 controllable fan banks** within real hardware thermal ceilings (`CPU <= 95 °C TjMax`, `GPU hotspot <= 110 °C`, `GPU edge <= 95 °C`, `GPU VRAM <= 95 °C`, `SSD <= 70 °C`, `DIMM <= 85 °C`), while **strictly outscoring `2.2.0-gen2-opt`** on both Raw and Noise-Free full 41-stage CFD benchmarks.

## Key Improvements Over `2.2.0-gen2-opt`
1. **7-Sensor `B4 top exhaust` (`100%` / `2,009 RPM`):** Adds `GPU edge` and `GPU VRAM` alongside `CPU`, `GPU hotspot`, `SSD`, `DIMM 1`, and `DIMM 3` (`50 -> 52` curves), unlocking every active exhaust curve to `100%` at or below real hardware ceilings (`CPU 94.5 °C`, `GPU edge 83 °C`, `GPU hotspot 106 °C`, `GPU VRAM 92 °C`, `SSD 69 °C`, `DIMM 81 °C`).
2. **`Bottom intake` (`100%` / `3,000 RPM`) & `Vertical AeroDeck intake` (`100%` / `3,000 RPM`):** Unlocks all 5 active curves on both front intake banks to `100%` (`<= 95 °C` CPU, `<= 108 °C` hotspot, `<= 70 °C` SSD) while preserving `>= +130 RPM` AeroDeck series lead below saturation and `3,000 === 3,000 RPM` at saturation (`0.0 s` `series-fan-interference`).
3. **`Side Radiator` & `AIO Pump` (`100%`):** Unlocks `radGpuHotspot` and `radSsd` to `100%` and tunes `pumpCpuBoost` (`[77.5->0, 80.0->70, 82.5->100]`) to eliminate wasted pump power during `70 °C` gaming stages.
4. **Verified 41-Stage CFD Benchmarks vs `2.2.0-gen2-opt` (Updated Targets `95/110/83/92/70/85`):**
   - `25 °C / 0%`: **`Raw 81.46 [A]` / `NF 86.15`** vs `81.32 / 86.10` (`0.0 s` over-target, `negPa = 0.000`, `W = 5.28 W`, zero `fan-backflow` / `stagnant-hot`).
   - `30 °C / 5%`: **`Raw 79.45 [A]` / `NF 85.26`** vs `79.37 / 85.19` (`maxPWM = 100/100/100/100/p100`, `0.0 s` over-target, `negPa = 0.000` vs `0.019`, `W = 6.94` vs `7.27 W`, zero `fan-backflow` / `stagnant-hot`).

## Companion Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json) — Canonical Fan Control V287 configuration (`52` curves).
- [`fancontrol-b4-matx.hardware.json`](./fancontrol-b4-matx.hardware.json) — Hardware header calibration metadata (`stable230Extreme`).
- [`environment.mjs`](./environment.mjs) — Environmental temperature & dust compensation factors (`extreme230CurveShift`).
