# ARCTIC fan swap simulation

**0.1.0-alpha.2 · 2026-11-25 · 28 offline checks passed**

The candidate is a Fan Control profile for two top exhaust P12 Slim PWM PST fans and three side intake P12 Pro PST CO fans on the Nautilus 360 RS. It uses the existing two PWM headers and RPM sensor pairings. [Candidate profile](../../alpha/0.1.0-alpha.2/fancontrol-arctic.json) · [Rollback profile](../../main.json)

## Starting settings

| Group | Minimum PWM | Start boost | Maximum PWM |
| --- | ---: | ---: | ---: |
| Side radiator, P12 Pro PST CO | 16% | 24% | 100% |
| Top exhaust, P12 Slim PWM PST | 34% | 42% | 100% |

Both groups run continuously at idle. The radiator curve uses low duty for desktop use and ordinary gaming, then increases with sustained CPU heat. The top exhaust increases with CPU, GPU, SSD, or RAM heat, whichever calls for the most airflow. The profile requests a one-time start boost from a stopped state. Calibration for the two groups is ready for fresh readings after installation. [Fan Control documentation](https://getfancontrol.com/docs/)

ARCTIC specifies a dual ball bearing, 600–3,000 RPM, 0 RPM below 5% PWM, and 0.33 A for the **P12 Pro PST CO** (ACFAN00312A). The **P12 Slim PWM PST** is rated for 200–2,100 RPM, 0 RPM below 9% PWM, and 0.12 A. The rated totals of 0.99 A on the radiator header and 0.24 A on the top header are within the X870M AORUS ELITE WIFI7's 2 A per-header rating. [CO spec sheet](https://www.arctic.de/media/3b/d7/96/1753262526/Spec_Sheet_P12_Pro_PST_CO_EN.pdf) · [Slim spec sheet](https://www.arctic.de/media/2b/83/fd/1690274238/Spec_Sheet_P12_Slim_PWM_PST_EN.pdf) · [GIGABYTE Smart Fan 6 specifications](https://www.gigabyte.com/Motherboard/X870M-AORUS-ELITE-WIFI7)

## Simulated workload results

PWM is the settled command. Each RPM value is for one fan. The Slim column shows the interpolated speed range from the bench pressure sweep. [ARCTIC Pro Series 12 V PWM data linked by the CO manual](https://support.arctic.de/products/p12-pro-pst-co/techdocs/P12%20Pro%20Series_PWMcurve.pdf) · [Cybenetics P12 Slim test data, section E](https://www.cybenetics.com/evaluations/fans/148/)

| Temperature scenario | Side PWM | Side RPM estimate | Top PWM | Top RPM bench range |
| --- | ---: | ---: | ---: | ---: |
| Idle, CPU 45°C | 16% | 800 | 34% | 730–880 |
| Desktop work, CPU 56°C | 19% | 870 | 39.6% | 830–1,020 |
| Gaming, CPU 66°C and GPU hotspot 82°C | 26.3% | 1,070 | 71.1% | 1,260–1,670 |
| GPU-heavy gaming, GPU hotspot 91°C and VRAM 86°C | 25% | 1,030 | 87% | 1,430–1,940 |
| CPU render, CPU 84°C | 59% | 1,950 | 87.3% | 1,430–1,950 |
| Combined load, CPU 88°C and GPU hotspot 93°C | 75% | 2,380 | 94% | 1,490–2,050 |
| SSD transfer, SSD 60°C | 20.3% | 910 | 79.2% | 1,360–1,820 |
| RAM load, DIMM 3 at 66°C | 16% | 800 | 85% | 1,410–1,910 |

In the gaming sample, the radiator moves from 45.9% on the old fans to 26.3% on the COs while the estimated speed rises from about 960 to 1,070 RPM. At the 84°C CPU sample, 59% on the COs is about 1,950 RPM versus about 1,880 RPM at 90% on the old fans. The baseline estimates come from the original profile's calibration. [Rollback profile](../../main.json)

## Protection and response checks

- At 91°C CPU, the radiator, top exhaust, and pump reach 100% in the model. The high-temperature trigger keeps them there during a rebound to 88°C and allows them to ramp down after cooling.
- At 83°C GPU edge, 97°C GPU hotspot, or 92°C VRAM, the top exhaust reaches 100%. The bottom intake reaches 100% at 83°C edge, 97°C hotspot, or 94°C VRAM.
- CPU telemetry loss commands 65% radiator, 55% exhaust, and 85% pump. Single or total GPU telemetry loss commands 50% top and bottom. The top requests 60% for SSD loss and 55% for loss of either DIMM reading.
- At startup the model applies the start boosts before settling to the idle floors. A single simulated tick at 76°C CPU leaves idle duty steady. Sustained heat, cooldown, and telemetry recovery exercise the configured response times.

Run the [simulation](simulate.mjs) from the workspace root with Node.js. It checks the saved JSON and compares both profiles on the same temperature inputs.

    node testing/0.1.0-alpha.2/simulate.mjs

The simulator uses one-second model ticks and counts consecutive readings for the response delays. It treats a missing reading as an unavailable curve output and follows the fallback mix in the saved profile. RPM comes from published bench data and interpolation. Actual Fan Control timing, installed start duty, airflow, temperatures, and sound depend on the PC and need a post-swap run. [Fan Control curve rules](https://getfancontrol.com/docs/)

## After the swap

Load the alpha profile and calibrate the two new groups in Fan Control. Verify every fan starts from a stop and record each header's idle RPM. The header reads RPM from the first fan in a PST chain, so check the other fans visually. Use a closed-case idle check, sustained CPU run, and usual game to confirm noise and temperatures before promoting the profile. [ARCTIC PST setup guide](https://support.arctic.de/p12-slim-pwm-pst)
