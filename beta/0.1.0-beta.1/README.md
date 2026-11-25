# B4-mATX Fan Control profile (`profile alpha`)

**0.1.0-beta.1 (`profile alpha`) · Fan Control V286 · 25 November 2026**

[Loadable Beta Fan Control JSON](fancontrol-b4-matx.json) · [Root Fan Control copy (`profile alpha.json`)](../../profile%20alpha.json) · [Separate Adrenalin GPU curve](rx-9070-gre-adrenalin.md) · [Adrenalin CSV](rx-9070-gre-adrenalin.csv) · [3D case workbench](../../src/components/FanControlWorkbench.tsx) · [Simulation & CFD results](../../testing/0.1.0-beta.1/simulation.md) · [Verification results](../../testing/0.1.0-beta.1/results.md)

`0.1.0-beta.1` (`profile alpha`) promotes the alpha series into a CFD-tuned release candidate built cleanly from `0.1.0-alpha.4` / [main.json](../../main.json), addressing four airflow constraints verified in the 3D incompressible Eulerian CFD model:

- **Restricted bottom intake (`8 mm` desk gap + magnetic floor filter):** Holds `3 × ARCTIC P12 Pro Reverse` (`27 mm`) at its quiet `18%` (`~812 RPM`) floor across idle, light desktop, and pure CPU loads (`≤86°C`), avoiding wasted fan power (`14.4 W` full scale) and lower-plenum backpressure, then drives firm static pressure (`71→46%`, `79→64%`, `88→84%` hotspot) when the GPU heats up.
- **Light-work and warm-idle exhaust (`2 × 15 mm` top slim fans, rear fan shadowed by `-X` AIO S-fold hoses):** Adds gentle plateaus (`48→28%`, `55→30.5%` CPU; `47→28.5%`, `52→34%` SSD; `48→28%` DIMM) so chassis warmth vents cleanly even when both GPU and SP850 V2 PSU are in Zero RPM, while holding `24%` cold idle (`≤42°C`).
- **External `360 × 120 mm` side filter + stamped mesh + 20-FPI radiator (`3 × RS120`):** Lifts warm-idle / light-load ventilation (`49→28%`, `56→29%`) across `M2A_CPU` SSD and `A2/B2` DDR5 slots, pairs a `4 s` rise filter (`<= 3 s` CPU burst immunity up to `86°C`) with **`1 s` harsh-filter thermal protection** above `86.4°C`, and tightens the CPU latch (`88°C / 83.5°C / 12 s`).
- **Interior GPU Screen Cooling + CPU+GPU plume mixing (`Mix(Min)`) + pump boost:** Combines a dedicated `Top exhaust · simultaneous CPU and GPU load` gate with an earlier pump curve (`72→75%`, `81→100%`) so heavy render and dual-load workloads shed heat without noisy over-ramping on single-component loads.

## 3D CFD Benchmark Summary (9 stages · 290 simulated seconds)

| Condition | Profile | Mean score | Over thermal target | Heat / cooling efficiency |
|---|---|---:|---:|---:|
| Nominal (`25°C`, `8 mm` desk gap, `1.0×` filter/hose) | **`0.1.0-beta.1` (`profile alpha`)** | **54.6** | **0.00 s** | **19.3 J/J** |
| Nominal (`25°C`) | `main.json` | 53.9 | 0.00 s | 16.3 J/J |
| Nominal (`25°C`) | `0.1.0-alpha.3` | 53.9 | 0.00 s | 18.3 J/J |
| Nominal (`25°C`) | `0.1.0-alpha.4` | 53.7 | 0.00 s | 17.0 J/J |
| Harsh stress (`30°C`, `5 mm` gap, `1.8×` filter, `1.5×` hose) | **`0.1.0-beta.1` (`profile alpha`)** | **50.3** | 19.50 s | **14.1 J/J** |
| Harsh stress (`30°C`, clogged filters) | `main.json` | 49.9 | 11.25 s | 13.5 J/J |
| Harsh stress (`30°C`, clogged filters) | `0.1.0-alpha.4` | 49.2 | 29.50 s | 13.0 J/J |
| Harsh stress (`30°C`, clogged filters) | `0.1.0-alpha.3` | 49.2 | 37.50 s | 13.3 J/J |

Closed-case live hardware testing for `0.1.0-beta.1` is **pending elevated desktop execution** (`live.ps1 -Profiles baseline,alpha4,profileAlpha`). Detailed stage and preset numbers are in [simulation.md](../../testing/0.1.0-beta.1/simulation.md) and [results.md](../../testing/0.1.0-beta.1/results.md).

## Exact files to load

1. **Motherboard & pump (Fan Control V286):** [beta/0.1.0-beta.1/fancontrol-b4-matx.json](fancontrol-b4-matx.json) (identical copy maintained at workspace root [profile alpha.json](../../profile%20alpha.json) for Fan Control's active config folder).
2. **GPU fans (AMD Software Adrenalin Edition):** Enter [rx-9070-gre-adrenalin.csv](rx-9070-gre-adrenalin.csv) per [rx-9070-gre-adrenalin.md](rx-9070-gre-adrenalin.md).
3. **Rollback baseline:** [main.json](../../main.json).

| Group | Continuous minimum & startup | Installed calibration RPM at floor | Primary role |
|---|---:|---:|---|
| RS120 side radiator | 24% | ~507 RPM | Filtered radiator cooling (`28–29%` light/warm-idle; `100%` by `87.5°C`, `1 s` harsh guard) |
| B4 top slim exhaust | 24% | ~689 RPM | Active light/warm-idle exhaust (`28–30.5%`), Screen Cooling removal & `Mix(Min)` dual-load boost |
| P12 Pro Reverse bottom intake | 18% | ~812 RPM | Held at `18%` for idle/CPU; firm GPU static-pressure curve (`46–84%` across `71–88°C` hs) |
| Nautilus pump | 75% | ~2,744 RPM | Silent loop flow up to `72°C` CPU, smooth boost to `100%` by `81°C` |

## Load and restore

1. In Fan Control V286, load `profile alpha.json` (or copy [fancontrol-b4-matx.json](fancontrol-b4-matx.json) to `C:\Users\Franz\Documents\fancontrol\source`).
2. Confirm on the **Home** tab that all four enabled controls, five active tachometers (including GPU tach), and seven temperature cards report valid live readings.
3. To revert at any time, switch back to `main.json`. BIOS Smart Fan 6 governs headers before Windows Fan Control starts. [Fan Control documentation](https://getfancontrol.com/docs/)

## Documentation index

- **Layout & logic:** [Case and wiring](case.md) · [Control logic, holds & fallbacks](control-logic.md) · [Interactive 3D Workbench](../../src/components/FanControlWorkbench.tsx) · [Standalone 3D layout](../../layout.html)
- **Simulation & results:** [Simulation & 3D CFD benchmarks](../../testing/0.1.0-beta.1/simulation.md) · [Verification status & live runner](../../testing/0.1.0-beta.1/results.md)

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
