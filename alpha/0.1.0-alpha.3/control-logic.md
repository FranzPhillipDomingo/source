# Demand, protection and control ownership

Each graph maps one component temperature to a duty demand specific to a cooling device. The max mix at each control lets the hottest relevant component establish the required airflow. The temperatures retain their native meanings and their own thresholds. The display mixes remain available in Fan Control. [Fan Control graphs, triggers and mixes](https://getfancontrol.com/docs/)

| Reading | High threshold °C | Release temperature °C | Release delay | Full-duty response |
|---|---:|---:|---:|---|
| CPU | 90 | 85 | 22 s | Side radiator, top exhaust, pump |
| CPU pump boost | 88 | 83 | 24 s | Pump |
| GPU edge | 83 | 77 | 16 s | Top and bottom |
| GPU hotspot | 97 | 90 | 18 s | Top and bottom |
| GPU VRAM | 92 | 87 | 20 s | Top and bottom |
| SSD | 65 | 59 | 20 s | Top exhaust |
| Either DIMM | 71 | 65 | 18 s | Top exhaust |

The GPU thresholds are chosen protective fan-control setpoints. The AMD/GIGABYTE product listings do not publish SKU-specific shutdown temperatures for those three channels. AMD specifies 95°C Tjmax for the Ryzen 7 9800X3D. Samsung specifies 0–70°C SMART operating temperature for the 9100 PRO. The CPU and SSD fan thresholds give those sourced limits headroom. [AMD CPU limits](https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-7-9800X3D.html) · [Samsung SSD datasheet](https://download.semiconductor.samsung.com/resources/data-sheet/Samsung_NVMe_SSD_9100_PRO_Datasheet_Rev.2.0_10149814992944.pdf) · [AMD RX 9070 GRE specifications](https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9070-gre.html)

## Startup floor

Start % and Stop % are both 0 in the final profile. The positive control minimum and idle graph request establish the actual PWM from startup. In a live trial, a Start % above the idle duty with Stop % set to 0 acted as a cutoff. The comparison stopped when the tach readings reached zero. The final settings use the duties at which the installed fans restarted in calibration. [Fan Control maintainer's explanation](https://github.com/Rem0o/FanControl.Releases/issues/3863) · [Startup trial](../../testing/0.1.0-alpha.3/startup-cutoff.csv)

## Telemetry loss

| Missing or zero reading | Added response |
|---|---|
| CPU | 70% side, 65% top, 100% pump |
| Any GPU source, including total ADLX loss | 50% top and bottom |
| SSD | 47% top, 28% bottom |
| Either DIMM | 34% top |
| All seven | 70% side, 65% top, 50% bottom, 100% pump |

A saturated reading-presence graph cancels each fallback through a subtract mix. The presence ramp is 4–12°C. This treats zero and very low readings conservatively. A V286 runtime audit supplies application-level nulls to verify the selected version's mix behavior. Any healthy hotter channel can still override a fallback. Finite readings stuck at an old plausible value can evade this check. Independent BIOS and device protection continue to matter. [V286 runtime audit and simulation](../../testing/0.1.0-alpha.3/simulation.md)

## Control before Windows loads

Fan Control owns the three case fan groups and pump while its backend is running. At boot and when it releases control, the board's firmware is responsible for its connected fans. An application-level fallback requires the engine to be running. The current live configuration uses the interactive Fan Control app. The separately installed HWInfo plugin was producing an initialization error and supplies none of the saved inputs. The candidate disables only that plugin; LibreHardwareMonitor and ADLX supply the temperature channels. [Fan Control setup and providers](https://github.com/Rem0o/FanControl.Releases) · [GIGABYTE Smart Fan 6](https://www.gigabyte.com/Motherboard/X870M-AORUS-ELITE-WIFI7)
