# 2.0.0-lite-aerodeck (Stable Lite AeroDeck Profile)

**Hardware Target:** Lian Li B4-mATX in **Vertical Orientation + Vertical AeroDeck** (`B4-1X` / `B4-1W`) + **RX 9070 GRE**

2.0.0-lite-aerodeck brings the stock-radiator Vertical AeroDeck improvements from [2.0.0-aerodeck](../2.0.0-aerodeck/README.md) to the compact **51-curve** Lite topology (omitting standalone SSD and DIMM sub-curves), pairing `20%` RS120 mid-band cooling (`62.5 °C → 33%`, `67 °C → 41%`), a `0%` pump idle floor (`65.5–71.0 °C` boost, `0.0 RPM` max `32 °C` burst delta), calm `≤ 36%` `2 × Lian Li B4 stock 120 × 15 mm slim` exhaust limits (`10%` / `277 RPM` floor, published `64.2 CFM` / `2.4 mmH₂O` per fan), and an `8%` (`630 RPM`) AeroDeck vs `5%` (`500 RPM`) bottom lead (`+130` to `+482 RPM`) with aligned `98% / 50%` CPU and `50% / 45% / 45%` GPU telemetry fallbacks.

## Highlights (`51` curves, 2026-12-02 revised Benchmark)

- **Clean Room (`25 °C`, `0%` dust):**
  - `full`: **`78.95` `[A]`** (`Noise 30.1 / 42.1 dBA`, `acousticPower 66.85`)
  - `standard`: **`80.01`**, `sustained`: **`79.21`**, `gaming1080p`: **`84.88`**, `gamingMarathon`: **`80.05`**, `gamingMarathon1080p`: **`82.67`**, `environment`: **`71.07`**, `stress`: **`74.75`**
- **Warm (`30 °C`, `0%` dust) `full`:** **`71.90` `[C]`** vs the saved pre-stock-fan reference run `71.69` (`+0.21`)
- **Warm & Slightly Dusty (`30 °C`, `5%` dust) `full`:** **`71.49` `[C]`** — the practical stock-`RS120`-radiator ceiling (see [results.md](../../testing/aerodeck-2.0.0/results.md))
- Full CFD and suite data: [results.md](../../testing/aerodeck-2.0.0/results.md)
- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)
- Pre-Windows BIOS curve: [bios-smart-fan-6.md](bios-smart-fan-6.md)
