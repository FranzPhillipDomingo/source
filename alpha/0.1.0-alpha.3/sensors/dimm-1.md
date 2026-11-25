# DIMM 1 temperature

`/memory/dimm/1/temperature/0` is the first configured DDR5 thermal channel. Windows reported two matching Micron `CP16G60C48U5.M8B2` modules at 6000 MT/s. DIMM 1 reported about 44.5°C at warm idle. The image shows the pair in A2/B2. The software identifier offers no proof of which physical slot corresponds to it. [Cooling layout](../case.md)

DIMM 1 requests its own side and top airflow. At 68°C it calls for 49.8% side and 88% top. At 71°C it calls for 100% top, held until 65°C for 18 seconds. The profile uses these values as airflow targets for this memory setup. A missing reading contributes a 34% top fallback. DIMM 3 continues to have an independent vote.
