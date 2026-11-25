# DIMM 1 temperature

`/memory/dimm/1/temperature/0` reads the first Micron `CP16G60C48U5.M8B2` DDR5-6000 module (`~44.5°C` at live warm idle; `46.1–47.4°C` during GPU load) installed in slots A2/B2 directly in the path of the center RS120 radiator fan.

`0.1.0-alpha.4` holds silent floors to `50°C` (`51°C` side assist), then scales top exhaust (`62→54%, 66→73%, 69→90%, 71→100%`, reaching `84.3%` at `68°C`) and side radiator intake (`66→47%, 71→60%`, reaching `52.2%` at `68°C`). At `71°C`, an instant hold latches top exhaust at `100%` until `65°C` for `18 s`. Missing/zero readings request `34%` top while [DIMM 3](dimm-3.md) remains independent.
