# 1.7.0-aerodeck & 1.7.0-lite-aerodeck High-Headroom Evaluation Results (Target ≥ 70)

## Scope & Architecture

`1.7.0-aerodeck` (`79` curves) and `1.7.0-lite-aerodeck` (`45` curves) retain the owned-hardware radiator/AeroDeck swap introduced in `1.5.0` (**zero new fans required**):
- **Side 360 mm Radiator (`control/0`, `fan/0`):** `3 × ARCTIC P12 Pro PST CO` (`600–3,000 RPM`, `6.9 mmH₂O`, `0.33 A`)
- **Back Exhaust (`control/1`, `fan/1`):** `2 × ARCTIC P12 Slim PWM PST` (`200–2,100 RPM`, `1.33 mmH₂O`, `0.12 A`)
- **Inner Front Intake (`control/2`, `fan/2`):** `3 × ARCTIC P12 Pro Reverse` (`500–3,000 RPM`, `4.5 mmH₂O`, `0.40 A`)
- **Outer Vertical AeroDeck (`control/3`, `fan/3`):** `3 × Corsair RS120` (`425–2,096 RPM`, `4.15 mmH₂O`, `0.40 A`)

### Key Refinements over `1.5.0`
1. **Three-Zone Radiator Pressure Knee:** Lowers idle/light/gaming radiator speed to `10–24%` (`650–1,040 RPM`), holds `44–67%` (`1,550–2,170 RPM`, `< 39.5 dBA`) through `85.5 °C` CPU to clear `critical:high-noise` on `25 °C` `standard` (`78.91` / `79.06` `[A]`), and snaps to `95–100%` (`2,888–3,000 RPM`) above `87.2 °C` for `30 °C` 142 W CPU and combined torture workloads.
2. **Lower Series Floors (`27%` RS120 → `6%` P12 Pro Reverse):** Safely above `Corsair RS120`'s `20%` spin floor (`563 RPM`) while leading inner `P12 Pro Reverse` (`519 RPM`) by `+44 RPM` at idle through `+245 RPM` at 4K (`831` vs `586 RPM`) with positive GPU plenum pressure (`0.20–0.69 Pa`).
3. **Surgical Thermal + Environmental Calibration:** Trims warm-room/dust radiator shifts (`room: 0.28, dust: 5.2` on CPU; `room: 0.20, dust: 4.2` on GPU assists), quiets `post-load recovery` to `20%` (`30 s` hold), and cuts `30 °C` `full` mean noise to `33.9–34.0 dBA` (`1.0 dBA` quieter than `1.1.5-aerodeck`, `+10.5` points higher overall).

## Steady-State Series Coordination (28s Equilibration, 25 °C Room)

Command: `npx vitest run --config testing/aerodeck-1.7.0/vitest.eval.config.ts`

| Workload | Profile | CPU (°C) | HS (°C) | Noise (dBA) | Plenum (Pa) | Rad RPM | Bot RPM | AD RPM | Lead (AD−Bot) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `idle` (22W / 18W) | `1.7.0-aerodeck` | 53.9 | 29.2 | 26.1 | 0.69 | 676 | 519 | 563 | **`+44`** |
| `light` (48W / 45W) | `1.7.0-aerodeck` | 60.0 | 35.4 | 26.6 | 0.48 | 788 | 519 | 563 | **`+44`** |
| `valorant` (55W / 75W) | `1.7.0-aerodeck` | 58.4 | 42.2 | 26.4 | 0.45 | 739 | 519 | 563 | **`+44`** |
| `dota2` (65W / 110W) | `1.7.0-aerodeck` | 60.5 | 50.2 | 26.7 | 0.46 | 797 | 519 | 563 | **`+44`** |
| `tarkov` (80W / 165W) | `1.7.0-aerodeck` | 63.4 | 60.1 | 28.5 | 0.20 | 890 | 519 | 563 | **`+44`** |
| `gaming` (76W / 235W) | `1.7.0-aerodeck` | 62.7 | 72.9 | 29.7 | 0.27 | 863 | 519 | 681 | **`+162`** |
| `gaming4k` (72W / 270W) | `1.7.0-aerodeck` | 61.9 | 78.9 | 32.1 | 0.38 | 837 | 586 | 831 | **`+245`** |
| `combined` (138W / 255W) | `1.7.0-aerodeck` | 83.7 | 76.6 | 39.1 | 0.49 | 2025 | 558 | 772 | **`+214`** |

## Full Benchmark (`30 °C` Room, `5%` Dust — 36 Stages)

| Profile | Score | Grade | Over-Target | Thermal | Soak | Acoustic | Airflow | Stability | Fault Res | Dust Res | Mean dBA | CPU / HS / SSD Max |
|---|---:|:---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `1.1.5-aerodeck` (baseline report) | 59.71 | F | 350.4 s | 64.2 | 89.0 | 51.9 | 97.8 | 96.2 | 52.8 | 22.8 | 34.9 | 95.2 / 88.4 / 60.4 °C |
| **`1.7.0-aerodeck`** | **70.27** | F | **61.4 s** | 66.3 | 88.9 | 51.4 | 98.2 | 96.1 | 55.0 | **25.0** | **33.9** | 94.1 / 88.3 / 60.1 °C |
| **`1.7.0-lite-aerodeck`** | **70.39** | F | **58.7 s** | 66.4 | 89.2 | 51.0 | 98.1 | 96.3 | 55.7 | **25.2** | 34.0 | 94.1 / 88.3 / 61.6 °C |

## Focused Suite Benchmarks (`25 °C` Room — Every Suite ≥ 70.0)

| Suite | `1.7.0-aerodeck` | `1.7.0-lite-aerodeck` | `1.5.0-aerodeck` | `1.1.5-aerodeck` | Key Highlights |
|---|---|---|---|---|---|
| `standard` | **78.91** `[A]` | **79.06** `[A]` `#1` | 76.64 `[A]` | 78.63 `[A]` | Clears `1.5.0`'s `critical:high-noise` (`35.5–35.6` vs `39.0 dBA`) |
| `gaming1080p` | **84.01** `[S]` | **83.90** `[A]` | 84.03 `[S]` | 83.95 `[A]` | Grade **S**, `27.7 dBA` quiet (`Acu 73.7`) |
| `gamingMarathon` | **76.30** `[A]` | **77.06** `[A]` | 77.28 `[A]` | 76.14 `[A]` | `31.9–32.3 dBA` vs `32.9 dBA` on `1.1.5` |
| `gamingMarathon1080p` | **81.09** `[A]` | **81.08** `[A]` | 81.09 `[A]` | 81.26 `[A]` | **`0` findings** on both; Lite `SSDmax 59.7 °C` |
| `environment` | **70.10** `[B]` | **70.14** `[B]` `#1` | 69.16 `[B]` | 61.71 `[D]` | `+8.4` over `1.1.5`, `0.00 s` over-target (`89.2–89.3` vs `90.3 °C`) |
| `stress` | **70.84** `[B]` | **71.03** `[B]` | 70.46 `[B]` | 73.92 `[B]` | `Stb 100.0`, `0.00 s` over-target, beats `1.5.0` |
