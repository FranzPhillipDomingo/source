# BIOS Smart Fan 6 Curves for `2.2.0-gen2-opt`

> [!NOTE]
> Gigabyte **Smart Fan 6** only exposes motherboard sensors (`CPU`, `System`, `PCIe x16`, etc.) and supports 1 curve per header. The tables below provide standalone BIOS-only safety protection whenever Windows **Fan Control V287** is closed, keeping **`AeroDeck RPM > Inner Front RPM`**, **`Back Exhaust <= 26%`**, and adequate GPU proxy cooling via `CPU` temperature.

## 7-Point Smart Fan 6 Curves (`°C → PWM %`, Temp Input: `CPU`)

### Side Radiator — `control/0` (`3 × Corsair RS120`)
| Point | Temp (°C) | PWM (%) | Role |
|---:|---:|---:|---|
| 1 | `25` | `20` | Minimum continuous radiator flow |
| 2 | `59` | `20` | Absorbs `30–32 °C` idle & desktop spikes |
| 3 | `63` | `34` | Sustained efficiency plateau entry |
| 4 | `73` | `37` | Sustained plateau exit |
| 5 | `78` | `56` | Active render ramp |
| 6 | `86` | `82` | High-temp guard intercept |
| 7 | `90` | `100` | Full radiator cooling ceiling |

### Back Exhaust — `control/1` (`2 × Lian Li B4 Stock 120 × 15 mm Slim`)
| Point | Temp (°C) | PWM (%) | Role |
|---:|---:|---:|---|
| 1 | `25` | `20` | Safe minimum without slim-fan stall |
| 2 | `60` | `20` | Low exhaust base to preserve positive pressure |
| 3 | `78` | `20` | Holds exhaust flat through light/moderate gaming |
| 4 | `84` | `22` | Gentle heat-evacuation step |
| 5 | `89` | `24` | Heavy load exhaust trim |
| 6 | `93` | `26` | Positive-pressure dust-exclusion ceiling (`<= 26%`) |
| 7 | `95` | `26` | Hard `26%` BIOS exhaust cap |

### Inner Front Intake — `control/2` (`3 × ARCTIC P12 Pro Reverse`)
| Point | Temp (°C) | PWM (%) | Role |
|---:|---:|---:|---|
| 1 | `25` | `10` | Quiet filtered front positive-pressure base |
| 2 | `52` | `14` | Pre-gaming positive pressure lift |
| 3 | `60` | `20` | Standalone GPU/SSD proxy cooling |
| 4 | `66` | `26` | Sustains GPU plenum feed during `1440p`/`4K` gaming |
| 5 | `74` | `32` | Heavy combined-load intake flow |
| 6 | `84` | `38` | High-ambient intake reserve |
| 7 | `92` | `42` | Matches Windows GPU-edge/hotspot/VRAM ceiling |

### Vertical AeroDeck Intake — `control/3` (`3 × ARCTIC P12 Pro PST CO`)
| Point | Temp (°C) | PWM (%) | Role |
|---:|---:|---:|---|
| 1 | `25` | `16` | Filtered AeroDeck positive-pressure lead (`> control/2`) |
| 2 | `52` | `22` | Leads inner front fan bank smoothly |
| 3 | `60` | `30` | Standalone GPU/SSD proxy airflow (`+10%` lead) |
| 4 | `66` | `38` | Strong gaming plenum feed (`+12%` lead) |
| 5 | `74` | `44` | Heavy combined-load front flow |
| 6 | `84` | `50` | High-ambient reserve |
| 7 | `92` | `54` | Matches Windows AeroDeck GPU-load ceiling |

### AIO Pump — `control/4` (`Corsair Nautilus 360 RS`)
| Point | Temp (°C) | PWM (%) | Role |
|---:|---:|---:|---|
| 1 | `25` | `0` | Quiet base pump flow (`~1,554 RPM`) |
| 2 | `60` | `0` | Idle/light stability hold |
| 3 | `72` | `0` | Start of high-headroom boost (`72.5 °C` in Fan Control) |
| 4 | `76` | `70` | Mid-ramp acceleration (`75.8 °C`) |
| 5 | `79` | `100` | Full pump head (`3,169 RPM`, `78.8 °C`) |
| 6 | `85` | `100` | Sustained max head |
| 7 | `95` | `100` | Max thermal head ceiling |
