# RX 9070 GRE edge temperature

`ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU` reports AMD average GPU edge temperature (`45.0–45.9°C` at live warm idle; `54.7–54.9°C` average in the `130 s` `alpha.3` GPU run).

In `0.1.0-beta.1` (`profile alpha`), Edge engages gentle top exhaust (`42→24%, 49→28%`) and firm bottom intake (`47→18%, 54→29%, 59.5→46%, 61.2→50%, 69→71%, 83→100%`) so fresh floor air penetrates the `8 mm` desk gap + magnetic filter and `15 mm` under-shroud gap as soon as 3D load begins, while bounded side assist (`57→24%, 83→52%`) feeds cool air above the backplate. At `83°C`, a hold latches top and bottom to `100%` until `77°C` for `16 s`. Missing/invalid readings trigger a `50%` floor on top and bottom. [Control logic](../control-logic.md)
