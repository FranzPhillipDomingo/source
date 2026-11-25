# Nautilus 360 RS pump

The **Corsair Nautilus 360 RS** block-mounted pump uses `/lpc/it8696e/control/4` and `/lpc/it8696e/fan/4` (`1 A` max rated draw on a `2 A` board header). Live calibration measured `2,744 RPM` at `75%`, `2,824 RPM` at `80%`, `2,922 RPM` at `85%`, `3,027 RPM` at `90%`, and `3,154–3,184 RPM` at `100%`. [Corsair Nautilus 360 RS](https://www.corsair.com/p/cpu-coolers/cw-9060090-ww/nautilus-360-rs-liquid-cpu-cooler-black-cw-9060090-ww)

Because `75%` (`2,744 RPM`) already delivers `~86%` of maximum speed silently, `0.1.0-alpha.4` holds `75%` steady up to **`76°C` CPU** (extended from `74°C` in `alpha.3` and `68°C` in `main.json`) so desktop use, bursts, and moderate gaming never cause audible pump speed shifts, then ramps smoothly under sustained hot CPU load.

| CPU Tctl/Tdie °C | 25–76 | 81 | 85 | 88 and above |
|---|---:|---:|---:|---:|
| Normal pump duty % | 75 | 82 | 91 | 100 |

- **Filtering & slew:** `7 s` rise delay, `36 s` fall delay, `1.0°C` hysteresis, downward slew `1%/update`.
- **Protection:** `88°C` immediate hold trigger (releases at `83°C` for `24 s`), `90°C` CPU hold trigger, and `100%` on missing/zero CPU telemetry. See [pump tachometer](../sensors/pump-rpm.md).
