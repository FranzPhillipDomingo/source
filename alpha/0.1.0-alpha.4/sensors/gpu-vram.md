# RX 9070 GRE VRAM temperature

`ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory` reports GDDR6 memory temperature (`50°C` at live warm idle; `58°C` peak in the `130 s` `alpha.3` GPU run).

VRAM retains independent branches (`58→24/18%`, `78–79°C → 46%` top / `39%` bottom, `89°C → 78%` top / `70%` bottom, `92°C → 100%` top and bottom) because memory-heavy games or multi-monitor idle can diverge from die edge/hotspot temperatures. A `92°C` hold latches top and bottom at `100%` until `87°C` for `20 s`. Missing/zero readings request `50%` top and bottom. [Control logic](../control-logic.md)
