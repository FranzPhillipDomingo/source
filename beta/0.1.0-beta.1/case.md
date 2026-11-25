# Case layout and wiring

The build uses the horizontal **Lian Li B4-mATX Mesh** (`420 × 191 × 288 mm` official outer spec including feet). Geometry in `0.1.0-beta.1` (`profile alpha`) matches manufacturer specifications, [accuratepc3dview.png](../../accuratepc3dview.png), physical build measurements, and the 3D workbench ([Next.js CFD workbench](../../src/components/FanControlWorkbench.tsx) and [standalone layout.html](../../layout.html)).

## Verified physical layout and airflow interactions

- **Desk clearance & magnetic floor filter (`8 mm` gap):** The case feet leave an modeled `8 mm` clearance above the tabletop (`TABLE_Y_MM = -8`). Air drawn into the **magnetic floor dust filter** (`x = 8..412 mm`) must turn horizontally under the chassis lip (`+Z / -Z` perimeter) before entering the floor fans, creating high low-RPM static-pressure restriction (`~1.0–1.8×` drag under dust buildup).
- **Bottom intake (`3 × ARCTIC P12 Pro Reverse`) & GPU clearance:** Three `120 × 120 × 27 mm` bottom intake fans sit flush together (`x = -15..105`, `105..225`, `225..345 mm`) at `y = 4..31 mm` over the floor filter. The rear-most fan extends `15 mm` horizontally past the rear case edge (`x = -15..0 mm`) at the GPU display ports; the front-most fan (`x = 225..345 mm`) leaves `~46 mm` open past the GPU tip (`x = 299 mm`) as an unobstructed upward bypass lane into the upper front chamber. About `15 mm` vertical clearance separates the floor fans from the GPU shroud (`y = 46 mm`).
- **GPU (`Gigabyte RX 9070 GRE GAMING OC 12G`):** `288 × 132 × 50 mm` (2.5-slot) with dual 8-pin power connectors. Its **Screen Cooling** backplate flow-through cutout (`x = 237..286 mm`) blasts front WINDFORCE exhaust upward directly toward the center top fan (`x = 222 mm`), while lateral heatsink fins discharge (`±Z`) inside the chassis and four slanted rear I/O vents exchange passively.
- **Side radiator intake & external filter:** Three **Corsair RS120** (`120 × 120 × 25 mm`) fans push outside air inward through an aftermarket **360 × 120 mm external dust filter**, the stamped side mesh, and the **27 mm** aluminum **Nautilus 360 RS** (`396 × 120 × 27 mm`, 20 FPI) radiator (`52 mm` combined stack). Rear RS120 feeds the hose pocket & CPU/VRM area; center RS120 feeds `A2/B2` DDR5 DIMMs and `M2A_CPU` NVMe; front RS120 impinges on the front SFX PSU inner face (`x = 344.5..408 mm`).
- **Top mesh, inner steel deck & fan tray:** Perforated top steel mesh sits above a stamped perforated inner steel deck (`y = 280..283 mm`) and a dropped top fan tray (`y = 260..281 mm`) holding **two 120 × 15 mm stock slim exhaust fans** (`x = 99, 222 mm`). The front top strip holds I/O ports (`x = 389..416 mm`).
- **CPU block & stacked AIO hoses:** The **Ryzen 7 9800X3D** sits under the **Nautilus 360 RS** pump block (`~68.5 mm` above IHS) with swivel fittings exiting left (`-X`) into vertically stacked S-fold hoses partially shadowing straight upward airflow to the rear top slim fan (`x = 99 mm`).
- **SFX PSU (`Lian Li SP850 V2`) & wiring:** `63.5 (X) × 100 (Y) × 125 (Z)` in the upper front cage (`x = 344.5..408, y = 166..266, z = 5..130 mm`), drawing from the front mesh (`+X`) and exhausting upward (`+Y`) next to the center top fan in semi-passive Zero RPM until heavy system draw (`>340 W`).
- **Empty mounts:** Both the rear `120 mm` fan mount and lower-front `120 mm` slim fan mount are open unpopulated mesh.

## Software channel mapping

| Function | Profile control | Paired tach | Installed hardware |
|---|---|---|---|
| Side intake | `/lpc/it8696e/control/0` | `/lpc/it8696e/fan/0` | 3 × Corsair RS120 + external 360×120 filter + Nautilus 360 RS radiator |
| Top exhaust | `/lpc/it8696e/control/1` | `/lpc/it8696e/fan/1` | 2 × Lian Li 120 × 15 mm stock slim fans |
| Bottom intake | `/lpc/it8696e/control/2` | `/lpc/it8696e/fan/2` | 3 × ARCTIC P12 Pro Reverse (27 mm) + magnetic floor filter |
| Pump | `/lpc/it8696e/control/4` | `/lpc/it8696e/fan/4` | Corsair Nautilus 360 RS pump |
| GPU fans | AMD Adrenalin (separate) | `ADLX/.../768/fan` | 3 × Gigabyte WINDFORCE Hawk fans |

All six fan headers on the **GIGABYTE X870M AORUS ELITE WIFI7** are rated at **2 A / 24 W** (`1.2 A` for 3 × RS120, `1.2 A` for 3 × P12 Pro Reverse, `≤1.0 A` for pump). Each daisy-chained group returns one tach signal to Fan Control. [GIGABYTE board specs](https://www.gigabyte.com/Motherboard/X870M-AORUS-ELITE-WIFI7) · [Lian Li B4-mATX](https://lian-li.com/product/b4-matx/)
