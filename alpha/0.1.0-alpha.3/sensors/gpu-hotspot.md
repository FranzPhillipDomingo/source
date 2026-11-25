# RX 9070 GRE hotspot temperature

`ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot` reports the hottest result across the GPU die's junction sensors. Warm idle was about 48–49°C. Fan Control uses this source for both case paths that influence the GPU and for a smaller side-airflow assist. The 97°C case-fan threshold sets top and bottom to 100%, with release at or below 90°C for 18 seconds. A missing reading requests 50% top and bottom. [AMD ADLX hotspot documentation](https://github.com/GPUOpen-LibrariesAndSDKs/ADLX/blob/main/SDK/Include/IPerformanceMonitoring.h)

The junction-to-edge spread can change as the card warms or load shifts. Review both channels alongside GPU fan RPM and board power in a comparable workload. The five native GPU fan points live in the [separate Adrenalin curve](../rx-9070-gre-adrenalin.md).
