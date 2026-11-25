# Bottom intake

Three ARCTIC P12 Pro fans at the rear, center, and front bottom positions push air toward the horizontal GPU. They are represented by ITE control `/lpc/it8696e/control/2`. The supplied hardware description calls them P12 Pro PST. The saved baseline calls them P12 Pro Reverse. The profile uses the observed header response, and the SKU can be confirmed from a fan label. [P12 Pro PST](https://www.arctic.de/en/P12-Pro-PST/P12-Pro-PST) · [P12 Pro Reverse](https://www.arctic.de/media/0b/42/45/1759131338/Spec_Sheet_P12_Pro_Reverse_EN.pdf)

The standard PST is 25 mm thick and rated 600–3,000 RPM, 0.33 A and 0–40°C operating ambient. Three standard PST fans total 0.99 A against the board's 2 A header rating. The Reverse spec is 27 mm thick and 500–3,000 RPM. The B4 supports 25 mm bottom fans with a 2.5-slot card, making actual GPU-to-fan spacing relevant for noise and airflow. The case diagram shows nominal placement. [ARCTIC specifications](https://www.arctic.de/en/P12-Pro-PST/P12-Pro-PST#specifications) · [Lian Li GPU clearance guide](https://lian-li.com/product/b4-matx/) · [GIGABYTE GPU dimensions](https://www.gigabyte.com/Graphics-Card/GV-R907GREGAMING-OC-12GD/sp)

| Input | Temperature °C → PWM % |
|---|---|
| GPU edge | 25→18, 49→18, 56→22, 62→29, 68→39, 74→53, 79→73, 83→100 |
| GPU hotspot | 25→18, 58→18, 66→23, 74→32, 81→42, 87→55, 92→73, 97→100 |
| GPU VRAM | 25→18, 57→18, 64→22, 71→29, 78→41, 84→55, 89→70, 92→100 |
| CPU assist | 25→18, 65→18, 74→21, 81→25, 87→33, 90→39 |
| SSD assist | 25→18, 53→18, 57→25, 61→35, 65→50 |

Within the GPU group, edge, hotspot and VRAM get independent branches. Their input values can diverge substantially. The 18% continuous floor measured about 812 RPM in the fixed-duty sweep and recovered from zero twice. The profile uses 18% at startup. Missing GPU telemetry calls for at least 50%. See the [bottom tachometer](../sensors/bottom-rpm.md) and [control logic](../control-logic.md).
