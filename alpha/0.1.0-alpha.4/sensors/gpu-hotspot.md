# RX 9070 GRE hotspot temperature

`ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot` reports peak GPU die junction temperature (`48–49°C` at live warm idle; `73.1–73.9°C` avg / `77°C` peak in the `130 s` `alpha.3` GPU run).

Hotspot drives the separate [Adrenalin GPU fan curve](../rx-9070-gre-adrenalin.md) (`45/20, 65/24, 77/33, 86/56, 95/100`) and competes via `Max` on case fans: flat to `61°C` (`65°C` on side assist), rising smoothly at `75°C` (`36%` top / `30%` bottom / `30%` side) and `87°C` (`61%` top / `51%` bottom / `44.5%` side), reaching `100%` top and bottom at `97°C` (held to `90°C` for `18 s`). Missing/zero readings request `50%` top and bottom.
