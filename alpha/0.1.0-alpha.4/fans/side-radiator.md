# Side radiator intake

Three stock **Corsair RS120** (`120 × 120 × 25 mm`, `420–2,100 RPM ±10%`, `0.2–4.15 mmH₂O`, `0.4 A` each / `1.2 A` combined) fans push outside air inward through the aftermarket **360 × 120 mm external side dust filter**, stamped side mesh, and **27 mm Nautilus 360 RS** (`20 FPI`) aluminum radiator. Shared PWM control: `/lpc/it8696e/control/0`.

Because air crosses three stacked resistances (external filter + steel mesh + 20-FPI core), `0.1.0-alpha.4` keeps a silent `24%` (`~507 RPM`) continuous floor up to `59°C` CPU, then relies on the RS120s to carry sustained CPU load strongly (`46–88%` across `74–87°C`) rather than over-spinning the 15 mm top slim fans prematurely. Moderate GPU, SSD, and DIMM assists also supply cool upper-chamber air above the GPU backplate (`610–965 RPM` during gaming).

| Input | Temperature °C → PWM % | Rise / fall / hyst |
|---|---|---|
| CPU Tctl/Tdie | 25→24, 59→24, 64→28, 69→35, 74→46, 79→59, 83→73, 87→88, 90→100 | 6 s / 28 s / 1.2°C |
| GPU edge assist | 25→24, 54→24, 62→29, 69→37, 76→46, 83→56 | 6 s / 24 s / 1.5°C |
| GPU hotspot assist | 25→24, 65→24, 75→30, 82→38, 89→47, 97→56 | 6 s / 24 s / 1.5°C |
| GPU VRAM assist | 25→24, 61→24, 71→30, 80→38, 87→47, 92→56 | 6 s / 26 s / 1.5°C |
| SSD assist | 25→24, 54→24, 58→32, 62→44, 65→58 | 3 s / 30 s / 1.0°C |
| Each DIMM (1 & 3) | 25→24, 51→24, 56→28, 61→36, 66→47, 71→60 | 5 s / 30 s / 1.0°C |

- **Continuous floor & startup:** `24%` (`~507 RPM` in live calibration), `SelectedStart = 0`, `SelectedStop = 0`, downward slew `2%/update`.
- **Trigger & fallback:** Instant `100%` at `90°C` CPU (holds to `85°C` for `22 s`); `70%` on CPU telemetry loss. See [radiator tachometer](../sensors/radiator-rpm.md) and [control logic](../control-logic.md).
