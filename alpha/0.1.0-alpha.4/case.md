# Case layout and wiring

The build uses the horizontal **Lian Li B4-mATX Mesh** (`420 × 191 × 288 mm` official outer spec including feet). The interactive [3D schematic &amp; air simulator](../../layout.html) updates `0.1.0-alpha.3` against manufacturer specifications, [accuratepc3dview.png](../../accuratepc3dview.png), and physical inspection of the installed components.

## Verified physical layout

- **Top mesh, inner steel deck & fan tray:** Perforated top steel mesh sits above a stamped perforated inner steel deck (`y = 280..283 mm`) and a dropped removable top fan tray (`y = 260..281 mm`) holding **two 120 × 15 mm stock slim exhaust fans**. The front top solid strip holds the I/O ports (`x = 389..416 mm`).
- **Side radiator intake & external filter:** Three **Corsair RS120** (`120 × 120 × 25 mm`) fans sit behind an aftermarket **360 × 120 mm external dust filter** and the stamped side mesh, pushing ambient air inward through the **27 mm** aluminum **Nautilus 360 RS** (`396 × 120 × 27 mm`, 20 FPI) radiator (`52 mm` combined stack, matching Lian Li's `52 mm` maximum).
- **CPU block & stacked AIO hoses:** The **Ryzen 7 9800X3D** sits under the **Nautilus 360 RS** pump block (`~68.5 mm` above IHS). Its swivel fittings exit the **left (`-X`, VRM) side**, not the RAM side, and the two thick sleeved tubes stack vertically in a compact S-fold before entering the rear (`-X`) radiator fittings—partially obstructing direct upward airflow to the rear top slim fan.
- **Bottom intake (`3 × ARCTIC P12 Pro Reverse`) & overhang:** All three `120 × 120 × 27 mm` bottom intake fans are pushed together touching (`x = -15..105`, `105..225`, `225..345 mm`) at the same height (`y = 4..31 mm`) over the installed **magnetic floor dust filter** (`x = 8..412 mm`). The rear-most fan extends **15 mm horizontally past the rear case edge** at the GPU display ports; the front-most fan extends ~`46 mm` past the front tip of the GPU (`x = 299 mm`), creating an unobstructed upward bypass stream into the upper front chamber.
- **GPU (`Gigabyte RX 9070 GRE GAMING OC 12G`):** `288 × 132 × 50 mm` (2.5-slot) with dual 8-pin power connectors, leaving ~`15 mm` clearance above the 27 mm bottom fans. Documented **Screen Cooling** backplate cutout (`x ≈ 237..286 mm`) exhausts air from the front WINDFORCE fan upward toward the center top fan; exposed transverse heatsink fins likely discharge laterally (`±Z`) inside the chassis; four slanted rear I/O bracket vent banks provide passive pressure-dependent exchange.
- **SFX PSU (`Lian Li SP850 V2`) & wiring:** `125 × 100 × 63.5 mm` SFX unit oriented as **`63.5 (X) × 100 (Y) × 125 (Z)`** in the upper front cage (`x = 344.5..408, y = 166..266, z = 5..130 mm`) right against the radiator inner face. Its 92 mm FDB intake fan draws from the front mesh (`+X`), exhausts upward (`+Y`) through the perforated steel deck and top mesh, and exposes modular sockets downward (`-Y`). A Velcro-strapped ATX/EPS cable bundle runs immediately to the PSU's left, and two separate 8-pin PCIe leads loop below the PSU to the GPU.
- **Empty mounts:** Both the rear 120 mm fan mount and the lower-front 120 mm slim fan mount are unpopulated open mesh.

## Software channel mapping

| Function | Profile control | Paired tach | Installed hardware |
|---|---|---|---|
| Side intake | `/lpc/it8696e/control/0` | `/lpc/it8696e/fan/0` | 3 × Corsair RS120 + external 360×120 filter + Nautilus 360 RS radiator |
| Top exhaust | `/lpc/it8696e/control/1` | `/lpc/it8696e/fan/1` | 2 × Lian Li 120 × 15 mm stock slim fans |
| Bottom intake | `/lpc/it8696e/control/2` | `/lpc/it8696e/fan/2` | 3 × ARCTIC P12 Pro Reverse (27 mm) + floor magnetic filter |
| Pump | `/lpc/it8696e/control/4` | `/lpc/it8696e/fan/4` | Corsair Nautilus 360 RS pump |
| GPU fans | AMD Adrenalin (separate) | `ADLX/.../768/fan` | 3 × Gigabyte WINDFORCE Hawk fans |

All six fan headers on the **GIGABYTE X870M AORUS ELITE WIFI7** (`CPU_FAN`, `CPU_OPT`, `SYS_FAN1..3`, `FAN4_PUMP`) are rated at **2 A / 24 W** (`1.2 A` for 3 × RS120, `1.2 A` for 3 × P12 Pro Reverse, `≤1.0 A` for pump). Each daisy-chained group returns one tach signal to Fan Control; visual inspection is required to verify every individual fan rotor. [GIGABYTE board specs](https://www.gigabyte.com/Motherboard/X870M-AORUS-ELITE-WIFI7) · [Lian Li B4-mATX](https://lian-li.com/product/b4-matx/)
