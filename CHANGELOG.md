# Changelog

## 3.0.0 - extreme lite · 2026-12-22

- Released [`stable/3.0.0-extreme-lite`](stable/3.0.0-extreme-lite/README.md) (`20` V289 curves, `stable300ExtremeLite`), compressing `3.0.0 - extreme` from `54` curves down to **`20`** using native FanControl primitives and cleaning `CustomSensors` down to **`Mix/Overall Temperature (Avg)`** only (removing all 7 `Offset/*` monitoring cards, `DIMM Average`, and `Hottest Temperature`).
- Preserves all 5 sensor-loss fallback guards (`CPU`, `GPU All`, `GPU Hotspot`, `SSD`, `DIMM`) and matches/exceeds `3.0.0 - extreme` on the 41-stage `30 °C / 5% dust` FDS Leaderboard (**`80.18 [A]`** vs `80.16 [A]`, `0.00 s` over-target, `0.00 s` unsafe fallback, `1` RPM reversal, `0 RPM` 32 °C burst waste).

## 3.0.0 - extreme · 2026-12-17

- Released [`stable/3.0.0-extreme`](stable/3.0.0-extreme/README.md) (`54` V289 curves, `stable300Extreme`) fixing all `2.8.0 - extreme` benchmark regressions: pre-cooled `P12 Pro PST` radiator mid-band (`16–28%` at `64–78 °C`), smoothed `89.5–95 °C` high-temp guard (`hystDown: 1.2 °C`), raised `radMinPercent` to `8%` (eliminating `dust-ingress`), re-staged `radSsd` (`52–69.5 °C`) & `topSsd` (`58–70 °C`), and preserved `100%` full-RPM saturation across all 5 controllable banks within `COOLING_TARGETS`.
- Lifted the 41-stage `30 °C / 5% dust` `full` suite score from `79.57 [A]` (`2.8.0 - extreme`) to **`80.16 [A]`** (`0.00 s` over-target, beating `2.7.0 - extreme`'s `80.14 [A]`) and **`82.13 [A]`** at `25 °C / 0% dust` (`1080p Games` `85.41 [S]` / `86.46 [S]`, `8h 1080p Marathon` `84.39 [S]` / `85.43 [S]`).
- Documented the physical & mathematical ceiling proof in [`limitation.md`](limitation.md) showing why `85.0+` on the `30 °C / 5% dust` 41-stage `full` suite is unreachable via fan curves alone (`83.82` unphysical hybrid bound; `81.05` steady-state oracle).

## 2.8.0 - extreme · 2026-12-17

- Released [`stable/2.8.0-extreme`](stable/2.8.0-extreme/README.md) (`54` V289 curves, `stable280Extreme`) completing **ARCTIC P12 Pro PST 120mm PWM** integration on `control/0`: removed all remaining `RS120` naming, populated the 12-point `600–3,000 RPM` calibration table, unlocked `100%` full-RPM endpoints on all 5 controllable banks (including `Nautilus pump` `3,184 RPM`), and enforced every website `COOLING_TARGETS` ceiling (`CPU <= 95 °C`, `GPU Hotspot <= 110 °C`, `GPU Edge <= 83 °C`, `GPU VRAM <= 92 °C`, `SSD <= 70 °C`, `DIMM <= 85 °C`).
- Added modular 2-curve CPU-loss radiator fallback (`Radiator · CPU fallback duty` at `60%` + `Radiator · CPU telemetry fallback` Mix Min), lifting Stage 31 (`Fail sensor · CPU lost`) by `+1.90 pts` vs `2.7.0-extreme` and raising the 41-stage `30 °C / 5% dust` FDS score from `78.56` (`2.7.0-extreme-p12-pro-pst`) to **`79.63 [A]`** (`0.0 s` over-target).
- Generated complete per-fan (`fans/*.md`, 8 files) and per-curve (`curves/*.md`, 56 files) documentation under `stable/2.8.0-extreme/`.

## 2.2.0-gen2-opt · 2026-12-09

- Eliminated `fan-hunting` (`4` reversals on Stage 7, `3` on Stage 12) and `25 °C` `fan-backflow`, cut `30 °C / 5%` dust ingress (`39.978 mg -> 34.2 mg`), lowered mean power (`8.98 W -> 7.31 W`, `37.7 J/J`), and removed negative/inverted `environment.mjs` shifts.
- On the calibrated 41-stage `full` suite (`DIE_TEMP_CALIBRATION_C = -2`), `2.0.2-gen2-opt` now beats `2.0.0-aerodeck` on both unmodified raw score (`76.14 [A]` vs `76.05 [A]`) and Noise-Free PFPS (`82.14` vs `82.00`) at `30 °C / 5%` dust while holding `B4 top <= 26%`.

## 2.0.2-gen2-opt acoustic re-calibration · 2026-12-09

- Re-tuned `2.0.2-gen2-opt` to raise the unmodified benchmark score while keeping the dust-first / noise-free-PFPS gates: SSD heat shifted from the loud AeroDeck/Bottom banks to the filtered `RS120` side intake and `B4` top exhaust, warm/fouling 4K radiator-hotspot overdrive pulled in, and `30 °C` positive pressure held via environment compensation (front SSD room `0.85`, top-GPU room `−1.5`, dust-inverted GPU-hotspot room `1.6/1.2` with dust `−16/−14`) instead of brute-force duty.
- Current 41-stage results: `25 °C / 0%` raw **`79.80 [A]`** / NF **`84.72`** (vs aerodeck `79.93` / `84.63`), `30 °C / 5%` raw `72.66 [C]` / NF **`78.68`** (vs `73.16` / `78.61`). Beats the benchmark-history high (`79.22`) by `0.58`; the remaining `0.13` head-to-head at 25 °C (`0.50` at 30 °C) is the spec's `B4 top <= 26%` dust ceiling (aerodeck runs `30–34%` top exhaust in the idle/marathon SSD stages). All pressure, 128-fault, burst, and airflow gates green.

## 2.0.2-gen2-opt · 2026-12-08

- Added consolidated **Layout A** noise-free PFPS release [`stable/2.0.2-gen2-opt`](stable/2.0.2-gen2-opt/README.md) (`50` V287 curves vs `83` in `2.0.0-aerodeck`, `-39.8%` curve count) keeping all 7 thermal sensors active (CPU, GPU edge/hotspot/VRAM across radiator & both front intake banks, SSD, DIMM 1 & DIMM 3) and all `128` telemetry-loss fault masks safe via shared fallback buses.
- Replaced trigger recovery curves with hysteresis-only cooldown (`0.01 °C` CPU / `0.02 °C` coolant parity) and tuned dual-slope radiator control (`6 s` burst-immune plateau + `0 s` `85–91 °C` high-temp guard), strictly beating `2.0.0-aerodeck` & `2.0.2-lite-aerodeck` on noise-free PFPS at both `25 °C / 0%` (`84.75` vs `84.63`/`82.35`, `8.6 s` Stage 29 vs `9.3 s`/`834.0 s`, `negPa = 0.00`) and `30 °C / 5%` (`78.70` vs `78.61`/`77.27`, `negPa = 0.00`).
- Added standalone GPU-proxy Gigabyte Smart Fan 6 BIOS fallback curves ([`bios-smart-fan-6.md`](stable/2.0.2-gen2-opt/bios-smart-fan-6.md)), registered `stable202Gen2Opt` in `/api/profiles` and `ENVIRONMENT_CURVE_SHIFTS`, and added full CFD/fault/burst regression tests in `src/lib/physics/stable-release.test.ts`.

## 2.0.2-lite-aerodeck · 2026-12-04

Added [2.0.2-lite-aerodeck](stable/2.0.2-lite-aerodeck/fancontrol-b4-matx.json) (`51` curves) combining `2.0.0-lite-aerodeck`'s stock-radiator Vertical AeroDeck chassis/radiator calibration with [`1.7.0-lite-aerodeck`](stable/1.7.0-lite-aerodeck/fancontrol-b4-matx.json)'s **`75%–100%`** (`61–70 °C`) AIO pump curve (`MinimumPercent: 75`, `Nautilus pump · constant floor` `75%`, `Nautilus pump · CPU boost` `25→75, 61→75, 70→100`, and `1.7.0` pump environmental shift `{ room: 0.45, dust: 4.0 }` in [`environment.mjs`](stable/2.0.2-lite-aerodeck/environment.mjs)), plus companion [Smart Fan 6 BIOS curves](stable/2.0.2-lite-aerodeck/bios-smart-fan-6.md). Achieves `25 °C` `full` **`77.99 [A]`**, `30 °C / 0%` **`71.06 [C]`**, `30 °C / 5%` **`70.70 [C]`**, and passes the `32 °C` CPU-burst gate.

## 2.0.0-aerodeck & 2.0.0-lite-aerodeck · 2026-12-02

Refined the **B4-mATX Vertical AeroDeck** stock-radiator calibration (`3 × Corsair RS120` radiator, `3 × ARCTIC P12 Pro PST CO` inside the Vertical AeroDeck, `3 × ARCTIC P12 Pro Reverse` inner front, and the **stock `2 × Lian Li B4 120 × 15 mm slim` top/back exhaust fans**) in [2.0.0-aerodeck](stable/2.0.0-aerodeck/fancontrol-b4-matx.json) (`83` curves) and [2.0.0-lite-aerodeck](stable/2.0.0-lite-aerodeck/fancontrol-b4-matx.json) (`51` curves), pushing **`2.0.0-aerodeck`** to **`71.68 [C]`** / **`71.49 [C]`** (lite) at `30 °C / 5%` dust and **`79.35 [A]`** / **`78.95 [A]`** (`80.01`–`85.17` across standard/sustained/gaming suites) at `25 °C`. The `30 °C / 5%` diagnostic is radiator-capacity limited — an all-fans-`100%` oracle still holds `CPU 94.8–95.2 °C` on the combined-load stages (`90 °C` target), so `80` is unreachable on the stock `RS120` radiator; the practical ceiling is `~71.7–72.8` (evidence in [results.md](testing/aerodeck-2.0.0/results.md)).

### Highlights
- **Stock Top-Exhaust Fan Model (`lianLiB4StockSlim`):** Both profiles now model the two stock Lian Li `120 × 15 mm` slim back/top exhaust fans from the installed PWM→RPM calibration (`277 RPM` at `10%` … `2,009 RPM` at `100%`, stops below `10%`) and Lian Li's published `64.2 CFM` / `2.4 mmH₂O` endpoints, replacing the never-installed `ARCTIC P12 Slim PWM PST` assumption. Exhaust floors stay at `10%` (`277 RPM`) and the control/sensor labels now read `Lian Li B4 Stock Slim Fans`.
- **Removed `28%` Floor Pinning & Tamed Exhaust Scream:** Lowered `radGpuEdge` / `radGpuVram` / `radDimm` floors from `28%` to `20%`, capped `topCpu` (`≤ 36%`), `topHarshFilter` (`≤ 22%`), `topSimCpu`/`topSimGpu` (`≤ 24%`), and `Exhaust · CPU high-temperature hold` (`28%`), keeping warm/dusty combined noise at `~42–43 dBA` peak while preserving `30 °C` `standard`/`stress`/`environment` efficiency.
- **High-Threshold Pump Floor (`0%` up to `65.5 °C`, Boost `65.5–71.0 °C`) & Burst Immunity:** Keeps `Nautilus pump` idle at `1,554 RPM` through desktop, `valorant`, `dota2`, `gaming`, and `gaming4k` loads (`acousticPower` up to `66.29` / `66.85` vs `58.25` / `58.42` in `1.1.5`) while holding `32 °C` CPU burst deltas to `5.5 RPM` / `0.0 RPM` and tightening `radHarshFilter` (`87.8–89.2 °C`, `room: 1.05, dust: 14.0`).
- **Series GPU Fallback Separation (`50% / 45% / 45%`) & Lead Floor (`8%` vs `5%`):** Leads inner `P12 Pro Reverse` (`500 RPM`) with outer `P12 Pro PST CO` (`630 RPM`, `+130` to `+482 RPM` lead) and separates GPU fallback duties (`1,720 RPM` AeroDeck `50%` vs `1,538 RPM` bottom `45%` + `45%` top, `98% / 50%` CPU loss) to clear series-fan beat penalties.
- **`25 °C` & `30 °C` Results:** `25 °C` `full` **`79.35 / 78.95 [A]`** (`standard 80.03`, `sustained 79.84`, `gaming1080p 85.17`, `gamingMarathon 80.75`, `gamingMarathon1080p 83.81`, `9.3 s` over target, `30.1 / 42.1 dBA`) and `30 °C / 5%` dust `full` **`71.68 / 71.49 [C]`** (`30 °C` clean `71.98 / 71.90`, up from the saved pre-stock-fan reference `71.81 / 71.69`). [Benchmark report](testing/aerodeck-2.0.0/results.md)

## 1.7.0-aerodeck & 1.7.0-lite-aerodeck · 2026-12-01

Refined the swapped-radiator AeroDeck calibration (`ARCTIC P12 Pro PST CO` on side 360 mm radiator, `Corsair RS120` on Vertical AeroDeck) in [1.7.0-aerodeck](stable/1.7.0-aerodeck/fancontrol-b4-matx.json) (`79` curves) and [1.7.0-lite-aerodeck](stable/1.7.0-lite-aerodeck/fancontrol-b4-matx.json) (`45` curves), clearing **70.0+** across the `30 °C` 36-stage full diagnostic and every `25 °C` focused suite.

### Highlights
- **Three-Zone `P12 Pro PST CO` Radiator Knee:** Runs `650–1,040 RPM` during desktop/gaming, holds `1,550–2,170 RPM` (`< 39.5 dBA`) through `85.5 °C` to clear `1.5.0`'s `critical:high-noise` on `standard` (`78.91` / `79.06` `[A]`), and opens `2,888–3,000 RPM` above `87.2 °C` for `30 °C` 142 W CPU and combined loads.
- **Lower Series Intake Floors (`27%` RS120 → `6%` P12 Pro Reverse):** Leads inner `P12 Pro Reverse` (`519 RPM`) with outer `Corsair RS120` (`563 RPM`, `+44` to `+245 RPM`) while staying safely above `RS120`'s `20%` spin limit.
- **≥ 70 Benchmark Sweep:** Achieves **`70.27`** (`1.7.0-aerodeck`, `33.9 dBA` mean) and **`70.39`** (`1.7.0-lite-aerodeck`) on the `30 °C` (`5%` dust) full suite (`+10.56` / `+10.61` over `1.1.5`), `84.01 [S]` (`gaming1080p`), `81.09` / `81.08 [A]` (`gamingMarathon1080p`, `0` findings), `70.10` / `70.14 [B]` (`environment`, `0.00 s` over-target), and `70.84` / `71.03 [B]` (`stress`).

## 1.5.0-aerodeck & 1.5.0-lite-aerodeck · 2026-12-01

Introduced the zero-cost owned-fan swap (`3 × ARCTIC P12 Pro PST CO` moved to `control/0` radiator, `3 × Corsair RS120` moved to `control/3` Vertical AeroDeck) in [1.5.0-aerodeck](stable/1.5.0-aerodeck/fancontrol-b4-matx.json) (`79` curves) and [1.5.0-lite-aerodeck](stable/1.5.0-lite-aerodeck/fancontrol-b4-matx.json) (`45` curves) after proving `Corsair RS120` on the radiator physically floors at `91.11 °C` on `142 W` CPU at `30 °C`.

### Highlights
- **Owned-Fan Static-Pressure Upgrade (`6.9 mmH₂O` Rad):** Recalibrated all radiator sub-curves (`10%` floor, `100%` CPU telemetry fallback, `24%` / `45 s` cooldown recovery) and kept `Corsair RS120` (`32%`, `670 RPM`) leading `P12 Pro Reverse` (`8%`, `556 RPM`) by `+114` to `+379 RPM`.
- **≥ 65 Milestone Exceeded (`~70` Achieved):** Lifted `30 °C` (`5%` dust) full benchmark scores from `59.71 / 59.78` (`1.1.5`) to **`70.00`** (`1.5.0-aerodeck`) and **`69.98`** (`1.5.0-lite-aerodeck`), raised `environment` (`25 °C`) from `61.71 [D]` to **`69.16–69.17 [B]`** (`0.00 s` over-target), and earned `gaming1080p` Grade **`S` (`84.03`)** plus `#1` on `gamingMarathon` (`77.63`).

## 1.1.5-aerodeck (Stable AeroDeck) & 1.1.5-lite-aerodeck (Stable Lite AeroDeck) · 2026-12-01

Calibrated the **B4-mATX Vertical AeroDeck** 3D/CFD alignment and dual-stage series intake coordination between the outer `3 × ARCTIC P12 Pro PST CO` (`control/3`) and inner `3 × ARCTIC P12 Pro Reverse` (`control/2`), releasing [1.1.5-aerodeck](stable/1.1.5-aerodeck/fancontrol-b4-matx.json) (79 curves) and [1.1.5-lite-aerodeck](stable/1.1.5-lite-aerodeck/fancontrol-b4-matx.json) (45 curves).

### Highlights
- **3D/CFD Vertical AeroDeck Alignment:** Mounted the modeled AeroDeck shell (`387.6 mm` scaled from `407 mm`) top-flush at `y = 12.381..400 mm` with unscaled `3 × 120 mm` fans staggered `+32.381 mm` above the inner bottom intake (`[77.381, 197.381, 317.381] mm`), relocated roof I/O at `377.381..400 mm`, porous upper front inner mesh above `y = 345 mm` in `cfdSolver.ts`, and aligned `TemperatureProbe.tsx` sensor coordinates.
- **`ARCTIC P12 Pro Reverse` Hardware Model (`fanHardware.ts`):** Added `arcticP12ProReverse` (`500–3,000 RPM`, `4.5 mmH₂O`, `73 CFM`, `0.40 A`) so FanControl and CFD simulations compute accurate series RPM/flow physics for both intake stages.
- **Series RPM Lead & Dust Compensation:** Kept `aerodeck` leading `bottom` by `+139 RPM` at idle/1080p (`733` vs `594 RPM`) through `+228..+245 RPM` at gaming/4K/combined (`856–930` vs `611–702 RPM`), with stronger upstream environmental compensation (`room: 0.30, dust: 5.5` on GPU curves) and flat CPU assist below `87 °C` to prevent radiator back-pressure.
- **Zero-Warning Lite 1080p Marathon:** Gentle `RS120` (`61.5 °C → 42%`) and back-exhaust (`64 °C → 19%`) mid-band airflow in `1.1.5-lite-aerodeck` cut `gamingMarathon1080p` SSD peak from `62.1 °C` (`warn:low-margin`) to `60.8 °C` (`0` findings), while beating `1.1.0-aerodeck` across `standard`, `gamingMarathon`, `gamingMarathon1080p`, `environment`, and `stress` (promoting Lite to Grade `A` `74.04` in `stress`).

## 1.1.0-aerodeck (Stable AeroDeck) & 1.1.0-lite-aerodeck (Stable Lite AeroDeck) · 2026-12-01

- Graduated the Lian Li Vertical Mode + Vertical AeroDeck profiles into [`stable/1.1.0-aerodeck/`](stable/1.1.0-aerodeck/README.md) (`79` curves) and [`stable/1.1.0-lite-aerodeck/`](stable/1.1.0-lite-aerodeck/README.md) (`45` curves), explicitly marked as AeroDeck releases (`stable110Aerodeck` / `stable110LiteAerodeck`, `layout: "verticalAerodeck"`).
- Places `3 × ARCTIC P12 Pro PST CO` on the outer Vertical AeroDeck (`control/3`, `6.9 mmH₂O`, `10%` floor), keeping `3 × ARCTIC P12 Pro Reverse` (`control/2`) in series, `2 × ARCTIC P12 Slim PWM PST` (`control/1`) on back exhaust, and `3 × Corsair RS120` (`control/0`) on the side radiator.
- Registered both AeroDeck profiles under **Stable releases** in [`BenchmarkDialog.tsx`](src/components/BenchmarkDialog.tsx) (separating canonical `stable` hardware builds from `test-profiles/` **Fan swaps**) and added dedicated [`environment.mjs`](stable/1.1.0-aerodeck/environment.mjs) compensation curves. [Benchmark report](testing/aerodeck-vertical/results.md)

## 1.1.0 (Stable) & 1.1.0-lite (Stable Lite)

- Added an RS120 radiator recovery curve to both profiles. It activates at 75 °C CPU temperature with a 40% minimum radiator duty and releases after 60 seconds at or below 60 °C. See the [71-curve stable release](stable/1.1.0/README.md) and [39-curve lite release](stable/1.1.0-lite/README.md).

[Compare 1.0.0 (Stable) & 1.0.0-lite (Stable Lite) results](testing/1.0.0/results.md)

[Compare beta.3 across the 35 °C full suite and room warming](testing/0.1.0-beta.3/results.md)

[Compare beta.2 under changing room temperature and dust](testing/0.1.0-beta.2/results.md)

[Compare beta, alpha, and baseline profiles by workload](beta/0.1.0-beta.1/README.md#3d-cfd-benchmark-summary-9-stages--290-simulated-seconds)

## 1.0.0 (Stable) & 1.0.0-lite (Stable Lite) · 2026-11-26

- Graduated `0.1.0-beta.3` into [`stable/1.0.0/`](stable/1.0.0/README.md) (`70` curves) and created compact [`stable/1.0.0-lite/`](stable/1.0.0-lite/README.md) (`38` curves, removing redundant trigger holds, simultaneous-load sub-mixes, and duplicate fallback flat/wrapper curves while preserving all `128` telemetry-loss protections).
- Eliminated the remaining Stage 7 & Stage 8 reversals (`rev = 0` across all 14 stages), reduced GPU/top noise, kept Stage 6 dust-free, tightened high-load radiator protection (`upDelay = 0` at `74.5 °C`) and early `54 °C → 100%` pump ramp, ranking **#1 (`Stable`: `91.05 s`, `366.4 °C·s`, `39.16 / 43.68 dBA`, `0.312 mg`, `rev = 0`)** and **#2 (`Stable Lite`: `91.05 s`, `366.5 °C·s`, `39.13 / 43.68 dBA`, `0.312 mg`, `rev = 0`)** ahead of all `Beta.3` and earlier profiles across all 12 profiles in [`results.md`](results.md), and lifting `Room warming` to `65.31` / `11.63 s` overrun.
- Paired both stable profiles with explicit RX 9070 GRE AMD Adrenalin GPU curves (`ADRENALIN_GPU_CURVE.stable` / `stableLite`, [`rx-9070-gre-adrenalin.md`](stable/1.0.0/rx-9070-gre-adrenalin.md), [`rx-9070-gre-adrenalin.csv`](stable/1.0.0/rx-9070-gre-adrenalin.csv)) and set `Stable` as the default workbench profile with a **Compare stable** shortcut and **Stable releases** category in [`BenchmarkDialog.tsx`](src/components/BenchmarkDialog.tsx).

## 0.1.0-beta.3 · 2026-11-26

- Fixed every `0.1.0-beta.2` controller pathology revealed in [`results.md`](results.md): eliminated `burst-overreaction` (`+660 -> +21 RPM`), `idle-fallback-leak`, `dust-ingress`, and `fan-hunting` (`6 -> 2` reversals), cutting detected findings from `8` to `4` across the 35 °C / 10% dust 14-stage suite while ranking **#1** across all 9 profiles (`50.27` vs Beta.2 `47.43`, `39.42 / 43.74 dBA` vs `41.56 / 46.61 dBA`, `0.326 mg` vs `0.398 mg`, `91.46 s` vs `93.04 s` over target) and **#1** in `Room warming and dust` (`63.11` / `13.33 s` overrun vs Beta.2 `52.45` / `25.69 s` and Amateur `46.58` / `18.97 s`). [Beta.3 profile and setup](beta/0.1.0-beta.3/README.md) · [Benchmark report](testing/0.1.0-beta.3/results.md)
- Added buffered CPU desktop plateaus + pre-cooling environmental shifts ([`beta/0.1.0-beta.3/environment.mjs`](beta/0.1.0-beta.3/environment.mjs)), positive-pressure `RS120 >= Top` floors (`28% / 18% / 20% / 75%`), dedicated `Exhaust · CPU high-temperature hold` (`60%`), faster `2–3 s` cooldown release with asymmetric deceleration (`6 / 13 / 11 %/s`), smooth GPU hysteresis (`0.2 °C / 0 s`), and raised `Radiator · CPU telemetry fallback duty` (`70% -> 100%`).
- Made `0.1.0-beta.3` (`beta3`) the default workbench profile, added Beta.3 to `/api/profiles` and `Compare betas`, and removed UI finding truncation (`badFindings.slice(0, 5)` and `issues.slice(0, 4)`) so all detected issues and results of all profiles render completely.

## 0.1.0-beta.2 · 2026-11-26

- Added room and dust compensation to the radiator, bottom intake, and pump curves. Rebalanced the GPU airflow between the side and bottom intakes and advanced the radiator's fast CPU response. [Beta.2 profile and setup](beta/0.1.0-beta.2/README.md)
- Made beta.2 the default workbench profile. The **Room warming and dust** benchmark shows the applied room temperature and dust level for each stage and includes a **Compare betas** shortcut.

## 0.1.0-beta.1 (profile alpha) · 2026-11-25

- Promoted `profile alpha` to the first release candidate at [beta/0.1.0-beta.1/fancontrol-b4-matx.json](beta/0.1.0-beta.1/fancontrol-b4-matx.json) with full hardware/curve documentation in [beta/0.1.0-beta.1/README.md](beta/0.1.0-beta.1/README.md) and a synchronized root Fan Control profile at [profile alpha.json](profile%20alpha.json).
- Tuned against the 3D incompressible Eulerian CFD model to resolve floor desk-gap / magnetic-filter starvation under GPU heat (holding bottom P12 Pro Reverse fans at `18%` on idle/CPU while applying firmer static pressure for GPU workloads), add active low-duty top exhaust (`28–30.5%`) and RS120 filtered intake (`28–29%`) at warm idle/light desktop when GPU/PSU sit in Zero RPM, add `Top exhaust · simultaneous CPU and GPU load` (`Mix(Min)`), ramp the Nautilus pump earlier (`72→81°C`), tighten the CPU latch (`88°C / 83.5°C / 12 s`), keep `<= 3 s` CPU bursts silent (`4 s` filter up to `86°C`), and protect against clogged filters / warm rooms (`1 s` guard above `86.4°C`).
- Ranked **#1** in the 9-stage 290 s 3D CFD nominal benchmark (`54.6` mean score, `0.00 s` over targets, `19.3 J/J`) and highest mean score in the harsh stress sweep (`30°C` ambient, `5 mm` desk gap, `1.8×` filter drag, `1.5×` hose obstruction: `50.3` score, `14.1 J/J`), alongside V286 `FanControl.Library.dll` native checks and offline invariant tests in [testing/0.1.0-beta.1/results.md](testing/0.1.0-beta.1/results.md).
- Updated the Next.js 3D CFD workbench ([FanControlWorkbench.tsx](src/components/FanControlWorkbench.tsx)) and `/api/profiles` ([route.ts](src/app/api/profiles/route.ts)) to load `0.1.0-beta.1 (profile alpha)` from `beta/`, scan deeper documentation folders (`maxDepth = 5`), and auto-detect Fan Control V286 JSON profiles on disk.

## 0.1.0-alpha.4 · 2026-11-25

- Updated the [standalone 3D layout &amp; air simulator](layout.html) (plus [testing/0.1.0-alpha.4/layout.html](testing/0.1.0-alpha.4/layout.html)) to match verified physical geometry: 27 mm ARCTIC P12 Pro Reverse bottom intakes pushed together touching (`-15..345 mm` with 15 mm rear overhang) over the floor magnetic filter, SP850 V2 SFX PSU oriented `63.5 × 100 × 125 mm` with top AC exhaust and bottom modular cables, aftermarket `360 × 120 mm` external side filter over the RS120 intake, left-facing (`-X`) Nautilus 360 RS pump fittings feeding the vertically stacked S-fold hoses, interactive airflow bottleneck reasoning/fixes, and a reduced-order 3D air particle simulator.
- Added [0.1.0-alpha.4](alpha/0.1.0-alpha.4/README.md) based on `main.json`: extended idle/burst thermal cushions (`59–60°C` CPU, `53°C` SSD, `76°C` pump), restrained bottom 27 mm and top 15 mm slim fans at light-to-mid loads while letting the 3 × RS120 radiator carry sustained CPU load through the external side filter, and increased combined-load top exhaust lead.
- Passed all 9 [simulator & coupled airflow sensitivity checks](testing/0.1.0-alpha.4/simulation.md), 25 [V286 native engine checkpoints](testing/0.1.0-alpha.4/native-audit.txt), and live ADLX validation for the [RX 9070 GRE Adrenalin curve](alpha/0.1.0-alpha.4/rx-9070-gre-adrenalin.md). Prepared elevated `StartupCheck`, `Balance`, `Compare` (including heavy CPU & combined loads), and `GamingLog` runners in [testing/0.1.0-alpha.4/live.ps1](testing/0.1.0-alpha.4/live.ps1).

## 0.1.0-alpha.3 · 2026-11-25

- Added the [B4-mATX profile](alpha/0.1.0-alpha.3/README.md) based on `main.json` for the stock Corsair radiator fans and Lian Li exhaust, with ARCTIC bottom intake.
- Checked installed fan duty and tach response, tested telemetry fault and temperature-guard behavior, and added a [rotatable airflow diagram](testing/0.1.0-alpha.3/layout.html) and separate fan and sensor notes.
- Verified lower case-fan RPM at live idle and during a paired GPU workload. Both profiles peaked at 77°C GPU hotspot. [Paired test data](testing/0.1.0-alpha.3/comparison.md)
- Validated the [separate RX 9070 GRE Adrenalin curve](alpha/0.1.0-alpha.3/rx-9070-gre-adrenalin.md) with the installed driver. [Verification results](testing/0.1.0-alpha.3/results.md)

## 0.1.0-alpha.2 · 2026-11-25

- Added the [Fan Control profile for the ARCTIC fan swap](alpha/0.1.0-alpha.2/fancontrol-arctic.json) with P12 Slim PWM PST top exhaust and P12 Pro PST CO radiator intake curves.
- Passed 28 [offline simulation checks](testing/0.1.0-alpha.2/results.md) covering idle, gaming, sustained loads, startup, and sensor-loss response. Installed-fan calibration and closed-case testing are pending.

## 0.1.0-alpha.1 · 2026-11-25

- Added the [RX 9070 GRE curve for manual entry in AMD Adrenalin](alpha/0.1.0-alpha.1/rx-9070-gre-adrenalin.md), tuned around the existing bottom intake and top exhaust curves that respond to GPU temperatures.
- Verified all five points against the installed AMD driver’s fan-curve validator. Gaming thermals and acoustics are pending.

## Version folders

| Folder | Contents |
| --- | --- |
| `alpha/` | New curves and tuning iterations, such as `0.1.0-alpha.1`. |
| `testing/` | Results labeled with the profile version tested. |
| `beta/` | Release candidates with initial gaming results, such as `0.1.0-beta.1`. |
| `stable/` | Profiles confirmed in regular use, such as `0.1.0`. |
