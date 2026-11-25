# AIO pump tachometer

`/lpc/it8696e/fan/4` is the Nautilus pump feedback. The reporting speed was about 2,744 RPM at 75%, 2,824 RPM at 80%, 2,922 RPM at 85%, and 3,154–3,184 RPM near 100%. The live test harness aborts its load below 1,500 RPM. The profile's pump control itself uses CPU temperature and a continuous duty floor. Check tach and CPU response together when diagnosing the pump. [Pump curve](../fans/pump.md) · [Calibration](../../../testing/0.1.0-alpha.3/calibration.md)
