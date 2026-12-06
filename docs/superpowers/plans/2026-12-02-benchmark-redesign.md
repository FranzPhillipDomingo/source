# Benchmark Scoring, Weighting, Ranking & Series-Fan Physics Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate the discontinuous `90.0 °C` scoring cliff, rebalance `full` suite scenario weights, scale ranking and grading proportionally with thermal overrun severity, and model real series-fan aerodynamic/acoustic interference between `aerodeck` and `bottom` in `verticalAerodeck`.

**Architecture:** The redesign updates four tightly focused layers in order: (1) continuous per-tick thermal scoring and tier-downgrade grading in `coolingComparison.ts`, (2) balanced scenario/projected-second stage weighting, normalized severity rates, and severity-gated ranking in `benchmark.ts`, (3) series-fan swirl/starvation P–Q coupling, narrow-RPM beat/choking acoustics, and starvation diagnostic findings in `cfdSolver.ts` + `coolingComparison.ts`, and (4) rubric copy and severity badges in `BenchmarkDialog.tsx` along with updated/expanded tests. Existing `version: 1` `benchmark-history` JSON shape and mass/energy conservation invariants stay intact.

**Tech Stack:** TypeScript 7, Next.js 16 / React 19, Vitest 5 (`npm test`, `npx vitest run`), `tsc --noEmit` (`npm run typecheck`).

**Spec:** [2026-12-02-benchmark-redesign-design.md](file:///C:/Users/Franz/Documents/fancontrol/source/docs/superpowers/specs/2026-12-02-benchmark-redesign-design.md)

## Global Constraints

- Do not reset thermal state between stages inside a scenario (carryover between loads and cooldowns is preserved).
- Do not change `COOLING_TARGETS` (`CPU 90 °C`, `GPU hotspot 97 °C`, `GPU edge 83 °C`, `GPU memory 92 °C`, `SSD 65 °C`, `DIMM A2 71 °C`, `DIMM B2 71 °C`) or `COOLING_SCORE_WEIGHTS` (`0.34 / 0.12 / 0.22 / 0.18 / 0.14`).
- Do not modify saved `stable/` profile configs or historical JSON files in `benchmark-history/`.
- Preserve `benchmark-history/` report compatibility (`version: 1`, `BenchmarkResult` required existing fields intact; any new severity rate fields on `BenchmarkResult` are optional).
- Preserve CFD mass and heat conservation invariants (`balanceErrorCfm < 0.01`, `Math.abs(heatBalance.residualW) < 0.02`, and `gpuPlenum > 0` for properly coordinated AeroDeck profiles).
- Do not touch or stage unrelated pre-existing dirty files in the working tree (`stable/`, `benchmark-history/`, unrelated `src/` files).

## Review Focus

- `temp` exactly at `limit - 0.01`, `limit`, and `limit + 0.01` (e.g., `89.99`, `90.00`, `90.01 °C`) must produce strictly smooth, non-jumping scores in `coolingPerformance` with zero step cliff.
- Custom/short stage arrays without `startsScenario` or `simulatedSampleSeconds` (including sub-second stages like `seconds: 0.25`) must weight strictly by `stage.seconds` and guard against `stage.seconds <= 0` division.
- Synthetic `BenchmarkResult` test objects passed to `rankBenchmark` with omitted `meanExcessC`/`overTargetFrac` must fall back cleanly to `thermalViolationDegSec >= 15` without breaking `SCORE_TIE_POINTS` tie ordering.
- Vertical AeroDeck layouts where either `aerodeck` or `bottom` is removed (`undefined`) or stopped (`rpm <= 5`) must incur zero series swirl/starvation derating, zero beat/choking noise, and zero `series-fan-interference` findings.
- Horizontal layouts (`caseLayout !== 'verticalAerodeck'`) and profiles with omitted `fanHardware` overrides must execute `updateFanPressure` and `computeNoiseDba` cleanly without `undefined` dereferences.

---

### Task 1: Continuous Thermal Penalty & Tier-Downgrade Grading in `coolingComparison.ts`

**Files:**
- Modify: `src/lib/physics/coolingComparison.ts:107-161,269-298,483`
- Test: `src/lib/physics/cfdSolver.test.ts`

**Interfaces:**
- Consumes: `CFDMetrics`, `COOLING_TARGETS`, `scoreCooling` in `src/lib/physics/coolingComparison.ts`.
- Produces:
  - `scoreToGrade(score: number, overTargetCount?: number, criticalFaultCount?: number): ScoreGrade` where `overTargetCount === 1` downgrades the base score tier by 1 letter (`S→A`, `A→B`, `B→C`, `C→D`, `D→F`, `F→F`) and `overTargetCount >= 2` or `criticalFaultCount > 0` or `score < 38` returns `'F'`.
  - Smooth `coolingPerformance(metrics, ambientC, activeFaults?)` with continuous penalties across `temp === limit` (no `+22` / `+14` step jump and no `score <= 45` clamp).

- [ ] **Step 1: Write failing tests for `90.0 °C` continuity and proportional `scoreToGrade` downgrades**

Add tests in `src/lib/physics/cfdSolver.test.ts` verifying:
1. `coolingPerformance` continuity at `89.99 °C`, `90.00 °C`, and `90.01 °C` CPU (`Math.abs(score(89.99) - score(90.00)) < 0.2` and `Math.abs(score(90.00) - score(90.01)) < 0.5`, strictly decreasing across the boundary) and smooth decline up to `95 °C` while `preferredProfile(cool, hot)` still returns `'A'`.
2. `scoreToGrade(85, 1, 0) === 'A'`, `scoreToGrade(76, 1, 0) === 'B'`, `scoreToGrade(68, 1, 0) === 'C'`, `scoreToGrade(55, 1, 0) === 'D'`, `scoreToGrade(45, 1, 0) === 'F'`, and `scoreToGrade(85, 2, 0) === 'F'`.

- [ ] **Step 2: Run the new tests to verify they fail**

Run: `npx vitest run src/lib/physics/cfdSolver.test.ts -t "continuity|scoreToGrade"`
Expected: FAIL because `coolingPerformance` drops > 20 points between `89.99 °C` and `90.01 °C` and `scoreToGrade(85, 1, 0)` returns `'D'`.

- [ ] **Step 3: Implement continuous thermal penalties and tier-downgrade `scoreToGrade` in `src/lib/physics/coolingComparison.ts`**

- Update `scoreToGrade(score, overTargetCount = 0, criticalFaultCount = 0)` using ordered tiers `['S', 'A', 'B', 'C', 'D', 'F']`: return `'F'` if `criticalFaultCount > 0 || overTargetCount >= 2 || score < 38`; resolve base index from thresholds `[84, 74, 64, 52, 38]`; if `overTargetCount === 1`, shift index `+ 1` clamped to `'F'`.
- In `coolingPerformance`:
  - Compute `marginPenalty = headroomC < 4 ? clamp((4 - Math.max(0, headroomC)) * 3.5, 0, 14) : 0`.
  - Compute `extraSensors = Math.max(0, overTarget.length - 1)`.
  - Compute `overshootPenalty = overTarget.length > 0 ? overshootC * 8 + (overshootC ** 1.5) * 2.5 + extraSensors * 4 : 0`.
  - Compute `directThermalDed = overTarget.length > 0 ? overshootC * 3.5 + extraSensors * 3 : 0`.
  - Remove `if (overTarget.length > 0) score = Math.min(score, clamp(45 - ...))`.
  - Compute `overTargetSeverity = overTarget.length === 0 ? 0 : (overTarget.length > 1 || overshootC >= 3.0) ? 2 : 1` and pass it to `scoreToGrade(score, overTargetSeverity, unsafeFallbacks.length + stalledBanks.length)`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/physics/cfdSolver.test.ts`
Expected: PASS (all existing `cfdSolver.test.ts` tests and new Task 1 tests green; note existing `rankBenchmark` test still passes until Task 2 changes `rankBenchmark`).

---

### Task 2: Continuous Stage Scoring, Balanced Scenario Weights, and Severity-Gated Ranking in `benchmark.ts`

**Files:**
- Modify: `src/lib/physics/benchmark.ts:262-299,381-406,455-510,906-913`
- Modify: `src/lib/physics/cfdSolver.test.ts:138-144`
- Modify: `src/lib/physics/thermalView.test.ts:157-170`

**Interfaces:**
- Consumes: `scoreToGrade`, `scoreCooling`, `SCORE_TIE_POINTS` from `src/lib/physics/coolingComparison.ts`.
- Produces:
  - Optional fields on `BenchmarkResult`: `overTargetFrac?: number` and `meanExcessC?: number` (always populated by `summarizeProfile`).
  - Exported `hasSevereThermalOverrun(result: Pick<BenchmarkResult, 'overTargetSec' | 'thermalViolationDegSec' | 'overTargetFrac' | 'meanExcessC'>): boolean`.
  - Exported `computeBenchmarkScoreWeights(stages: readonly BenchmarkStage[]): number[]` for deterministic scenario-balanced weighting (`1 / scenarioCount` per `startsScenario` group when `>= 2` groups exist, else `simulatedStageSeconds(stage)`).
  - Updated `rankBenchmark(results: readonly BenchmarkResult[])` sorting by `hasCriticalFault` → `hasSevereThermalOverrun` → `averageScore` (with `SCORE_TIE_POINTS` tie window) → `thermalViolationDegSec` → `overTargetSec`.

- [ ] **Step 1: Write/update failing tests in `src/lib/physics/cfdSolver.test.ts` and `src/lib/physics/thermalView.test.ts`**

1. Update `cfdSolver.test.ts` (`L138–143`) and `thermalView.test.ts` (`L157–169`) `rankBenchmark` tests to assert:
   - Mild thermal overrun (`overTargetSec: 1.0`, `thermalViolationDegSec: 0.2`, `averageScore: 68.12345`) ranks ahead of a lower-scoring zero-overrun profile (`averageScore: 55.12341`), while a severe thermal overrun (`thermalViolationDegSec: 20` or `meanExcessC: 0.8`) ranks behind safe profiles regardless of score; and near-tie `SCORE_TIE_POINTS` ordering still works.
2. Add tests in `cfdSolver.test.ts` verifying:
   - **Carryover / no `0.00` collapse:** Stage with `0.2 s` mild overrun at `+0.5 °C` (`~0.05 °C·s`) loses `< 1.5` points rather than collapsing below `44`; sustained `+1 °C` overrun drops proportionally without collapsing to `0.00`.
   - **Consistent marathon & balanced `full` weights:** `computeBenchmarkScoreWeights(BENCHMARK_SUITES.full.stages)` assigns equal total weight (`1 / 7` within `1e-9`) to each of the 7 scenarios, and standalone `gamingMarathon` weights its stages by `[60, 120, 60]` (`simulatedStageSeconds`) while custom stage arrays without `simulatedSampleSeconds` still weight strictly by `stage.seconds`.
   - **Proportional grading:** `summarizeProfile` / `runBenchmark` with a mild localized overrun (`meanExcessC < 0.08 && overTargetFrac < 0.05`) keeps the earned grade (or downgrades 1 tier when moderate), whereas severe sustained overrun (`meanExcessC >= 0.65 || overTargetFrac >= 0.30`) produces `'F'`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/physics/cfdSolver.test.ts src/lib/physics/thermalView.test.ts`
Expected: FAIL on the new weighting/grading/smooth-stage assertions and updated `rankBenchmark` expectations.

- [ ] **Step 3: Implement balanced weights, smooth stage deduction, `hasSevereThermalOverrun`, and `rankBenchmark` in `src/lib/physics/benchmark.ts`**

- Add `export function computeBenchmarkScoreWeights(stages: readonly BenchmarkStage[]): number[]`:
  - Map each stage to `Math.max(1e-6, simulatedStageSeconds(stage))`.
  - Partition indices at every `stage.startsScenario` boundary (starting group 0 at index 0). If `groups.length >= 2`, scale each group's weights so every group sums to `1 / groups.length`.
- Add `export function hasSevereThermalOverrun(result: Pick<BenchmarkResult, 'overTargetSec' | 'thermalViolationDegSec' | 'overTargetFrac' | 'meanExcessC'>): boolean`:
  - Return `false` if `result.overTargetSec <= 0 && result.thermalViolationDegSec <= 0`.
  - If `result.meanExcessC !== undefined && result.overTargetFrac !== undefined`, return `result.meanExcessC >= 0.65 || result.overTargetFrac >= 0.30`.
  - Otherwise fall back to `result.thermalViolationDegSec >= 15`.
- Update `rankBenchmark` to compare `hasCriticalFault`, then `hasSevereThermalOverrun`, then `averageScore` (using `SCORE_TIE_POINTS` in both comparator grouping and leader progression), then `thermalViolationDegSec`, then `overTargetSec`.
- In `benchmarkWork` stage finalization (`L906–912`): remove `thermalCeiling`, compute `overFrac = reading.overTargetSec / Math.max(1e-6, stage.seconds)`, `meanExcessC = reading.thermalViolationDegSec / Math.max(1e-6, stage.seconds)`, `stageThermalDed = reading.overTargetSec > 0 ? clamp(overFrac * 18 + meanExcessC * 12, 0, 60) : 0`, and set `reading.score = Math.min(faultCeiling, scoreCooling(reading.subScores, directDeductions + stageThermalDed))`.
- In `summarizeProfile`: compute `scoreWeights = computeBenchmarkScoreWeights(stages)`, `overTargetFrac = scoreAverage((r, i) => r.overTargetSec / Math.max(1e-6, stages[i].seconds))`, `meanExcessC = scoreAverage((r, i) => r.thermalViolationDegSec / Math.max(1e-6, stages[i].seconds))`, compute `overTargetPenalty` (`2` if `hasSevereThermalOverrun(...)`, `1` if `overTargetSec > 0 && (meanExcessC >= 0.08 || overTargetFrac >= 0.05)`, else `0`), pass to `scoreToGrade`, and include `overTargetFrac` and `meanExcessC` on the returned `BenchmarkResult`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/physics/cfdSolver.test.ts src/lib/physics/thermalView.test.ts src/app/api/benchmark-history/route.test.ts`
Expected: PASS.

---

### Task 3: Series-Fan Swirl/Starvation Pressure & Beat/Choking Acoustics in `cfdSolver.ts` & `coolingComparison.ts`

**Files:**
- Modify: `src/lib/physics/cfdSolver.ts:1269-1295,1435-1447,1684`
- Modify: `src/lib/physics/coolingComparison.ts` (add `series-fan-interference` issue when downstream starvation occurs)
- Test: `src/lib/physics/cfdSolver.test.ts`

**Interfaces:**
- Consumes: `this.bounds.layout`, `this.profile.fanHardware`, `FAN_CURVES`, `ratedFanRpm` in `src/lib/physics/cfdSolver.ts`; `metrics.caseLayout`, `metrics.rpms` in `src/lib/physics/coolingComparison.ts`.
- Produces:
  - Series P–Q swirl/starvation derating on `bank === 'bottom'` in `B4CFDSolver.updateFanPressure` when `isVertical && adRpm > 5 && botRpm > 5`.
  - Series acoustic beat & choking energy scaling in `B4CFDSolver.computeNoiseDba`.
  - `CoolingIssue` (`id: 'series-fan-interference'`, `severity: 'warn'`, `category: 'airflow'`) in `coolingPerformance` when `metrics.caseLayout === 'verticalAerodeck' && (metrics.rpms.aerodeck ?? 0) > 5 && (metrics.rpms.bottom ?? 0) > (metrics.rpms.aerodeck ?? 0) + 25`.

- [ ] **Step 1: Write failing tests for series-fan interference and layout/stopped-fan safety**

Add tests in `src/lib/physics/cfdSolver.test.ts` verifying:
1. When a `verticalAerodeck` profile runs mismatched series fans at narrow RPM gap (e.g., `Corsair RS120` at ~`560 RPM` in front of `ARCTIC P12 Pro Reverse` at ~`520 RPM`) vs. a wide RPM lead (`>= 130 RPM`) or matched fans, narrow mismatched series operation produces higher `diagnostics.noiseDba` and slightly reduced `bottom` flow/pressure, while `balanceErrorCfm < 0.01` and `Math.abs(heatBalance.residualW) < 0.02`.
2. When downstream `bottom` spins faster than `aerodeck` (`botRpm > adRpm + 25`), `coolingPerformance` emits `series-fan-interference` (`warn:airflow`), `noiseDba` rises due to choking turbulence, and `bottom` pressure is derated compared to an equal-RPM/upstream-lead baseline.
3. Edge cases: when `bottom` is omitted (`no-bottom`) or stalled (`stallBottomFans: true` or `stallAerodeckFans: true` or `0%` PWM), or when `caseLayout === 'horizontal'` with missing `fanHardware`, zero series penalties/warnings occur and no `undefined` errors are thrown.

- [ ] **Step 2: Run the new tests to verify they fail**

Run: `npx vitest run src/lib/physics/cfdSolver.test.ts -t "series-fan|interference"`
Expected: FAIL because `computeNoiseDba`, `updateFanPressure`, and `coolingPerformance` currently apply no series coupling or `series-fan-interference` warning.

- [ ] **Step 3: Implement series-fan helpers and apply them in `cfdSolver.ts` and `coolingComparison.ts`**

- In `src/lib/physics/cfdSolver.ts`, add a private helper `private seriesFanMismatch(): { ratedRpmRatio: number; pressureMismatch: number }` reading `this.profile.fanHardware?.aerodeck` / `.bottom` with `FAN_CURVES` fallbacks (`ratedRpm` and `points[0][1]`).
- In `updateFanPressure(density)`: when `isVertical && bank === 'bottom' && (this.rpms.aerodeck ?? 0) > 5 && (this.rpms.bottom ?? 0) > 5`, compute:
  - `swirlFactor = clamp(1 - 0.14 * clamp(ratedRpmRatio - 1.15, 0, 0.5) - 0.06 * pressureMismatch, 0.88, 1)`
  - `starveRatio = botRpm / Math.max(100, adRpm)` and `starveFactor = botRpm > adRpm ? clamp(1 - 0.40 * (starveRatio - 1), 0.50, 1) : 1`
  - Multiply `this.fanPressure[disk]` by `swirlFactor * starveFactor`.
- In `computeNoiseDba(rpms, filterDrag, dust)`: accumulate `aerodeck` and `bottom` sound energies separately into `seriesEnergy`. When `this.bounds.layout === 'verticalAerodeck' && (rpms.aerodeck ?? 0) > 5 && (rpms.bottom ?? 0) > 5`:
  - Compute `rpmGap = Math.abs(adRpm - botRpm)`, `meanRpm = 0.5 * (adRpm + botRpm)`, `speedScale = clamp((meanRpm - 400) / 1400, 0.25, 1)`, `mismatchScale = clamp(0.35 + 1.3 * clamp(ratedRpmRatio - 1.0, 0, 0.5) + 0.35 * pressureMismatch, 0.35, 1.0)`.
  - `beatFactor = clamp(1 - rpmGap / 120, 0, 1) * (rpmGap >= 5 ? 1 : 0.35)`
  - `beatPenaltyDb = 3.2 * mismatchScale * speedScale * beatFactor`
  - `chokePenaltyDb = botRpm > adRpm ? clamp(((botRpm - adRpm) / Math.max(300, adRpm)) * 8, 0, 5.0) : 0`
  - Scale `seriesEnergy *= 10 ** ((beatPenaltyDb + chokePenaltyDb) / 10)` before adding `seriesEnergy` into `energy`.
- In `src/lib/physics/coolingComparison.ts` (`coolingPerformance`): when `metrics.caseLayout === 'verticalAerodeck' && (metrics.rpms.aerodeck ?? 0) > 5 && (metrics.rpms.bottom ?? 0) > (metrics.rpms.aerodeck ?? 0) + 25`, push `{ id: 'series-fan-interference', severity: 'warn', category: 'airflow', label: ... , detail: ... }`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/physics/cfdSolver.test.ts src/lib/physics/stable-release.test.ts`
Expected: PASS (all CFD conservation, `gpuPlenum > 0`, `1.1.5`/`1.5.0`/`1.7.0`/`2.0.0` stable release tests, and new series-fan tests pass).

---

### Task 4: Update `BenchmarkDialog.tsx` UI Badges & Rubric Copy + Full Regression Verification

**Files:**
- Modify: `src/components/BenchmarkDialog.tsx:270-303,444-455,568-581,1178-1184`
- Test: `src/app/api/profiles/route.test.ts`, full `npm test`, `npm run typecheck`

**Interfaces:**
- Consumes: `hasSevereThermalOverrun`, `SCORE_TIE_POINTS`, `BENCHMARK_SUITES` from `src/lib/physics/benchmark.ts` and `coolingComparison.ts`.
- Produces: Severity-aligned overview badges (`Fault fail`, `Thermal runaway`, `Minor thermal overrun`), severity-aligned stage/stress row sorting, and accurate rubric copy in `BenchmarkDialog.tsx`.

- [ ] **Step 1: Update `src/components/BenchmarkDialog.tsx` ranking badges, stage sorters, and rubric text**

- Import `hasSevereThermalOverrun` from `@/lib/physics/benchmark`.
- In overview cards (`L272–301`): compute `severeOverrunGate = !criticalGate && hasSevereThermalOverrun(result)` and `minorOverrun = !criticalGate && !severeOverrunGate && result.overTargetSec > 0`; show `Thermal runaway` tag for `severeOverrunGate` and `Minor thermal overrun` warn tag for `minorOverrun`.
- In stress-stage and per-stage sorting (`L444–455`, `L568–581`): sort critical faults last, then severe stage overruns (`reading.thermalViolationDegSec / Math.max(1e-6, stage.seconds) >= 0.65 || reading.overTargetSec / Math.max(1e-6, stage.seconds) >= 0.5`), then `score` descending (with `overTargetSec` for exact ties). Update `best` highlight match to compare `(value.overTargetSec > 0)` severity tier instead of raw `> 0`.
- Update rubric copy (`L1178–1183`) to reflect: critical faults and severe thermal runaway rank last, minor/localized overruns rank by overall score with proportional degree-second penalties, and `full` assigns equal weight across all 7 scenarios using `simulatedStageSeconds`.

- [ ] **Step 2: Run full typecheck and test suite**

Run:
- `npm run typecheck`
- `npm test`
Expected: `tsc --noEmit` exits 0 with zero errors; all Vitest suites in `src/**/*.test.ts` pass.

- [ ] **Step 3: Sanity-check simulated `1.7.0` vs. `2.0.0` under the redesigned benchmark**

Run a quick Vitest/Node check (or `testing/aerodeck-2.0.0/evaluate.spec.ts` / `testing/aerodeck-1.7.0/evaluate.spec.ts` read-only comparison) confirming:
- `2.0.0` no longer collapses to `0.00` on Stage #11 or gets `-33` pts on Stage #08 `0.19 s` carryover.
- `1.7.0` (`30 °C`) reflects realistic beat-noise pricing at narrow `+44 RPM` idle/1080p offsets while `1.7.0` and `2.0.0` receive meaningful differentiated grades and scenario-balanced scores.

---

## Self-Review

1. **Spec coverage:**
   - Section 3.1 (Continuous thermal penalty in `coolingComparison.ts` and `benchmark.ts`) → Tasks 1 & 2.
   - Section 3.2 (Consistent `simulatedStageSeconds` + `1/7` equal scenario weight in `full`) → Task 2.
   - Section 3.3 (Normalized severity metrics, `hasSevereThermalOverrun`, `rankBenchmark`, proportional `scoreToGrade`, `BenchmarkDialog.tsx` badges & rubric) → Tasks 1, 2, & 4.
   - Section 3.4 (Series-fan swirl/starvation `updateFanPressure`, beat/choking `computeNoiseDba`, `series-fan-interference` `CoolingIssue`) → Task 3.
2. **Type consistency:** `overTargetFrac?: number`, `meanExcessC?: number`, `hasSevereThermalOverrun`, `computeBenchmarkScoreWeights`, and `scoreToGrade` match verbatim across Tasks 1, 2, and 4.
3. **Review Focus coverage:** Every one of the 5 Review Focus items has explicit assertions in Tasks 1, 2, or 3.
