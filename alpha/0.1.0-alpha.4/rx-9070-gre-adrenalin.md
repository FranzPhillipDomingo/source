# RX 9070 GRE fan curve for AMD Adrenalin

**0.1.0-alpha.4 · Gigabyte Radeon RX 9070 GRE GAMING OC 12G (`GV-R907GREGAMING OC-12GD`)**

Enter this five-point curve in **AMD Software: Adrenalin Edition** independently of the motherboard Fan Control JSON (`fancontrol-b4-matx.json`). Keep **Zero RPM** enabled so the three WINDFORCE Hawk fans stop completely at desktop idle.

| Point | GPU Hotspot °C | PWM % |
|---|---:|---:|
| P1 | 45 | 20 |
| P2 | 65 | 24 |
| P3 | 77 | 33 |
| P4 | 86 | 56 |
| P5 | 95 | 100 |

## Why these points match `0.1.0-alpha.4`

- In `0.1.0-alpha.3`'s live 130 s GPU comparison (using the `alpha.1` curve `45/20, 65/24, 78/32, 88/55, 96/100`), GPU hotspot averaged `73.9°C` (`77°C` peak) with GPU fans at `1,479 RPM` while case bottom intake dropped from `1,598` to `1,253 RPM`.
- Because `0.1.0-alpha.4` restrains the 27 mm bottom P12 Pro Reverse fans slightly further across `75–81°C` hotspot (`30–39%` PWM / `1,135–1,390 RPM`) to minimize `15 mm` shroud turbulence noise, shifting the GPU's upper ramp `1°C` earlier (`77→33%, 86→56%, 95→100%`) lets the card's own cooler cover sustained heavy gaming without spinning up the 3,000-RPM floor fans first.

## Apply and restore in Adrenalin

1. Open **Performance → Tuning → Global Tuning**, choose **AMD Radeon RX 9070 GRE**, and **Export Profile** first for rollback.
2. Select **Custom → Fan Tuning → Advanced Control → Fine Tuning Controls**, leave **Zero RPM** enabled, enter the five points from [rx-9070-gre-adrenalin.csv](rx-9070-gre-adrenalin.csv), and click **Apply Changes**.

## Validation status

- **Live ADLX read-only driver check (2026-11-25):** Accepted all five points (`Validation result: 0, error index: -1`) within the driver's reported `20–100%` PWM and `25–100°C` curve bounds; active curve on the card prior to manual entry read back as `45/20, 65/24, 78/32, 88/55, 96/100` with Zero RPM enabled. [Validation output](../../testing/0.1.0-alpha.4/adrenalin-validation.txt)
- **Pending:** Paired 25–30 minute closed-case gaming comparison once these points are applied manually in Adrenalin.
