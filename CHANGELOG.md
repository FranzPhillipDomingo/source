# Changelog

[Compare profiles by workload and cooling priority](alpha/0.1.0-alpha.4/README.md#which-profile-fits-your-workload)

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
