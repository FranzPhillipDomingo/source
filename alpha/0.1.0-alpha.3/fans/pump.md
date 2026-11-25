# Nautilus 360 RS pump

The block-mounted pump uses `/lpc/it8696e/control/4` and its own tach channel. Corsair specifies a 4-pin PWM connection to a dedicated AIO pump header when available and lists a maximum electrical draw of 1 A for the pump. The header label on the board is a separate physical check. [Corsair wiring and power ratings](https://www.corsair.com/fr/en/explorer/diy-builder/cpu-coolers/nautilus-360-rs/) · [GIGABYTE Smart Fan 6](https://www.gigabyte.com/Motherboard/X870M-AORUS-ELITE-WIFI7)

| CPU temperature °C | 25–74 | 80 | 85 | 88 and above |
|---|---:|---:|---:|---:|
| Normal pump duty % | 75 | 79 | 90 | 100 |

The 75% floor was inherited from `main.json` and measured about 2,744 RPM. Corsair's general AIO guidance emphasizes fixed moderate pump speed with radiator speed under thermal control. This profile holds the low pump duty through ordinary CPU excursions, then adds flow on sustained hot CPU operation. A separate trigger requests 100% at 88°C and holds until 83°C for 24 seconds. CPU telemetry loss also requests 100%. A 36-second normal downswing delay and one duty point per update on descent limit audible pump changes. [Corsair pump-versus-fan measurements](https://www.corsair.com/ca/en/explorer/diy-builder/cpu-coolers/pump-speed-vs-fan-speed-which-makes-the-biggest-difference-for-aio-performance/)

The pump has a continuous minimum and fan stop is disabled. The [pump tachometer](../sensors/pump-rpm.md) captures the sweep and how to recognize a failed reading.
