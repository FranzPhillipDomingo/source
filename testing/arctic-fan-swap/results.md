# ARCTIC radiator and top exhaust swap

| Fan Control V286 profile | Base | Top exhaust | Side radiator intake |
| --- | --- | --- | --- |
| [1.1.0 ARCTIC swap](../../test-profiles/1.1.0-arctic/fancontrol-b4-matx.json) | [1.1.0](../../stable/1.1.0/fancontrol-b4-matx.json) | 2 × P12 Slim PWM PST | 3 × P12 Pro PST CO |
| [1.1.0-lite ARCTIC swap](../../test-profiles/1.1.0-lite-arctic/fancontrol-b4-matx.json) | [1.1.0-lite](../../stable/1.1.0-lite/fancontrol-b4-matx.json) | 2 × P12 Slim PWM PST | 3 × P12 Pro PST CO |

In the workbench, open **Benchmark → Compare fan swaps (4)**. Use **Clean thermal workloads** for desktop and gaming, or **Sustained thermal loads** for CPU-only and combined load followed by cooldown. The same stock and swap pairs can run against any of the existing suites.

## Manufacturer ratings

The airflow and pressure columns are separate endpoints. Actual radiator airflow depends on the combined filter, mesh and radiator resistance.

| Fan | Thickness | PWM speed range | Fan stop | Max free-air flow | Max static pressure | Rated current per fan |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [ARCTIC P12 Slim PWM PST](https://www.arctic.de/en/P12-Slim-PWM-PST/ACFAN00187A) | 15 mm | 200–2,100 RPM | Below 9% | 34.51 CFM | 1.33 mmH₂O | 0.12 A |
| [ARCTIC P12 Pro PST CO](https://www.arctic.de/en/P12-Pro-PST-CO/ACFAN00312A) | 25 mm | 600–3,000 RPM | Below 5% | 77 CFM | 6.9 mmH₂O | 0.33 A |
| [Corsair RS120, stock radiator](https://www.corsair.com/us/en/p/120mm-fans/co-9050188-ww/rs120-120mm-pwm-fan-co-9050188-ww) | 25 mm | 420–2,100 RPM (±10%) | Yes | 72.8 CFM | 4.15 mmH₂O | 0.40 A |

The simulator uses the current black Slim PWM PST ratings and samples the two new fans’ 12 V PWM and pressure–airflow charts. An older Arctic sheet for the Slim lists 41.1 CFM and 1.45 mmH₂O. The stock Lian Li top fans use the recorded tachometer calibration and the workbench’s estimated pressure–airflow curve. Acoustics use the existing RPM-based model and have no installed sound measurements for the replacements. [Slim pressure–airflow chart](https://support.arctic.de/products/p12-slim-pwm-pst/techdocs/P12%20slim%20PQ%20curve.pdf), [Slim 12 V PWM chart](https://support.arctic.de/products/p12-slim-pwm-pst/img/008_1600-2.jpg), [Pro CO datasheet and curves](https://www.arctic.de/media/3b/d7/96/1753262526/Spec_Sheet_P12_Pro_PST_CO_EN.pdf), [older Slim datasheet](https://www.arctic.de/media/57/d0/e2/1647521732/Spec_Sheet_P12_Slim_PWM_PST_EN_6years.pdf), [stock top RPM calibration](../../beta/0.1.0-beta.1/fans/top-exhaust.md)

## Fan curves

| Curve branch | Temperature → PWM |
| --- | --- |
| Side radiator · CPU | 25°C → 16%, 56°C → 16%, 62°C → 20%, 67°C → 34%, 72°C → 58%, 77°C → 77%, 79.5°C → 82% |
| Side radiator · fast thermal guard | 74.5°C → 16%, 75.5°C → 64%, 76.2°C → 82%, 78°C → 100% |
| Top exhaust · CPU | 25°C → 24%, 58°C → 24%, 66°C → 30%, 74°C → 42%, 81°C → 57%, 86°C → 68%, 89.5°C → 74% |
| Top exhaust · GPU hotspot | 68°C → 24%, 79°C → 29%, 87°C → 36.7%, 92°C → 48.9%, 94.5°C → 66.8%, 97°C → 85% |

Each header uses the highest applicable demand from its assigned mix. At 75°C CPU temperature, post-load recovery holds the radiator at a minimum of 24% PWM (about 1,020 RPM from Arctic’s chart). It releases after the CPU stays at or below 60°C for 60 seconds. On CPU telemetry loss, the radiator runs at 100%, the top requests at least 74%, and the pump runs at 100%.

The build copies each parent’s pump, bottom intake, GPU settings, sensor pairings, curve delays and fallback structure. It retunes the top and radiator graph duties and clears the replaced fans’ stored calibration. The profile keeps the underlying graph names used by the workbench’s inherited room and dust compensation.

## Benchmark results

All four profiles ran with the same simulated 32°C room, 5% filter dust and GPU Zero RPM setting. The sustained suite uses five minutes per stage. The 4K hotspot comes from the clean workload suite.

| Profile | CPU-only peak | CPU-only estimated mean noise | Combined CPU, final 10 s | Peak 4K GPU hotspot |
| --- | ---: | ---: | ---: | ---: |
| 1.1.0 stock | 93.1°C | 40.0 dBA | 91.5°C | 87.6°C |
| 1.1.0 ARCTIC | 92.0°C | 45.7 dBA | 90.4°C | 87.6°C |
| 1.1.0-lite stock | 93.1°C | 40.0 dBA | 91.5°C | 87.6°C |
| 1.1.0-lite ARCTIC | 92.0°C | 45.7 dBA | 90.4°C | 87.6°C |

Both ARCTIC profiles lowered peak CPU temperature by about 1.1°C while the benchmark’s 90°C CPU target was still exceeded under sustained load. Under CPU-only load, the Pro CO reached 3,000 RPM and increased modeled radiator airflow from about 119 to 152 CFM across the three fans on the full profile. The stress suite flagged zero seconds of unsafe sensor fallback or unplanned fan stall for either variant. [Sustained results](../../benchmark-history/2026-11-27T12-24-19-405Z_sustained.json), [clean workload results](../../benchmark-history/2026-11-27T12-21-38-170Z_standard.json), [sensor and dust stress results](../../benchmark-history/2026-11-27T12-21-15-814Z_stress.json)

On the full 1.1.0 profile, the individual changes were also simulated against the clean workload suite. The radiator-only change brought the CPU-compute peak from 92.71°C to 91.79°C. The top-only change reached 92.73°C. With the Slims alone, modeled top exhaust at the end of 4K gaming fell from 37.7 to 33.1 CFM, while peak GPU hotspot stayed around 87.6°C. [Individual fan-bank benchmark](../../benchmark-history/2026-11-27T12-29-07-442Z_standard.json)

**Swap the radiator fans first if sustained CPU cooling is the priority.** The Pro CO accounted for the modeled CPU gain. For a gaming-focused setup, the stock top fans already delivered comparable GPU temperatures and more modeled exhaust airflow. The acoustic tradeoff is worth checking in the closed case before deciding whether to keep the Pro COs.

Both imports passed an offline audit using the installed Fan Control V286 curve engine. The audit checked idle duty, recovery activation and hold, CPU sensor loss, and hot-load response with synthetic sensor readings.

## Physical A/B check

1. Record stock CPU temperature, GPU hotspot, and fan RPM after a sustained CPU workload and your usual game. Use the same room temperature, panels, filters and workload for the swap.
2. Keep the side as intake through the filter, mesh and radiator. Keep the tops as exhaust. The Pro CO has the same 25 mm thickness as the RS120, and the Slim has the same 15 mm thickness as the stock B4 top fan. Use the radiator’s mounting hardware for 25 mm fans. [B4-mATX fan dimensions](https://lian-li.com/product/b4-matx/)
3. With the new fans installed, load the corresponding Fan Control JSON and calibrate the radiator and top headers. Verify that all three radiator fans start at the 16% floor and both top fans start at 24%. Each PST chain reports the first fan’s tach signal. The rated loads are 0.99 A on the radiator header and 0.24 A on the top header, within the board’s 2 A per-header limit. [ARCTIC Pro CO manual](https://support.arctic.de/en/p12-pro-pst-co), [ARCTIC Slim manual](https://support.arctic.de/en/p12-slim-pwm-pst), [GIGABYTE motherboard manual, fan headers](https://download.gigabyte.com/FileList/Manual/mb_manual_x870m-a-elite-wf7-ice_1004_e.pdf)
4. Repeat the same CPU workload, game and cooldown. Compare temperatures above room temperature, and listen for fan tone or resonance at the same seating position.

## Rebuild or model another fan

Run `node testing/arctic-fan-swap/build-profiles.mjs` from the project root to regenerate the two variants from their stable profiles.

For a different fan, put a `<profile>.hardware.json` file next to the native `<profile>.json`. Its `fans` object can override `radiator`, `top` or `bottom` using a model from [fanHardware.ts](../../src/lib/fanHardware.ts) or inline specifications. An inline model uses `name`, `ratedCurrentA`, `rpmByPwm` pairs of PWM % and RPM up to 100%, and `pressureByCfm` pairs of CFM and mmH₂O from shutoff pressure to free flow. The first PWM point represents the minimum spinning duty. The layout uses the B4’s fixed bank sizes and mounting positions. An optional `baseProfileId` pairs the variant with its stock profile and inherits the base’s environment compensation and modeled GPU curve.
