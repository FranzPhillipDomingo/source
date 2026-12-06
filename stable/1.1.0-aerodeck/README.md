# 1.1.0-aerodeck (Stable AeroDeck) — Vertical Mode with ARCTIC P12 Pro PST CO on AeroDeck

This 79-curve Fan Control V286 profile graduates the Vertical AeroDeck build from [1.1.0](../1.1.0/README.md) into a dedicated **AeroDeck** stable release for Lian Li Vertical Mode (`52 mm` rear feet) with `3 × ARCTIC P12 Pro PST CO` mounted on the outer Vertical AeroDeck.

## Hardware Configuration (`verticalAerodeck`)

- **Outer Vertical AeroDeck (`control/3`, `fan/3`)**: `3 × ARCTIC P12 Pro PST CO` (`6.9 mmH₂O`, `5–100%`, `600–3,000 RPM`, `0.33 A` each / `0.99 A` total `< 2 A` header limit; `10%` idle floor).
- **Inner Front Intake (`control/2`)**: `3 × ARCTIC P12 Pro Reverse` (`4.5 mmH₂O`, `14%` idle floor) kept in series behind the AeroDeck plenum.
- **Back Exhaust (`control/1`)**: `2 × ARCTIC P12 Slim PWM PST` (`9–100%`, `200–2,100 RPM`, `0.12 A` each / `0.24 A` total; `12%` minimum / `13%` idle floor).
- **Side 360 mm Radiator (`control/0`)**: `3 × Corsair RS120` (`28%` idle floor, `40%` 60 s post-load recovery at `≥ 75 °C → ≤ 60 °C`).
- **AIO Pump (`control/4`)**: Nautilus 360 RS pump (`75%` up to `68 °C`, ramping to `100%` at `78 °C`).

## Verified Highlights ([Benchmark Report](../../testing/aerodeck-vertical/results.md))

- **Standard / 1080p / Stress**: Grade **A** (`78.50`) on `standard`, Grade **A** (`83.94`, `27.7 dBA`) on `gaming1080p`, and Grade **B** (`73.84`, `0.00 s` overrun) on `stress`, beating horizontal `1.1.0` across every focused suite.
- **8-Hour 1080p Marathon**: Rank **#1** (`81.17`) holding peak SSD temperature to `58.3 °C` with zero warnings and `12.951 mg` dust ingress.

## Files

- Import [fancontrol-b4-matx.json](fancontrol-b4-matx.json) in Fan Control V286.
- Hardware layout and fan overrides are declared in [fancontrol-b4-matx.hardware.json](fancontrol-b4-matx.hardware.json).
- Room-temperature and dust compensation helper: [environment.mjs](environment.mjs).
- Paired RX 9070 GRE Adrenalin GPU setup guide: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md) · [rx-9070-gre-adrenalin.csv](../1.0.0.2/rx-9070-gre-adrenalin.csv).
- See [1.1.0-lite-aerodeck](../1.1.0-lite-aerodeck/README.md) for the compact 45-curve lite release.
