# Benchmark Scoring, Weighting, Ranking & Series-Fan Physics Redesign

**Date:** 2026-12-02  
**Status:** Proposed (awaiting user approval)  
**Scope:** `src/lib/physics/coolingComparison.ts`, `src/lib/physics/benchmark.ts`, `src/lib/physics/cfdSolver.ts`, `src/components/BenchmarkDialog.tsx`, and affected unit tests.

---

## 1. Intent & Why

The current benchmark suite covers realistic workloads (clean, sustained, 1080p, 8-hour marathons, room warming + dust, and sensor/hardware faults), but its scoring math and series-intake model distort profile comparisons:

1. **Discontinuous `90.0 °C` cliff & carryover double-jeopardy:** Crossing a thermal target by `0.1 °C` triggers step penalties in `coolingPerformance` (`+22` thermal, `+14` direct deduction, `<= 45` clamp) **plus** a second `thermalCeiling` clamp (`<= 44` down to `0.00`) in `benchmark.ts`. A `~1 °C` difference (`89.87 °C` vs `90.91 °C`) collapses Stage #11 from `53.78` to `0.00`, while a `0.19 s` cooldown carryover into Stage #08 drops it from `75.38` to `42.61`.
2. **Lopsided `full` suite weights & inconsistent marathon weighting:** In `full`, staging weights use `simulatedStageSeconds` (`2,420 s` total), giving the 4-stage `sustained` scenario (`1,200 s`) **49.6%** of the total score while `gaming1080p`, `environment`, and `stress` get `6.0–6.4%` each. Standalone marathons also weight by wall-clock `stage.seconds` (`28,800 s`) rather than `simulatedStageSeconds` (`120 s`), producing different scores standalone vs. inside `full`.
3. **Coarse pass/fail grading and ranking:** Any `overTargetSec > 0` is ranked strictly behind every `0.00 s` profile regardless of score, and `thermalViolationDegSec > 15 || overTargetSec > 10` truncates the overall grade to `F` (so both `1.7.0` at `70.27` with `61.4 s` torture-stage overrun and `2.0.0` at `60.09` with `363.2 s` overrun show `F`).
4. **Blind spot for stacked series fans:** In `verticalAerodeck`, `computeNoiseDba` and `updateFanPressure` treat `aerodeck` and `bottom` independently, ignoring acoustic beat hum at narrow RPM offsets (`+44 RPM`), downstream choking when `bottom` out-spins `aerodeck`, and mixed-impeller swirl mismatch (`Corsair RS120` → `ARCTIC P12 Pro Reverse`).

---

## 2. Goals & Non-Goals

### Goals
- Make stage thermal penalties **continuous across thermal limits** (`0` step jump at `90.0 °C`), scaling proportionally with overshoot temperature and duration so brief cooldown carryover (`0.19–2.75 s`) no longer dominates adjacent stages.
- Balance `full` across all 7 scenarios while keeping custom/focused suites consistent (always using `simulatedStageSeconds(stage)` for marathon projections).
- Make `rankBenchmark` and `scoreToGrade` differentiate mild/localized torture overruns from genuine sustained thermal failure.
- Model physically plausible acoustic beat/choking noise and series swirl/starvation derating between `aerodeck` and `bottom` inside `cfdSolver.ts`, so both live 3D workbench telemetry and benchmarks reflect it while preserving mass and heat conservation.
- Keep `benchmark-history/` JSON schema (`version: 1`) compatible.

### Non-Goals
- Do not reset thermal state between stages inside a scenario (carryover between loads and cooldowns is intentional and tested).
- Do not change `COOLING_TARGETS` (`CPU 90 °C`, `GPU hotspot 97 °C`, etc.) or `COOLING_SCORE_WEIGHTS` (`34% / 12% / 22% / 18% / 14%`).
- Do not modify saved `stable/` profile curves or historical JSON files in `benchmark-history/`.

---

## 3. Detailed Design

### 3.1 Continuous Thermal Penalty (`coolingComparison.ts` & `benchmark.ts`)

#### A. Per-tick `coolingPerformance` (`src/lib/physics/coolingComparison.ts`)
Currently, `marginPenalty` resets to `0` when `temp >= limit` because of `else if`, while `overshootPenalty`, `directThermalDed`, and the `score <= 45` clamp jump discontinuously at `temp === limit`.

Change to continuous functions at `overshootC = 0`:
1. **`marginPenalty` applies whenever `headroomC < 4`** (including when `headroomC <= 0`, clamping at `14` instead of dropping to `0` above target):
   ```ts
   const marginPenalty = headroomC < 4 ? clamp((4 - Math.max(0, headroomC)) * 3.5, 0, 14) : 0;
   ```
2. **Smooth `overshootPenalty`** (zero at `overshootC = 0`, no `+22` step):
   ```ts
   const extraSensors = Math.max(0, overTarget.length - 1);
   const overshootPenalty = overTarget.length > 0
     ? overshootC * 8 + (overshootC ** 1.5) * 2.5 + extraSensors * 4
     : 0;
   ```
3. **Smooth `directThermalDed`** (zero at `overshootC = 0`, no `+14` step):
   ```ts
   const directThermalDed = overTarget.length > 0
     ? overshootC * 3.5 + extraSensors * 3
     : 0;
   ```
4. **Remove the binary `score = Math.min(score, 45 - ...)` clamp** in `coolingPerformance`. (Single-snapshot `preferredProfile(a, b)` still prefers within-target profiles over over-target profiles via its explicit `overTarget.length` check.)

#### B. Per-stage `benchmarkWork` (`src/lib/physics/benchmark.ts`)
Remove the binary `thermalCeiling` (`<= 44`) clamp on `reading.score`. Instead, compute a continuous stage-level overrun deduction from the stage's normalized thermal exposure:
```ts
const overFrac = reading.overTargetSec / stage.seconds;
const meanExcessC = reading.thermalViolationDegSec / stage.seconds;
const stageThermalDed = reading.overTargetSec > 0
  ? clamp(overFrac * 18 + meanExcessC * 12, 0, 60)
  : 0;
reading.score = Math.min(
  faultCeiling,
  scoreCooling(reading.subScores, directDeductions + stageThermalDed),
);
```
Behavior:
- `0.19 s / 35 s` cooldown graze (`0.07 °C·s`) → `stageThermalDed ≈ 0.12` pts (instead of `-33` pts).
- `2.75 s / 300 s` cooldown carryover (`1.07 °C·s`) → `stageThermalDed ≈ 0.21` pts (instead of `-20` pts).
- `281.44 s / 300 s` at `~90.9 °C` (`245.5 °C·s`) → `stageThermalDed ≈ 26.7` pts (clear ~20+ pt loss vs. `89.9 °C`, without collapsing to `0.00`).
- `33.4 s / 40 s` at `~95.2 °C` (`133.4 °C·s`) → `stageThermalDed ≈ 55.0` pts on top of `overshootPenalty`, pulling severe torture failure close to zero proportionally.

---

### 3.2 Balanced Suite Weighting (`src/lib/physics/benchmark.ts`)

1. **Always weight stage samples by `simulatedStageSeconds(stage)`** in `summarizeProfile`, removing the `stages[0].startsScenario` branch:
   - Standalone `gamingMarathon` and `gamingMarathon1080p` use `[60, 120, 60]` and `[60, 40, 40, 40, 60]` (`240 s` total), matching their weighting inside `full`.
   - Focused suites and custom test arrays without `simulatedSampleSeconds` still have `simulatedStageSeconds(stage) === stage.seconds`, preserving exact duration weighting (`cfdSolver.test.ts` `shortStages` invariant).
2. **Equal scenario weight in multi-scenario (`full`) runs:**
   When `stages` contains multiple scenarios marked by `startsScenario` (e.g., all 7 scenarios in `BENCHMARK_SUITES.full`), partition `stages` into scenario groups at each `startsScenario: true` boundary. Give each scenario group equal total weight (`1 / scenarioCount`), distributed across that scenario's stages in proportion to `simulatedStageSeconds(stage)`:
   - Each of the 7 scenarios (`standard`, `sustained`, `gaming1080p`, `gamingMarathon`, `gamingMarathon1080p`, `environment`, `stress`) contributes `14.29%` (`1/7`) of `averageScore` and the 5 base `subScores` (`thermal`, `heatSoak`, `acousticPower`, `airflowDust`, `stability`).
   - Within any single-scenario suite (or custom stage list without multiple `startsScenario` boundaries), stage weights equal `simulatedStageSeconds(stage)` directly.

---

### 3.3 Proportional Grading & Severity-Gated Ranking (`benchmark.ts`, `coolingComparison.ts`, `BenchmarkDialog.tsx`)

#### A. Normalized Thermal Severity Metrics
In `summarizeProfile` (`benchmark.ts`), compute weighted exposure rates using the same `scoreWeights`:
```ts
const overTargetFrac = scoreAverage((r, i) => r.overTargetSec / stages[i].seconds);
const meanExcessC = scoreAverage((r, i) => r.thermalViolationDegSec / stages[i].seconds);
```
Define **severe thermal runaway** via normalized stage exposure rates stored on `BenchmarkResult`:
```ts
// Computed in summarizeProfile using scoreWeights:
overTargetFrac: number; // scoreAverage((r, i) => r.overTargetSec / stages[i].seconds)
meanExcessC: number;    // scoreAverage((r, i) => r.thermalViolationDegSec / stages[i].seconds)
```
In `hasSevereThermalOverrun(result)`:
- When `result.meanExcessC !== undefined && result.overTargetFrac !== undefined`, severe overrun is `result.meanExcessC >= 0.65 || result.overTargetFrac >= 0.30`.
- When those optional fields are omitted on synthetic test fixtures, fall back to `result.thermalViolationDegSec >= 15` (so minor `0.2–0.5 °C·s` / `1–2 s` overruns rank by `averageScore`, while severe `>= 15 °C·s` overruns are demoted).
- Note: unit tests constructing severe or mild fixtures via `{ ...base, ... }` must explicitly set `meanExcessC` / `overTargetFrac` alongside `thermalViolationDegSec` / `overTargetSec` (or omit them via `undefined`) so `base`'s zeros are not carried over.

#### B. Ranking (`rankBenchmark`)
Sort profiles by:
1. `Number(hasCriticalFault(a)) - Number(hasCriticalFault(b))` (`unsafeFallbackSec > 0 || fanStallSec > 5` always last)
2. `Number(hasSevereThermalOverrun(a)) - Number(hasSevereThermalOverrun(b))` (only severe sustained thermal runaway is hard-demoted below normal profiles)
3. `b.averageScore - a.averageScore` (using `SCORE_TIE_POINTS` tie window)
4. `a.thermalViolationDegSec - b.thermalViolationDegSec` and `a.overTargetSec - b.overTargetSec` for exact score ties

Update `BenchmarkDialog.tsx` stress-stage and per-stage sorting similarly (sort critical faults last, then severe stage overruns `reading.thermalViolationDegSec / stage.seconds >= 0.65 || reading.overTargetSec / stage.seconds >= 0.5`, then `score` descending).

#### C. Grading (`scoreToGrade`)
Update `scoreToGrade(score, overTargetCount = 0, criticalFaultCount = 0)` in `coolingComparison.ts`:
- Base letter from `score`: `>= 84` → `'S'`, `>= 74` → `'A'`, `>= 64` → `'B'`, `>= 52` → `'C'`, `>= 38` → `'D'`, `< 38` → `'F'`.
- `criticalFaultCount > 0 || overTargetCount >= 2 || score < 38` → `'F'`.
- `overTargetCount === 1` → downgrade the base letter by **1 tier** (`S→A`, `A→B`, `B→C`, `C→D`, `D→F`, `F→F`) instead of hard-clamping `'A'/'B'` down to `'D'`.
- In `summarizeProfile`:
  - `overTargetPenalty = 2` if `hasSevereThermalOverrun` (`meanExcessC >= 0.65 || overTargetFrac >= 0.30`)
  - `overTargetPenalty = 1` if `overTargetSec > 0` and `(meanExcessC >= 0.08 || overTargetFrac >= 0.05)`
  - `overTargetPenalty = 0` for negligible sub-threshold transition grazes (`meanExcessC < 0.08 && overTargetFrac < 0.05`)
- In single-snapshot `coolingPerformance`:
  - `overTargetSeverity = overTarget.length === 0 ? 0 : (overTarget.length > 1 || overshootC >= 3.0) ? 2 : 1`.

#### D. UI Updates (`src/components/BenchmarkDialog.tsx`)
- Replace `overrunGate = !criticalGate && result.overTargetSec > 0` badge logic with `severeOverrunGate = !criticalGate && hasSevereThermalOverrun(result)` (`Thermal runaway` tag) and show `Minor thermal overrun` warning tag when `!criticalGate && !severeOverrunGate && result.overTargetSec > 0`.
- Update the rubric description paragraph (`lines 1178–1183`) to accurately state equal scenario weighting in `full`, `simulatedStageSeconds` weighting, and severity-scaled ranking/grading.

---

### 3.4 Series-Fan Aerodynamics & Acoustics (`src/lib/physics/cfdSolver.ts`)

When `this.bounds.layout === 'verticalAerodeck'` and both `aerodeck` (`control/3`) and `bottom` (`control/2`) exist and are spinning (`rpms.aerodeck > 5 && rpms.bottom > 5`):

1. **Series P–Q swirl & starvation coupling in `updateFanPressure(density)`:**
   - Extract physical fan parameters for `aerodeck` and `bottom` using `this.profile.fanHardware?.[bank]` (falling back to `FAN_CURVES[bank]`: `ratedRpm` and zero-CFM max static pressure `points[0][1]`):
     - `ratedRpmRatio = Math.max(adRatedRpm, botRatedRpm) / Math.min(adRatedRpm, botRatedRpm)`
     - `pressureMismatch = Math.abs(adMaxH2o - botMaxH2o) / Math.max(adMaxH2o, botMaxH2o)`
   - When computing `this.fanPressure[disk]` for `bank === 'bottom'`, apply two smooth, continuous derating factors unconditionally whenever both series fans are spinning:
     - **Swirl / P–Q mismatch loss (`swirlFactor`):**
       `swirlFactor = clamp(1 - 0.14 * clamp(ratedRpmRatio - 1.15, 0, 0.5) - 0.06 * pressureMismatch, 0.88, 1)`
       (Identical fans give `1.000`; same-RPM mixed-pressure `P12 Pro PST CO` → `P12 Pro Reverse` gives `~0.979`; mixed-RPM/impeller `Corsair RS120` → `P12 Pro Reverse` gives `~0.956`.)
     - **Downstream inlet starvation (`starveFactor`):** If `botRpm > adRpm` (`starveRatio = botRpm / Math.max(100, adRpm)`), derate `bottom` head further by `clamp(1 - 0.40 * (starveRatio - 1), 0.50, 1)`; otherwise `1.0`.
   - Multiply `this.fanPressure[disk]` by `swirlFactor * starveFactor`. Since `fanPressure` feeds directly into `applyFanMomentumAndDrag` + `PressureProjector`, exact mass (`balanceErrorCfm`) and energy (`residualW`) conservation remain intact.

2. **Acoustic beat-frequency & choking noise in `computeNoiseDba(rpms, filterDrag, dust)`:**
   - When `this.bounds.layout === 'verticalAerodeck'` and `adRpm > 5 && botRpm > 5`:
     - Compute `rpmGap = Math.abs(adRpm - botRpm)`, `meanRpm = 0.5 * (adRpm + botRpm)`, `speedScale = clamp((meanRpm - 400) / 1400, 0.25, 1)`.
     - Compute continuous hardware mismatch factor (`0.35` baseline for identical series fans up to `1.0` for mismatched speed/pressure models):
       `mismatchScale = clamp(0.35 + 1.3 * clamp(ratedRpmRatio - 1.0, 0, 0.5) + 0.35 * pressureMismatch, 0.35, 1.0)`
     - **Narrow-RPM beat / blade-pass interference (`beatPenaltyDb`):**
       `beatFactor = clamp(1 - rpmGap / 120, 0, 1) * (rpmGap >= 5 ? 1 : 0.35)`
       `beatPenaltyDb = 3.2 * mismatchScale * speedScale * beatFactor`
       (`rpmGap >= 120`, such as `1.1.5` and `2.0.0`'s `+130` to `+453 RPM` lead, receives `beatPenaltyDb = 0`.)
     - **Downstream choking turbulence (`chokePenaltyDb`):**
       If `botRpm > adRpm`, `chokePenaltyDb = clamp(((botRpm - adRpm) / Math.max(300, adRpm)) * 8, 0, 5.0)`; otherwise `0`.
   - Accumulate `aerodeck` and `bottom` acoustic energy into a combined series energy (`seriesEnergy = eAerodeck + eBottom`), scale it by `10 ** ((beatPenaltyDb + chokePenaltyDb) / 10)` before adding it to the room floor and remaining banks, and convert back via `10 * Math.log10(energy)`.
   - In `coolingPerformance`, do not emit extra warnings for mild RPM proximity (already priced into `noiseDba` and `acousticPower`), preserving clean marathon diagnostics. Emit `series-fan-interference` (`severity: 'warn'`, `category: 'airflow'`) only when downstream starvation occurs (`rpms.bottom > rpms.aerodeck + 25` while both spin).

---

## 4. Verification Plan & Affected Tests

- **Update intentional test contract changes:**
  - `src/lib/physics/cfdSolver.test.ts` (L138–143): update `rankBenchmark` test to verify mild overrun (`overTargetSec: 1, thermalViolationDegSec: 0.2`) ranks by `averageScore`, while severe thermal runaway (`thermalViolationDegSec >= 15`) ranks below safe profiles.
  - `src/lib/physics/thermalView.test.ts` (L157–169): update `rankBenchmark` ordering test to match severity-gated ranking (`d > c > b > a` or severe overrun tiering).
- **Add new unit tests:**
  - Continuity across `90.0 °C`: verify `89.95 °C` and `90.05 °C` produce smooth, monotonic stage and snapshot scores without a 20–56 pt cliff, and `0.19 s` carryover doesn't collapse adjacent stages.
  - Balanced scenario weights & consistent marathon weighting: verify standalone `gamingMarathon` uses `simulatedStageSeconds` (`240 s`) and `full` assigns `1/7` weight to each of its 7 scenarios.
  - Proportional grading: verify mild torture-stage overrun does not force `Grade F` while severe sustained overrun does.
  - Series-fan interference: verify `aerodeck` < `bottom` RPM or narrow mismatched `|ΔRPM|` increases `noiseDba` and lowers `bottom` flow/pressure while preserving `balanceErrorCfm < 0.01` and `residualW < 0.02`.
- **Full regression check:** `npm run typecheck` and `npm test` (plus inspecting simulated `1.7.0` vs `2.0.0` `30 °C` `full` scores to verify the cliff/weighting/series fixes work as designed).
