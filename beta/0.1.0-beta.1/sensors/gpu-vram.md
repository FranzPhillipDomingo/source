# RX 9070 GRE VRAM temperature

`ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory` reports GDDR6 memory temperature (`50°C` at live warm idle; `58°C` peak in the `130 s` `alpha.3` GPU run).

VRAM drives independent curves on **top exhaust** (`50→24%, 59→30%, 67→38%, 74→48%, 81→60%, 92→100%`), **bottom intake** (`53→18%, 61→31%, 67→44%, 74→56%, 81→69%, 92→100%`), and **side assist** (`63→24%, 72→29%, 80→37%, 87→46%, 92→55%`) so memory-heavy loads cool properly even if die hotspot stays moderate. At `92°C`, a hold latches top and bottom at `100%` until `87°C` for `20 s`. Missing/zero readings request `50%` top and bottom. [Control logic](../control-logic.md)
