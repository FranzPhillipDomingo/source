# Verification results

The [candidate](../../alpha/0.1.0-alpha.3/fancontrol-b4-matx.json) reduces idle and GPU-load case fan speeds on the installed hardware. It remains an alpha for longer gaming, hot-room, and acoustics validation.

| Check | Outcome |
|---|---|
| Model and sensor inventory | Verified Windows CPU, board, discrete GPU, SSD and DIMM IDs. Verified all seven temperature cards and four paired motherboard tach channels in the open app. |
| Live fixed-duty calibration | Eight duty combinations and two restart attempts per case group. [Calibration](calibration.md) |
| Curve behavior and edge cases | Eleven test groups, including 128 telemetry states, 2,800 monotonic comparisons, and a replay of the measured CPU trace. [Simulation](simulation.md) |
| Native application curve audit | Ran the installed V286 engine against synthetic temperatures and dropouts. [Native output](native-audit.txt) |
| GPU driver validation | ADLX accepted the separate five-point curve and the active curve read back identically. [Output](adrenalin-validation.txt) |
| Case schematic | Rendered the standalone HTML locally. [3D layout](layout.html) |
| Live startup edge case | The first candidate's Start % exceeded its idle request and the case fans coasted to zero. The run stopped and restored `main.json`. The final profile applies the proven continuous floors with Start % and Stop % both zero. [Failure trace](startup-cutoff.csv) |
| Paired GPU test | Both 130-second stages completed, with a 77°C peak hotspot and 58°C peak VRAM. [Live comparison](comparison.md) |
| CPU and combined tests | A 112-second 16-thread baseline completed. The candidate missed the original cooldown gate before CPU load. Windows canceled elevation for the retry. CPU and combined candidates have simulation evidence. [Comparison details](comparison.md) |

## Live and simulated results

In the final live idle comparison, the three fans averaged 672, 977, and 891 RPM in radiator, top, and bottom order under the baseline. The candidate measured 504, 689, and 807 RPM at its continuous floors, about 25%, 29%, and 9% lower respectively. CPU average rose from 54.6°C to 55.0°C. SSD was 49°C and VRAM was 50°C in both windows. The pump ran at 75%. These are short measurements of temperatures and RPM. [Calibration samples](calibration.csv) · [Live comparison](comparison.md)

An initial eight-thread CPU run established a light-load reference. CPU readings ranged from 55.1–57.8°C over 112 seconds. The later attempt recorded the baseline with 16 threads. Ambient temperature, in-game frame time and calibrated sound levels were unavailable. [Initial CPU trace](baseline-cpu.csv)

## Live run method

The [harness](live.ps1) reads the Fan Control Home cards and switches only temporary profile copies. The [workload](workload.cs) uses capped CPU arithmetic and Direct3D 11 compute on the exact AMD and Gigabyte PCI identifiers. Synthetic compute covers a thermal response case. Different shaders, gaming and VRAM utilization can load the card differently. The script targets paired CPU, GPU, and combined runs with a return to similar starting temperatures. It stops the worker and restores the original profile when thresholds are crossed or telemetry is unavailable.

| Test stop temperature | °C |
|---|---:|
| CPU Tctl/Tdie | 90 |
| GPU edge | 82 |
| GPU hotspot | 95 |
| VRAM | 92 |
| SMART SSD | 67 |
| Either DIMM | 70 |

Before load the script verifies RPM and safe temperatures. It stops on a pump reading below 1,500 RPM or a case-fan reading below 150 RPM. During short fan-floor tests, the script stops at lower CPU, GPU hotspot and SSD temperatures and allows one group to command zero briefly. The script runs in elevated Windows PowerShell for same-desktop telemetry from Fan Control. Results and time-stamped status logs are written to the path selected for the run.
