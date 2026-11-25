# RX 9070 GRE edge temperature

`ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU` reports AMD average GPU edge temperature (`45.0–45.9°C` at live warm idle; `54.7–54.9°C` average in the `130 s` `alpha.3` GPU run).

In `0.1.0-alpha.4`, Edge stays flat at the continuous floors up to `50°C` (radiator assist flat to `54°C`), then scales top exhaust (`68→43%, 74→58%, 83→100%`) ahead of bottom intake (`69→36%, 75→48%, 83→100%`) with bounded side radiator assist (`69→37%, 83→56%`). At `83°C`, a protective hold forces top and bottom to `100%` until `77°C` for `16 s`. Any missing/invalid-low reading triggers a `50%` floor on top and bottom. [Control logic](../control-logic.md)
