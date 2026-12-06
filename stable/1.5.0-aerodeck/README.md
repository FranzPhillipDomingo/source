# 1.5.0-aerodeck (Swapped-Radiator AeroDeck Profile)

**Hardware Target:** Lian Li B4-mATX in **Vertical Orientation + Vertical AeroDeck** (`B4-1X` / `B4-1W`) + **RX 9070 GRE** (owned fans swapped: `ARCTIC P12 Pro PST CO` on 360 mm side radiator, `Corsair RS120` on Vertical AeroDeck)

1.5.0-aerodeck solves the `30 °C` radiator thermal wall hit by stock `Corsair RS120` radiator fans without adding hardware: moving the owned `3 × ARCTIC P12 Pro PST CO` (`6.9 mmH₂O`) fans onto `control/0` and moving the `3 × Corsair RS120` (`4.15 mmH₂O`) fans onto `control/3` raises the `30 °C` (`5%` dust) 36-stage full diagnostic score from `59.71` (`1.1.5-aerodeck`) to **`70.00`** while cutting total over-target exposure from `350.4 s` to `54.0 s`.

- **Side 360 mm AIO Intake (`control/0` / `fan/0`):** `3 × ARCTIC P12 Pro PST CO` (`10%` floor, `100%` CPU telemetry fallback, `24%` / `45 s` post-load recovery)
- **Back Exhaust (`control/1`):** `2 × ARCTIC P12 Slim PWM PST` (`13%` idle floor)
- **Inner Front Intake (`control/2`):** `3 × ARCTIC P12 Pro Reverse` (`8%` / `556 RPM` floor, capped at `60%` so the outer `RS120` stage leads across all loads)
- **Outer Vertical AeroDeck (`control/3` / `fan/3`):** `3 × Corsair RS120` (`32%` / `670 RPM` floor safely above `20%` stall threshold, `+114` to `+379 RPM` upstream lead)

## Highlights (`79` curves, 2026-12-01 Benchmark)

- **36-stage Full Benchmark (`30 °C` room, `5%` dust):** **`70.00`** (`+10.29` over `1.1.5-aerodeck` `59.71`).
- **`25 °C` Focused Suites (all `>= 65.0`):** `standard` `76.64 [A]`, `gaming1080p` **`84.03 [S] #1`**, `gamingMarathon` `77.28 [A]`, `gamingMarathon1080p` `81.09 [A]` (`0` findings), `environment` **`69.16 [B]`** (`0.00 s` over-target vs `1.1.5` `61.71 [D]`), `stress` `70.46 [B]`.
- Full CFD and suite data: [results.md](../../testing/aerodeck-1.5.0/results.md)
- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)
