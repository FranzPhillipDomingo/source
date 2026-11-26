# Changelog

[Compare 1.0.0 (Stable) & 1.0.0-lite (Stable Lite) results](testing/1.0.0/results.md)

[Compare beta.3 across the 35 °C full suite and room warming](testing/0.1.0-beta.3/results.md)

[Compare beta.2 under changing room temperature and dust](testing/0.1.0-beta.2/results.md)

[Compare beta, alpha, and baseline profiles by workload](beta/0.1.0-beta.1/README.md#3d-cfd-benchmark-summary-9-stages--290-simulated-seconds)

## 1.0.0 (Stable) & 1.0.0-lite (Stable Lite) · 2026-11-26

- Graduated `0.1.0-beta.3` into [`stable/1.0.0/`](stable/1.0.0/README.md) (`70` curves) and created compact [`stable/1.0.0-lite/`](stable/1.0.0-lite/README.md) (`38` curves, removing redundant trigger holds, simultaneous-load sub-mixes, and duplicate fallback flat/wrapper curves while preserving all `128` telemetry-loss protections).
- Eliminated the remaining Stage 7 & Stage 8 reversals (`rev = 0` across all 14 stages), reduced GPU/top noise, kept Stage 6 dust-free, tightened high-load radiator protection (`upDelay = 0` at `74.5 °C`) and early `54 °C → 100%` pump ramp, ranking **#1 (`Stable`: `91.05 s`, `366.4 °C·s`, `39.16 / 43.68 dBA`, `0.312 mg`, `rev = 0`)** and **#2 (`Stable Lite`: `91.05 s`, `366.5 °C·s`, `39.13 / 43.68 dBA`, `0.312 mg`, `rev = 0`)** ahead of all `Beta.3` and earlier profiles across all 12 profiles in [`results.md`](results.md), and lifting `Room warming` to `65.31` / `11.63 s` overrun.
- Paired both stable profiles with explicit RX 9070 GRE AMD Adrenalin GPU curves (`ADRENALIN_GPU_CURVE.stable` / `stableLite`, [`rx-9070-gre-adrenalin.md`](stable/1.0.0/rx-9070-gre-adrenalin.md), [`rx-9070-gre-adrenalin.csv`](stable/1.0.0/rx-9070-gre-adrenalin.csv)) and set `Stable` as the default workbench profile with a **Compare stable** shortcut and **Stable releases** category in [`BenchmarkDialog.tsx`](src/components/BenchmarkDialog.tsx).

## 0.1.0-beta.3 · 2026-11-26

- Fixed every `0.1.0-beta.2` controller pathology revealed in [`results.md`](results.md): eliminated `burst-overreaction` (`+660 -> +21 RPM`), `idle-fallback-leak`, `dust-ingress`, and `fan-hunting` (`6 -> 2` reversals), cutting detected findings from `8` to `4` across the 35 °C / 10% dust 14-stage suite while ranking **#1** across all 9 profiles (`50.27` vs Beta.2 `47.43`, `39.42 / 43.74 dBA` vs `41.56 / 46.61 dBA`, `0.326 mg` vs `0.398 mg`, `91.46 s` vs `93.04 s` over target) and **#1** in `Room warming and dust` (`63.11` / `13.33 s` overrun vs Beta.2 `52.45` / `25.69 s` and Amateur `46.58` / `18.97 s`). [Beta.3 profile and setup](beta/0.1.0-beta.3/README.md) · [Benchmark report](testing/0.1.0-beta.3/results.md)
- Added buffered CPU desktop plateaus + pre-cooling environmental shifts ([`beta/0.1.0-beta.3/environment.mjs`](beta/0.1.0-beta.3/environment.mjs)), positive-pressure `RS120 >= Top` floors (`28% / 18% / 20% / 75%`), dedicated `Exhaust · CPU high-temperature hold` (`60%`), faster `2–3 s` cooldown release with asymmetric deceleration (`6 / 13 / 11 %/s`), smooth GPU hysteresis (`0.2 °C / 0 s`), and raised `Radiator · CPU telemetry fallback duty` (`70% -> 100%`).
- Made `0.1.0-beta.3` (`beta3`) the default workbench profile, added Beta.3 to `/api/profiles` and `Compare betas`, and removed UI finding truncation (`badFindings.slice(0, 5)` and `issues.slice(0, 4)`) so all detected issues and results of all profiles render completely.

## 0.1.0-beta.2 · 2026-11-26

- Added room and dust compensation to the radiator, bottom intake, and pump curves. Rebalanced the GPU airflow between the side and bottom intakes and advanced the radiator's fast CPU response. [Beta.2 profile and setup](beta/0.1.0-beta.2/README.md)
- Made beta.2 the default workbench profile. The **Room warming and dust** benchmark shows the applied room temperature and dust level for each stage and includes a **Compare betas** shortcut.

## 0.1.0-beta.1 (profile alpha) · 2026-11-25

- Promoted `profile alpha` to the first release candidate at [beta/0.1.0-beta.1/fancontrol-b4-matx.json](beta/0.1.0-beta.1/fancontrol-b4-matx.json) with full hardware/curve documentation in [beta/0.1.0-beta.1/README.md](beta/0.1.0-beta.1/README.md) and a synchronized root Fan Control profile at [profile alpha.json](profile%20alpha.json).
- Tuned against the 3D incompressible Eulerian CFD model to resolve floor desk-gap / magnetic-filter starvation under GPU heat (holding bottom P12 Pro Reverse fans at `18%` on idle/CPU while applying firmer static pressure for GPU workloads), add active low-duty top exhaust (`28–30.5%`) and RS120 filtered intake (`28–29%`) at warm idle/light desktop when GPU/PSU sit in Zero RPM, add `Top exhaust · simultaneous CPU and GPU load` (`Mix(Min)`), ramp the Nautilus pump earlier (`72→81°C`), tighten the CPU latch (`88°C / 83.5°C / 12 s`), keep `<= 3 s` CPU bursts silent (`4 s` filter up to `86°C`), and protect against clogged filters / warm rooms (`1 s` guard above `86.4°C`).
- Ranked **#1** in the 9-stage 290 s 3D CFD nominal benchmark (`54.6` mean score, `0.00 s` over targets, `19.3 J/J`) and highest mean score in the harsh stress sweep (`30°C` ambient, `5 mm` desk gap, `1.8×` filter drag, `1.5×` hose obstruction: `50.3` score, `14.1 J/J`), alongside V286 `FanControl.Library.dll` native checks and offline invariant tests in [testing/0.1.0-beta.1/results.md](testing/0.1.0-beta.1/results.md).
- Updated the Next.js 3D CFD workbench ([FanControlWorkbench.tsx](src/components/FanControlWorkbench.tsx)) and `/api/profiles` ([route.ts](src/app/api/profiles/route.ts)) to load `0.1.0-beta.1 (profile alpha)` from `beta/`, scan deeper documentation folders (`maxDepth = 5`), and auto-detect Fan Control V286 JSON profiles on disk.

## 0.1.0-alpha.4 · 2026-11-25

- Updated the [standalone 3D layout &amp; air simulator](layout.html) (plus [testing/0.1.0-alpha.4/layout.html](testing/0.1.0-alpha.4/layout.html)) to match verified physical geometry: 27 mm ARCTIC P12 Pro Reverse bottom intakes pushed together touching (`-15..345 mm` with 15 mm rear overhang) over the floor magnetic filter, SP850 V2 SFX PSU oriented `63.5 × 100 × 125 mm` with top AC exhaust and bottom modular cables, aftermarket `360 × 120 mm` external side filter over the RS120 intake, left-facing (`-X`) Nautilus 360 RS pump fittings feeding the vertically stacked S-fold hoses, interactive airflow bottleneck reasoning/fixes, and a reduced-order 3D air particle simulator.
- Added [0.1.0-alpha.4](alpha/0.1.0-alpha.4/README.md) based on `main.json`: extended idle/burst thermal cushions (`59–60°C` CPU, `53°C` SSD, `76°C` pump), restrained bottom 27 mm and top 15 mm slim fans at light-to-mid loads while letting the 3 × RS120 radiator carry sustained CPU load through the external side filter, and increased combined-load top exhaust lead.
- Passed all 9 [simulator & coupled airflow sensitivity checks](testing/0.1.0-alpha.4/simulation.md), 25 [V286 native engine checkpoints](testing/0.1.0-alpha.4/native-audit.txt), and live ADLX validation for the [RX 9070 GRE Adrenalin curve](alpha/0.1.0-alpha.4/rx-9070-gre-adrenalin.md). Prepared elevated `StartupCheck`, `Balance`, `Compare` (including heavy CPU & combined loads), and `GamingLog` runners in [testing/0.1.0-alpha.4/live.ps1](testing/0.1.0-alpha.4/live.ps1).

## 0.1.0-alpha.3 · 2026-11-25

- Added the [B4-mATX profile](alpha/0.1.0-alpha.3/README.md) based on `main.json` for the stock Corsair radiator fans and Lian Li exhaust, with ARCTIC bottom intake.
- Checked installed fan duty and tach response, tested telemetry fault and temperature-guard behavior, and added a [rotatable airflow diagram](testing/0.1.0-alpha.3/layout.html) and separate fan and sensor notes.
- Verified lower case-fan RPM at live idle and during a paired GPU workload. Both profiles peaked at 77°C GPU hotspot. [Paired test data](testing/0.1.0-alpha.3/comparison.md)
- Validated the [separate RX 9070 GRE Adrenalin curve](alpha/0.1.0-alpha.3/rx-9070-gre-adrenalin.md) with the installed driver. [Verification results](testing/0.1.0-alpha.3/results.md)

## 0.1.0-alpha.2 · 2026-11-25

- Added the [Fan Control profile for the ARCTIC fan swap](alpha/0.1.0-alpha.2/fancontrol-arctic.json) with P12 Slim PWM PST top exhaust and P12 Pro PST CO radiator intake curves.
- Passed 28 [offline simulation checks](testing/0.1.0-alpha.2/results.md) covering idle, gaming, sustained loads, startup, and sensor-loss response. Installed-fan calibration and closed-case testing are pending.

## 0.1.0-alpha.1 · 2026-11-25

- Added the [RX 9070 GRE curve for manual entry in AMD Adrenalin](alpha/0.1.0-alpha.1/rx-9070-gre-adrenalin.md), tuned around the existing bottom intake and top exhaust curves that respond to GPU temperatures.
- Verified all five points against the installed AMD driver’s fan-curve validator. Gaming thermals and acoustics are pending.

## Version folders

| Folder | Contents |
| --- | --- |
| `alpha/` | New curves and tuning iterations, such as `0.1.0-alpha.1`. |
| `testing/` | Results labeled with the profile version tested. |
| `beta/` | Release candidates with initial gaming results, such as `0.1.0-beta.1`. |
| `stable/` | Profiles confirmed in regular use, such as `0.1.0`. |
