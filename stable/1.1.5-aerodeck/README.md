# 1.1.5-aerodeck (Stable AeroDeck Series-Intake Profile)

**Hardware Target:** Lian Li B4-mATX in **Vertical Orientation + Vertical AeroDeck** (`B4-1X` / `B4-1W`) + **RX 9070 GRE**

1.1.5-aerodeck updates [1.1.0-aerodeck](../1.1.0-aerodeck/fancontrol-b4-matx.json) with proper dual-stage series-intake coordination between the outer Vertical AeroDeck fans and the inner front GPU-facing intake bank, keeping the upstream AeroDeck bank ahead in RPM (`+139` to `+245 RPM`) across all operating states without over-pressurizing the side 360 mm RS120 radiator.

- **Side 360 mm AIO Intake (`control/0`):** `3 × CORSAIR RS120` + `Nautilus pump` (`75%` base, ramping smoothly to `100%` by `72 °C` CPU; `radCpu` `28%` floor, `radGpuHotspot` gentle GPU assist `[84, 56], [89, 66], [95, 80]`)
- **Back Exhaust (`control/1`):** `2 × ARCTIC P12 Slim PWM PST` (`13%` idle floor, dedicated CPU, GPU, SSD, and DIMM sub-curves)
- **Inner Front Intake (`control/2`):** `3 × ARCTIC P12 Pro Reverse` (`500–3,000 RPM`, `4.5 mmH₂O`, `0.40 A`) at a calibrated `10%` (`594 RPM`) downstream floor, staying flat below `87 °C` CPU so series intake never stalls RS120 exhaust flow
- **Outer Vertical AeroDeck Intake (`control/3` / `fan/3`):** `3 × ARCTIC P12 Pro PST CO` (`600–3,000 RPM`, `6.9 mmH₂O`, `0.33 A`) behind the magnetic PVC filter at `13%` (`733 RPM`, `+139 RPM` upstream lead at idle), strengthening warm-room and dust-fouling compensation (`room: 0.30, dust: 5.5`) so filter loading stays ahead of the inner stage (`+228` to `+245 RPM` under gaming/4K/combined load)

## Highlights (`79` curves, 2026-12-01 Benchmark)

- **Beats `1.1.0-aerodeck` across every evaluated benchmark suite:**
  - `standard`: **`78.63` [A]** vs `78.42` (`HSmax 83.4 vs 84.1 °C`, `Air 98.0 vs 96.9`)
  - `gaming1080p`: **`83.95` [A] #1** (`CPUmax 65.7 vs 66.0 °C`, `Air 99.3 vs 98.8`)
  - `gamingMarathon`: **`76.14` [A]** vs `75.91` (`HSmax 79.3 vs 79.8 °C`, `32.9 vs 33.2 dBA`)
  - `gamingMarathon1080p`: **`81.26` [A] #1** vs `81.03` (`0` warnings, `Air 98.7 vs 97.7`)
  - `environment`: **`61.71` [D] #1** vs `61.67` (`HSmax 86.9 vs 87.5 °C`, `Air 93.7 vs 91.8`)
  - `stress`: **`73.92` [B]** vs `73.82` (`HSmax 84.7 vs 85.4 °C`, `Air 97.1 vs 96.4`)
- Full CFD and suite data: [results.md](../../testing/aerodeck-1.1.5/results.md)
- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)
