# Control logic, protection, and ownership (`0.1.0-beta.1 · profile alpha`)

Each enabled Fan Control device (`Side Intake`, `Top Exhaust`, `Bottom Intake`, `AIO Pump`) uses a **Max (`SelectedMixFunction: 0`)** mix over single-sensor graphs, fast protection curves, simultaneous-load logic, high-temperature latch triggers, and telemetry-loss fallbacks. GPU fans remain independently controlled in AMD Software Adrenalin Edition, while Fan Control uses live GPU Edge, Hotspot, and VRAM temperatures to drive case airflow.

## Tuning strategy vs `0.1.0-alpha.4`, `0.1.0-alpha.3`, and `main.json`

`0.1.0-beta.1` (`profile alpha`) resolves four 3D-CFD-identified structural bottlenecks in `0.1.0-alpha.4`:

1. **Desk-gap & magnetic-filter floor intake control (bottom `18%` idle/CPU vs strong GPU pressure):** Because the `3 × 27 mm` ARCTIC P12 Pro Reverse fans draw through an `8 mm` desk gap + magnetic floor filter and draw up to `14.4 W` at full speed, spinning them up on pure-CPU or light desktop loads wastes fan power and pressurizes the lower plenum against the side radiator. `0.1.0-beta.1` holds bottom intake at its silent continuous floor (`18%` / `~812 RPM`) through idle, light work, and CPU-only loads up to `86°C` (`90→36%`), then applies assertive static pressure under GPU load (`71→46%`, `79→64%`, `88→84%` hotspot; `59.5→46%`, `69→71%` edge), dropping steady 1440p/4K GPU hotspot by **`2.6–3.7°C`** relative to `alpha.4`.
2. **Light-work and warm-idle top exhaust (solving Zero-RPM heat trap & hose shadow):** With both GPU and SP850 V2 PSU in Zero RPM at desktop/light load and the rear top 15 mm fan partially shadowed by the `-X` S-fold AIO hoses, `alpha.4` stayed flat at `24%` up to `60°C` CPU / `53°C` SSD. `0.1.0-beta.1` introduces gentle low-duty plateaus across warm idle and light desktop (`48→28%`, `55→30.5%` CPU; `47→28.5%`, `52→34%` SSD; `48→28%`, `53→33%` DIMM; `49→28%` Edge) while keeping a cold-idle floor of `24%` (`≤42°C`).
3. **External `360 × 120 mm` side filter + mesh + 20-FPI radiator static pressure + burst immunity:** Behind three stacked flow resistances, `RS120` side intake maintains cold idle (`24% ≤43°C`) and lifts warm-idle/light desktop flow (`49→28%`, `56→29%`) for fresh cool air over the `M2A_CPU` NVMe and `A2/B2` DDR5 sticks, then climbs strongly (`62→35%` to `87.5→100%`). A **`4 s` rise delay** (`1.0 / 1.5°C` hysteresis) keeps **`3 s` CPU bursts** (`78°C`) completely silent on case fans, paired with dedicated **`1 s` harsh-filter thermal protection** (`86.4→24%`, `87.2→92%` radiator / `88%` top, `87.6→100%`) so clogged filters or a `30°C` ambient soak scale within 1 second before reaching the `90°C` CPU thermal limit.
4. **Simultaneous CPU+GPU exhaust boost (`Mix(Min)`) + GPU compute/render pump curve:** Top exhaust restrains pure-CPU duty (`78→48%`, `83→56%`) to save acoustic overhead and mixes in `Top exhaust · simultaneous CPU and GPU load` (`SelectedMixFunction: 3` over CPU `69→0..88→95%` and GPU hotspot `67→0..92→95%`) when both components heat up together. Meanwhile the Nautilus pump stays at `75%` (`~2,744 RPM`) through desktop work (`≤72°C`) and ramps smoothly across `72–81°C` (`75.5→88%`, `81→100%`), reducing CPU package-to-coolant delta under sustained render/combined loads.

## High-temperature hold triggers

| Sensor | Trigger temperature °C | Release temperature °C | Release delay | Target devices at 100% |
|---|---:|---:|---:|---|
| CPU Tctl/Tdie | **88** | **83.5** | **12 s** | Side radiator, top exhaust, pump |
| CPU pump boost | 88 | 83 | 24 s | Pump |
| GPU edge | 83 | 77 | 16 s | Top exhaust, bottom intake |
| GPU hotspot | 97 | 90 | 18 s | Top exhaust, bottom intake |
| GPU VRAM | 92 | 87 | 20 s | Top exhaust, bottom intake |
| SSD (`M2A_CPU`) | 65 | 59 | 20 s | Top exhaust |
| Either DIMM (1 or 3) | 71 | 65 | 18 s | Top exhaust |

Tightening the CPU emergency latch from `90°C` / `85°C` / `22 s` (`alpha.4`) to `88°C` / `83.5°C` / `12 s` captures clogged-filter / `30°C`-ambient thermal soak earlier (`7°C` below `95°C` Tjmax) and releases faster once thermal load clears.

## Telemetry-loss fallbacks

Each sensor feeds a presence ramp (`0–4°C → 0`, `12–120°C → fallback`) subtracted (`SelectedMixFunction: 4`) from a constant duty block, then capped (`SelectedMixFunction: 3`) per control group:

| Missing or `≤ 4°C` reading | Added minimum floor |
|---|---|
| CPU Tctl/Tdie | 70% side radiator, 65% top exhaust, 100% pump |
| Any GPU channel (Edge, Hotspot, VRAM, or total ADLX loss) | 50% top exhaust, 50% bottom intake |
| Samsung 9100 PRO SSD | 47% top exhaust, 28% bottom intake |
| Either DIMM (1 or 3) | 34% top exhaust |
| All seven sensors unavailable | 70% side radiator, 65% top exhaust, 50% bottom intake, 100% pump |

`HWInfo` remains disabled in `Sensors.DisabledPlugins`; `StorageUpdateInterval` remains `00:00:05`; continuous startup/restart floors (`24 / 24 / 18 / 75%`) run with `SelectedStart = 0` and `SelectedStop = 0` and downward command slews of `4 / 4 / 5 / 3%` per update.
