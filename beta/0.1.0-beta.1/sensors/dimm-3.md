# DIMM 3 temperature

`/memory/dimm/3/temperature/0` reads the second Micron `CP16G60C48U5.M8B2` DDR5-6000 module (`~44.3°C` at live warm idle; `45.9–47.3°C` during GPU load).

Uses identical thresholds and curves to [DIMM 1](dimm-1.md) (`48→28%, 58→45%, 71→100%` top exhaust; `50→28%, 61→43%, 71→65%` side radiator; `100%` top hold at `71°C` until `65°C` for `18 s`, `34%` top fallback on loss). Both modules compete via `Max` so whichever stick runs warmer sets case airflow.
