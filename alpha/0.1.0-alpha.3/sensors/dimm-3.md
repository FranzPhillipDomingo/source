# DIMM 3 temperature

`/memory/dimm/3/temperature/0` is the second configured DDR5 thermal channel. It reported about 44.3°C at warm idle. Its temperature can lead the other module depending on local airflow and workload. Both channels use the same thresholds and independent demand graphs. [DIMM 1 sensing](dimm-1.md)

DIMM 3 drives the top exhaust to 88% at 68°C and 100% at 71°C. The full-duty request holds until 65°C for 18 seconds. At 68°C the side radiator fans assist at 49.8%. A missing or zero reading requests 34% top while any healthy DIMM 1 demand remains active. The [simulation](../../../testing/0.1.0-alpha.3/simulation.md) exercises both hot-module permutations.
