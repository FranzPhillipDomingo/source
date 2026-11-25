# Simulation and V286 curve audit

The [Node simulator](simulate.mjs) evaluates both JSON profiles on the same temperatures. It models graph interpolation, maximum/minimum/subtraction, asymmetric delays, thresholds, fallback, continuous floors, the legacy start cutoff and downward slew. Each step is one simulated second. It exercises 2,800 quarter-degree comparisons, 128 availability masks at idle and combined heat, and temporal tests for spikes, rising load, recovery and rebound. Eleven test groups cover schema, sensor binding, reachability, constructed edge cases, and a replay of the measured CPU workload.

The [native audit](audit-v286.cs) runs the installed Fan Control Library's graph, trigger and mix classes in an unprivileged .NET process. It loads the real serialized curves, binds simulated temps to local synthetic file sensors, and injects null for unavailable readings. The audit exercises no hardware. It validates actual V286 emergency commands, trigger holds, zero-versus-null fallback, light-load transients, and sustained CPU response. [Native output](native-audit.txt) · [V286 release](https://github.com/Rem0o/FanControl.Releases/releases/tag/V286)

The first native pass found the DIMM graph still filtered a reading exactly at 71°C. Probing above the endpoint produced the same initial filtered command. A dedicated trigger for each module now supplies the first-sample request. The pump also gets a dedicated trigger at 88°C. All normal graphs use filtering throughout their range.

## Representative settled requests

The four ordered values are radiator / top / bottom / pump PWM, in percent. These are controller outputs under specified temperatures. Installed temperatures involve airflow restriction, ambient, fan units, AIO load, and heat transfer.

| Temperature input | main.json | Candidate |
|---|---:|---:|
| Measured warm idle | 32.5 / 35.8 / 21.8 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 |
| Desktop video, CPU 60°C | 36.9 / 41.4 / 25.7 / 75.0 | 25.3 / 25.5 / 19.1 / 75.0 |
| GPU-heavy gaming, 82°C hotspot | 49.6 / 65.6 / 60.0 / 75.0 | 31.8 / 46.0 / 44.2 / 75.0 |
| Hot GPU, 93°C hotspot and 89°C VRAM | 57.0 / 94.8 / 84.8 / 77.5 | 47.3 / 79.2 / 78.4 / 75.0 |
| Sustained CPU render, 84°C | 90.0 / 87.3 / 29.7 / 95.0 | 69.5 / 62.3 / 29.0 / 87.8 |
| Combined, CPU 88°C and hotspot 94°C | 100.0 / 97.4 / 88.0 / 100.0 | 88.7 / 85.3 / 83.8 / 100.0 |
| SSD 62°C | 38.3 / 85.2 / 38.0 / 75.0 | 45.5 / 73.3 / 38.8 / 75.0 |
| One DIMM 68°C | 32.5 / 91.0 / 21.8 / 75.0 | 49.8 / 88.0 / 18.0 / 75.0 |

The highest-temperature requests bypass normal filtering where specified. At CPU 90°C, radiator, exhaust, and pump request full duty. At GPU edge 83°C, hotspot 97°C, or VRAM 92°C, top and bottom request full duty. SSD 65°C and DIMM 71°C each request full top exhaust. In the all-null case the native demands are 70/65/50/100%. Hardware stall, a stuck plausible sensor, loss of Windows control, acoustic resonance, and changes to actual component temperatures require other measurements or firmware protection.

## Reproduce

Run the [profile generator](build-profile.mjs) and simulator from the workspace root:

```powershell
node testing/0.1.0-alpha.3/build-profile.mjs
node testing/0.1.0-alpha.3/simulate.mjs
```

To reproduce the native audit with the installed V286 binaries and the Windows Desktop .NET 10 runtime, use Windows PowerShell:

```powershell
$audit = Join-Path $env:TEMP 'fancontrol-v286-audit.exe'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /optimize+ "/out:$audit" testing/0.1.0-alpha.3/audit-v286.cs
$runtime = [IO.Path]::ChangeExtension($audit, '.runtimeconfig.json')
'{"runtimeOptions":{"tfm":"net10.0","framework":{"name":"Microsoft.WindowsDesktop.App","version":"10.0.0","rollForward":"LatestPatch"}}}' | Set-Content -Encoding ASCII -LiteralPath $runtime
dotnet $audit 'C:\Program Files (x86)\FanControl' alpha/0.1.0-alpha.3/fancontrol-b4-matx.json
```
