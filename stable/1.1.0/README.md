# 1.1.0 (Stable) — Radiator Post-Load Recovery

This 71-curve Fan Control V286 profile builds on [1.0.0.2](../1.0.0.2/README.md) and adds a timed cooldown to the RS120 radiator intake.

## Improvements over 1.0.0.2

- The new CPU-triggered recovery curve activates immediately at 75 °C and holds the radiator intake at a minimum of 40% duty. The recovery floor clears after the CPU stays at or below 60 °C for 60 seconds. The radiator mix can still request higher duty.
- The Nautilus pump retains the 1.0.0.2 curve, holding at 75% duty up to 70 °C and ramping to 100% at 80 °C. The profile retains the positive-pressure intake bias and telemetry-loss fallbacks.

## Files

- Import [fancontrol-b4-matx.json](fancontrol-b4-matx.json) in Fan Control V286.
- The [room-temperature and dust compensation helper](../1.0.0.2/environment.mjs) is shared with 1.0.0.2.
- Use the existing [RX 9070 GRE Adrenalin setup guide](../1.0.0.2/rx-9070-gre-adrenalin.md) and [five-point curve CSV](../1.0.0.2/rx-9070-gre-adrenalin.csv) for the GPU fans.
- See [1.1.0-lite](../1.1.0-lite/README.md) for the compact 39-curve profile.
