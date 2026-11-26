# RX 9070 GRE Fan Curve for AMD Adrenalin

**1.0.0-lite (`stable.lite`) · Gigabyte Radeon RX 9070 GRE GAMING OC 12G (`GV-R907GREGAMING OC-12GD`)**

Pair this five-point AMD Adrenalin fan curve (with **Zero RPM** enabled) alongside the compact 38-curve motherboard Fan Control profile ([fancontrol-b4-matx.json](fancontrol-b4-matx.json)).

| Point | GPU Hotspot °C | PWM % |
|---|---:|---:|
| P1 | 45 | 20 |
| P2 | 65 | 24 |
| P3 | 77 | 33 |
| P4 | 86 | 56 |
| P5 | 95 | 100 |

Enter the values from [rx-9070-gre-adrenalin.csv](rx-9070-gre-adrenalin.csv) under **Performance → Tuning → Global Tuning → Custom → Fan Tuning → Advanced Control → Fine Tuning Controls** with **Zero RPM** active. See [1.0.0 GPU guide](../1.0.0/rx-9070-gre-adrenalin.md) for backup/rollback notes.
