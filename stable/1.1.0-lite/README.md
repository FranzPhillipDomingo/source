# 1.1.0-lite (Stable Lite) — Radiator Post-Load Recovery

This compact 39-curve Fan Control V286 profile builds on [1.0.0.2-lite](../1.0.0.2-lite/README.md) and adds the same timed RS120 radiator cooldown as the full release.

## Improvements over 1.0.0.2-lite

- The new CPU-triggered recovery curve activates immediately at 75 °C and holds the radiator intake at a minimum of 40% duty. The recovery floor clears after the CPU stays at or below 60 °C for 60 seconds. The radiator mix can still request higher duty.
- The profile retains the compact positive-pressure and telemetry-loss fallback curves. The Nautilus pump holds at 75% duty up to 70 °C and ramps to 100% at 80 °C.

## Files

- Import [fancontrol-b4-matx.json](fancontrol-b4-matx.json) in Fan Control V286.
- The [room-temperature and dust compensation helper](../1.0.0.2-lite/environment.mjs) is shared with 1.0.0.2-lite.
- Use the existing [RX 9070 GRE Adrenalin setup guide](../1.0.0.2-lite/rx-9070-gre-adrenalin.md) and [five-point curve CSV](../1.0.0.2-lite/rx-9070-gre-adrenalin.csv) for the GPU fans.
- See [1.1.0](../1.1.0/README.md) for the full 71-curve profile.
