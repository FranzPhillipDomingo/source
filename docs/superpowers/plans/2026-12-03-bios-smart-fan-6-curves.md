# BIOS Smart Fan 6 Curves Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Document matching 7-point GIGABYTE Smart Fan 6 UEFI BIOS curves (Approach B: Direct 7-Point `2.0.0` CPU-Curve Mirror) for both `2.0.0-aerodeck` and `2.0.0-lite-aerodeck`, link them from both release READMEs, and verify curve accuracy and profile API compatibility.

**Architecture:** Create one standalone Smart Fan 6 guide (`bios-smart-fan-6.md`) inside each release folder (`stable/2.0.0-aerodeck/` and `stable/2.0.0-lite-aerodeck/`), mirroring the `rx-9070-gre-adrenalin.md` companion guide pattern. Each guide maps `/lpc/it8696e/control/0–4` to calibrated RPM signatures, specifies the exact 7 integer `(°C, PWM %)` coordinates derived from that release's `fancontrol-b4-matx.json`, includes Smart Fan 6 global settings (`PWM`, `CPU`, `Fan Stop = Disabled`, `Temperature Interval = 3–5`) plus `P1` and minimum-PWM clamp fallbacks, and links cleanly from `README.md`.

**Tech Stack:** Markdown companion guides, Node verification script against `fancontrol-b4-matx.json`, Vitest 5 (`npx vitest run`).

**Spec:** [2026-12-03-bios-smart-fan-6-curves-design.md](file:///C:/Users/Franz/Documents/fancontrol/source/docs/superpowers/specs/2026-12-03-bios-smart-fan-6-curves-design.md)

## Global Constraints

- Do not modify `profile-basic.json`, `src/` TypeScript files, `testing/aerodeck-2.0.0/build-profiles.mjs`, or either `fancontrol-b4-matx.json`.
- Target the **GIGABYTE X870M AORUS ELITE WIFI7** Smart Fan 6 UI: exactly **7 integer `(°C, PWM %)` points** (`P1..P7`), monotonically non-decreasing temperatures and duties.
- Preserve `2.0.0` calibrated spin floors: `20%` (`RS120` radiator, `424 RPM`), `10%` (`Lian Li B4 slim` exhaust, `277 RPM`), `5%` (`ARCTIC P12 Pro Reverse` inner intake, `500 RPM`), `8%` (`ARCTIC P12 Pro PST CO` Vertical AeroDeck, `630 RPM`), and `0%` (`Nautilus 360 RS` pump, `1,554 RPM`).
- Enforce `Control Mode = PWM`, `Temperature Input = CPU`, `Fan Stop = Disabled`, and `Temperature Interval = 3` (`5` if AM5 boot spikes still chatter).
- Maintain `Vertical AeroDeck` (`control/3`) ahead of `Inner Bottom` (`control/2`) across every temperature point (`≥ +3%` / `≥ +130 RPM` lead).

## Review Focus

- **Physical header identification (`CPU_FAN`, `CPU_OPT`, `SYS_FAN1–3`, `FAN4_PUMP`):** Neither `case.md` nor `2.0.0` JSON logs physical silkscreen labels, and `control/2` vs `control/3` share `~1,670 / ~3,000 RPM` curves; guides must include both the `50%/100%` RPM signature table and a visual/tach check to distinguish outer AeroDeck (`control/3`) from inner bottom (`control/2`) before applying curves.
- **BIOS `P1` upper-temperature restriction:** If a specific AGESA/BIOS build does not let `P1` sit at `57–60 °C`, guides must state the exact `P1 = 30 °C` 7-point fallback (`radCpu` drops `83 °C`; Lite `topCpu` drops `72 °C`).
- **Minimum PWM clamp above `0% / 5% / 8% / 10%` with `Fan Stop = Disabled`:** If Smart Fan 6 snaps `0%` pump to `1%` (`1,574 RPM`) or clamps case headers to `20%`, guides must specify setting `control/2 = 20%` (`864 RPM`) and `control/3 = 25%` (`~1,008–1,015 RPM`, `+144–151 RPM` lead) instead of `20%/20%` beat hum.
- **Unsafe BIOS mode mistakes (`Fan Stop = Enabled` or `Control Mode = DC`):** Guides must explicitly warn that `Fan Stop` stalls `RS120`/`B4 slim` and risks zero pump flow, while `DC` mode cuts constant 12 V supply to PWM fans and the pump.
- **Exact parity with saved `2.0.0` JSON files & `/api/profiles` test suite:** Verify all numeric values against both `fancontrol-b4-matx.json` files and run `route.test.ts` + `fanProfiles.test.ts` after edits.

---

### Task 1: Create `2.0.0-aerodeck` BIOS Smart Fan 6 Guide & Link README

**Files:**
- Create: `C:\Users\Franz\Documents\fancontrol\source\stable\2.0.0-aerodeck\bios-smart-fan-6.md`
- Modify: `C:\Users\Franz\Documents\fancontrol\source\stable\2.0.0-aerodeck\README.md`

**Interfaces:**
- Consumes: `C:\Users\Franz\Documents\fancontrol\source\stable\2.0.0-aerodeck\fancontrol-b4-matx.json` (`Controls` calibration & `FanCurves` CPU points).
- Produces: Complete 7-point Smart Fan 6 guide `stable/2.0.0-aerodeck/bios-smart-fan-6.md` and README cross-link.

- [ ] **Step 1: Verify exact source points and calibration RPMs from `2.0.0-aerodeck/fancontrol-b4-matx.json`**

Run a read-only Node inspection confirming the exact points in `stable/2.0.0-aerodeck/fancontrol-b4-matx.json`:
- `RS120 radiator intake · CPU`: `25,20`, `57,20`, `62,35`, `71.5,38`, `75,52`, `79,62`, `83,73`, `87.2,76`, `88.3,100`
- `B4 top exhaust · CPU`: `25,10`, `65,10`, `73,14`, `81,18`, `86,22`, `90,26`, `95,36`
- `P12 Pro Reverse bottom intake · CPU assist`: `25,5`, `90.5,5`, `94,10`, `97,14`
- `Vertical AeroDeck intake · CPU assist`: `25,8`, `89.5,8`, `93,14`, `96,20`
- `Nautilus pump · CPU boost`: `25,0`, `72.5,0`, `78,100`

- [ ] **Step 2: Write `stable/2.0.0-aerodeck/bios-smart-fan-6.md`**

Include:
1. Header noting **2.0.0-aerodeck** · **GIGABYTE X870M AORUS ELITE WIFI7 (Smart Fan 6)** and noting that Fan Control V287 overrides BIOS once Windows loads.
2. **Global Smart Fan 6 Settings** for all 5 headers:
   - `Fan Speed Control`: `Manual`
   - `Fan Control Use Temperature Input`: `CPU`
   - `Fan Control Mode`: `PWM` (never `DC`, so 12 V power stays constant on fans and pump)
   - `Fan Stop`: `Disabled` (with explicit warning against `RS120`/`B4 slim` stalling and pump stop risk)
   - `Temperature Interval`: `3` (or `5` if AM5 boot spikes still chatter)
3. **Header Identification Table** mapping `/lpc/it8696e/control/0–4` with hardware bank, floor RPM, `50%` RPM, `100%` RPM, and visual check to tell `control/2` (`Inner Front`) apart from `control/3` (`Outer AeroDeck`).
4. **7-Point Integer Curves (`°C → PWM %`)**:
   - `control/0` Side Radiator (`3 × RS120`): `(57, 20), (62, 35), (71, 38), (75, 52), (83, 73), (87, 76), (88, 100)` (`0.29%` RMS vs 9-point curve; `P1=30 °C` fallback: `(30, 20), (57, 20), (62, 35), (71, 38), (75, 52), (87, 76), (88, 100)`).
   - `control/1` Back Exhaust (`2 × Lian Li B4 stock slim`): `(25, 10), (65, 10), (73, 14), (81, 18), (86, 22), (90, 26), (95, 36)` (exact 7-point match).
   - `control/2` Inner Front Intake (`3 × P12 Pro Reverse`): `(25, 5), (50, 5), (75, 5), (91, 5), (94, 10), (97, 14), (100, 14)`.
   - `control/3` Vertical AeroDeck (`3 × P12 Pro PST CO`): `(25, 8), (50, 8), (75, 8), (90, 8), (93, 14), (96, 20), (100, 20)`.
   - `control/4` AIO Pump (`Nautilus 360 RS`): `(25, 0), (50, 0), (65, 0), (73, 0), (78, 100), (90, 100), (100, 100)` (`0% = 1,554 RPM`).
5. **BIOS Floor Clamp Fallback** (`pump → 1%` / `1,574 RPM`; if `control/2` & `control/3` clamp to `20%`, keep `control/2 = 20%` (`864 RPM`) and raise `control/3` idle points to `25%` (`~1,008 RPM`, `+144 RPM` lead) rather than running both at `20%` beat hum).

- [ ] **Step 3: Add companion link in `stable/2.0.0-aerodeck/README.md`**

Add `- Pre-Windows BIOS curve: [bios-smart-fan-6.md](bios-smart-fan-6.md)` directly beneath `- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)`.

- [ ] **Step 4: Verify `2.0.0-aerodeck/bios-smart-fan-6.md` integrity**

Run a Node check asserting:
- All 5 curve tables parse cleanly as 7 strictly increasing temperature points with monotonically non-decreasing PWM% within `[0..100]`.
- `control/3` PWM% exceeds `control/2` PWM% at every matching temperature node.
- Link `[bios-smart-fan-6.md](bios-smart-fan-6.md)` in `README.md` resolves on disk.

---

### Task 2: Create `2.0.0-lite-aerodeck` BIOS Smart Fan 6 Guide, Link README, and Run Suite Verification

**Files:**
- Create: `C:\Users\Franz\Documents\fancontrol\source\stable\2.0.0-lite-aerodeck\bios-smart-fan-6.md`
- Modify: `C:\Users\Franz\Documents\fancontrol\source\stable\2.0.0-lite-aerodeck\README.md`

**Interfaces:**
- Consumes: `C:\Users\Franz\Documents\fancontrol\source\stable\2.0.0-lite-aerodeck\fancontrol-b4-matx.json` (`Controls` calibration & `FanCurves` CPU points) and structure from Task 1's `bios-smart-fan-6.md`.
- Produces: Complete 7-point Smart Fan 6 guide `stable/2.0.0-lite-aerodeck/bios-smart-fan-6.md`, README cross-link, and passing Vitest verification.

- [ ] **Step 1: Verify exact source points from `2.0.0-lite-aerodeck/fancontrol-b4-matx.json`**

Confirm the two curves that differ in Lite (`radCpu` and `topCpu`), plus the shared `bottomCpuAssist`, `aerodeckCpuAssist`, and `pumpCpuBoost`:
- `RS120 radiator intake · CPU`: `25,20`, `57,20`, `62,36`, `71.5,39`, `75,52`, `79,62`, `83,73`, `87.2,76`, `88.3,100`
- `B4 top exhaust · CPU`: `25,10`, `60,10`, `63,20`, `72,22`, `78,25`, `83,25`, `87,26`, `90,28`, `95,36`

- [ ] **Step 2: Write `stable/2.0.0-lite-aerodeck/bios-smart-fan-6.md`**

Include the same Smart Fan 6 global settings, header RPM identification table (`10% = 607 RPM`, `20% = 884 RPM`, `30% = 1,145 RPM` for Lite's `control/3` calibration, `+151 RPM` lead at `25%` vs `20%` clamp fallback), `P1 = 30 °C` fallback notes, and clamp safety notes, with Lite's exact 7-point curves:
- `control/0` Side Radiator (`3 × RS120`): `(57, 20), (62, 36), (71, 39), (75, 52), (83, 73), (87, 76), (88, 100)` (`0.27%` RMS; `P1=30 °C` fallback: `(30, 20), (57, 20), (62, 36), (71, 39), (75, 52), (87, 76), (88, 100)`).
- `control/1` Back Exhaust (`2 × Lian Li B4 stock slim`): `(60, 10), (63, 20), (72, 22), (78, 25), (87, 26), (90, 28), (95, 36)` (`0.56%` max diff; `P1=30 °C` fallback: `(30, 10), (60, 10), (63, 20), (78, 25), (87, 26), (90, 28), (95, 36)`).
- `control/2` Inner Front Intake (`3 × P12 Pro Reverse`): `(25, 5), (50, 5), (75, 5), (91, 5), (94, 10), (97, 14), (100, 14)`.
- `control/3` Vertical AeroDeck (`3 × P12 Pro PST CO`): `(25, 8), (50, 8), (75, 8), (90, 8), (93, 14), (96, 20), (100, 20)`.
- `control/4` AIO Pump (`Nautilus 360 RS`): `(25, 0), (50, 0), (65, 0), (73, 0), (78, 100), (90, 100), (100, 100)`.
- Note briefly why Lite's `60 → 10% / 63 → 20%` top exhaust and `+1%` rad ramp sit slightly higher than `2.0.0-aerodeck` (compensates for omitting SSD/DIMM sub-curves) and cross-link `[2.0.0-aerodeck BIOS guide](../2.0.0-aerodeck/bios-smart-fan-6.md)`.

- [ ] **Step 3: Add companion link in `stable/2.0.0-lite-aerodeck/README.md`**

Add `- Pre-Windows BIOS curve: [bios-smart-fan-6.md](bios-smart-fan-6.md)` directly beneath `- Required companion GPU curve: [rx-9070-gre-adrenalin.md](../1.0.0.2/rx-9070-gre-adrenalin.md)`.

- [ ] **Step 4: Run automated verification and Vitest regression checks**

1. Run a Node verification script checking monotonic 7-point tables, `control/3 > control/2` separation, `P1` fallbacks, and relative file links across both `2.0.0-aerodeck` and `2.0.0-lite-aerodeck` docs.
2. Run: `npx vitest run src/app/api/profiles/route.test.ts src/lib/fanProfiles.test.ts`
Expected: PASS (all tests green, confirming `/api/profiles` scans the new `.md` files cleanly and `stable200Aerodeck` / `stable200LiteAerodeck` checks remain unaffected).
3. Run `git status -s` to confirm only the planned spec, plan, and `stable/2.0.0-*` guide/README files were added/updated, with `profile-basic.json` and `src/` untouched.
