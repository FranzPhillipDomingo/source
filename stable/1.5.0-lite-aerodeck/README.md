# 1.5.0-lite-aerodeck (Swapped-Radiator Compact AeroDeck Profile)

**Hardware Target:** Lian Li B4-mATX in **Vertical Orientation + Vertical AeroDeck** (`B4-1X` / `B4-1W`) + **RX 9070 GRE** (`3 × ARCTIC P12 Pro PST CO` on 360 mm radiator, `3 × Corsair RS120` on Vertical AeroDeck)

1.5.0-lite-aerodeck brings the owned-fan radiator/AeroDeck swap and `RS120 → P12 Pro Reverse` series intake coordination (`+114` to `+379 RPM` lead) to the compact **45-curve** Lite topology, jumping the `30 °C` (`5%` dust) 36-stage full diagnostic score from `59.78` (`1.1.5-lite-aerodeck`) to **`69.98`** (`+10.20` points).

## Highlights (`45` curves, 2026-12-01 Benchmark)

- **36-stage Full Benchmark (`30 °C` room, `5%` dust):** **`69.98`** (`52.1 s` over-target vs `350.8 s` on `1.1.5-lite-aerodeck`).
- **`25 °C` Focused Suites (all `>= 65.0`):** `standard` `76.67 [A]`, `gaming1080p` `83.88 [A]`, `gamingMarathon` **`77.63 [A] #1`**, `gamingMarathon1080p` `81.07 [A]` (`SSDmax 59.2 °C`, `0` findings), `environment` **`69.17 [B] #1`** (`0.00 s` over-target), `stress` `70.47 [B]`.
- Full CFD and suite data: [results.md](../../testing/aerodeck-1.5.0/results.md)
- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)
