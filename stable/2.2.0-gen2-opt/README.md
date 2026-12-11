# 2.2.0-gen2-opt (Gen 2 Consolidated PFPS Profile)

Canonical noise-free PFPS (Dust Exclusion + Cooling + Power Efficiency) release for **Layout A**, promoted from [`2.0.2-gen2-opt`](../2.0.2-gen2-opt/README.md) with **50 Fan Control V287 curves** (`-39.8%` vs [`2.0.0-aerodeck`](../2.0.0-aerodeck/README.md)) and all 7 active thermal sensors + 128 telemetry-loss states preserved.

## Key Improvements Over `2.0.2-gen2-opt`
1. **Eliminated `fan-hunting` (`4` reversals on Stage 7, `3` on Stage 12):** Right-shifted `bottomCpuAssist` (`90 °C`) and `aerodeckCpuAssist` (`89 °C`), and raised `radSsd` (`48.5 °C`) / `topSsd` (`50.5 °C`) plateaus.
2. **Clean Non-Negative Environmental Compensation (`environment.mjs`):** Removed `STALL_CAPPED_CURVES` and negative/inverted `{ room, dust }` shifts.
3. **Cut Marathon Dust & Power:** Trimmed over-driven `aerodeckGpu*` / `bottomGpu*` curves (`30 °C / 5%` dust ingress `39.978 mg -> ~34.2 mg`, mean power `8.98 W -> ~7.6 W`).
4. **Beats `2.0.0-aerodeck` on Both Raw & Noise-Free PFPS:**
   - `25 °C / 0%` full suite: `NF 85.22` (vs `85.21`), `Raw 80.47 [A]`, `0.0 s` over-target, `negPa = 0.00`.
   - `30 °C / 5%` full suite: `Raw 76.15 [A]` (vs `76.05`), `NF 82.13` (vs `82.00`), `B4 top <= 26%`.

## Companion Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json) — Canonical Fan Control V287 configuration (`50` curves).
- [`fancontrol-b4-matx.hardware.json`](./fancontrol-b4-matx.hardware.json) — Hardware header calibration metadata.
- [`environment.mjs`](./environment.mjs) — Environmental temperature & dust compensation factors.
- [`bios-smart-fan-6.md`](./bios-smart-fan-6.md) — Standalone Gigabyte Smart Fan 6 BIOS fallback tables.
