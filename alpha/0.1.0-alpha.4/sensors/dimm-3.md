# DIMM 3 temperature

`/memory/dimm/3/temperature/0` reads the second Micron `CP16G60C48U5.M8B2` DDR5-6000 module (`~44.3°C` at live warm idle; `45.9–47.3°C` during GPU load).

Uses identical thresholds and curves to [DIMM 1](dimm-1.md) (`50°C` knee, `84.3%` top / `52.2%` side at `68°C`, `100%` top hold at `71°C` until `65°C` for `18 s`, `34%` top fallback on loss). Both modules compete by `Max` so whichever stick sits in a warmer airflow pocket governs memory cooling.
