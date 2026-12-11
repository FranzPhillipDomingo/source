# `2.0.2-gen2-opt` — Consolidated Dust-First & Efficiency AeroDeck Design

**Date:** 2026-12-09  
**Status:** Implemented & promoted to `2.2.0-gen2-opt` (`Latest (v2.2.0)`, keeping `2.0.2-gen2-opt` as historical baseline)  
**Scope:** `stable/2.0.2-gen2-opt/`, `testing/gen2-opt/`, `src/app/api/profiles/route.ts`, `src/lib/fanProfiles.ts`, `src/app/api/profiles/route.test.ts`, `src/lib/physics/stable-release.test.ts`, and `CHANGELOG.md`.

---

## 1. Intent & Why

The user wants a single unified **Gen 2** profile (`2.0.2-gen2-opt`) derived from `2.0.2-lite-aerodeck` and `2.0.0-aerodeck` (`Layout A`: side `3 × Corsair RS120` radiator intake, back `2 × Lian Li B4 stock slim` exhaust, inner `3 × ARCTIC P12 Pro Reverse` front intake, outer `3 × ARCTIC P12 Pro PST CO` Vertical AeroDeck intake, and `Corsair Nautilus 360 RS` pump), marked `-opt` for aggressive curve consolidation without dropping any active sensor coverage or fault protection.

### Design Priorities (User-Specified)
1. **No noise constraint — prioritize dust exclusion + cooling + air-volume efficiency:** Ignore acoustic dBA limits when tuning curves, while preventing pointless high-RPM `RPM³` wattage waste where extra CFM gives negligible `°C` drop (`PFPS` efficiency mindset) and strictly avoiding negative case pressure or unfiltered dust ingress.
2. **Coolest efficient spot per hardware component (measured total cooling system wattage vs. component response):**
   - **Filtered Front Series (`AeroDeck P12 Pro PST CO` + `Bottom P12 Pro Reverse`):** At `25 °C` `4K` (`rad=36%, top=18%, pump=0%`), `44%/36%` (`113.8/91.5 CFM`, `9.00 W` total system cooling) maximizes `airflowDust` (`99.1`), and `56%/46%` (`137.3/109.5 CFM`, `11.02 W` total) drops `GPU hotspot` to `76.54 °C` (`af=98.9`), whereas `100%/90%` jumps total cooling power 3× to `27.24 W` while dropping `airflowDust` to `89.0`. Under `30 °C / 55%` dust `combined` (`rad=85%, top=20%, pump=100%`), `48%/38%`–`58%/48%` (`117.8/94.8` to `136.9/111.6 CFM`, `22.27–24.19 W` total system cooling) holds peak `airflowDust` (`93.2–93.3`, `GPU hotspot 80.38–81.49 °C`, `edge 65.91–67.03 °C`, `pMean +1.19 to +1.37 Pa`, unfiltered intake `5.1–5.2%`); pushing to `95%/85%` increases total system cooling power to `37.07 W` (`~4×` the front-bank increment), raises unfiltered intake (`11.2 → 15.1 CFM`), cuts `airflowDust`, and warms the CPU slightly (`90.22 → 90.36 °C`).
   - **Side Radiator (`3 × Corsair RS120`):** Under `25 °C` `142 W` CPU load, `50–76%` (`51.2–80.3 CFM`, `8.90–13.21 W` total) holds `CPU 86.51–88.17 °C`; pushing `76% → 100%` only buys `1.06 °C` (`85.45 °C`) for `+7.26 W`. Under `30 °C / 55%` dust `combined`, however, `RS120` at `100%` (`104.7 CFM`) boosts positive case pressure (`+1.60 Pa`), maximizes `airflowDust` (`93.3`), and brings `CPU` down to `89.57 °C` (`< 90 °C` target), so `RS120` should run efficiently in `50–76%` at `25 °C` and step cleanly via a fast (`0–1 s` `upDelay`) high-temp guard above `~87.5 °C` to `90–100%`.
   - **Back Exhaust (`2 × Lian Li B4 Stock Slim`):** Measured sweeps confirm `> 22–26%` back exhaust during GPU or combined loads produces **zero** GPU/CPU cooling gain while cutting positive case pressure (`+1.41 Pa → +0.92 Pa` at `30 °C / 55%` dust, `-0.14 Pa` at `25 °C` `100%`) and **doubling unfiltered dust intake** (`11.0 → 22.1 CFM`). Keeping back exhaust calm (`10–26%` total ceiling including shifts) and pairing gentle `22–24%` exhaust with `35–40%` `RS120` + gentle `AeroDeck/Bottom` on live `SSD` demand keeps `SSD ~59–61 °C` (`> 4 °C` below `65 °C` target) and keeps case pressure strongly positive.
   - **AIO Pump (`Nautilus 360 RS`):** `0%` (`1,554 RPM`) at idle (`< 60–62 °C` CPU) avoids burning `~2.5 W` for `< 1 °C` difference (`55.35` vs `54.36 °C`), while ramping with `4–6 s` `upDelay` / hysteresis to `100%` (`3,169 RPM`) by `~70–74 °C` delivers `63.00 °C` on `76 W` gaming (`-4.2 °C` vs `0%`) and `86.83 °C` on `142 W` CPU (`-7.9 °C` vs `0%` and `-1.3 °C` vs `75%`) without desktop speed hunting.
3. **Aggressive minimalist (`-opt`) curve consolidation (`50–51` curves total vs `83` in `2.0.0-aerodeck`):**
   - De-duplicates redundant flat constants, simultaneous-load trees, and per-sensor emergency holds (~`40%` curve reduction vs `2.0.0-aerodeck`) while keeping **all 7 sensors** (`CPU`, `GPU edge`, `GPU hotspot`, `GPU VRAM`, `SSD`, `DIMM 1`, `DIMM 3`) actively controlled AND protected across all `128` telemetry-loss states, with zero dead/unreachable curves.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Create **one** unified canonical Fan Control V287 profile **`2.0.2-gen2-opt`** (`stable/2.0.2-gen2-opt/fancontrol-b4-matx.json`, `50–51` curves) combining `2.0.0-aerodeck`'s full 7-sensor active coverage with `2.0.2`'s B4-mATX AeroDeck calibration and fixing `2.0.2-lite`'s `72.4 °C` marathon SSD overheat.
- De-duplicate shared fallback `Flat` duties and redundant `Mix` caps (`83` curves → `50–51` curves) while preserving **all 128** telemetry-loss states (`cpu === null => rad >= 60, top >= 50, pump >= 80`; `edge/hotspot/vram === null => top >= 45, bottom >= 45, aerodeck >= 50`; `ssd === null => top >= 42, bottom >= 28, aerodeck >= 34`; `dimm1/dimm3 === null => top >= 30`).
- Optimize all curves and `environment.mjs` shifts using a **pure noise-free dust + cooling + watt-efficiency objective** (`testing/gen2-opt/` custom scorer ignoring `dBA` everywhere, weighting `thermal`, `heatSoak`, `airflowDust`, `stability`, and fan `powerW` efficiency):
  - **25 °C / 0% full suite:** Zero `overTargetSec` across all 36 stages (holding `SSD < 61 °C` in 8-hour marathons / 15-min idle soaks and `CPU < 90 °C` through Stage 29, which dynamically applies `ambientC = 30 °C` + `dustBuildup = 0.55` per `benchmark.ts:733` & `cfdSolver.ts:1869` — eliminating `2.0.0-aerodeck`'s `9.4 s` / `90.3 °C` overrun), `negativePressurePa === 0`, `airflowDust >= 96` clean mean, and superior `thermal` + `airflowDust` vs `2.0.0-aerodeck` / `2.0.2-lite-aerodeck`. *(Lower unmodified `BenchmarkDialog` `acousticPower` / `high-noise` notices on heavy loads are expected and explicitly accepted in exchange for cooler, dust-free operation.)*
  - **30 °C / 5% full suite & `30 °C / 55%` steady `combined` *(call made on ambient scope)*:** Hold `SSD < 65 °C` (`COOLING_TARGETS` limit, `0.0 s` over-target) in `30 °C` marathons while keeping `B4 top exhaust <= 26%` total (including shifts), and hold `CPU < 90 °C` at `30 °C / 55%` steady `combined` (`RS120 100%` reaches `89.57 °C`) with `airflowDust >= 92` and `negativePressurePa === 0` — without chasing the impossible `< 90 °C` physical floor on `30 °C` `sustained` `cpu` (`142 W`: `90.5–91.0 °C`) or `35 °C / 55%` Stage 29 (`94.9 °C` at all-`100%`, per `testing/aerodeck-2.0.0/results.md`).
  - Pass the `32 °C` CPU burst gate (`< 150 RPM` chassis fan delta), zero `idle-fallback-leak`, low `rpmJitterPerMin` / zero hunting, and strict `AeroDeck > Bottom` RPM lead across every workload and `{ room, dust }` shift.
- Register `2.0.2-gen2-opt` in `CANONICAL_PROFILES` (`id: 'stable202Gen2Opt'`) and `ENVIRONMENT_CURVE_SHIFTS`, add unit + CFD test coverage, and write `README.md`, `bios-smart-fan-6.md`, `testing/gen2-opt/results.md`, and `CHANGELOG.md`.

### Non-Goals
- Do not modify shared solver or hardware physics files (`fanHardware.ts`, `cfdSolver.ts`, `thermalModel.ts`, `coolingComparison.ts`, `benchmark.ts`).
- Do not modify existing `2.0.0`, `2.0.2-lite-aerodeck`, or `2.1.0` profiles or tests (`2.1.0` stays `Latest (v2.1)`).
- Do not create a separate `-lite` profile — `2.0.2-gen2-opt` serves as the single unified consolidated profile.

### Anti-Goals
- Never drop any of the 7 sensors (`cpu`, `edge`, `hotspot`, `vram`, `ssd`, `dimm1`, `dimm3`) from either active cooling or `128`-state fault handling.
- Never allow `B4 top exhaust` to pull negative case pressure (`pMean < 0`) or exceed its `≤ 26%` dust-exclusion ceiling during normal/dusty/DIMM/SSD workloads.
- Never allow `P12 Pro Reverse` (`control/2`) RPM to equal or exceed `P12 Pro PST CO` (`control/3`) RPM across steady workloads, temperature sweeps, `{ room, dust }` shifts, or sensor faults.
- Never leave orphan/unreachable curves in `FanCurves`, `mix(4)` operand order inversions, or `Percent > 100` flat values.

---

## 3. Constraints

- **Hardware bank mapping (Layout A, `verticalAerodeck`):**
  - `control/0` (`fan/0`): `3 × Corsair RS120` side 360 mm radiator intake (`MinimumPercent: 20`, installed `20–100%` calibration `424–2,090 RPM`, stops `< 20%`).
  - `control/1` (`fan/1`): `2 × Lian Li B4 stock 120×15 mm slim` back exhaust (`MinimumPercent: 10`, installed `10–100%` calibration `277–2,009 RPM`, stops `< 10%`).
  - `control/2` (`fan/2`): `3 × ARCTIC P12 Pro Reverse` inner front intake (`MinimumPercent: 5`, `500–3,000 RPM`).
  - `control/3` (`fan/3`): `3 × ARCTIC P12 Pro PST CO` outer Vertical AeroDeck intake (`MinimumPercent: 8`, `600–3,000 RPM`).
  - `control/4` (`fan/4`): `Corsair Nautilus 360 RS` AIO pump (`MinimumPercent: 0`, `1,554–3,169 RPM`).
  - Companion GPU curve: uses installed `ADRENALIN_GPU_CURVE` (`[[45, 20], [65, 24], [77, 33], [86, 56], [95, 100]]`) via `baseProfileId: 'stable110'`.
- **Fan Control V287 schema & topology:** `__VERSION__: "287"`, monotonic curves, strict topological ordering (`Mix` after all children), every `mix(4)` (`Subtract`) curve orders `SelectedFanCurves = [fallbackDuty, readingPresent]`, all `reading present` curves use `[[0, 0], [4, 0], [12, duty], [120, duty]]`, and every curve is in `0–100%` and reachable from `Controls`.
- **Workbench / Benchmarker grouping:** `parseStableVersion('2.0.2-gen2-opt')` returns `[2, 0]`, placing it under `Version 2.0` (`Stable releases`), preserving `Latest (v2.1)` grouping and `Latest` quick-select assertions for `2.1.0`. (`ENVIRONMENT_CURVE_SHIFTS` matches `profile.id` before `baseProfileId`, so `stable110` shifts never leak into `stable202Gen2Opt`.)

---

## 4. Approaches Considered

1. **Approach 3 — Aggressive Minimalist Consolidated Graph (`50–51` curves, all 7 sensors active + `128` faults preserved) *(Picked)*:**
   - Build a clean-sheet generator `testing/gen2-opt/build-profiles.mjs` emitting **one** profile with a de-duplicated `25`-curve shared telemetry-fallback layer and `25–26` non-redundant active cooling/mix curves (`50–51` total vs `83` in `2.0.0-aerodeck`).
   - *Why:* Cuts curve count by ~`40%` while covering all 7 hardware sensors actively (`CPU`, `GPU edge`, `GPU hotspot`, `GPU VRAM`, `SSD`, `DIMM 1`, `DIMM 3`) plus `128`-state fault handling and a fast `0–1 s` `RS120` high-temp guard.
2. **Approach 1 — Full-Redundancy Clean-Sheet (`~56–62` curves):**
   - Kept extra separate `high-temperature hold` triggers and duplicate `flat` constants.
   - *Not picked:* Unnecessary extra curves once shared `flat` duties and cross-bank `Mix(Min)` caps are consolidated.
3. **Approach 2 — Pruned `2.0.0-aerodeck` Patch (`~56–60` curves):**
   - Patched `buildAeroDeck200Config` directly.
   - *Rejected:* Carries legacy `1.1.0` duplicate `flat` constants, `constant floor: 0`, and `1.1.0` curve ordering.

---

## 5. Architecture & Implementation Design

### 5.1 Consolidated `50–51`-Curve Topology (`testing/gen2-opt/build-profiles.mjs`)

Construct `FanControl` cleanly from `stable/2.0.0-aerodeck/fancontrol-b4-matx.json` headers/sensors/calibration (`__VERSION__: "287"`), replacing `FanCurves` with this exact de-duplicated DAG (topologically ordered):

1. **Shared Telemetry-Loss Fallback Layer (`25` curves, all `128` sensor states covered):**
   *(Every `reading present` curve uses `[[0, 0], [4, 0], [12, <duty>], [120, <duty>]]`; every `mix(4)` curve enforces `SelectedFanCurves[0] = fallback duty`, `SelectedFanCurves[1] = reading present`.)*
   - **CPU (`5`):** `CPU · fallback duty` (`flat: 100`), `CPU · reading present` (`100%`), `CPU · telemetry fallback` (`mix(4)` → feeds `RS120` & `Pump` directly at `100%`), `Exhaust · CPU fallback duty` (`flat: 50`), `Exhaust · CPU telemetry fallback` (`mix(3)` → `50%` on `Top`).
   - **GPU (`10`):** `GPU · fallback duty` (`flat: 50`, shared!), `GPU edge/hotspot/VRAM · reading present` (`3` graphs at `50%`) + `GPU edge/hotspot/VRAM · telemetry fallback` (`3` `mix(4)`), `GPU · telemetry fallback` (`mix(0)` → `50%` on `AeroDeck`), `Chassis · GPU fallback duty` (`flat: 45`), `Chassis · GPU telemetry fallback` (`mix(3)` → shared `45%` cap for both `Bottom` and `Top`).
   - **SSD (`5`):** `SSD · fallback duty` (`flat: 42`), `SSD · reading present` (`42%`), `SSD · telemetry fallback` (`mix(4)` → shared `42%` for `Top` and `AeroDeck`), `Bottom · SSD fallback duty` (`flat: 28`), `Bottom · SSD telemetry fallback` (`mix(3)` → `28%` on `Bottom`, preserving `AD 42% > Bot 28%`).
   - **DIMM (`5`):** `DIMM · fallback duty` (`flat: 30`), `DIMM 1/3 · reading present` (`2` graphs at `30%`) + `DIMM 1/3 · telemetry fallback` (`2` `mix(4)` → both feed `Top` at `30%`, matching `coolingComparison.ts` minimum without narrowing idle pressure).

2. **Active Cooling & Mix Curves (`25–26` curves, ignoring noise, tuned for cooling + dust exclusion):**
   - **`control/0` Side Radiator (`RS120`, `5–6` curves):**
     - `RS120 radiator intake · CPU` (`graph(cpu)`, `upDelay: 6 s`, `downDelay: 3 s`, `hystUp: 1.0`, `hystDown: 1.5`): `20%` idle plateau for `< 150 RPM` burst immunity, ramping smoothly through the `50–76%` PFPS sweet spot (`~75–87 °C`) without a steep gain cliff.
     - `RS120 radiator intake · high-temp guard` (`graph(cpu)`, `upDelay: 0–1 s`, `downDelay: 3 s`, `hystUp: 0.5`, `hystDown: 1.5`): stays flat at `20%` below `~87.5 °C`, ramping fast to `90–100%` by `~88.5–89.5 °C` so Stage 29 clears `< 90 °C` immediately without delaying or hunting on `RS120 · CPU`.
     - `RS120 radiator intake · GPU hotspot assist` (`graph(hotspot)`): assists radiator intake gently on hot GPU/combined load.
     - `RS120 radiator intake · SSD assist` (`graph(ssd)`, `downDelay: 8 s`): gentle `20% → 38–42%` across `~48–62 °C` SSD to prevent marathon SSD heat soak.
     - *(Optional during CFD tuning)* `RS120 radiator intake · post-load recovery` (`trig(cpu)`): retain (`+1` curve, `51` total) only if CFD shows faster post-load cooldown than `HysteresisConfig` alone.
     - `RS120 radiator intake` (`Mix Max`, `IsHidden: false`).
   - **`control/1` Back Exhaust (`Lian Li B4 Stock Slim`, `6` curves):**
     - `B4 top exhaust · CPU` (`graph(cpu)`, `upDelay: 6 s`): calm `10%` floor, capping at `≤ 22–24%` so filtered intakes preserve positive case pressure.
     - `B4 top exhaust · GPU hotspot` (`graph(hotspot)`): calm `10–18%` (`20–26 CFM` max under GPU load).
     - `B4 top exhaust · SSD` (`graph(ssd)`, `downDelay: 8 s`): `10% → ≤ 24%` at `25 °C` (`≤ 26%` total ceiling even after `30 °C` `environment.mjs` shifts), paired with `RS120 + AeroDeck/Bottom` SSD assists to hold `SSD < 61 °C` (`25 °C`) / `< 65 °C` (`30 °C`).
     - `B4 top exhaust · DIMM 1` (`graph(dimm1)`) & `B4 top exhaust · DIMM 3` (`graph(dimm3)`): `10%` flat through `54 °C`, scaling smoothly to `≤ 26%` by `71 °C` (paired with `RS120` / `AeroDeck` so DIMM heat never pulls `pMean < 0`!).
     - `B4 top exhaust` (`Mix Max`, `IsHidden: false`).
   - **`control/2` Inner Front (`P12 Pro Reverse`, `6` curves):**
     - `P12 Pro Reverse bottom intake · GPU edge` (`graph(edge)`)
     - `P12 Pro Reverse bottom intake · GPU hotspot` (`graph(hotspot)`)
     - `P12 Pro Reverse bottom intake · GPU VRAM` (`graph(vram)`)
     - *(All 3 GPU curves keep `5%` floor and ramp smoothly into `15–46%` at `25 °C` and `38–52%` under warm/dusty load.)*
     - `P12 Pro Reverse bottom intake · CPU assist` (`graph(cpu)`, `upDelay: 6 s`): flat `5%` below `~76–78 °C`, ramping `→ 25–38%` under heavy CPU/combined load for positive pressure.
     - `P12 Pro Reverse bottom intake · SSD assist` (`graph(ssd)`): `5% → 12–16%` across `~51–63 °C` SSD (strictly trailing `AeroDeck · SSD assist` across all temps & `{ room, dust }` shifts).
     - `P12 Pro Reverse bottom intake` (`Mix Max`, `IsHidden: false`).
   - **`control/3` Outer Vertical AeroDeck (`P12 Pro PST CO`, `6` curves):**
     - `Vertical AeroDeck intake · GPU edge` (`graph(edge)`)
     - `Vertical AeroDeck intake · GPU hotspot` (`graph(hotspot)`)
     - `Vertical AeroDeck intake · GPU VRAM` (`graph(vram)`)
     - *(All 3 GPU curves keep `8%` / `630 RPM` floor and lead `Bottom` smoothly into `20–56%` at `25 °C` and `48–62%` under warm/dusty load, keeping `af ~93–99`.)*
     - `Vertical AeroDeck intake · CPU assist` (`graph(cpu)`, `upDelay: 6 s`): flat `8%` below `~76–78 °C`, leading `Bottom · CPU assist` (`→ 32–48%`).
     - `Vertical AeroDeck intake · SSD assist` (`graph(ssd)`): `8% → 20–26%` across `~51–63 °C` SSD (strictly leading `Bottom · SSD assist` across all temps & `{ room, dust }` shifts).
     - `Vertical AeroDeck intake` (`Mix Max`, `IsHidden: false`).
   - **`control/4` AIO Pump (`Nautilus 360 RS`, `2` curves):**
     - `Nautilus pump · CPU boost` (`graph(cpu)`, `upDelay: 5 s`, `downDelay: 10 s`, `hystUp: 1.0`, `hystDown: 2.0`): `0%` (`1,554 RPM`) floor up to `~60–62 °C`, ramping smoothly to `100%` (`3,169 RPM`) by `~70–74 °C` (delivers `-4.2 °C` gaming & `-7.9 °C` CPU load cooling without desktop burst cycling).
     - `Nautilus pump` (`Mix Max`, `IsHidden: false`).

### 5.2 Environmental Compensation, BIOS & Files
- **`stable/2.0.2-gen2-opt/environment.mjs`:** Export `gen2OptCurveShift(curveName, environment)` with clean, monotonic non-negative `{ room, dust }` shifts (`warmingC * factors.room + dust * factors.dust`) that:
  - Do **not** push idle temperatures past flat idle plateaus (`25..57 °C` CPU / `25..50 °C` SSD / `25..54 °C` GPU/DIMM) at `30 °C` (zero idle wattage creep).
  - Never lift `B4 top exhaust` above `26%` total at `30 °C` or invert `AeroDeck > Bottom` RPM (verified by a pairwise unit test across `25..105 °C` and `{ ambientC, dustBuildup }` combinations).
  - Avoid negative/inverted `room`/`dust` hacks so Stage 7 (`gpu` after `cpu`), Stage 12 (`cooldown`), and Stage 37 (`stallRadiatorFans`) stay free of `fan-hunting` reversals and `negPa > 0` pressure inversions.
- **Sidecar & Docs:**
  - `stable/2.0.2-gen2-opt/fancontrol-b4-matx.hardware.json` (`label: "2.0.2-gen2-opt"`, `baseProfileId: "stable110"`, `layout: "verticalAerodeck"`, `fans: { top: "lianLiB4StockSlim", bottom: "arcticP12ProReverse", aerodeck: "arcticP12ProPstCo" }`).
  - `stable/2.0.2-gen2-opt/README.md` & `bios-smart-fan-6.md`: in `bios-smart-fan-6.md`, mirror Gen 2 CPU/pump curves for `control/0`, `control/1`, and `control/4`, and provide safe standalone CPU-proxy gaming ramps on `control/2` (`Bottom`, e.g. `~20–24%` by `68–75 °C` CPU) and `control/3` (`AeroDeck`, e.g. `~28–34%` by `68–75 °C` CPU) so the GPU stays cooled even if Fan Control closes or fails to launch.
- **Workbench & Tests (`src/` & `testing/gen2-opt/`):**
  - Register `'stable/2.0.2-gen2-opt/fancontrol-b4-matx.json'` (`id: 'stable202Gen2Opt'`, `label: '2.0.2-gen2-opt'`) in `src/app/api/profiles/route.ts` (`CANONICAL_PROFILES`) and `gen2OptCurveShift` in `src/lib/fanProfiles.ts` (`ENVIRONMENT_CURVE_SHIFTS`).
  - Add `testing/gen2-opt/{vitest.eval.config.ts, build-profiles.mjs, tune.spec.ts, evaluate.spec.ts, results.md}`.
  - Add unit + CFD checks for `stable202Gen2Opt` in `src/app/api/profiles/route.test.ts` and `src/lib/physics/stable-release.test.ts`, plus a `CHANGELOG.md` entry.

### 5.3 Noise-Free Tuning Objective & Acceptance Gates (`testing/gen2-opt/`)
- **`testing/gen2-opt/tune.spec.ts`:** Define a dedicated **noise-free PFPS efficiency scorer** derived strictly from exported `coolingComparison.ts` symbols (zero edits to `coolingComparison.ts` / `benchmark.ts`):
  - `const FULL_SPEED_W = COOLING_BANKS.reduce((sum, [, , , watts]) => sum + watts, 0);`
  - `const powerEff = 100 * (1 - clamp(perf.powerW / FULL_SPEED_W, 0, 1));`
  - `const directNoiseDed = clamp(Math.max(0, perf.noiseDba - 39.5) * 1.8, 0, 12);`
  - `const nonNoiseDirectDed = Math.max(0, perf.penalties.directDeductions - directNoiseDed);`
  - Score = `clamp(0.35 * perf.subScores.thermal + 0.12 * perf.subScores.heatSoak + 0.24 * perf.subScores.airflowDust + 0.14 * perf.subScores.stability + 0.15 * powerEff - nonNoiseDirectDed, 0, 100)`.
  - Both `tune.spec.ts` and `evaluate.spec.ts` also print unmodified `runBenchmark()` scores for side-by-side reference with `2.0.0-aerodeck` and `2.0.2-lite-aerodeck`.
- **`testing/gen2-opt/evaluate.spec.ts` & `stable-release.test.ts` gates:**
  - `0` unsafe fallbacks (`128` sensor-loss states), `0` stalls, `0` `idle-fallback-leak`, `< 150 RPM` `32 °C` chassis burst delta, `rpmJitterPerMin` clean (`< 1.8`, zero hunting).
  - Pairwise `RPM_AeroDeck(T, env) > RPM_Bottom(T, env)` across all `T ∈ [25, 105]` and `{ ambientC, dust }` pairs, `gpuPlenum > 0`, `negativePressurePa === 0`, and `Top <= 26%` under normal/warm/dusty workloads.
  - `0` over-target seconds across the `25 °C / 0%` full suite (`SSD < 61 °C` marathons, `CPU < 90 °C` Stage 29), `SSD < 65 °C` across `30 °C / 5%` marathons, `CPU < 90 °C` on `30 °C / 55%` steady `combined`, `airflowDust >= 96` (`25 °C` full) / `>= 92` (`30 °C / 55%` dusty), `25 °C` mean cooling `powerW` bounded against brute-force waste, and beating `2.0.0-aerodeck` / `2.0.2-lite-aerodeck` on the noise-free dust+cooling+watt objective (do **not** gate on unmodified `BenchmarkDialog` `averageScore` / `high-noise` warnings).

---

## 6. Calls Made by Author (for Review)

- **Profile ID & grouping (`2.0.2-gen2-opt`, `stable202Gen2Opt`):** Placed under `stable/2.0.2-gen2-opt/` so `parseStableVersion` groups it under `Version 2.0` (`Stable releases`) without altering existing `Latest (v2.1)` tests for `2.1.0`.
- **Keep `fanHardware.ts` & `coolingComparison.ts` untouched:** Reconstructs `FULL_SPEED_W` and `directNoiseDed` cleanly in `testing/gen2-opt/` so all existing benchmark baselines remain identical.
- **`0%` idle pump floor ramping across `~60–74 °C` → `100%` with `4–6 s` `upDelay`:** Saves idle watts for `< 1 °C` difference while delivering full `3,169 RPM` (`-4.2` to `-7.9 °C`) under gaming/CPU loads without desktop cycling.
- **Scoped `30 °C` vs `25 °C` targets:** Enforces `SSD < 61 °C` and `CPU < 90 °C` through Stage 29 (`30 °C / 55%` dynamic stage) in the `25 °C / 0%` suite plus `SSD < 65 °C` in `30 °C / 5%` marathons and `CPU < 90 °C` at `30 °C / 55%` steady `combined`, respecting `RS120`'s physical wall on `30 °C` `142 W` CPU and `35 °C / 55%` Stage 29.
- **BIOS Smart Fan 6 standalone GPU-safe fallback ramps:** Gives `control/2` and `control/3` a gentle CPU-proxy mid-load ramp in BIOS so GPU stays protected if Fan Control is closed, while Fan Control overrides BIOS normally in Windows.

---

## 7. Left to the Builder

- Iterate exact curve breakpoints, hysteresis timings (`ResponseTimeUp/Down`), and `environment.mjs` `{ room, dust }` shifts in `testing/gen2-opt/` using CFD evaluations at `25 °C / 0%` and `30 °C / 5%` (plus `30 °C / 55%` dusty steady state) to maximize the noise-free dust + cooling + watt objective while keeping all pressure, burst, jitter, and RPM-lead invariants green.
- Confirm via CFD whether `RS120 · post-load recovery` (`51` curves) beats hysteresis-only cooldown (`50` curves) and keep whichever tests better.
- Derive 7-point integer Smart Fan 6 BIOS curves from the final tuned JSON, verify `npx vitest run`, `npm run typecheck`, and `npm run build` after final edits, and commit only if/when requested.
