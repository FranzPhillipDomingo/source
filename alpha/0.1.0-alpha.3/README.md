# B4-mATX Fan Control profile

**0.1.0-alpha.3 · Fan Control V286 · 25 November 2026**

[Loadable Fan Control JSON](fancontrol-b4-matx.json) · [Separate Adrenalin GPU curve](rx-9070-gre-adrenalin.md) · [Test results](../../testing/0.1.0-alpha.3/results.md)

The profile is based on [main.json](../../main.json). It targets quiet desktop operation on the stock Nautilus RS120 radiator fans, B4 slim exhaust pair, and ARCTIC bottom intakes. The three fan groups run continuously. Separate CPU, GPU, SSD and DIMM demands increase airflow as each component warms. Each of the four motherboard controls uses the highest relevant demand for that device.

| Group | Continuous minimum, including startup | Live tach at floor |
|---|---:|---:|
| RS120 side radiator | 24% | ~507 RPM |
| B4 top exhaust | 24% | ~689 RPM |
| P12 Pro bottom intake | 18% | ~812 RPM |
| Nautilus pump | 75% | ~2,744 RPM |

The temperature guards and missing-sensor behavior passed tests using the installed Fan Control V286 curve engine. The RPM readings come from fixed-duty live tests, with one tach signal per fan group. The sustained comparison status and remaining calibration limits are in the [results](../../testing/0.1.0-alpha.3/results.md).

## Load and restore

1. In Fan Control V286, open the configuration menu and import or load `fancontrol-b4-matx.json` as a separate configuration. The configured folder on this PC is currently Downloads. Use a distinct filename if copying the profile into that folder.
2. Check the four enabled controls and their tach cards on the Home tab. At normal idle, the case groups and the pump should report RPM. Check the board and GPU source cards against [the sensor list below](#sensors).
3. To restore the original profile, select your saved `main.json` from the configuration menu. BIOS fan settings govern the headers before Windows Fan Control takes over. [Fan Control documentation](https://getfancontrol.com/docs/)

## Fans

| Group | Per-position notes |
|---|---|
| [Side radiator](fans/side-radiator.md) | [Rear](fans/positions/side-rear.md), [center](fans/positions/side-center.md), [front](fans/positions/side-front.md) |
| [Top exhaust](fans/top-exhaust.md) | [Rear](fans/positions/top-rear.md), [center-side](fans/positions/top-center.md) |
| [Bottom intake](fans/bottom-intake.md) | [Rear](fans/positions/bottom-rear.md), [center](fans/positions/bottom-center.md), [front](fans/positions/bottom-front.md) |
| [Nautilus pump](fans/pump.md) | CPU block |
| [GPU, in Adrenalin](rx-9070-gre-adrenalin.md) | [Rear](fans/positions/gpu-rear.md), [center](fans/positions/gpu-center.md), [front](fans/positions/gpu-front.md) |
| [PSU fan](fans/psu.md) | Front SFX unit |

## Sensors

- Temperatures. [CPU Tctl/Tdie](sensors/cpu-tctl-tdie.md), [GPU edge](sensors/gpu-edge.md), [GPU hotspot](sensors/gpu-hotspot.md), [GPU VRAM](sensors/gpu-vram.md), [Samsung 9100 PRO](sensors/ssd-9100-pro.md), [DIMM 1](sensors/dimm-1.md), [DIMM 3](sensors/dimm-3.md).
- Tachometers. [Radiator](sensors/radiator-rpm.md), [top](sensors/top-rpm.md), [bottom](sensors/bottom-rpm.md), [pump](sensors/pump-rpm.md), [GPU](sensors/gpu-rpm.md).
- Displays. [DIMM average](sensors/dimm-average.md), [overall average](sensors/overall-average.md), [highest temperature](sensors/hottest.md).

[Case and wiring](case.md) includes the [rotatable HTML](../../testing/0.1.0-alpha.3/layout.html). [Control logic](control-logic.md) gives guard temperatures, release times, and missing-sensor duty.
