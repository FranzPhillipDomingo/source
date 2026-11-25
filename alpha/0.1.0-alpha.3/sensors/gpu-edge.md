# RX 9070 GRE edge temperature

`ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU` reports AMD's average edge temperature, in °C. The live warm-idle range was about 45–46°C. Edge is a direct input to top and bottom airflow and a capped assist for the radiator. Its 83°C protective threshold brings top and bottom to 100% and holds until the temperature reaches 77°C for 16 seconds. [AMD ADLX temperature semantics](https://github.com/GPUOpen-LibrariesAndSDKs/ADLX/blob/main/SDK/Include/IPerformanceMonitoring.h) · [Top exhaust](../fans/top-exhaust.md) · [Bottom intake](../fans/bottom-intake.md)

An unavailable or invalid-low edge source contributes a 50% request for top and bottom. Hotspot and VRAM retain their independent demands. The 83°C control point is a tuning threshold for this installation.
