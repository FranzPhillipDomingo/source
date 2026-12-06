# BIOS Smart Fan 6 Curves for `2.0.0-aerodeck` & `2.0.0-lite-aerodeck`

**Date:** 2026-12-03  
**Size:** Small change (companion BIOS documentation only)  
**Scope:** `stable/2.0.0-aerodeck/`, `stable/2.0.0-lite-aerodeck/`

## Intent & Why

Before Windows boots and Fan Control V287 applies `fancontrol-b4-matx.json`, the **GIGABYTE X870M AORUS ELITE WIFI7** UEFI **Smart Fan 6** defaults drive all five motherboard PWM headers (`/lpc/it8696e/control/0–4`), making startup noisy. The user runs `2.0.0-lite-aerodeck` and requested matching BIOS curves for both `2.0.0-aerodeck` and `2.0.0-lite-aerodeck`.

## Goals, Non-Goals & Anti-Goals

- **Goals:**
  - Translate the `2.0.0-aerodeck` and `2.0.0-lite-aerodeck` CPU-tracked curves into 7-point integer `(°C, PWM %)` Smart Fan 6 tables for all 5 motherboard channels (`control/0–4`).
  - Preserve calibrated minimum spin floors (`20%` RS120 radiator, `10%` B4 stock slim exhaust, `5%` P12 Pro Reverse inner intake, `8%` P12 Pro PST CO Vertical AeroDeck, `0%` / `1,554 RPM` Nautilus pump) and the `Aerodeck > Bottom` RPM lead (`≥ +130 RPM`).
  - Provide clear Smart Fan 6 setup settings (`Control Mode = PWM`, `Temperature Input = CPU`, `Fan Stop = Disabled`, `Temperature Interval = 3–5`), a header-identification table by calibrated RPM (since physical silkscreen headers are not mapped in `case.md`), and a clamp-fallback note if a header firmware rejects `0%` or `< 20%`.
  - Link both guides from their respective `README.md` files (following the `rx-9070-gre-adrenalin.md` companion pattern).
- **Non-Goals:**
  - Do not touch `profile-basic.json`, `src/` workbench/benchmark code, or the active `fancontrol-b4-matx.json` profiles.
- **Anti-Goals:**
  - Never enable `Fan Stop` (`0 RPM`) on `RS120` (`< 20%` stalls), `B4 slim` (`< 10%` stalls), or the `Nautilus 360 RS` pump.
  - Never allow `Control Mode = DC` on the pump or let inner `Bottom` (`control/2`) match/exceed outer `AeroDeck` (`control/3`) RPM.

## Constraints

- Smart Fan 6 exposes **7 integer `(°C, %)` points** per header (`P1..P7`, monotonically non-decreasing) and cannot read GPU, NVMe SSD, or DIMM sensors, nor match Fan Control's `6 s` `ResponseTimeUp` hysteresis.
- `radCpu` (9 points with `71.5 / 87.2 / 88.3 °C`) and `2.0.0-lite` `topCpu` (9 points) must be compressed to 7 integer points with minimal curve deviation.

## Approaches Considered

1. **Option A — Boot-Quiet Handoff Curves:** Hold all 5 channels flat at idle floors through `72–75 °C` to completely mute transient AM5 startup spikes, then ramp `75–90 °C`. Quietest at boot, but departs from `2.0.0`'s `62–72 °C` radiator and Lite exhaust slopes.
2. **Option B — Direct 7-Point `2.0.0` CPU-Curve Mirror (Picked):** Compress `2.0.0` and `2.0.0-lite`'s exact CPU curves (`radCpu`, `topCpu`, `bottomCpuAssist`, `aerodeckCpuAssist`, `pumpCpuBoost`) onto 7 integer Smart Fan 6 nodes (`0.29%` / `0.27%` RMS on `radCpu`, `0.56%` max error on Lite `topCpu`) paired with `Temperature Interval = 3–5`. Picked by the user so BIOS mirrors `2.0.0` directly rather than flattening the `62–72 °C` band.
3. **Ruled Out — Zero-RPM / Fan Stop:** Incompatible with `RS120` / `B4 slim` spin thresholds and pump continuous-flow safety.

## Design Summary

Create two companion guides (`stable/2.0.0-aerodeck/bios-smart-fan-6.md` and `stable/2.0.0-lite-aerodeck/bios-smart-fan-6.md`) and link each from its `README.md`:

- **`control/0` Side Radiator (`3 × RS120`, `20–100%`):**
  - `2.0.0`: `(57,20), (62,35), (71,38), (75,52), (83,73), (87,76), (88,100)` *(drops `(25,20)` flat prefix + collinear `(79,62)`; `0.29%` RMS)*
  - `2.0.0-lite`: `(57,20), (62,36), (71,39), (75,52), (83,73), (87,76), (88,100)` *(`0.27%` RMS)*
- **`control/1` Back Exhaust (`2 × Lian Li B4 stock slim`, `10–100%`):**
  - `2.0.0`: `(25,10), (65,10), (73,14), (81,18), (86,22), (90,26), (95,36)` *(exact 7-point match)*
  - `2.0.0-lite`: `(60,10), (63,20), (72,22), (78,25), (87,26), (90,28), (95,36)` *(drops `(25,10)` + `(83,25)`; `0.56%` max error)*
- **`control/2` Inner Front Intake (`3 × P12 Pro Reverse`, `5–100%`, both):**
  - `(25,5), (50,5), (75,5), (91,5), (94,10), (97,14), (100,14)`
- **`control/3` Vertical AeroDeck (`3 × P12 Pro PST CO`, `8–100%`, both):**
  - `(25,8), (50,8), (75,8), (90,8), (93,14), (96,20), (100,20)`
- **`control/4` AIO Pump (`Nautilus 360 RS`, `0% = 1,554 RPM`, both):**
  - `(25,0), (50,0), (65,0), (73,0), (78,100), (90,100), (100,100)`
- **Common Smart Fan 6 Settings & Fallbacks:** `Control Mode = PWM`, `Temperature Input = CPU`, `Fan Stop = Disabled`, `Temperature Interval = 3` (or `5` if boot spikes still chatter). Include fallback guidance if a BIOS revision caps `P1` below `57–60 °C` (`P1 = 30 °C`, drop `83 °C` on rad / `72 °C` on Lite top) or clamps manual minimum PWM above `0%/5%/8%/10%` (`pump → 1%` or lowest allowed; keep `AeroDeck` at least `+3%` above `Bottom` if clamped at `20%`).

## Remaining for Plan & Execution

Write the two `bios-smart-fan-6.md` files, add links in `stable/2.0.0-aerodeck/README.md` and `stable/2.0.0-lite-aerodeck/README.md`, and run `npx vitest run src/app/api/profiles/route.test.ts src/lib/fanProfiles.test.ts` to verify no regressions.
