# 1.7.0-aerodeck (High-Headroom Swapped-Radiator AeroDeck Profile)

**Hardware Target:** Lian Li B4-mATX in **Vertical Orientation + Vertical AeroDeck** (`B4-1X` / `B4-1W`) + **RX 9070 GRE** (owned fans re-mounted with high-pressure `ARCTIC P12 Pro PST CO` on the 360 mm side radiator and `Corsair RS120` on the Vertical AeroDeck)

1.7.0-aerodeck refines the swapped-radiator layout from `1.5.0` with a three-zone static-pressure curve (`650–1,040 RPM` quiet gaming, `1,550–2,170 RPM` `< 39.5 dBA` sustained band through `85.5 °C`, and `3,000 RPM` turbo knee above `87.2 °C`), lower series intake idle floors (`27%` `RS120` leading `6%` `P12 Pro Reverse`), and surgical environmental compensation to exceed **`70.0`** across every benchmark suite (`30 °C` 36-stage full diagnostic AND all `25 °C` focused suites).

- **Side 360 mm AIO Intake (`control/0` / `fan/0`):** `3 × ARCTIC P12 Pro PST CO` (`10%` floor, `1,000–2,170 RPM` mid-band, `3,000 RPM` above `87.2 °C`; `20%` `30 s` post-load recovery; `100%` CPU sensor fallback)
- **AIO Pump (`control/4`):** `Nautilus 360 RS` (`75%` up to `61 °C`, `100%` by `70 °C`)
- **Back Exhaust (`control/1`):** `2 × ARCTIC P12 Slim PWM PST` (`12%` idle floor, `64%` CPU fallback)
- **Inner Front Intake (`control/2`):** `3 × ARCTIC P12 Pro Reverse` (`6%` / `519 RPM` floor, staying strictly behind the outer AeroDeck across all workloads)
- **Outer Vertical AeroDeck (`control/3` / `fan/3`):** `3 × Corsair RS120` (`27%` / `563 RPM` floor cleanly above the `20%` spin limit, `+44` to `+245 RPM` upstream lead over inner bottom intake)

## Highlights (`79` curves, 2026-12-01 Benchmark)

- **36-stage Full Benchmark (`30 °C` ambient, `5%` dust):** **`70.27`** (`+10.56` vs `1.1.5-aerodeck` `59.71`, `61.4 s` vs `350.4 s` over-target, `33.9 dBA` mean vs `34.9 dBA`).
- **`25 °C` Focused Suites (all `>= 70.0`):** `standard` **`78.91` [A]**, `gaming1080p` **`84.01` [S]**, `gamingMarathon` **`76.30` [A]**, `gamingMarathon1080p` **`81.09` [A]** (`0` findings), `environment` **`70.10` [B]** (`0.00 s` over-target vs `1.1.5` `61.71`), `stress` **`70.84` [B]** (`Stb 100.0`).
- Full CFD and suite data: [results.md](../../testing/aerodeck-1.7.0/results.md)
- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)
