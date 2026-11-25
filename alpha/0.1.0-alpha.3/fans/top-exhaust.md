# Top exhaust

Two Lian Li 120 × 15 mm stock slim fans, one nearer the rear and one nearer the center, exhaust upward. Their shared PWM control is `/lpc/it8696e/control/1`. Lian Li publishes up to 1,800 RPM for the supplied pair. The installed reporting channel reached about 2,000 RPM in the sweep. Duty uses the live calibration of this pair. [Lian Li B4-mATX specifications](https://lian-li.com/product/b4-matx/) · [Calibration](../../../testing/0.1.0-alpha.3/calibration.md)

| Input | Temperature °C → PWM % |
|---|---|
| CPU Tctl/Tdie | 25→24, 57→24, 65→28, 72→35, 78→43, 83→57, 87→78, 90→100 |
| GPU edge | 25→24, 49→24, 56→27, 63→35, 68→42, 74→56, 79→77, 83→100 |
| GPU hotspot | 25→24, 59→24, 67→28, 75→36, 82→46, 88→58, 92→74, 97→100 |
| GPU VRAM | 25→24, 57→24, 65→28, 72→35, 79→45, 85→58, 89→76, 92→100 |
| SSD | 25→24, 51→24, 54→32, 57→44, 60→60, 63→80, 65→100 |
| Each DIMM | 25→24, 48→24, 52→28, 56→36, 60→50, 64→67, 68→88, 71→100 |

The top is the main controlled exit for side-radiator air and GPU heat. CPU, GPU, storage and DIMM requests compete by maximum. Each high-temperature threshold also latches briefly. For exact hold temperatures and delays see [control logic](../control-logic.md).

The 24% continuous floor measured about 689 RPM. The reporting fan restarted at 24% in both attempts. The profile also requests that floor at startup. The downward slew limit is two duty points per update. See the [top tachometer](../sensors/top-rpm.md).
