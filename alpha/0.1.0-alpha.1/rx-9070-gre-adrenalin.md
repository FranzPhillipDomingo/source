# RX 9070 GRE 12 GB fan curve

**Version `0.1.0-alpha.1`** · AMD Software Adrenalin Edition · Quiet gaming with a steep ramp at high temperatures

In Adrenalin, open **Performance → Tuning → Global Tuning** and select the **RX 9070 GRE**. Select **Custom**, enable **Fan Tuning** and **Advanced Control**, then expand **Fine Tuning Controls**. Leave **Zero RPM** enabled and enter these five points. Click **Apply Changes**.

| Point | Temperature (°C) | Fan speed (PWM) |
| --- | ---: | ---: |
| P1 | 45 | 20% |
| P2 | 65 | 24% |
| P3 | 78 | 32% |
| P4 | 88 | 55% |
| P5 | 96 | 100% |

Zero RPM lets the driver stop the fans at idle. P1 sets the low end of the curve for when the fans are running. The installed driver reported a 20% minimum and accepted all five points in a dry validation. The curve still needs a gaming test on this PC. [AMD tuning controls](https://www.amd.com/en/resources/support-articles/faqs/DH3-020.html) · [AMD fan curve validation API](https://gpuopen.com/manuals/adlx/adlx-sdk-references/adlx-interfaces/gpu-tuning/iadlxmanualfantuning/isvalidfantuningstates/)

## Why these points suit this case

The three bottom Arctic P12 Pro Reverse fans feed the horizontal GPU directly. The existing Fan Control profile already asks those intakes for 45% at a 74°C GPU hotspot and 60% at 82°C. That lets the GPU’s own fans ramp gently through the high 70s. The GPU curve ramps harder above 88°C, alongside the top exhaust, which is the main case exhaust in this layout. Adrenalin drives the GPU fans and Fan Control uses the GPU readings for case airflow. [Fan Control profile](../../main.json) · [PC layout](../../accuratepc3dview.png)

## First gaming check and backup

Compare the stock curve and this curve in the same demanding game for 25–30 minutes each, with the case closed. Track **GPU Junction Temperature** (hotspot), VRAM temperature, GPU fan RPM, and audible fan cycling. Aim for a sustained hotspot around **80–85°C or lower** with steady fan noise. If the hotspot stays over **90°C** or VRAM keeps climbing past **92°C** after the fans ramp, switch back to your previous fan settings and record the result before retuning. Those figures are tuning targets for this setup. [AMD performance metrics](https://www.amd.com/en/resources/support-articles/faqs/DH3-038.html)

In Adrenalin’s **Tuning** tab, use **Export Profile** to save a copy of the applied settings next to this file for later restore. [AMD tuning profile backup](https://www.amd.com/en/resources/support-articles/faqs/DH3-020.html)
