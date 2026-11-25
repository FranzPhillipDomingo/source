# Verification results (`0.1.0-beta.1 · profile alpha`)

This document separates **offline 3D CFD simulation & native V286 library checks** from **carried-forward live hardware calibrations** and **pending elevated desktop live tests**.

## Check summary

| Check | Evidence source | Outcome |
|---|---|---|
| JSON build & mirror parity | [build-profile.mjs](build-profile.mjs) | [beta/0.1.0-beta.1/fancontrol-b4-matx.json](../../beta/0.1.0-beta.1/fancontrol-b4-matx.json) and root [profile alpha.json](../../profile%20alpha.json) are byte-for-byte identical (`69` Fan Control curves, exact `main.json` channel/sensor/calibration parity). |
| Curve invariants & fallback masks | [simulate.mjs](simulate.mjs) | Passed: DAG reachability, `15–115°C` single-sensor monotonicity across all 7 sensors, all 128 telemetry-loss masks, `Start %` cutoff regression, 3 s `78°C` burst immunity, `1 s` harsh soak protection above `86.4°C`, and guard latch/cooldown. |
| 3D CFD 9-stage nominal & harsh benchmarks + 7 presets | [cfdSolver.ts](../../src/lib/physics/cfdSolver.ts), [benchmark.ts](../../src/lib/physics/benchmark.ts), [simulation.md](simulation.md) | Ranked **#1 nominal** (`54.58`, `0.00 s` over targets, `19.30 J/J`) and highest mean score under `30°C` / `5 mm` gap / `1.8×` filter / `1.5×` hose harsh stress (`50.27`, `14.08 J/J`). Swept #1 on GPU (`50.40`), CPU (`22.09`), 1440p (`46.84`), and 4K (`41.24`) presets. |
| Native Fan Control V286 engine audit | [audit-v286.cs](../0.1.0-alpha.4/audit-v286.cs) against `FanControl.Library.dll` | Passed 25 checkpoints on .NET 10 against [FanControl.Library.dll](C:/Program%20Files%20(x86)/FanControl/FanControl.Library.dll) (`Cold idle`, `Warm idle 28.86/30.7/18/75`, 3-tick `78°C` transient hold, `87.2°C` 1 s trip `92/88`, `90°C` latch + rebound + cooldown release, render/GPU/combined, all critical limits, null/zero fallbacks). [Native log](native-audit.txt) |
| Web workbench & Vitest / TypeScript | [fanProfiles.ts](../../src/lib/fanProfiles.ts), [route.ts](../../src/app/api/profiles/route.ts), [fanProfiles.test.ts](../../src/lib/fanProfiles.test.ts) | Loaded directly from `beta/0.1.0-beta.1/fancontrol-b4-matx.json`, surfaced dynamically via `/api/profiles`, default selected in the workbench, and verified with `vitest` (`23/23`) and `tsc --noEmit`. |
| Live GPU ADLX curve & fixed-duty RPM table | Carried forward from [alpha.4](../0.1.0-alpha.4/adrenalin-validation.txt) & [alpha.3](../0.1.0-alpha.3/calibration.md) | Same calibrated continuous floors (`24/24/18/75%` → `507/689/812/2,744 RPM`) and ADLX-validated RX 9070 GRE curve (`45/20, 65/24, 77/33, 86/56, 95/100`). |
| Live elevated closed-case gaming & compare suite | [live.ps1](../0.1.0-alpha.4/live.ps1) (`-Profiles baseline,alpha4,profileAlpha`) | **Pending elevated desktop execution** (non-admin agent shell cannot invoke UI Automation against an elevated Fan Control window). |

## How to run live hardware verification (`Administrator` PowerShell)

Ensure Fan Control is running on its **Home** tab with `main.json` active, then open an **Administrator Windows PowerShell** session in `C:\Users\Franz\Documents\fancontrol\source` and run:

```powershell
# Quick paired idle + light + GPU + CPU + combined comparison (baseline vs alpha.4 vs 0.1.0-beta.1):
.\testing\0.1.0-alpha.4\live.ps1 -Mode Compare -Profiles baseline,alpha4,profileAlpha -Quick -ResultsPath .\testing\0.1.0-beta.1\comparison-quick.csv

# Full paired GPU / CPU / combined comparison + cooldowns:
.\testing\0.1.0-alpha.4\live.ps1 -Mode Compare -Profiles baseline,alpha4,profileAlpha -ResultsPath .\testing\0.1.0-beta.1\comparison.csv

# 10-minute closed-case live gaming session under 0.1.0-beta.1 (auto-restores main.json on exit):
.\testing\0.1.0-alpha.4\live.ps1 -Mode GamingLog -GamingProfile profileAlpha -GamingSeconds 600 -ResultsPath .\testing\0.1.0-beta.1\gaming-beta1.csv
```
