# B4-mATX Fan Control profile

**0.1.0-alpha.4 · Fan Control V286 · 25 November 2026**

[Loadable Fan Control JSON](fancontrol-b4-matx.json) · [Separate Adrenalin GPU curve](rx-9070-gre-adrenalin.md) · [Adrenalin CSV](rx-9070-gre-adrenalin.csv) · [3D case layout &amp; air simulator](../../layout.html) · [Test results](../../testing/0.1.0-alpha.4/results.md)

This profile is built cleanly from [main.json](../../main.json) and updates [0.1.0-alpha.3](../0.1.0-alpha.3/README.md) using the verified B4-mATX build geometry:

- Three **ARCTIC P12 Pro Reverse** (27 mm) bottom intakes pushed together touching with a 15 mm rear overhang past the case edge at the GPU display ports, drawing through the installed magnetic floor filter.
- Three **Corsair RS120** side intake fans pushing through the installed external **360 × 120 mm** side dust filter, stamped side mesh, and 27 mm **Nautilus 360 RS** radiator.
- **Corsair Nautilus 360 RS** pump block with left-facing (`-X`) rotary fittings and vertically stacked S-fold hoses partially shadowing the rear **15 mm** top exhaust fan.
- **Lian Li SP850 V2** SFX PSU (`63.5 × 100 × 125 mm` orientation) drawing from the front mesh, exhausting up through the perforated top steel deck, with Velcro-strapped ATX/EPS wiring on its left and two separate 8-pin PCIe leads below it.

## Which profile fits your workload?

These choices are for the documented B4-mATX build with Corsair RS120 radiator fans, B4 top slim exhaust, and ARCTIC P12 Pro Reverse bottom intake. Pick the row that matches your workload and your priority.

| Scenario and priority | Pick | What the comparison shows |
|---|---|---|
| Warm idle or desktop, with lower fan speeds backed by a live run | [alpha.3](../0.1.0-alpha.3/fancontrol-b4-matx.json) | At warm idle, CPU averaged 55.0°C vs 54.6°C on the baseline. Radiator, top, and bottom fans ran 168, 288, and 84 RPM slower. [Live comparison](../../testing/0.1.0-alpha.3/comparison.md#warm-idle) |
| Warm room or frequent short CPU bursts, with steadier fan speeds | [alpha.4](fancontrol-b4-matx.json) | At the modeled 58°C idle input, alpha.4 held the radiator and top at 24% each vs 24.7% and 26.7% on alpha.3. The native V286 audit also held idle PWM through a brief CPU spike. [Simulation and native audit](../../testing/0.1.0-alpha.4/simulation.md) |
| GPU-heavy gaming, with lower case-fan speeds backed by a live run | [alpha.3](../0.1.0-alpha.3/fancontrol-b4-matx.json) | In the 130-second GPU workload, both profiles peaked at 77°C hotspot. Alpha.3 averaged 0.8°C warmer while the three case-fan groups ran 151, 279, and 345 RPM slower. Both runs used the same Adrenalin curve. [Live comparison](../../testing/0.1.0-alpha.3/comparison.md#gpu-only-load) |
| CPU-heavy gaming or rendering, with stronger CPU cooling among the alpha profiles | [alpha.4](fancontrol-b4-matx.json) | At 130 W sustained CPU load, the model predicted 78.3°C CPU vs 78.8°C for alpha.3 and 76.8°C for the baseline. Alpha.4 increased radiator speed and reduced top and bottom fan speeds relative to alpha.3. [Thermal model](../../testing/0.1.0-alpha.4/simulation.md#coupled-thermal-airflow-sensitivity-sweep-simulated) |
| Combined CPU and GPU load, with lower top and bottom fan speeds among the alpha profiles | [alpha.4](fancontrol-b4-matx.json) | At modeled 110 W CPU plus 220 W GPU, alpha.4 lowered CPU temperature by 0.3°C and raised GPU hotspot by 0.6°C relative to alpha.3. Top and bottom fans ran 78 and 58 RPM slower, while radiator speed rose 106 RPM. [Thermal model](../../testing/0.1.0-alpha.4/simulation.md#coupled-thermal-airflow-sensitivity-sweep-simulated) |
| Sustained GPU or combined load, with the lowest modeled temperatures | [main.json](../../main.json) | The baseline had the lowest modeled CPU, hotspot, and VRAM temperatures in both scenarios, with higher case-fan speeds. It is also the rollback profile. [Thermal model](../../testing/0.1.0-alpha.4/simulation.md#coupled-thermal-airflow-sensitivity-sweep-simulated) |

The paired GPU run used a synthetic workload. Fan RPM is a proxy for noise, and the alpha.4 live comparison is pending. In the web workbench, choose **Compare profiles**, select profiles A and B, then choose a workload. The models share a camera, and the **B vs A** column shows how much warmer, cooler, faster, or slower profile B is in the simulation. [Alpha.4 verification status](../../testing/0.1.0-alpha.4/results.md)

### Other hardware and GPU-only tuning

| Setup | Pick | Evidence |
|---|---|---|
| ARCTIC P12 Pro PST CO radiator and P12 Slim PWM PST top exhaust swap | [alpha.2](../0.1.0-alpha.2/fancontrol-arctic.json) | The curves target the swapped fans. Offline checks passed, with installed calibration and closed-case testing pending. [Fan swap results](../../testing/0.1.0-alpha.2/results.md) |
| RX 9070 GRE onboard fan tuning in Adrenalin | [alpha.4 Adrenalin curve](rx-9070-gre-adrenalin.md) | The driver accepted all five points. Apply the curve separately from whichever motherboard and pump profile you choose. The earlier [alpha.1 Adrenalin curve](../0.1.0-alpha.1/rx-9070-gre-adrenalin.md) is also available. [Driver validation](../../testing/0.1.0-alpha.4/adrenalin-validation.txt) |

## Exact files to load

1. **Motherboard & pump (Fan Control V286):** [alpha/0.1.0-alpha.4/fancontrol-b4-matx.json](fancontrol-b4-matx.json)
2. **GPU fans (AMD Software Adrenalin Edition):** Enter [alpha/0.1.0-alpha.4/rx-9070-gre-adrenalin.csv](rx-9070-gre-adrenalin.csv) per [rx-9070-gre-adrenalin.md](rx-9070-gre-adrenalin.md).
3. **Rollback baseline:** [main.json](../../main.json) (keep unchanged in `C:\Users\Franz\Downloads\main.json`).

| Group | Continuous minimum & startup | Installed calibration RPM at floor | Primary role |
|---|---:|---:|---|
| RS120 side radiator | 24% | ~507 RPM | Primary CPU cooler & cool upper-chamber intake |
| B4 top slim exhaust | 24% | ~689 RPM | Main chassis exhaust (restrained in light/mid load) |
| P12 Pro Reverse bottom intake | 18% | ~812 RPM | Direct GPU feed + front-tip bypass (restrained below 81°C hotspot) |
| Nautilus pump | 75% | ~2,744 RPM | Steady loop circulation up to 76°C CPU |

## Load and restore

1. In Fan Control V286, import or load `fancontrol-b4-matx.json` using a distinct filename in your configured folder (`C:\Users\Franz\Downloads`).
2. Confirm on the Home tab that all four controls (`Side Intake - Nautilus Radiator`, `Top Exhaust - B4 Slim Fans`, `Bottom Intake - ARCTIC P12 Pro Reverse`, `AIO Pump - Nautilus 360 RS`), four tachometers, and seven temperature cards report valid values.
3. To revert at any time, switch back to `main.json`. BIOS Smart Fan 6 governs headers before Windows Fan Control starts. [Fan Control documentation](https://getfancontrol.com/docs/)

## Documentation index

- **Layout & logic:** [Case and wiring](case.md) · [3D airflow &amp; air simulator](../../layout.html) · [Control logic](control-logic.md)
- **Simulation & results:** [Simulation & sensitivity sweep](../../testing/0.1.0-alpha.4/simulation.md) · [Test results](../../testing/0.1.0-alpha.4/results.md)

### Fans

| Group | Per-position notes |
|---|---|
| [Side radiator](fans/side-radiator.md) | [Rear](fans/positions/side-rear.md), [center](fans/positions/side-center.md), [front](fans/positions/side-front.md) |
| [Top exhaust](fans/top-exhaust.md) | [Rear](fans/positions/top-rear.md), [center-side](fans/positions/top-center.md) |
| [Bottom intake](fans/bottom-intake.md) | [Rear](fans/positions/bottom-rear.md), [center](fans/positions/bottom-center.md), [front](fans/positions/bottom-front.md) |
| [Nautilus pump](fans/pump.md) | CPU block |
| [GPU, in Adrenalin](rx-9070-gre-adrenalin.md) | [Rear](fans/positions/gpu-rear.md), [center](fans/positions/gpu-center.md), [front](fans/positions/gpu-front.md) |
| [PSU fan](fans/psu.md) | Front SFX unit |

### Sensors

- **Temperatures:** [CPU Tctl/Tdie](sensors/cpu-tctl-tdie.md), [GPU edge](sensors/gpu-edge.md), [GPU hotspot](sensors/gpu-hotspot.md), [GPU VRAM](sensors/gpu-vram.md), [Samsung 9100 PRO](sensors/ssd-9100-pro.md), [DIMM 1](sensors/dimm-1.md), [DIMM 3](sensors/dimm-3.md).
- **Tachometers:** [Radiator](sensors/radiator-rpm.md), [top](sensors/top-rpm.md), [bottom](sensors/bottom-rpm.md), [pump](sensors/pump-rpm.md), [GPU](sensors/gpu-rpm.md).
- **Display mixes:** [DIMM average](sensors/dimm-average.md), [overall average](sensors/overall-average.md), [highest temperature](sensors/hottest.md).
