# RX 9070 GRE VRAM temperature

`ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory` is the driver-provided memory temperature. Warm idle was about 50°C. The card has 12 GB of GDDR6. The exact memory chip SKU and SKU-specific thermal limit were unavailable. [AMD RX 9070 GRE specifications](https://www.amd.com/en/products/graphics/desktops/radeon/9000-series/amd-radeon-rx-9070-gre.html) · [ADLX memory temperature](https://gpuopen.com/manuals/adlx/adlx-sdk-references/adlx-interfaces/performance-monitoring/iadlxgpumetrics1/gpumemorytemperature/)

VRAM gets its own graph because gaming, sustained memory activity and multi-display idle can create different VRAM and die temperatures. A 92°C reading requests 100% top and bottom, latched through 87°C with a 20-second release delay. This is the profile's protective setpoint. An unavailable reading requests 50% top and bottom. [GPU edge](gpu-edge.md) · [GPU hotspot](gpu-hotspot.md)
