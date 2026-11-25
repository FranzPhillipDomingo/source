# Ryzen 7 9800X3D temperature

`/amdcpu/0/temperature/2` is LibreHardwareMonitor `Core (Tctl/Tdie)`. Live warm idle averaged `54.6–55.0°C` (`55.4°C` peak). AMD specifies `95°C` Tjmax. [AMD 9800X3D specs](https://www.amd.com/en/products/processors/desktops/ryzen/9000-series/amd-ryzen-7-9800x3d.html)

In `0.1.0-alpha.4`, CPU Tctl/Tdie primarily drives the **RS120 side radiator** (`59→24%, 74→46%, 83→73%, 90→100%`) to push through the external `360 × 120` filter + mesh + radiator stack, while restraining the **15 mm top exhaust** below `79°C` (`60→24%, 79→44%, 90→100%`), giving gentle **bottom front-bypass assist** (`66→18%, 90→40%`), and holding the **pump** steady at `75%` up to `76°C` (`88→100%`). A `6 s` rise filter (`1.2°C` hysteresis) suppresses short boost spikes; `90°C` latches `100%` radiator/top/pump until `85°C` for `22 s`. Missing or `≤ 4°C` readings request `70%` radiator, `65%` top, and `100%` pump. [Control logic](../control-logic.md)
