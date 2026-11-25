# B4-mATX Fan Control profile

**0.1.0-alpha.4 · Fan Control V286 · 25 November 2026**

[Loadable Fan Control JSON](fancontrol-b4-matx.json) · [Separate Adrenalin GPU curve](rx-9070-gre-adrenalin.md) · [Adrenalin CSV](rx-9070-gre-adrenalin.csv) · [3D case layout &amp; air simulator](../../layout.html) · [Test results](../../testing/0.1.0-alpha.4/results.md)

This profile is built cleanly from [main.json](../../main.json) and updates [0.1.0-alpha.3](../0.1.0-alpha.3/README.md) using the verified B4-mATX build geometry:

- Three **ARCTIC P12 Pro Reverse** (27 mm) bottom intakes pushed together touching with a 15 mm rear overhang past the case edge at the GPU display ports, drawing through the installed magnetic floor filter.
- Three **Corsair RS120** side intake fans pushing through the installed external **360 × 120 mm** side dust filter, stamped side mesh, and 27 mm **Nautilus 360 RS** radiator.
- **Corsair Nautilus 360 RS** pump block with left-facing (`-X`) rotary fittings and vertically stacked S-fold hoses partially shadowing the rear **15 mm** top exhaust fan.
- **Lian Li SP850 V2** SFX PSU (`63.5 × 100 × 125 mm` orientation) drawing from the front mesh, exhausting up through the perforated top steel deck, with Velcro-strapped ATX/EPS wiring on its left and two separate 8-pin PCIe leads below it.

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
