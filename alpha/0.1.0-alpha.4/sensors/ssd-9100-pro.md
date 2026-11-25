# Samsung 9100 PRO SMART temperature

`/nvme/0/temperature/0` reads the primary NVMe SMART channel for the **Samsung 9100 PRO 1 TB** installed in `M2A_CPU` between the CPU pump block and the RX 9070 GRE backplate (`49°C` at live warm idle; `50°C` during the `130 s` GPU run). Samsung rates SMART operating temperature at `0–70°C`. [Samsung 9100 PRO datasheet](https://download.semiconductor.samsung.com/resources/data-sheet/Samsung_NVMe_SSD_9100_PRO_Datasheet_Rev.2.0_10149814992944.pdf)

`0.1.0-alpha.4` extends the idle cushion from `51°C` to **`53°C`** on top exhaust (`54°C` on side/bottom assist) so passive GPU warming in `M2A_CPU` does not trigger premature spin-up, then ramps firmly across `56–65°C` (`65°C → 100%` top, `58%` side, `50%` bottom), latching `100%` top until `59°C` for `20 s`. Storage polling runs at `5 s` intervals; missing/zero readings request `47%` top and `28%` bottom.
