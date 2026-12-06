# 2.0.0-aerodeck (Stable AeroDeck Profile)

**Hardware Target:** Lian Li B4-mATX in **Vertical Orientation + Vertical AeroDeck** (`B4-1X` / `B4-1W`) + **RX 9070 GRE**

2.0.0-aerodeck refines [1.1.5-aerodeck](../1.1.5-aerodeck/fancontrol-b4-matx.json) on the stock-radiator hardware layout (**stock Nautilus `3 × Corsair RS120` radiator, `3 × ARCTIC P12 Pro PST CO` inside the Vertical AeroDeck, and the stock `2 × Lian Li B4 120 × 15 mm slim` top/back exhaust fans** — the never-installed ARCTIC P12 Slim assumption was removed) to reach `25 °C` `full` **`79.35` `[A]`** (`standard` **`80.03`**, `sustained` **`79.84`**, `gaming1080p` **`85.17`**, `gamingMarathon` **`80.75`**, `gamingMarathon1080p` **`83.81`**) and `30 °C / 5%` dust `full` **`71.68` `[C]`**. The `30 °C / 5%` suite is radiator-capacity limited: even with every fan at `100%` the combined-load stages hold `CPU 94.8–95.2 °C`, so `80` is not reachable on the stock `RS120` radiator (details in [results.md](../../testing/aerodeck-2.0.0/results.md)).

- **Side 360 mm AIO Intake (`control/0`):** Stock Nautilus `3 × CORSAIR RS120` (`20%` idle floor across CPU/GPU/VRAM/DIMM curves, `30–76%` mid/sustained band, `50.5–64.5 °C` SSD assist, `87.8–89.2 °C` harsh-filter guard, `98%` CPU telemetry fallback, `22%` / `8 s` recovery) + `Nautilus pump` (`0%` `1,554 RPM` quiet floor ramping to `100%` across `65.5–71.0 °C` CPU, `5.5 RPM` `32 °C` burst delta)
- **Back Exhaust (`control/1`):** `2 × Lian Li B4 stock 120 × 15 mm slim fans` (`10%` / `277 RPM` floor from the live PWM→RPM calibration, published `64.2 CFM` / `2.4 mmH₂O` per fan, calm `≤ 36%` CPU / `≤ 22–24%` harsh-filter & simultaneous caps, `28%` high-temp hold, `50%` CPU fallback, `45%` capped GPU fallback)
- **Inner Front Intake (`control/2`):** `3 × ARCTIC P12 Pro Reverse` (`500–3,000 RPM`, `4.5 mmH₂O`, `0.40 A`) at a `5%` (`500 RPM`) downstream floor, staying flat below `90.0 °C` CPU / `59.0 °C` SSD (`45%` capped GPU fallback)
- **Outer Vertical AeroDeck Intake (`control/3` / `fan/3`):** `3 × ARCTIC P12 Pro PST CO` (`600–3,000 RPM`, `6.9 mmH₂O`, `0.33 A`) at an `8%` (`630 RPM`, `+130 RPM` upstream lead at idle) floor rising to `+268..+481 RPM` lead across gaming/4K/dusty loads, and `50%` (`1,720 RPM`) GPU fallback (`+182 RPM` above bottom `45%`)
- **Emergency Hold Calibrations (`cpuHighTempHold`):** Tuned `CPU · high-temperature hold` & `Exhaust · CPU high-temperature hold` to `88.5 / 85.0 °C` (`28%` exhaust hold speed)

## Highlights (`83` curves, 2026-12-02 revised Benchmark)

- **Clean Room (`25 °C`, `0%` dust):**
  - `full`: **`79.35` `[A]`** (`Noise 30.1 / 42.1 dBA`, `acousticPower 66.29`)
  - `standard`: **`80.03`**, `sustained`: **`79.84`**, `gaming1080p`: **`85.17`**, `gamingMarathon`: **`80.75`**, `gamingMarathon1080p`: **`83.81`**, `environment`: **`71.07`**, `stress`: **`74.75`**
- **Warm (`30 °C`, `0%` dust) `full`:** **`71.98` `[C]`** vs the saved pre-stock-fan reference run `71.81` (`+0.17`)
- **Warm & Slightly Dusty (`30 °C`, `5%` dust) `full`:** **`71.68` `[C]`** — the practical stock-`RS120`-radiator ceiling; all fans at `100%` cannot clear `CPU 90 °C` on the combined-load stages (`94.8–95.2 °C`), so `80` requires a cooling-hardware change
- Full CFD and suite data: [results.md](../../testing/aerodeck-2.0.0/results.md)
- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)
- Pre-Windows BIOS curve: [bios-smart-fan-6.md](bios-smart-fan-6.md)
