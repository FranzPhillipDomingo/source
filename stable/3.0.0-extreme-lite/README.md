# `3.0.0 - extreme lite`

Compressed stable release profile derived from [`3.0.0 - extreme`](../3.0.0-extreme/README.md) for the **Lian Li B4-mATX (Vertical AeroDeck)** rig with **full ARCTIC P12 Pro PST 120mm PWM** integration on the 360 mm side radiator (`control/0`), zero `RS120` naming, and strict adherence to all website `COOLING_TARGETS` thermal limits.

## What Changed vs `3.0.0 - extreme`

- **Curves (`54` → `20`):** Removed idle/redundant sub-curves while preserving identical active thermal cooling response across Radiator, AeroDeck, and Pump, plus all 5 sensor-loss fallbacks (`CPU`, `GPU All`, `GPU Hotspot`, `SSD`, `DIMM`) via native FanControl `Mix` (`Max`, `Min`, `Subtract`).
- **Monitoring Cleanup (`CustomSensors`: `10` → `1`):** Removed all 7 `Offset/*` monitoring cards, `Mix/RAM - DIMM Average`, and `Mix/Hottest Temperature`. Kept only **`Mix/Overall Temperature (Avg)`** (referencing raw hardware sensors directly, preserving the `MainWindow.TrayIcons` binding).
- **Bottom Intake (`control/2`):** Wired directly to `GPU · telemetry fallback` (stays at `5%` floor when healthy, jumps to `45%` on GPU/hotspot sensor loss while AeroDeck `P12 Pro PST CO` leads at `1,585 > 1,537.5 RPM`).
- **SSD & DIMM Combined Fallback:** Uses a single 3-input `Subtract` mix (`100% − SSD 45% − DIMM 55%`) to deliver `0%` healthy, `45%` on SSD loss (`>= 42%`), `55%` on DIMM loss (`>= 30%`), and `100%` if both drop.

## Verified 41-Stage Full CFD Benchmark

| Condition | Profile | Curves | Score | Grade | Thermal | Acoustic | Dust | Stability | Over-Target | Unsafe Fallback |
| --- | --- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `30 °C / 5% dust` | `3.0.0 - extreme` | 54 | 80.16 | A | 72.0 | 64.5 | 97.8 | 99.3 | 0.0 s | 0.0 s |
| `30 °C / 5% dust` | **`3.0.0 - extreme lite`** | **20** | **80.18** | **A** | **72.0** | **64.4** | **97.8** | **99.7** | **0.0 s** | **0.0 s** |

*(30 °C / 5% dust FDS report saved to `benchmark-history/2026-12-22T07-53-04-183Z_full.json` for immediate FDS Leaderboard recognition.)*
