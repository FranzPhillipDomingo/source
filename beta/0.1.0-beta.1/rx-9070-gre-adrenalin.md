# RX 9070 GRE fan curve for AMD Adrenalin

**0.1.0-beta.1 (`profile alpha`) · Gigabyte Radeon RX 9070 GRE GAMING OC 12G (`GV-R907GREGAMING OC-12GD`)**

Enter this five-point curve in **AMD Software: Adrenalin Edition** independently of the motherboard Fan Control JSON ([fancontrol-b4-matx.json](fancontrol-b4-matx.json)). Keep **Zero RPM** enabled so the three WINDFORCE Hawk fans stop completely at desktop idle.

| Point | GPU Hotspot °C | PWM % |
|---|---:|---:|
| P1 | 45 | 20 |
| P2 | 65 | 24 |
| P3 | 77 | 33 |
| P4 | 86 | 56 |
| P5 | 95 | 100 |

## How this pairs with `0.1.0-beta.1` (`profile alpha`)

- Compared with `0.1.0-alpha.4`, `0.1.0-beta.1` supplies much stronger static pressure from the bottom **3 × ARCTIC P12 Pro Reverse** fans through the `8 mm` desk gap and magnetic floor filter once GPU hotspot climbs into gaming range (`71→46%`, `79→64%`, `88→84%`), paired with higher **Screen Cooling** top exhaust (`70→38%`, `76→46%`, `82→57%`) and simultaneous CPU+GPU `Mix(Min)` exhaust boost.
- In 3D CFD equilibration (`25°C` room), keeping this ADLX curve lets GPU fans settle slightly slower at 4K gaming (`34.7%` vs `42.6%` in `alpha.4`) while running GPU hotspot **`3.1°C` cooler** (`77.7°C` vs `80.8°C`).

## Apply and restore in Adrenalin

1. Open **Performance → Tuning → Global Tuning**, choose **AMD Radeon RX 9070 GRE**, and **Export Profile** first for rollback.
2. Select **Custom → Fan Tuning → Advanced Control → Fine Tuning Controls**, leave **Zero RPM** enabled, enter the five points from [rx-9070-gre-adrenalin.csv](rx-9070-gre-adrenalin.csv), and click **Apply Changes**.

## Validation status

- **Live ADLX driver validation (2026-11-25):** Accepted all five points (`Validation result: 0, error index: -1`) in [adrenalin-validation.txt](../../testing/0.1.0-alpha.4/adrenalin-validation.txt).
- **Pending:** Paired elevated closed-case gaming comparison under `live.ps1 -GamingProfile profileAlpha`. [Verification status](../../testing/0.1.0-beta.1/results.md)
