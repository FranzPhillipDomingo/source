# 0.1.0-beta.3 — Burst-Immune Positive-Pressure & Rapid-Cooldown Control

`0.1.0-beta.3` directly resolves every controller pathology diagnosed on `0.1.0-beta.2` in the 35 °C / 10% dust full diagnostic suite and 25–33 °C warming runs:

## Key Changes from `0.1.0-beta.2`

1. **Burst immunity under room-warming compensation (`environment.mjs` & CPU plateau):**
   - `RS120 radiator intake · CPU` and `B4 top exhaust · CPU` stay flat (`28%` / `18%`) through `56–58 °C` with `6 s` `ResponseTimeUp`, and `beta3CurveShift` concentrates room/dust pre-cooling onto radiator GPU/coolant curves (`+0.55 °C` CPU / `+0.75 °C` GPU assists per °C above 25 °C) instead of pushing light desktop idle into hysteresis thresholds.
   - Eliminates `beta.2`'s `+660 RPM` Stage 2 micro-burst overreaction.

2. **Rapid cooldown & zero `idle-fallback-leak`:**
   - High-temperature holds and component graph `ResponseTimeDown` reduced from `10–20 s` to `2–3 s`, paired with faster exhaust/bottom step-down (`13 %/s` Top, `11 %/s` Bottom) and gentler radiator step-down (`6 %/s`).
   - Top and bottom shed below `35%` cleanly before Stage 6 enters `allHealthyCool`, preventing cooldown fallback leaks and preventing Stage 7 render start from dipping before climbing.

3. **Positive-pressure airflow balance & acoustic restraint:**
   - Idle floor rebalanced to `28%` RS120 HEPA radiator intake / `18%` B4 top exhaust / `20%` P12 Pro Reverse bottom intake (`75%` pump), with `B4 top exhaust` strictly capped `<= RS120` across CPU (`60%` max dedicated `Exhaust · CPU high-temperature hold`) and load bands.
   - Restrains the loud P12 bottom fan (`44.5 dBA` + unfiltered rear overhang) in mid-gaming (`80–88 °C` hotspot margin preserved) while ramping the quiet `25.5 dBA` Nautilus pump to `100%` by `61 °C`.

4. **Reversal-free transitions & stronger CPU fault fallback:**
   - Raised `Radiator · CPU telemetry fallback duty` (`70% -> 100%`) and aligned `Exhaust · CPU telemetry fallback duty` (`65% -> 60%`) with `Exhaust · CPU high-temperature hold` (`60%`), eliminating the Stage 10 -> 11 overshoot/reversal and reducing Stage 10 CPU peak (`96.3 °C -> ~95.1 °C`).
   - Aligned `GPU · telemetry fallback` (`50%`) and flat `P12 bottom · CPU assist` (`20%`) with smooth `0 s` / `0.2 °C` GPU hysteresis ramp-ins.

## Verified Highlights (`results.md` · 35 °C / 10% dust & Room Warming)
- **Full Diagnostic Suite (35 °C / 10% dust, all 9 profiles)**: Ranked `#1` (`50.27` vs `Beta.2` `47.43`, `Alpha 3` `47.56`, `Alpha 4` `47.55`), shortest overrun (`91.46 s` vs `93.04 s`), lowest overshoot severity (`378.1 °C·s` vs `406.9 °C·s`), quietest acoustics (`39.42 / 43.74 dBA` vs `41.56 / 46.61 dBA`), lowest internal dust (`0.326 mg / 21.81 CFM` vs `0.398 mg / 30.33 CFM`), lowest reversals (`2` / `0.11 /min` vs `6` / `0.35 /min`), and cut findings from `8` to `4` (zero `burst-overreaction`, `idle-fallback-leak`, `dust-ingress`, or `fan-hunting`).
- **Room Warming & Dust (`25 °C / 0%` → `30 °C / 55%`)**: Ranked `#1` (`63.11` / `13.33 s` overrun vs `Beta.2` `52.45` / `25.69 s` and `Amateur` `46.58` / `18.97 s`).

## Files
- [`fancontrol-b4-matx.json`](./fancontrol-b4-matx.json): Fan Control V286 config built from `testing/0.1.0-beta.3/build-profile.mjs`.
- [`environment.mjs`](./environment.mjs): Room-temperature and filter-fouling shift schedule (`beta3CurveShift`).
- [`../../testing/0.1.0-beta.3/results.md`](../../testing/0.1.0-beta.3/results.md): Full benchmark tables across 25 °C, 28 °C, and 35 °C test suites.
