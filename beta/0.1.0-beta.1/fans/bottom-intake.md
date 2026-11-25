# Bottom intake

Three **ARCTIC P12 Pro Reverse** (`120 × 120 × 27 mm`, `500–3,000 RPM`, `73 CFM`, `4.5 mmH₂O`, `0.4 A` each / `1.2 A` combined on the `2 A` header) bottom intake fans mounted touching (`x = -15..345 mm`, `y = 4..31 mm`) over the installed magnetic floor filter and `8 mm` desk clearance (`TABLE_Y_MM = -8`). Shared PWM control: `/lpc/it8696e/control/2`. [ARCTIC P12 Pro Reverse spec](https://www.arctic.de/media/0b/42/45/1759131338/Spec_Sheet_P12_Pro_Reverse_EN.pdf)

Drawing horizontally through an `8 mm` desk gap + magnetic floor filter makes low-RPM bottom operation power-inefficient and creates lower-chamber backpressure during CPU-only tasks. Therefore `0.1.0-beta.1` (`profile alpha`) holds the bottom bank at its silent `18%` (`~812 RPM`) continuous floor across idle, light desktop, and sustained CPU loads (`≤86°C` CPU), then applies assertive static pressure once the GPU warms (`71→46%`, `79→64%`, `88→84%` hotspot; `59.5→46%`, `69→71%` edge) so sufficient fresh air penetrates the `15 mm` gap under the RX 9070 GRE shroud.

| Input | Temperature °C → PWM % | Rise / fall / hyst |
|---|---|---|
| GPU edge | 25→18, 47→18, 54→29, 59.5→46, 61.2→50, 63.5→59, 69→71, 76→85, 83→100 | 3 s / 5 s / 1.0–1.5°C |
| GPU hotspot | 25→18, 58→18, 65→33, 71→46, 74.5→50, 76.5→52, 79→64, 83→74, 88→84, 93→94, 97→100 | 3 s / 5 s / 1.0–1.5°C |
| GPU VRAM | 25→18, 53→18, 61→31, 67→44, 74→56, 81→69, 87→84, 92→100 | 4 s / 5 s / 1.0–1.5°C |
| CPU assist | 25→18, 86→18, 88.5→26, 90→36 | 4 s / 11 s / 1.2–1.5°C |
| SSD assist | 25→18, 54→18, 58→24, 62→33, 65→42 | 3 s / 13 s / 1.0–1.2°C |

- **Continuous floor & startup:** `18%` (`~812 RPM`), `SelectedStart = 0`, `SelectedStop = 0`, downward slew `5%/update`.
- **Triggers & fallbacks:** `100%` hold triggers on GPU edge (`83°C`), hotspot (`97°C`), and VRAM (`92°C`); `50%` on any GPU telemetry loss, `28%` on SSD loss. See [bottom tachometer](../sensors/bottom-rpm.md).
