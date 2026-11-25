# Verification results (`0.1.0-alpha.4`)

This document separates **observed live measurements** from **offline simulation / native engine checks** and lists the **live runs ready to execute in an elevated desktop PowerShell session**.

## Check summary

| Check | Evidence source | Outcome |
|---|---|---|
| Layout & manufacturer geometry audit | Specs + [accuratepc3dview.png](../../accuratepc3dview.png) + owner verification | Updated [3D layout &amp; air simulator](../../layout.html) (and [versioned copy](layout.html)): 27 mm P12 Pro Reverse touching (`-15..345 mm`, 15 mm overhang) + floor filter; SP850 V2 `63.5×100×125 mm`; external `360×120` side filter; left-exiting (`-X`) Nautilus block fittings & vertical S-fold hoses; interactive airflow reasoning, fixes, and 3D particle simulation. |
| Offline curve & airflow simulation | [simulate.mjs](simulate.mjs) (9 test suites, 136 ms) | Passed: schema/binding parity with `main.json`, 2,800+ monotonic sweeps, 128 sensor-loss masks, burst immunity, `Start %` cutoff regression, guard latch/cooldown, and coupled airflow sensitivity sweep. [Simulation](simulation.md) |
| Native Fan Control V286 engine audit | [audit-v286.cs](audit-v286.cs) against `FanControl.Library.dll` | Passed 25 checkpoints (warm & `+3°C` idle, null/zero fallbacks, guard holds, radiator-led `76°C` ramp `51.2 / 38.5 / 22.1 / 75%`, cooldown). [Native output](native-audit.txt) |
| Live GPU driver ADLX validation | [validate-adrenalin.cs](../0.1.0-alpha.3/validate-adrenalin.cs) against live `AMD Radeon RX 9070 GRE` | Passed (`ADLX_OK`, error index `-1`) for `45/20, 65/24, 77/33, 86/56, 95/100`. Read back current active card curve `45/20, 65/24, 78/32, 88/55, 96/100` (Zero RPM enabled). [Validation output](adrenalin-validation.txt) |
| Installed fan calibration & baseline GPU run | Live measurements carried forward from [alpha.3 calibration](../0.1.0-alpha.3/calibration.md) & [alpha.3 comparison](../0.1.0-alpha.3/comparison.md) | Verified continuous startup/restart floors (`24/24/18/75%` → `507 / 689 / 812 / 2,744 RPM`) and paired `130 s` GPU baseline (`73.1°C` vs `73.9°C` avg hotspot, `77°C` peak, `-151/-279/-345 RPM`). |
| Live `0.1.0-alpha.4` suite (`StartupCheck`, `Balance`, `Compare`, `GamingLog`) | Prepared & syntax-verified in [live.ps1](live.ps1), [workload.cs](workload.cs), [run-all.ps1](run-all.ps1) | **Pending elevated execution** (agent shell cannot raise UAC: `Start-Process -Verb RunAs` returned `The request is not supported`). |

## What came from live measurements vs simulation

- **Live measurements (`alpha.3` + live ADLX check):**
  - Fixed-duty RPM calibration table across all four active headers (`calibration.csv`), plus restart recovery from `0 RPM` at `24%` radiator, `24%` top, and `18%` bottom (`calibration-status.txt`).
  - Live `Start % > idle` zero-coast cutoff failure (`startup-cutoff.csv`).
  - Warm idle readings (`54.6–55.0°C` CPU, `45–45.9°C` GPU edge, `48°C` hotspot, `50°C` VRAM, `49°C` SSD, `44.5–44.8°C` DIMMs) and paired `130 s` D3D11 GPU run (`comparison-gpu.csv`).
  - `112 s` 16-thread `main.json` light-CPU trace (`60.9°C` peak, `59.5°C` tail avg).
  - Live ADLX readback and curve validation on the installed RX 9070 GRE (`adrenalin-validation.txt`).
- **Simulation & native engine audit (`alpha.4`):**
  - All `0.1.0-alpha.4` duty tables (`Cool idle` through `Combined near guard bands`), `+3°C` warm-room idle margin, 3-second burst rejection, 128 missing-sensor combinations, V286 library fallback/latch execution (`native-audit.txt`), and the coupled thermal-airflow sensitivity sweep (`simulation.md`).

## How to run the live `0.1.0-alpha.4` tests (with backup & safety limits)

Open **Fan Control** on its **Home** tab with `main.json` active, then open an **Administrator Windows PowerShell** window in `C:\Users\Franz\Documents\fancontrol\source` and run:

```powershell
# Full automated suite (~35–45 min): StartupCheck + Balance (bottom-heavy vs top+side GPU test) + Compare (main.json vs alpha.3 vs alpha.4)
.\testing\0.1.0-alpha.4\run-all.ps1

# Or faster suite (~22 min) comparing main.json vs alpha.4 only:
.\testing\0.1.0-alpha.4\run-all.ps1 -Fast
```

To log a **real 10-minute closed-case gaming session** under `alpha.4` (automatically switching from `main.json`, enforcing thermal/RPM stops, and restoring `main.json` afterward):

```powershell
.\testing\0.1.0-alpha.4\live.ps1 -Mode GamingLog -GamingProfile alpha4 -GamingSeconds 600 -ResultsPath .\testing\0.1.0-alpha.4\gaming-alpha4.csv
```

Safety stops enforced automatically on every poll (`0.65–0.85 s`): CPU `90°C`, GPU edge `82°C`, hotspot `95°C`, VRAM `92°C`, SSD `67°C`, DIMM `70°C`, pump `< 1,500 RPM`, or any active case fan `< 150 RPM` (outside intentional stall/restart steps). `main.json` is backed up to `testing/0.1.0-alpha.4/backup-main.json` and restored automatically in `finally {}` upon completion or interruption. Room ambient temperature is not exposed by Windows/ACPI sensors; record a room thermometer reading alongside the run if available.
