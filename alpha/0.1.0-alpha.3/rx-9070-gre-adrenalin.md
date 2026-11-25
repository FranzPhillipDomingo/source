# RX 9070 GRE fan curve for AMD Adrenalin

Enter this curve in AMD Software separately from the motherboard profile. It is for the Gigabyte RX 9070 GRE's three WINDFORCE fans. The current driver readback matched the previous alpha.1 points. Both case-fan configurations peaked at 77°C hotspot in the GPU comparison with those points. The 78°C point therefore stays at 32%. Moving the 55% point to 87°C adds airflow above the measured range, and the curve reaches 100% at 96°C. [Live test](../../testing/0.1.0-alpha.3/results.md) · [Gigabyte cooler](https://www.gigabyte.com/Graphics-Card/GV-R907GREGAMING-OC-12GD) · [Previous curve](../0.1.0-alpha.1/rx-9070-gre-adrenalin.md)

| Point | Temperature °C | PWM % |
|---|---:|---:|
| P1 | 45 | 20 |
| P2 | 65 | 24 |
| P3 | 78 | 32 |
| P4 | 87 | 55 |
| P5 | 96 | 100 |

In Adrenalin, choose **Performance → Tuning → Global Tuning**, select the discrete RX 9070 GRE, and export the current tuning profile. Open **Custom → Fan Tuning → Advanced Control**, expand **Fine Tuning Controls**, leave **Zero RPM** enabled, enter the five points, and apply. Only the Fan Tuning controls are needed. Zero RPM can hold the GPU's fans stopped under light load. Once the firmware requests a start, the curve begins at the driver's 20% minimum. [AMD tuning and export guide](https://www.amd.com/en/resources/support-articles/faqs/DH3-020.html)

The installed driver accepted all five proposed points with `ADLX_OK` and error index `-1`. It reported 20–100% PWM and 25–100°C for curve editing in 1-unit steps. Validation populated detached point objects. The re-read of the active tuning curve matched its pre-test state. Its separate edge and hotspot telemetry ranges both reported 0–110°C. These are API ranges. GIGABYTE and AMD do not publish this SKU's exact VRAM limit on the product pages. [AMD validator](https://gpuopen.com/manuals/adlx/adlx-sdk-references/adlx-interfaces/gpu-tuning/iadlxmanualfantuning/isvalidfantuningstates/) · [Validation output](../../testing/0.1.0-alpha.3/adrenalin-validation.txt)

The revised curve has driver validation. Its effect on gaming temperatures, fan cycling, and noise still needs a paired gaming run. Use the exported Adrenalin profile to restore the previous GPU curve. The [CSV](rx-9070-gre-adrenalin.csv) is the point list for manual entry or the dry validator.
