# Bottom intake

Three **ARCTIC P12 Pro Reverse** (`120 × 120 × 27 mm`, `500–3,000 RPM`, `73 CFM`, `4.5 mmH₂O`, `0.4 A` each / `1.2 A` combined on the `2 A` header) bottom intake fans pushed together touching (`x = -15..345 mm`) at the same height (`y = 4..31 mm`) over the installed magnetic floor filter. The rear-most fan extends `15 mm` horizontally past the rear case edge at the GPU display ports, and the front-most fan feeds an unobstructed bypass stream past the GPU front tip. Shared PWM control: `/lpc/it8696e/control/2`. [ARCTIC P12 Pro Reverse spec](https://www.arctic.de/media/0b/42/45/1759131338/Spec_Sheet_P12_Pro_Reverse_EN.pdf)

Because these 3,000-RPM fans already turn `1,316 RPM` at `35%` and `1,709 RPM` at `50%` while sitting only `~15 mm` below the RX 9070 GRE shroud, `0.1.0-alpha.4` restrains them across idle (`18%` / `812 RPM`) and normal gaming (`30–39%` across `75–81°C` hotspot) to avoid shroud intake turbulence and excess warm side-fin recirculation, while retaining full `100%` (`~2,860 RPM`) emergency reserve above `87°C` hotspot.

| Input | Temperature °C → PWM % | Rise / fall / hyst |
|---|---|---|
| GPU edge | 25→18, 50→18, 57→22, 63→28, 69→36, 75→48, 80→70, 83→100 | 3 s / 24 s / 1.0°C |
| GPU hotspot | 25→18, 61→18, 68→23, 75→30, 81→39, 87→51, 92→72, 97→100 | 3 s / 25 s / 1.0°C |
| GPU VRAM | 25→18, 58→18, 65→22, 72→29, 78→39, 84→51, 89→70, 92→100 | 4 s / 26 s / 1.0°C |
| CPU assist | 25→18, 66→18, 74→21, 81→25, 86→32, 90→40 | 6 s / 26 s / 1.0°C |
| SSD assist | 25→18, 54→18, 58→25, 62→36, 65→50 | 3 s / 30 s / 1.0°C |

- **Continuous floor & startup:** `18%` (`~812 RPM`, restarted twice from zero in calibration), `SelectedStart = 0`, `SelectedStop = 0`, downward slew `2%/update`.
- **Triggers & fallbacks:** `100%` hold triggers on GPU edge (`83°C`), hotspot (`97°C`), and VRAM (`92°C`); `50%` on any GPU telemetry loss, `28%` on SSD loss. See [bottom tachometer](../sensors/bottom-rpm.md).
