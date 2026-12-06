# 1.1.5-lite-aerodeck (Stable Lite AeroDeck Series-Intake Profile)

**Hardware Target:** Lian Li B4-mATX in **Vertical Orientation + Vertical AeroDeck** (`B4-1X` / `B4-1W`) + **RX 9070 GRE**

1.1.5-lite-aerodeck brings the dual-stage `ARCTIC P12 Pro PST CO` (`control/3`) -> `ARCTIC P12 Pro Reverse` (`control/2`) series-intake coordination and `32.4 mm` staggered AeroDeck tuning to the compact **45-curve** Lite topology (omitting standalone SSD and DIMM sub-curves), while adding gentle RS120 (`61.5 °C → 42%`) and back-exhaust (`64 °C → 19%`) mid-band airflow to keep `M2A_CPU` SSD thermals clean over long 1080p sessions.

## Highlights (`45` curves, 2026-12-01 Benchmark)

- **Eliminates the `1.1.0-lite-aerodeck` 8h 1080p SSD low-margin warning:** `gamingMarathon1080p` peaks at **`60.8 °C` SSD** (`80.92` [A], **`0` findings**) vs `62.1 °C` (`warn:low-margin`) on `1.1.0-lite-aerodeck`.
- **Series RPM lead on every workload:** maintains `+139 RPM` at idle/light/1080p (`733` vs `594 RPM`) and `+228` to `+245 RPM` in gaming/4K/combined workloads (`930` vs `702 RPM` in 4K) with positive gpu-plenum pressure.
- **Top benchmark scores against `1.1.0-lite-aerodeck`:**
  - `standard`: **`78.66` [A] #1** vs `78.44`
  - `gamingMarathon`: **`76.50` [A] #1** vs `75.94` (`32.9 vs 33.2 dBA`)
  - `environment`: **`61.65` [D]** vs `61.59` (`HSmax 86.9 vs 87.5 °C`)
  - `stress`: **`74.04` [A] #1** (promoted from `[B]` `73.89`, `HSmax 84.7 vs 85.4 °C`)
- Full CFD and suite data: [results.md](../../testing/aerodeck-1.1.5/results.md)
- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)
