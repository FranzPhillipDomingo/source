# 2.2.5-gen2-opt (Testing — Full 100% Scaling Branch)

Testing profile derived from [`2.2.0-gen2-opt`](../../stable/2.2.0-gen2-opt/README.md) with **50 consolidated Fan Control V287 curves**, all **7 thermal sensors** active, and all **128 telemetry-loss states** protected.

Unlike `2.2.0-gen2-opt` (which capped `B4 top exhaust` at `26%` and kept `Inner Front` / `Vertical AeroDeck` intakes at `30% / 44%`), **`2.2.5-gen2-opt`** unlocks every active cooling scenario on Radiator, Back Exhaust, Vertical AeroDeck, and AIO Pump up to **`100%`** PWM/RPM (`95%` / `2,868 RPM` on Inner Front Bottom to preserve `>= +132 RPM` series lead behind `100%` / `3,000 RPM` AeroDeck and avoid series starvation / beat resonance).

## Curve Ceilings Unlocked
- **Side 360 mm Radiator (`control/0`, `3 × Corsair RS120`, `20–100%`, `425–2,096 RPM`):** CPU (`100% @ 89.5 °C`), high-temp guard (`100% @ 89.2 °C`), GPU hotspot assist (`100% @ 94 °C`), SSD assist (`100% @ 65 °C`), CPU fallback (`100%`).
- **Back Exhaust (`control/1`, `2 × Lian Li B4 stock slim`, `10–100%`, `277–2,009 RPM`):** CPU (`100% @ 94 °C`), GPU hotspot (`100% @ 94.5 °C`), SSD (`100% @ 65 °C`), DIMM 1 & DIMM 3 (`100% @ 70.5 °C`), CPU fallback (`100%`).
- **Inner Front Intake (`control/2`, `3 × ARCTIC P12 Pro Reverse`, `5–95%`, `500–2,868 RPM`):** GPU edge (`95% @ 86 °C`), GPU hotspot (`95% @ 96 °C`), GPU VRAM (`95% @ 94 °C`), CPU assist (`95% @ 98 °C`), SSD assist (`95% @ 65.5 °C`).
- **Outer Vertical AeroDeck (`control/3`, `3 × ARCTIC P12 Pro PST CO`, `8–100%`, `600–3,000 RPM`):** GPU edge (`100% @ 84.5 °C`), GPU hotspot (`100% @ 95 °C`), GPU VRAM (`100% @ 93 °C`), CPU assist (`100% @ 97 °C`), SSD assist (`100% @ 64.5 °C`).
- **AIO Pump (`control/4`, `Corsair Nautilus 360 RS`, `0–100%`, `1,554–3,169 RPM`):** CPU boost (`100% @ 78.8 °C`), CPU fallback (`100%`).

## Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json) — Fan Control V287 configuration (`50` curves).
- [`fancontrol-b4-matx.hardware.json`](./fancontrol-b4-matx.hardware.json) — Hardware header metadata.
- [`environment.mjs`](./environment.mjs) — Environmental temperature & dust compensation factors.
- [`results.md`](./results.md) — Fan utilization audit, 100% sweep analysis, and 41-stage CFD benchmark comparison vs `2.2.0-gen2-opt`.
- Loadable Workbench/Benchmarker mirror: [`test-profiles/2.2.5-gen2-opt/`](../../test-profiles/2.2.5-gen2-opt/fancontrol-b4-matx.json) (`Test profiles` category).
