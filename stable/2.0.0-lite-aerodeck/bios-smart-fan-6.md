# BIOS Smart Fan 6 Curves for `2.0.0-lite-aerodeck`

**2.0.0-lite-aerodeck · GIGABYTE X870M AORUS ELITE WIFI7 (Smart Fan 6) · Lian Li B4-mATX Vertical AeroDeck**

Enter these five 7-point curves in UEFI **Smart Fan 6** (`Del` during POST → `F6`) so motherboard fan control mirrors the compact 51-curve `2.0.0-lite-aerodeck` CPU curves from power-on until Windows launches Fan Control V287 ([fancontrol-b4-matx.json](fancontrol-b4-matx.json)). Pair with the separate GPU curve in [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md).

> **Scope note:** Smart Fan 6 cannot read AMD Adrenalin GPU, NVMe SSD, or DDR5 DIMM sensors, nor match Fan Control's `6 s` `ResponseTimeUp` burst filter. Keep Fan Control V287 enabled at Windows startup so GPU and post-load recovery curves take over after login. Compared to [2.0.0-aerodeck](../2.0.0-aerodeck/bios-smart-fan-6.md), Lite steps `control/0` (`+1%` at `62–71 °C`) and `control/1` (`60→10% / 63→20%`) slightly earlier to offset Lite's omitted SSD/DIMM sub-curves.

## Global Smart Fan 6 Settings (All 5 Active Headers)

| Smart Fan 6 Option | Setting | Why |
|---|---|---|
| **Fan Speed Control** | `Manual` | Enables the 7-point `(°C, PWM %)` table |
| **Fan Control Use Temperature Input** | `CPU` | Matches `2.0.0-lite-aerodeck` CPU-tracked curves |
| **Fan Control Mode** | `PWM` | Never use `DC` — `DC` drops `12 V` supply and risks stalling the pump or low-duty PWM fans |
| **Fan Stop** | `Disabled` | Never enable `Fan Stop` — `Corsair RS120` stops below `20%`, `B4 slim` stops below `10%`, and the `Nautilus 360 RS` pump must circulate continuously |
| **Temperature Interval** | `3` *(or `5`)* | Smooths transient Ryzen `9800X3D` startup spikes; raise to `5` if boot spikes still chatter |

## Header Identification (Match by Live RPM)

Physical motherboard silkscreen labels (`CPU_FAN`, `CPU_OPT`, `SYS_FAN1–3`, `FAN4_PUMP`) are not recorded in [case.md](../../beta/0.1.0-beta.1/case.md). In Smart Fan 6, verify which header corresponds to each `/lpc/it8696e/control/*` bank using fixed `50%` / `100%` test duties against the installed calibration:

| Software Channel | Hardware Bank | Floor PWM / RPM | `50%` RPM | `100%` RPM | How to Confirm in Smart Fan 6 |
|---|---|---:|---:|---:|---|
| `control/0` | Side Radiator (`3 × Corsair RS120`) | `20%` / `424` | `1,047` | `2,090` | `~1,047 RPM` at `50%`; stops below `20%` |
| `control/1` | Back Exhaust (`2 × Lian Li B4 Stock Slim`) | `10%` / `277` | `1,256` | `2,009` | `~1,256 RPM` at `50%`; stops below `10%` |
| `control/2` | Inner Front Intake (`3 × ARCTIC P12 Pro Reverse`) | `5%` / `500` *(10%: 594)* | `1,668` | `3,013` | `~3,013 RPM` max; confirm inner front tray visually at `20%` vs `control/3` |
| `control/3` | Vertical AeroDeck (`3 × ARCTIC P12 Pro PST CO`) | `8%` / `630` *(10%: 607)* | `1,672` | `3,000` | `~3,000 RPM` max; visible outer front face when stepped at `20%` vs `control/2` |
| `control/4` | AIO Pump (`Corsair Nautilus 360 RS`) | `0%` / `1,554` *(1%: 1,574)* | `2,377` | `3,184` | Always `≥ 1,554 RPM` at `0%`, `~3,184 RPM` at `100%` |

*(Unassigned `/lpc/it8696e/control/5` has no fan connected.)*

---

## 7-Point Smart Fan 6 Curves (`°C → PWM %`)

### Side Radiator — `control/0` (`3 × Corsair RS120`)

Derived from `RS120 radiator intake · CPU` (`0.27%` RMS error across `25–87 °C`; drops flat `(25, 20)` prefix because Smart Fan 6 holds `P1` below `57 °C` with `Fan Stop = Disabled`, and drops collinear `(79, 62)`).

| Point | CPU °C | PWM % | Est. RPM |
|---|---:|---:|---:|
| P1 | 57 | 20 | 424 |
| P2 | 62 | 36 | 756 |
| P3 | 71 | 39 | 819 |
| P4 | 75 | 52 | 1,088 |
| P5 | 83 | 73 | 1,523 |
| P6 | 87 | 76 | 1,587 |
| P7 | 88 | 100 | 2,090 |

> **If BIOS caps `P1` below `57 °C`:** Use `(30, 20), (57, 20), (62, 36), (71, 39), (75, 52), (87, 76), (88, 100)`.

### Back Exhaust — `control/1` (`2 × Lian Li B4 Stock 120 × 15 mm Slim`)

Derived from Lite `B4 top exhaust · CPU` (`0.56%` max deviation across `25–95 °C`; drops flat `(25, 10)` prefix and `(83, 25)` midpoint).

| Point | CPU °C | PWM % | Est. RPM |
|---|---:|---:|---:|
| P1 | 60 | 10 | 277 |
| P2 | 63 | 20 | 577 |
| P3 | 72 | 22 | 630 |
| P4 | 78 | 25 | 709 |
| P5 | 87 | 26 | 735 |
| P6 | 90 | 28 | 787 |
| P7 | 95 | 36 | 978 |

> **If BIOS caps `P1` below `60 °C`:** Use `(30, 10), (60, 10), (63, 20), (78, 25), (87, 26), (90, 28), (95, 36)`.

### Inner Front Intake — `control/2` (`3 × ARCTIC P12 Pro Reverse`)

Derived from `P12 Pro Reverse bottom intake · CPU assist`, padded along the `5%` plateau to fill all 7 Smart Fan 6 nodes.

| Point | CPU °C | PWM % | Est. RPM |
|---|---:|---:|---:|
| P1 | 25 | 5 | 500 |
| P2 | 50 | 5 | 500 |
| P3 | 75 | 5 | 500 |
| P4 | 91 | 5 | 500 |
| P5 | 94 | 10 | 594 |
| P6 | 97 | 14 | 702 |
| P7 | 100 | 14 | 702 |

### Vertical AeroDeck Intake — `control/3` (`3 × ARCTIC P12 Pro PST CO`)

Derived from `Vertical AeroDeck intake · CPU assist`, keeping outer `control/3` strictly ahead of inner `control/2` at every temperature (`8%` / `630 RPM` modeled idle floor; `14–20%` vs `10–14%` above `90 °C`).

| Point | CPU °C | PWM % | Est. RPM |
|---|---:|---:|---:|
| P1 | 25 | 8 | 630 |
| P2 | 50 | 8 | 630 |
| P3 | 75 | 8 | 630 |
| P4 | 90 | 8 | 630 |
| P5 | 93 | 14 | 718 |
| P6 | 96 | 20 | 884 |
| P7 | 100 | 20 | 884 |

### AIO Pump — `control/4` (`Corsair Nautilus 360 RS`)

Derived from `Nautilus pump · CPU boost`, holding `0%` (`1,554 RPM` continuous quiet flow) through `73 °C` and ramping smoothly to `100%` (`3,184 RPM`) by `78 °C`.

| Point | CPU °C | PWM % | Est. RPM |
|---|---:|---:|---:|
| P1 | 25 | 0 | 1,554 |
| P2 | 50 | 0 | 1,554 |
| P3 | 65 | 0 | 1,554 |
| P4 | 73 | 0 | 1,554 |
| P5 | 78 | 100 | 3,184 |
| P6 | 90 | 100 | 3,184 |
| P7 | 100 | 100 | 3,184 |

---

## If Smart Fan 6 Clamps Minimum PWM% Higher

When `Fan Stop = Disabled`, some GIGABYTE BIOS revisions raise the lowest editable PWM% on certain headers:

- **Pump (`control/4`) rejects `0%`:** Set `P1–P4` to `1%` (`1,574 RPM`) or the lowest accepted integer while leaving `P5–P7` at `100%`.
- **Series intakes (`control/2` / `control/3`) clamp at `20%`:** Never run both at `20% / 20%` (`864` vs `884 RPM` causes acoustic beat hum). Keep `control/2` (`Inner Front`) at **`20%`** (`864 RPM`) across `25–100 °C` and set `control/3` (`Vertical AeroDeck`) to **`25%`** (`~1,015 RPM`, **`+151 RPM` lead**) across `25–100 °C`.
- **Back exhaust (`control/1`) clamps above `10%`:** Use the lowest accepted integer on `P1` (`60 °C`, e.g., `20%` / `577 RPM`), then `63→20`, `72→22`, `78→25`, `87→26`, `90→28`, `95→36%` until Fan Control takes over.

See [2.0.0-aerodeck BIOS guide](../2.0.0-aerodeck/bios-smart-fan-6.md) for the full 83-curve release.
