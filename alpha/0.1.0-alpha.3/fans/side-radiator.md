# Side radiator intake

Three stock Corsair RS120 fans push outside air through the side-mounted Nautilus 360 RS radiator. The front, center, and rear fans share ITE control `/lpc/it8696e/control/0`. Corsair lists up to 2,100 RPM ±10% and rates each fan at 0.4 A. Three fans total 1.2 A against the X870M AORUS ELITE WIFI7's 2 A per-header rating. [Corsair RS specifications](https://www.corsair.com/jp/en/explorer/diy-builder/cpu-coolers/corsair-nautilus-rs-and-rs-argb-aios-everything-you-need-to-know/) · [Corsair power ratings](https://www.corsair.com/fr/en/explorer/diy-builder/cpu-coolers/nautilus-360-rs/#power-rating) · [GIGABYTE Smart Fan 6](https://www.gigabyte.com/Motherboard/X870M-AORUS-ELITE-WIFI7)

| Input | Temperature °C → PWM % |
|---|---|
| CPU Tctl/Tdie | 25→24, 56→24, 62→26, 68→31, 74→40, 79→52, 83→65, 87→83, 90→100 |
| GPU edge assist | 25→24, 55→24, 66→28, 73→35, 79→44, 83→52 |
| GPU hotspot assist | 25→24, 67→24, 80→29, 87→36, 92→45, 97→53 |
| GPU VRAM assist | 25→24, 61→24, 72→29, 82→36, 88→45, 92→54 |
| SSD assist | 25→24, 53→24, 57→31, 61→42, 65→56 |
| Each DIMM | 25→24, 51→24, 56→27, 61→35, 66→45, 71→57 |

The highest request wins. The CPU branch has a 5-second rise delay, 27-second fall delay, and 1°C hysteresis. At 90°C a dedicated trigger requests 100% immediately and stays active until 85°C for 22 seconds. Missing CPU telemetry requests 70%. GPU and component branches add bounded airflow across the board and toward the exhaust.

The continuous floor is 24%, including startup. The reporting fan measured about 507 RPM at 24% and recovered from zero at 24% during one observed restart. The controls use a two-point-per-update downward slew limit. The [tachometer](../sensors/radiator-rpm.md) and [calibration](../../../testing/0.1.0-alpha.3/calibration.md) document the remaining observations.
