# Side radiator intake

Three stock **Corsair RS120** (`120 × 120 × 25 mm`, `420–2,100 RPM ±10%`, `0.2–4.15 mmH₂O`, `0.4 A` each / `1.2 A` combined) fans push outside air inward through the aftermarket **360 × 120 mm external side dust filter**, stamped side mesh, and **27 mm Nautilus 360 RS** (`20 FPI`) aluminum radiator. Shared PWM control: `/lpc/it8696e/control/0`.

Because air crosses three stacked resistances (external dust filter + stamped steel mesh + 20-FPI core), `0.1.0-beta.1` (`profile alpha`) keeps a silent `24%` (`~507 RPM`) continuous floor through cold idle (`≤43°C`), adds gentle external-filter pressure (`28–29%` across `49–56°C`) to keep warm idle, light desktop work, `M2A_CPU` NVMe, and `A2/B2` DDR5 slots ventilated, and pairs a **`4 s` rise delay** (`<= 3 s` CPU burst immunity) with **`1 s` harsh-filter thermal protection** above `86.4°C` (`87.2→92%`, `87.6→100%`).

| Input | Temperature °C → PWM % | Rise / fall / hyst |
|---|---|---|
| CPU Tctl/Tdie | 25→24, 43→24, 49→28, 56→29, 62→35, 66→44, 72→56, 78→68, 83→76, 86→81, 87.5→100 | 4 s / 11 s / 1.0–1.5°C |
| Harsh-filter CPU guard | 25→24, 86.4→24, 87.2→92, 87.6→100 | 1 s / 11 s / 0.5–1.5°C |
| GPU edge assist | 25→24, 57→24, 64→28, 71→35, 77→43, 83→52 | 4 s / 5 s / 1.2–1.5°C |
| GPU hotspot assist | 25→24, 67→24, 75→30, 81→38, 89→48, 97→56 | 4 s / 5 s / 1.2–1.5°C |
| GPU VRAM assist | 25→24, 63→24, 72→29, 80→37, 87→46, 92→55 | 4 s / 5 s / 1.2–1.5°C |
| SSD assist | 25→24, 43→24, 49→28, 54→34, 59→45, 63→56, 65→65 | 3 s / 13 s / 1.0–1.2°C |
| Each DIMM (1 & 3) | 25→24, 43→24, 50→28, 56→34, 61→43, 66→54, 71→65 | 4 s / 13 s / 1.0–1.2°C |

- **Continuous floor & startup:** `24%` (`~507 RPM` in live calibration), `SelectedStart = 0`, `SelectedStop = 0`, downward slew `4%/update`.
- **Trigger & fallback:** Instant `100%` at `88°C` CPU (holds to `83.5°C` for `12 s`); `70%` on CPU telemetry loss. See [radiator tachometer](../sensors/radiator-rpm.md) and [control logic](../control-logic.md).
