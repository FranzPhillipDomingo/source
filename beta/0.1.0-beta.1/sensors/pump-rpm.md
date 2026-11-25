# AIO pump tachometer

`/lpc/it8696e/fan/4` is paired to `/lpc/it8696e/control/4` and reads the Corsair Nautilus 360 RS pump speed. Live fixed-duty calibration (`alpha.3`) measured `2,744 RPM` (75% floor), `2,824 RPM` (80%), `2,922 RPM` (85%), `3,027 RPM` (90%), `3,125 RPM` (95%), and `3,154–3,184 RPM` (100%). Live test harness stops immediately if pump tach drops below `1,500 RPM`. [Pump control](../fans/pump.md)
