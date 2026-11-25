# Paired live workload comparison

The same Fan Control V286 installation ran both `main.json` and the final candidate. The GPU used its existing separate Adrenalin curve throughout the run. Test data link to the candidate's SHA-256 in the status files. The fixed-duration synthetic tests measure response on this installation under their sampled conditions.

## Warm idle

The table averages each window's last 30 seconds. Candidate idle was recorded before its first GPU workload.

| Reading | main.json | Candidate | Difference |
|---|---:|---:|---:|
| CPU | 54.6°C | 55.0°C | +0.4°C |
| GPU edge | 45.0°C | 45.9°C | +0.9°C |
| GPU hotspot | 48°C | 48°C | 0°C |
| VRAM | 50°C | 50°C | 0°C |
| SSD | 49°C | 49°C | 0°C |
| Radiator | 672 RPM | 504 RPM | −168 RPM |
| Top exhaust | 977 RPM | 689 RPM | −288 RPM |
| Bottom intake | 891 RPM | 807 RPM | −84 RPM |
| Pump | 2,740 RPM | 2,743 RPM | +3 RPM |
| GPU fans | 0 RPM | 0 RPM | 0 RPM |

## GPU-only load

The D3D11 worker ran for 130 seconds in each arm. It completed 277,422 dispatches with `main.json` and 276,708 with the candidate, a difference of 0.26%. Average speeds and temperatures use the last 30 seconds. Peaks cover the full load window.

| Reading | main.json | Candidate | Difference |
|---|---:|---:|---:|
| GPU hotspot average | 73.1°C | 73.9°C | +0.8°C |
| GPU hotspot peak | 77°C | 77°C | 0°C |
| GPU edge average | 54.7°C | 54.9°C | +0.2°C |
| VRAM average and peak | 58°C | 58°C | 0°C |
| Radiator | 713 RPM | 562 RPM | −151 RPM |
| Top exhaust | 1,298 RPM | 1,019 RPM | −279 RPM |
| Bottom intake | 1,598 RPM | 1,253 RPM | −345 RPM |
| GPU fans | 1,461 RPM | 1,479 RPM | +18 RPM |

The warmer parts of the existing Adrenalin curve were outside this test's temperature range. The independent proposed GPU curve keeps the tested low-to-midrange points and increases duty a little earlier as the card approaches 87°C. [GPU curve and driver validation](../../alpha/0.1.0-alpha.3/rx-9070-gre-adrenalin.md)

## CPU and combined status

The 16-thread baseline ran for 112 seconds, recorded 81 samples, and peaked at 60.9°C CPU. Its last 30 seconds averaged 59.5°C CPU and 755 / 1,058 / 935 RPM across the case fans. During the next cooldown the candidate's CPU temperature stabilized around 58.3°C, about 0.7°C above the gate referenced to the run's initial warm idle. The harness timed out before candidate CPU load and restored `main.json`.

The updated harness matches within each workload pair. Windows canceled the elevation prompt for that retry. Replaying the identical 81 CPU readings yielded simulated mean settled radiator / top / bottom / pump requests of 35.8 / 38.6 / 22.8 / 75.0% for the baseline and 25.1 / 25.1 / 18.0 / 75.0% for the candidate. The [simulation](simulation.md) also tests hotter CPU and combined inputs. The GPU pair is the completed live load comparison.

## Data

[Idle, GPU, and baseline CPU trace](comparison-gpu.csv) · [Time-stamped status](comparison-gpu-status.txt) · [Log summarizer](summarize.mjs)

```powershell
node testing/0.1.0-alpha.3/summarize.mjs testing/0.1.0-alpha.3/comparison-gpu.csv testing/0.1.0-alpha.3/comparison-gpu-status.txt
```
