# Top exhaust

Two **Lian Li 120 × 120 × 15 mm** stock slim exhaust fans mounted in the dropped top fan tray beneath the perforated inner steel deck and top mesh. Shared PWM control: `/lpc/it8696e/control/1`. Published max speed is `1,800 RPM`; installed live calibration measured `689 RPM` at `24%`, `1,077 RPM` at `40%`, `1,452 RPM` at `60%`, and `2,015 RPM` at `100%`.

Because these 15 mm fans sit against the inner steel deck and the rear fan is partially shadowed underneath by the vertically stacked AIO hose S-fold, `0.1.0-alpha.4` restrains top exhaust across desktop and mild CPU heat (`60–79°C` → `24–44%`) while letting it lead slightly ahead of bottom intake under hot GPU and combined loads (`47%` at `81°C` hotspot, `61%` at `87°C` hotspot) so GPU Screen Cooling and radiator air exhaust upward cleanly.

| Input | Temperature °C → PWM % | Rise / fall / hyst |
|---|---|---|
| CPU Tctl/Tdie | 25→24, 60→24, 66→27, 73→33, 79→44, 83→60, 87→82, 90→100 | 6 s / 28 s / 1.2°C |
| GPU edge | 25→24, 50→24, 57→27, 63→34, 68→43, 74→58, 79→78, 83→100 | 4 s / 24 s / 1.0°C |
| GPU hotspot | 25→24, 61→24, 68→28, 75→36, 81→47, 87→61, 92→78, 97→100 | 3 s / 25 s / 1.0°C |
| GPU VRAM | 25→24, 58→24, 65→28, 72→35, 79→46, 85→60, 89→78, 92→100 | 4 s / 26 s / 1.0°C |
| SSD (`M2A_CPU`) | 25→24, 53→24, 56→32, 59→47, 62→67, 64→85, 65→100 | 3 s / 30 s / 0.8°C |
| Each DIMM (1 & 3) | 25→24, 50→24, 54→29, 58→39, 62→54, 66→73, 69→90, 71→100 | 4 s / 30 s / 1.0°C |

- **Continuous floor & startup:** `24%` (`~689 RPM`, restarted twice from zero in calibration), `SelectedStart = 0`, `SelectedStop = 0`, downward slew `2%/update`.
- **Triggers & fallbacks:** `100%` hold triggers on CPU (`90°C`), GPU (`83/97/92°C`), SSD (`65°C`), and DIMMs (`71°C`); fallbacks `65%` (CPU), `50%` (any GPU), `47%` (SSD), `34%` (either DIMM). See [top tachometer](../sensors/top-rpm.md) and [control logic](../control-logic.md).
