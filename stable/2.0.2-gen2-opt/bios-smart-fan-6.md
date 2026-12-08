# BIOS Smart Fan 6 Curves for `2.0.2-gen2-opt`

> [!NOTE]
> Gigabyte **Smart Fan 6** only exposes motherboard sensors (`CPU`, `System`, `PCIe x16`, etc.) and supports 1 curve per header (no `Mix Max` across GPU edge/hotspot/VRAM, NVMe SSD, or DIMMs). The tables below provide standalone BIOS-only safety protection whenever Windows **Fan Control V287** is closed (boot, Linux, crash recovery), keeping **`AeroDeck RPM > Inner Front RPM`**, **`Back Exhaust <= 26%`**, and adequate GPU proxy cooling via `CPU` temperature.

## Global Smart Fan 6 Settings (All 5 Active Headers)

- **Control Mode:** `PWM` (never `Voltage/DC` or `Auto`)
- **Fan Stop:** `Disabled` on chassis fans (`control/0..3`) and AIO pump (`control/4`)
- **Temperature Interval / Response:** `3 s` on `control/0..1` and `control/4`, `1–2 s` on front intakes (`control/2..3`)

## Header Identification (Match by Live RPM)

| Control ID | Header Label | Fans / Pump | Idle Verification Check |
|---|---|---|---|
| `/lpc/it8696e/control/0` | `Side Intake - Nautilus Radiator` | `3 × Corsair RS120` | `20%` ≈ `425 RPM` (`100%` ≈ `2,096 RPM`) |
| `/lpc/it8696e/control/1` | `Back Exhaust - Lian Li B4 Slim` | `2 × Lian Li B4 120×15 slim` | `20%` ≈ `480 RPM` (`26%` ≈ `585 RPM`) |
| `/lpc/it8696e/control/2` | `Inner Front Intake - Reverse` | `3 × ARCTIC P12 Pro Reverse` | `10%` ≈ `580 RPM` (trails AeroDeck at every point) |
| `/lpc/it8696e/control/3` | `Vertical AeroDeck - PST CO` | `3 × ARCTIC P12 Pro PST CO` | `16%` ≈ `770 RPM` (leads Inner Front at every point) |
| `/lpc/it8696e/control/4` | `AIO Pump - Nautilus 360 RS` | `Corsair Nautilus 360 RS` | `0%` ≈ `1,554 RPM` (`100%` ≈ `3,169 RPM`) |

## 7-Point Smart Fan 6 Curves (`°C → PWM %`, Temp Input: `CPU`)

### Side Radiator — `control/0` (`3 × Corsair RS120`)
Derived from `RS120 radiator intake · CPU` and `RS120 radiator intake · high-temp guard`:

| Point | Temp (°C) | PWM (%) | Role |
|---:|---:|---:|---|
| 1 | `25` | `20` | Minimum continuous radiator flow |
| 2 | `62` | `20` | Absorbs `30–32 °C` idle & desktop spikes |
| 3 | `65` | `36` | Sustained efficiency plateau entry |
| 4 | `76` | `38` | Sustained plateau exit |
| 5 | `80` | `62` | Active render ramp |
| 6 | `85` | `84` | High-temp guard intercept |
| 7 | `91` | `100` | Full radiator cooling ceiling |

### Back Exhaust — `control/1` (`2 × Lian Li B4 Stock 120 × 15 mm Slim`)
Derived from `B4 top exhaust · CPU`, enforcing `20%` anti-stall BIOS floor and `26%` positive-pressure cap:

| Point | Temp (°C) | PWM (%) | Role |
|---:|---:|---:|---|
| 1 | `25` | `20` | Safe minimum without slim-fan stall (`0 RPM` check) |
| 2 | `60` | `20` | Low exhaust base to preserve positive pressure |
| 3 | `75` | `20` | Holds exhaust flat through light/moderate gaming |
| 4 | `81` | `22` | Gentle heat-evacuation step |
| 5 | `85` | `24` | Heavy load exhaust trim |
| 6 | `89` | `26` | Positive-pressure dust-exclusion ceiling (`<= 26%`) |
| 7 | `95` | `26` | Hard `26%` BIOS exhaust cap |

### Inner Front Intake — `control/2` (`3 × ARCTIC P12 Pro Reverse`)
Standalone **CPU-proxy GPU-safe curve** (`10%–52%`): guarantees meaningful front-to-back GPU & NVMe airflow during `60–72 °C` gaming workloads even when Smart Fan 6 cannot read AMD GPU sensors:

| Point | Temp (°C) | PWM (%) | Role |
|---:|---:|---:|---|
| 1 | `25` | `10` | Quiet filtered front positive-pressure base |
| 2 | `52` | `14` | Pre-gaming positive pressure lift |
| 3 | `60` | `22` | Standalone GPU/SSD proxy cooling at gaming CPU temps |
| 4 | `66` | `30` | Sustains GPU plenum feed during `1440p`/`4K` gaming |
| 5 | `74` | `38` | Heavy combined-load intake flow |
| 6 | `84` | `46` | High-ambient intake reserve |
| 7 | `92` | `52` | Matches Windows GPU-edge/hotspot/VRAM ceiling |

### Vertical AeroDeck Intake — `control/3` (`3 × ARCTIC P12 Pro PST CO`)
Standalone **CPU-proxy GPU-safe curve** (`16%–62%`): strictly exceeds `control/2` at every point so outer AeroDeck fans maintain aerodynamic lead into the case without Fan Control running:

| Point | Temp (°C) | PWM (%) | Role |
|---:|---:|---:|---|
| 1 | `25` | `16` | Filtered AeroDeck positive-pressure lead (`> control/2`) |
| 2 | `52` | `22` | Leads inner front fan bank smoothly |
| 3 | `60` | `32` | Standalone GPU/SSD proxy airflow (`+10%` lead) |
| 4 | `66` | `42` | Strong gaming plenum feed (`+12%` lead) |
| 5 | `74` | `52` | Heavy combined-load front flow |
| 6 | `84` | `58` | High-ambient reserve |
| 7 | `92` | `62` | Matches Windows AeroDeck GPU-load ceiling |

### AIO Pump — `control/4` (`Corsair Nautilus 360 RS`)
Derived directly from `Nautilus pump · CPU boost`:

| Point | Temp (°C) | PWM (%) | Role |
|---:|---:|---:|---|
| 1 | `25` | `0` | Quiet base pump flow (`~1,554 RPM`) |
| 2 | `60` | `0` | Idle/light stability hold |
| 3 | `72` | `0` | Start of high-headroom boost (`72.5 °C` in Fan Control) |
| 4 | `76` | `70` | Mid-ramp acceleration (`75.8 °C`) |
| 5 | `79` | `100` | Full pump head (`3,169 RPM`, `78.8 °C`) |
| 6 | `85` | `100` | Sustained max head |
| 7 | `95` | `100` | Max thermal head ceiling |

## If Smart Fan 6 Clamps Minimum PWM% Higher

- **Minimum `20%` clamp on `control/1` (`B4 slim`)**: Already built into the BIOS table above (`20%` floor -> `26%` cap) to prevent `0 RPM` slim-fan stall warnings in BIOS POST while keeping positive pressure intact; Windows Fan Control drops `control/1` cleanly down to `10%` at idle after login.
- **If `control/2` or `control/3` clamps at `20%` minimum**: Raise Point 1–2 on `control/2` to `20%` and `control/3` to `26%` so **`AeroDeck > Inner Front` lead holds even at idle**.
