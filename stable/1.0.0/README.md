# 1.0.0 (Stable) — Positive-Pressure, Silent-Gaming & Reversal-Free Control

`1.0.0` graduates `0.1.0-beta.3` into a production-ready configuration addressing every residual issue observed in [`results.md`](../../results.md):

## Improvements over `0.1.0-beta.3`

1. **Eliminates residual Stage 7 & Stage 8 reversals:** Raises `RS120` deceleration (`6 → 8 %/s`) with clean GPU hotspot knee placement (`59 °C`) so Stage 6 cooldown always reaches the `28%` idle floor even at `0%` base dust, and softens `Top` / `Bottom` GPU ramp knees (`59–60 °C`, `0 s / 0.2 °C`) to eliminate the `25 RPM/tick` reversal on `CPU → GPU` compute transitions.
2. **Silences Stage 4 (`4K gaming`) below `39.5 dBA`:** Restrains `Top` (`39.5 dBA`) and `Bottom` (`44.5 dBA`) fans across `80–88 °C` hotspot where ample thermal margin exists, while keeping positive-pressure `RS120` radiator pre-cooling active for lower coolant temperatures entering heavy loads.
3. **Stronger CPU & fault acoustic hygiene:** Lowers dedicated `Exhaust · CPU high-temperature hold` & `CPU` telemetry fallback cap (`60% → 56%`) and aligns `GPU · telemetry fallback` (`50% → 48%`), trimming Stage 10–13 acoustics while preserving full margin above fault-safety thresholds.
4. **Paired RX 9070 GRE Adrenalin GPU curve:** Includes the validated 5-point AMD Adrenalin curve in [`rx-9070-gre-adrenalin.md`](rx-9070-gre-adrenalin.md) and [`rx-9070-gre-adrenalin.csv`](rx-9070-gre-adrenalin.csv).

## Verified Benchmark Summary ([Full 12-profile report](../../results.md) · [Suite details](../../testing/1.0.0/results.md))
- **Full Diagnostic Suite (`35 °C`, `0%` base dust):** Ranked **#1** (`91.05 s` shortest overrun, `366.4 °C·s` lowest severity, `39.16 / 43.68 dBA` lowest peak noise, `0.312 mg / 20.32 CFM` lowest dust ingress, **`0` reversals**, `4` findings — zero controller pathologies).
- **Room Warming and Dust (`25 °C / 0%` → `30 °C / 55%`):** `65.31` score, `11.63 s` overrun, `2.7 °C·s` severity (vs `Beta.3` `63.11 / 13.33 s` and `Beta.2` `52.45 / 25.69 s`).

## Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json): Fan Control V286 config (70 curves, full triggers & fault fallbacks).
- [`environment.mjs`](./environment.mjs): Room-temperature and dust compensation (`stableCurveShift`).
- [`rx-9070-gre-adrenalin.md`](./rx-9070-gre-adrenalin.md) · [`rx-9070-gre-adrenalin.csv`](./rx-9070-gre-adrenalin.csv): Paired GPU Adrenalin curve.
- [`../../stable/1.0.0-lite/README.md`](../1.0.0-lite/README.md): Compact 38-curve lite build.
