# Changelog

[Compare beta, alpha, and baseline profiles by workload](beta/0.1.0-beta.1/README.md#3d-cfd-benchmark-summary-9-stages--290-simulated-seconds)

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
