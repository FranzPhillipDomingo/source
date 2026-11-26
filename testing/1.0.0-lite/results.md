# 1.0.0-lite (Stable Lite) Benchmark Report

Compact **38-curve** V286 release (reduced from 70 curves in `1.0.0`, preserving all 128 sensor-loss fallback combinations, zero reversals, positive pressure, and paired RX 9070 GRE Adrenalin curve). Full cross-profile tables are recorded in [`../1.0.0/results.md`](../1.0.0/results.md) and [`../../results.md`](../../results.md).

## Key Measurements (`35 °C` Full Diagnostic & `25 °C` Room Warming)
- **Full Diagnostic Suite (`35 °C`, `0%` base dust, all 12 profiles):** Ranked **#2** immediately behind full `1.0.0` (`50.75` score, `91.05 s` overrun, `366.5 °C·s` severity, `39.13 / 43.68 dBA`, `0.312 mg / 20.20 CFM` unfiltered, **`0` reversals**, `0.10 /min` jitter, `4` findings — beating `Beta.3` on overrun, severity, noise, peak dBA, dust, and reversals with 46% fewer Fan Control curves).
- **Room Warming and Dust (`25 °C / 0%` → `30 °C / 55%`):** `65.21` score, `11.69 s` overrun, `2.7 °C·s` severity, `39.61 / 42.47 dBA`, `0.111 mg` dust.
- **Safety & Determinism:** Passes all `128` telemetry-loss combinations in [`fanProfiles.test.ts`](../../src/lib/fanProfiles.test.ts) and burst/cooldown checks in [`stable-release.test.ts`](../../src/lib/physics/stable-release.test.ts).
