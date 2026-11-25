# RX 9070 GRE hotspot temperature

`ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot` reports peak GPU die junction temperature (`48–49°C` at live warm idle; `73.1–73.9°C` avg / `77°C` peak in the `130 s` `alpha.3` GPU run).

Hotspot drives the separate [Adrenalin GPU fan curve](../rx-9070-gre-adrenalin.md) (`45/20, 65/24, 77/33, 86/56, 95/100`), feeds **bottom intake** (`58→18%, 65→33%, 71→46%, 79→64%, 88→84%, 97→100%`), **top exhaust** (`52→24%, 62→30%, 70→38%, 76→46%, 82→57%, 97→100%`), **side assist** (`67→24%, 75→30%, 89→48%, 97→56%`), and the GPU leg of `Top exhaust · simultaneous CPU and GPU load` (`Mix(Min)`, `67→0, 72→52, 78→60, 84→67, 92→95%`). At `97°C`, an instant hold latches top and bottom to `100%` until `90°C` for `18 s`; missing/zero readings request `50%` top and bottom.
