# Simulation and V286 curve audit (`0.1.0-alpha.4`)

All offline curve tests and coupled thermal-airflow sensitivity checks pass across `main.json`, `0.1.0-alpha.3`, and `0.1.0-alpha.4`. **These tables represent modeled controller requests and schematic thermal sweeps**, not closed-case live measurements. [Simulator script](simulate.mjs) · [Profile builder](build-profile.mjs) · [V286 audit output](native-audit.txt)

## Controller output comparison (exact Fan Control curve math)

Values are `radiator / top / bottom / pump` steady PWM commands (`%`):

| Workload input | `main.json` PWM | `0.1.0-alpha.3` PWM | `0.1.0-alpha.4` PWM |
| --- | ---: | ---: | ---: |
| Cool idle (`42°C` CPU) | 30.0 / 27.0 / 21.0 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 |
| Measured warm idle (`55°C` CPU) | 32.5 / 35.8 / 21.8 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 |
| Warm-room idle (`+3°C` / `58°C` CPU) | 34.0 / 44.2 / 24.6 / 75.0 | 24.7 / 26.7 / 18.0 / 75.0 | 24.0 / 24.0 / 18.0 / 75.0 |
| Desktop & video (`60°C` CPU) | 36.9 / 41.4 / 25.7 / 75.0 | 25.3 / 25.5 / 19.1 / 75.0 | 24.8 / 24.4 / 18.6 / 75.0 |
| CPU-heavy gaming (`75°C` CPU) | 64.0 / 63.0 / 40.7 / 79.4 | 42.4 / 39.0 / 28.6 / 75.7 | 48.6 / 36.7 / 26.0 / 75.0 |
| GPU-heavy gaming (`82°C` hotspot) | 49.6 / 65.6 / 60.0 / 75.0 | 31.8 / 46.0 / 44.2 / 75.0 | 38.0 / 49.3 / 41.0 / 75.0 |
| Hot GPU & VRAM (`93°C` hs / `89°C` VRAM) | 57.0 / 94.8 / 84.8 / 77.5 | 47.3 / 79.2 / 78.4 / 75.0 | 51.5 / 82.4 / 77.6 / 75.0 |
| Sustained CPU render (`84°C` CPU) | 90.0 / 87.3 / 29.7 / 95.0 | 69.5 / 62.3 / 29.0 / 87.8 | 76.8 / 65.5 / 29.2 / 88.8 |
| Combined near guard bands (`88°C` CPU / `94°C` hs) | 100.0 / 97.4 / 88.0 / 100.0 | 88.7 / 85.3 / 83.8 / 100.0 | 92.0 / 88.0 / 83.2 / 100.0 |
| SSD transfer (`62°C` SSD) | 38.3 / 85.2 / 38.0 / 75.0 | 45.5 / 73.3 / 38.8 / 75.0 | 44.0 / 67.0 / 36.0 / 75.0 |
| DIMM 1 or DIMM 3 hot (`68°C`) | 32.5 / 91.0 / 21.8 / 75.0 | 49.8 / 88.0 / 18.0 / 75.0 | 52.2 / 84.3 / 18.0 / 75.0 |

## Coupled thermal-airflow sensitivity sweep (simulated)

This reduced-order physical model (`solveThermalBalance` in [simulate.mjs](simulate.mjs) and embedded in [layout.html](../../layout.html)) uses measured RPM calibrations from [calibration.csv](../0.1.0-alpha.3/calibration.csv) and varies uncertain effects from the verified [3D layout](../../layout.html): hose obstruction (`hoseObs` `0.30 → 0.48`), external `360 × 120` side filter + mesh + radiator impedance (`radImpedance` `1.0 → 1.25`), passive mesh leakage (`meshLeak` `0.22 → 0.10`), and GPU shroud recirculation (`gpuRecirc` `0.18 → 0.34`):

| Scenario | Profile | Model CPU °C | Model Hotspot °C | Model VRAM °C | Settled RPM (rad / top / bot / pump) |
| --- | --- | ---: | ---: | ---: | --- |
| Sustained CPU (130W) | `main.json` | 76.8 | 45.3 | 44.6 | 1,424 / 1,580 / 1,024 / 2,849 |
| Sustained CPU (130W) | `alpha.3` | 78.8 | 45.4 | 44.7 | 1,081 / 1,177 / 975 / 2,796 |
| Sustained CPU (130W) | `alpha.4` | 78.3 | 45.4 | 44.7 | 1,199 / 1,129 / 966 / 2,796 |
| Sustained GPU (220W) | `main.json` | 48.9 | 68.6 | 55.4 | 685 / 1,160 / 1,375 / 2,744 |
| Sustained GPU (220W) | `alpha.3` | 49.5 | 71.7 | 57.5 | 540 / 902 / 1,145 / 2,744 |
| Sustained GPU (220W) | `alpha.4` | 49.3 | 72.0 | 57.8 | 586 / 901 / 1,074 / 2,744 |
| Combined (110W + 220W) | `main.json` | 72.4 | 67.0 | 54.3 | 1,213 / 1,386 / 1,314 / 2,788 |
| Combined (110W + 220W) | `alpha.3` | 74.5 | 70.4 | 56.6 | 868 / 1,039 / 1,101 / 2,750 |
| Combined (110W + 220W) | `alpha.4` | 74.2 | 71.0 | 57.1 | 974 / 961 / 1,043 / 2,744 |
| High hose obs (`0.48`) + filter drag (`1.25`) | `main.json` | 75.7 | 65.3 | 53.7 | 1,373 / 1,531 / 1,240 / 2,821 |
| High hose obs (`0.48`) + filter drag (`1.25`) | `alpha.3` | 77.8 | 68.4 | 55.8 | 1,030 / 1,129 / 1,035 / 2,785 |
| High hose obs (`0.48`) + filter drag (`1.25`) | `alpha.4` | 77.4 | 68.8 | 56.0 | 1,148 / 1,097 / 975 / 2,775 |
| High GPU recirc (`0.34`) + low leak (`0.10`) | `main.json` | 50.9 | 70.0 | 56.1 | 691 / 1,225 / 1,427 / 2,744 |
| High GPU recirc (`0.34`) + low leak (`0.10`) | `alpha.3` | 51.5 | 73.2 | 58.4 | 568 / 971 / 1,199 / 2,744 |
| High GPU recirc (`0.34`) + low leak (`0.10`) | `alpha.4` | 51.4 | 73.8 | 58.8 | 611 / 950 / 1,129 / 2,744 |

**Predicted tradeoff:** Relative to `alpha.3`, `alpha.4` trades ~`0.3–0.6°C` simulated GPU hotspot (by restraining bottom P12 Pro Reverse fans by ~`60–71 RPM` and top slim fans at moderate loads) for quieter bottom/top acoustics and ~`0.4–0.5°C` lower simulated CPU temperatures under sustained CPU and combined loads (via `+106–118 RPM` stronger RS120 radiator push through the external side filter).

## V286 native engine audit

Running [audit-v286.cs](audit-v286.cs) directly against `C:\Program Files (x86)\FanControl\FanControl.Library.dll` verified 25 checkpoints including warm-room `58°C` idle hold (`24 / 24 / 18 / 75`), 1-tick burst immunity (`76°C` CPU transient stays at `24 / 24 / 18 / 75`), missing/zero CPU and GPU sensor fallbacks, first-sample `100%` guard triggers with rebound holds, radiator-led `76°C` sustained CPU ramp (`51.2%` radiator vs `38.5%` top after 9s), and cooldown return to idle floors.

## Reproduce offline checks

```powershell
node testing/0.1.0-alpha.4/build-profile.mjs
node testing/0.1.0-alpha.4/simulate.mjs
```
