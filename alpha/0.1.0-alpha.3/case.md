# Case and wiring

The hardware layout uses the horizontal Lian Li B4-mATX with a front SFX PSU, a side 360 mm radiator, a horizontal GPU, and the heat path from bottom and side intake to top exhaust. The rotatable schematic follows the reference and uses the case's 420 × 191 × 288 mm outer dimensions. Internal clearances are estimates. The front and rear mounts are shown empty because the reference identifies no additional chassis fans there. [Rotatable schematic](../../testing/0.1.0-alpha.3/layout.html) · [Reference image](../../accuratepc3dview.png) · [Lian Li case dimensions and mounting limits](https://lian-li.com/product/b4-matx/)

| Function | Profile control | Paired RPM | Saved group |
|---|---|---|---|
| Side intake | ITE 0 | ITE fan 0 | Three Corsair RS120 |
| Top exhaust | ITE 1 | ITE fan 1 | Two Lian Li slim |
| Bottom intake | ITE 2 | ITE fan 2 | Three ARCTIC P12 Pro |
| Pump | ITE 4 | ITE fan 4 | One Nautilus 360 RS pump |
| GPU fans | AMD driver | ADLX fan | Three Gigabyte WINDFORCE |

The channel numbers are the software IDs in `main.json` and were exercised on the live computer. Physical header silkscreen names require a cable trace or a Smart Fan 6 pairing check. The X870M AORUS ELITE WIFI7 provides 2 A at 12 V per fan header. Share PWM within each group, with a single tach return in each chain. Confirm individual fans by sight when access is available. [GIGABYTE board specifications](https://www.gigabyte.com/Motherboard/X870M-AORUS-ELITE-WIFI7) · [ARCTIC PST guide](https://support.arctic.de/p12-pro-pst)

The radiator delivers warmed air under CPU load and assists circulation across the motherboard. Bottom intakes give the GPU a shorter fresh-air path. The top follows whichever component currently needs the most exhaust. Actual case pressure, radiator restriction, floor intake restriction, and recirculation require measurements at the installed geometry.
