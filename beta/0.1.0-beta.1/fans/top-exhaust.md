# Top exhaust

Two **Lian Li 120 × 120 × 15 mm** stock slim exhaust fans mounted in the dropped top fan tray beneath the perforated inner steel deck and top mesh (`x = 99, 222 mm`). Shared PWM control: `/lpc/it8696e/control/1`; live calibration measured `689 RPM` at `24%`, `1,077 RPM` at `40%`, `1,452 RPM` at `60%`, and `2,015 RPM` at `100%`.

Because both GPU and SP850 V2 PSU sit in Zero RPM during desktop work and the rear top fan is partially shadowed by the left-exiting (`-X`) Nautilus hose S-fold, `0.1.0-beta.1` (`profile alpha`) adds active light-work and warm-idle exhaust plateaus (`48→28%`, `55→30.5%` CPU; `47→28.5%`, `52→34%` SSD; `48→28%` DIMM; `49→28%` Edge) above a silent `24%` cold-idle floor (`≤42°C`). Under pure CPU load it stays restrained (`78→48%`, `83→56%`), while **GPU Screen Cooling** curves and a dedicated **`Top exhaust · simultaneous CPU and GPU load` `Mix(Min)`** branch (`69→0..88→95%` CPU × `67→0..92→95%` hotspot) remove combined heat cleanly through the roof.

| Input | Temperature °C → PWM % | Rise / fall / hyst |
|---|---|---|
| CPU Tctl/Tdie | 25→24, 42→24, 48→28, 55→30.5, 63→35, 71→41, 78→48, 83→56, 86.2→64, 87.5→96, 89→100 | 4 s / 10 s / 1.0–1.5°C |
| Harsh-filter CPU guard | 25→24, 86.4→24, 87.2→88, 87.6→100 | 1 s / 10 s / 0.5–1.5°C |
| Simultaneous load (`Mix(Min)`) | Min(CPU `69→0, 74→52, 80→60, 85→67, 88→95`, hs `67→0, 72→52, 78→60, 84→67, 92→95`) | 3 s / 10 s (5 s GPU) / 1.2–1.5°C |
| GPU edge | 25→24, 42→24, 49→28, 56→35, 62→43, 68→53, 74→66, 79→83, 83→100 | 3 s / 5 s / 1.0–1.5°C |
| GPU hotspot | 25→24, 52→24, 62→30, 70→38, 76→46, 82→57, 87→69, 92→85, 97→100 | 3 s / 5 s / 1.0–1.5°C |
| GPU VRAM | 25→24, 50→24, 59→30, 67→38, 74→48, 81→60, 87→76, 92→100 | 4 s / 5 s / 1.0–1.5°C |
| SSD (`M2A_CPU`) | 25→24, 42→24, 47→28.5, 52→34, 56→47, 60→67, 63→85, 65→100 | 3 s / 13 s / 0.8–1.2°C |
| Each DIMM (1 & 3) | 25→24, 42→24, 48→28, 53→33, 58→45, 63→63, 67→83, 71→100 | 4 s / 13 s / 1.0–1.2°C |

- **Continuous floor & startup:** `24%` (`~689 RPM`), `SelectedStart = 0`, `SelectedStop = 0`, downward slew `4%/update`.
- **Triggers & fallbacks:** `100%` hold triggers on CPU (`88°C`, `12 s` down), GPU (`83/97/92°C`), SSD (`65°C`), and DIMMs (`71°C`); fallbacks `65%` (CPU), `50%` (any GPU), `47%` (SSD), `34%` (either DIMM). See [top tachometer](../sensors/top-rpm.md) and [control logic](../control-logic.md).
