# DIMM 1 temperature

`/memory/dimm/1/temperature/0` reads the first Micron `CP16G60C48U5.M8B2` DDR5-6000 module (`~44.5°C` at live warm idle; `46.1–47.4°C` during GPU load) installed in slots A2/B2 directly downstream of the center RS120 radiator fan.

`0.1.0-beta.1` (`profile alpha`) provides mild light-load ventilation above `43°C` (`48→28%` top / `50→28%` side at warm idle/desktop), then scales **top exhaust** (`53→33%, 58→45%, 63→63%, 67→83%, 71→100%`, reaching `78%` at `66°C`) and **side radiator intake** (`56→34%, 61→43%, 66→54%, 71→65%`). At `71°C`, an instant hold latches top exhaust at `100%` until `65°C` for `18 s`. Missing/zero readings request `34%` top while [DIMM 3](dimm-3.md) remains independent.
