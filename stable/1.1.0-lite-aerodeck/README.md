# 1.1.0-lite-aerodeck (Stable Lite AeroDeck) — Compact 45-Curve Vertical AeroDeck Release

This compact 45-curve Fan Control V286 profile graduates the Lite Vertical AeroDeck build from [1.1.0-lite](../1.1.0-lite/README.md) with `3 × ARCTIC P12 Pro PST CO` mounted on the outer Vertical AeroDeck (`control/3`).

## Hardware & Topology

- **Outer Vertical AeroDeck (`control/3`, `fan/3`)**: `3 × ARCTIC P12 Pro PST CO` (`10%` idle floor, GPU edge/hotspot curves, CPU assist, and GPU/SSD telemetry fallbacks).
- **Inner Front Intake (`control/2`)**: `3 × ARCTIC P12 Pro Reverse` (`14%` idle floor) paired in series behind the AeroDeck.
- **Back Exhaust (`control/1`)**: `2 × ARCTIC P12 Slim PWM PST` (`12%` minimum / `13%` idle floor).
- **Side 360 mm Radiator (`control/0`) & Pump (`control/4`)**: `3 × Corsair RS120` with the 60 s `40%` post-load recovery floor (`≥ 75 °C → ≤ 60 °C`) and Nautilus 360 RS pump (`75%` up to `68 °C → 100%` at `78 °C`).
- **Lite Trade-off**: Omits dedicated SSD and DIMM sub-curves; in the 8-hour 1080p marathon simulation ([results](../../testing/aerodeck-vertical/results.md#gamingmarathon1080p-8h-1080p)), peak SSD reaches `62.5 °C` (`warn:low-margin`) vs `58.3 °C` on the full 79-curve release.

## Files

- Import [fancontrol-b4-matx.json](fancontrol-b4-matx.json) in Fan Control V286.
- Hardware layout and fan overrides are declared in [fancontrol-b4-matx.hardware.json](fancontrol-b4-matx.hardware.json).
- Room-temperature and dust compensation helper: [environment.mjs](environment.mjs).
- Paired RX 9070 GRE Adrenalin GPU setup guide: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md) · [rx-9070-gre-adrenalin.csv](../1.0.0.2/rx-9070-gre-adrenalin.csv).
- See [1.1.0-aerodeck](../1.1.0-aerodeck/README.md) for the full 79-curve AeroDeck release.
