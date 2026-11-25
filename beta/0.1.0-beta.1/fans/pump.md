# Nautilus 360 RS pump

The **Corsair Nautilus 360 RS** block-mounted pump uses `/lpc/it8696e/control/4` and `/lpc/it8696e/fan/4` (`1 A` max rated draw on a `2 A` board header). Live calibration measured `2,744 RPM` at `75%`, `2,824 RPM` at `80%`, `2,922 RPM` at `85%`, `3,027 RPM` at `90%`, and `3,154–3,184 RPM` at `100%`. [Corsair Nautilus 360 RS](https://www.corsair.com/p/cpu-coolers/cw-9060090-ww/nautilus-360-rs-liquid-cpu-cooler-black-cw-9060090-ww)

In CFD sensitivity analysis, ramping the pump from `75%` to `100%` costs only `+1.56 W` while lowering sustained 9800X3D temperature by `~1.3°C`. `0.1.0-beta.1` (`profile alpha`) holds `75%` (`~2,744 RPM`) through desktop use and light gaming (`≤72°C` CPU), then ramps smoothly across `72–81°C` so sustained renders and combined loads receive full coolant flow earlier than `0.1.0-alpha.4`.

| CPU Tctl/Tdie °C | 25–72 | 75.5 | 78.5 | 81 and above |
|---|---:|---:|---:|---:|
| Normal pump duty % | 75 | 88 | 97 | 100 |

- **Filtering & slew:** `2 s` rise delay, `13 s` fall delay, `1.0°C` / `1.5°C` hysteresis, downward slew `3%/update`.
- **Protection:** `88°C` immediate pump hold (`83°C` / `24 s`) + shared `88°C` CPU emergency hold (`83.5°C` / `12 s`), and `100%` on missing/zero CPU telemetry. See [pump tachometer](../sensors/pump-rpm.md).
