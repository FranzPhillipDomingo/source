# Control logic, protection, and ownership

Each enabled Fan Control device (`Side Intake`, `Top Exhaust`, `Bottom Intake`, `AIO Pump`) uses a **Max (`SelectedMixFunction: 0`)** mix over dedicated single-sensor graphs, high-temperature latch triggers, and telemetry-loss fallbacks. GPU fans remain independently controlled in AMD Software Adrenalin Edition, while Fan Control uses live GPU Edge, Hotspot, and VRAM temperatures to drive case airflow.

## Tuning strategy (`0.1.0-alpha.4` vs `0.1.0-alpha.3` and `main.json`)

1. **Silent idle & burst immunity:** Continuous startup floors (`24%` radiator, `24%` top, `18%` bottom, `75%` pump) run with `SelectedStart = 0` and `SelectedStop = 0`, avoiding V286's legacy `Start %` zero-coast stall. Normal CPU (`59–60°C` knee, `6 s` rise delay, `1.2°C` hysteresis), SSD (`53°C` knee), GPU (`50/61/58°C`), and DIMM (`50°C`) cushions prevent desktop/video tasks and short Ryzen boost bursts from revving fans, including in a `+3°C` warmer room.
2. **Restraining noisy groups first:** Because the 3,000-RPM bottom P12 Pro Reverse fans sit `~15 mm` under the GPU shroud (`1,316 RPM` at `35%`, `1,709 RPM` at `50%`) and the 15 mm top slim fans spin quickly at moderate duty (`1,077 RPM` at `40%`, `1,452 RPM` at `60%`), `0.1.0-alpha.4` keeps both groups restrained during normal gaming and moderate CPU load while shifting more CPU load onto the 3 × RS120 radiator fans (`46–73%` across `74–83°C` CPU) to overcome the external `360 × 120` filter + mesh + 20-FPI radiator resistance.
3. **Combined-load exhaust margin:** Under sustained hot GPU (`>78°C` hotspot / `>68°C` edge) or combined CPU+GPU load, top exhaust leads slightly ahead of bottom intake (`47%` vs `39%` at `81°C` hotspot; `61%` vs `51%` at `87°C` hotspot) so Screen Cooling + side radiator heat exits cleanly through the roof without pressurizing warm side-fin discharge back toward the board.

## High-temperature hold triggers

| Sensor | Trigger temperature °C | Release temperature °C | Release delay | Target devices at 100% |
|---|---:|---:|---:|---|
| CPU Tctl/Tdie | 90 | 85 | 22 s | Side radiator, top exhaust, pump |
| CPU pump boost | 88 | 83 | 24 s | Pump |
| GPU edge | 83 | 77 | 16 s | Top exhaust, bottom intake |
| GPU hotspot | 97 | 90 | 18 s | Top exhaust, bottom intake |
| GPU VRAM | 92 | 87 | 20 s | Top exhaust, bottom intake |
| SSD (`M2A_CPU`) | 65 | 59 | 20 s | Top exhaust |
| Either DIMM (1 or 3) | 71 | 65 | 18 s | Top exhaust |

CPU (`95°C` Tjmax) and Samsung 9100 PRO (`0–70°C` SMART operating range) triggers provide explicit headroom below manufacturer limits; GPU edge (`83°C`), hotspot (`97°C`), and VRAM (`92°C`) thresholds are conservative protective fan-control setpoints.

## Telemetry-loss fallbacks

Each sensor feeds a presence ramp (`0–4°C → 0`, `12–120°C → fallback`) subtracted (`SelectedMixFunction: 4`) from a constant duty block, then capped (`SelectedMixFunction: 3`) per control group:

| Missing or `≤ 4°C` reading | Added minimum floor |
|---|---|
| CPU Tctl/Tdie | 70% side radiator, 65% top exhaust, 100% pump |
| Any GPU channel (Edge, Hotspot, VRAM, or total ADLX loss) | 50% top exhaust, 50% bottom intake |
| Samsung 9100 PRO SSD | 47% top exhaust, 28% bottom intake |
| Either DIMM (1 or 3) | 34% top exhaust |
| All seven sensors unavailable | 70% side radiator, 65% top exhaust, 50% bottom intake, 100% pump |

Healthy sensors continue overriding any fallback when hotter. `HWInfo` plugin remains disabled in `Sensors.DisabledPlugins` to prevent startup initialization retries; `StorageUpdateInterval` is set to `00:00:05`.
