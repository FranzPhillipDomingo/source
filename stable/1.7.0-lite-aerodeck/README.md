# 1.7.0-lite-aerodeck (High-Headroom Compact AeroDeck Profile)

**Hardware Target:** Lian Li B4-mATX in **Vertical Orientation + Vertical AeroDeck** (`B4-1X` / `B4-1W`) + **RX 9070 GRE** (`3 × ARCTIC P12 Pro PST CO` on the 360 mm radiator, `3 × Corsair RS120` on the Vertical AeroDeck)

1.7.0-lite-aerodeck applies `1.7.0`'s three-zone `P12 Pro PST CO` radiator curve, `27%`/`6%` `RS120 → P12 Pro Reverse` series intake coordination, and trimmed warm-room compensation to the compact **45-curve** topology while holding `25 °C` `gamingMarathon1080p` SSD peaks at `59.7 °C` (`0` warnings).

## Highlights (`45` curves, 2026-12-01 Benchmark)

- **36-stage Full Benchmark (`30 °C` ambient, `5%` dust):** **`70.39`** (`+10.61` vs `1.1.5-lite-aerodeck` `59.78`, `58.7 s` vs `350.8 s` over-target, `34.0 dBA` mean).
- **`25 °C` Focused Suites (`#1` on `standard` and `environment`):** `standard` **`79.06` [A] #1**, `gaming1080p` **`83.90` [A]**, `gamingMarathon` **`77.06` [A]**, `gamingMarathon1080p` **`81.08` [A]** (`SSDmax 59.7 °C`, `0` findings), `environment` **`70.14` [B] #1** (`0.00 s` over-target), `stress` **`71.03` [B]** (`Stb 100.0`).
- Full CFD and suite data: [results.md](../../testing/aerodeck-1.7.0/results.md)
- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)
