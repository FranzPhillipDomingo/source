# Installed fan calibration

Fan Control V286 was running on the Ryzen 7 9800X3D and X870M AORUS ELITE WIFI7. The test used temporary fixed-duty profiles and read the live duty, RPM, and all seven temperature cards. Software control IDs matched the four expected channels, and the [active main.json](../../main.json) configuration was restored after the sweep. The saved workspace copy and the active Downloads copy were verified to differ only in the saved primary UI color before the run.

The table uses the last read of each short setting. RPM can drift while a fan coasts or accelerates. The [CSV](calibration.csv) retains each earlier reading and all temperatures.

| Side / top / bottom / pump PWM % | Side RPM | Top RPM | Bottom RPM | Pump RPM |
|---|---:|---:|---:|---:|
| 30 / 27 / 21 / 75 | 627 | 771 | 877 | 2,744 |
| 20 / 20 / 15 / 75 | 425 | 584 | 712 | 2,744 |
| 24 / 24 / 18 / 80 | 507 | 689 | 812 | 2,824 |
| 28 / 28 / 21 / 85 | 581 | 791 | 891 | 2,922 |
| 40 / 40 / 35 / 90 | 841 | 1,077 | 1,316 | 3,027 |
| 60 / 60 / 50 / 95 | 1,255 | 1,452 | 1,709 | 3,125 |
| 80 / 80 / 70 / 100 | 1,671 | 1,758 | 2,250 | 3,184 |
| 100 / 100 / 100 / 100 | 2,096 | 2,015 | 2,860 | 3,154 |

## Restart trials

- **Radiator.** The first off window followed the maximum-speed sweep and did not capture a zero reading before the next profile. The second trial reported zero and recovered at 24%.
- **Top.** Both trials reported zero while transitioning to the new duty, then recovered at 24%.
- **Bottom.** Both trials reported zero and then recovered at 18%. The final readings in those short windows overshot the settled 18% sweep value. Profile switches include a hardware and telemetry handoff.
- **Pump.** The sweep covered 75–100% and the pump remained above 2,700 RPM. Pump stop was outside the test.

The profile uses 24/24/18% from startup. The running floors sit above the 20/20/15% live points. The first comparison showed V286's Start % could stop all three fans when it exceeded their idle duties and Stop % was zero. The final profile uses the calibrated continuous floors with both fields set to zero, matching the fixed-duty calibration setup. Daisy-chained groups return one tach value per header. The sweep measured neither each fan individually nor cold-boot behavior. [Calibration runner](live.ps1) · [Run log](calibration-status.txt) · [Startup cutoff trace](startup-cutoff.csv)
