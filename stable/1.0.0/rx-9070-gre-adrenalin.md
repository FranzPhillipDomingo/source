# RX 9070 GRE Fan Curve for AMD Adrenalin

**1.0.0 (`stable`) · Gigabyte Radeon RX 9070 GRE GAMING OC 12G (`GV-R907GREGAMING OC-12GD`)**

Enter this five-point curve in **AMD Software: Adrenalin Edition** alongside the motherboard Fan Control profile ([fancontrol-b4-matx.json](fancontrol-b4-matx.json)). Keep **Zero RPM** enabled so the three WINDFORCE Hawk fans stop completely during idle and light CPU workloads.

| Point | GPU Hotspot °C | PWM % |
|---|---:|---:|
| P1 | 45 | 20 |
| P2 | 65 | 24 |
| P3 | 77 | 33 |
| P4 | 86 | 56 |
| P5 | 95 | 100 |

## How this pairs with `1.0.0` (`stable`)

- **Quiet 4K & mid-gaming balance:** Case top exhaust and bottom intake stay restrained until GPU hotspot reaches `86–92 °C`, letting this ADLX-validated `33% → 56%` GPU ramp handle gaming thermals quietly without unnecessary chassis turbulence or unfiltered floor overhang intake.
- **CPU+GPU combined headroom:** Earlier **RS120 radiator** HEPA intake pre-cooling under room warming and GPU load keeps AIO coolant cool before combined torture loads without adding loud bottom-fan noise.

## Apply in Adrenalin

1. Open **Performance → Tuning → Global Tuning**, choose **AMD Radeon RX 9070 GRE**, and **Export Profile** for backup.
2. Enable **Custom → Fan Tuning → Advanced Control → Fine Tuning Controls** with **Zero RPM** on.
3. Enter the five `(temperature_c, pwm_percent)` points from [rx-9070-gre-adrenalin.csv](rx-9070-gre-adrenalin.csv) and click **Apply Changes**.
