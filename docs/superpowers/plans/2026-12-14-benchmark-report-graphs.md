# Benchmark Report Graph View + Inline Leaderboard Report Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record compact per-stage telemetry time series during benchmarks, add a "Graph View" tab with synchronized playback charts to the full benchmark report, and render the full report inline inside leaderboard rows instead of handing off to history/dialog.

**Architecture:** New pure module `src/lib/physics/benchmarkSeries.ts` defines the columnar `BenchmarkStageSeries`, collects/rounds per-tick samples, downsamples to 48 points per stage, and builds legacy stage-level fallback series. `benchmark.ts` attaches `series` to each `BenchmarkReading`; `buildBenchmarkReport` strips it from duplicated stage telemetry. The report tab UI is extracted from `BenchmarkDialog.tsx` into `BenchmarkReportView.tsx` (with `leaderboardSlot`/`toolbar` props), a new `BenchmarkTelemetryCharts.tsx` renders the Graph View from a pure timeline builder, and `FdsLeaderboard.tsx` lazily fetches saved reports and renders `BenchmarkReportView` inline in expanded rows.

**Tech Stack:** TypeScript, React 19 client components, Next.js 16, Vitest (node environment, `src/**/*.test.ts`), inline SVG charts, existing CSS custom properties in `src/app/globals.css`.

**Spec:** `docs/superpowers/specs/2026-12-14-benchmark-report-graphs-design.md`

## Global Constraints

- No new dependencies (`package.json` unchanged).
- Do not commit unless the user asks (repo is git, branch main; harness rule).
- `series` is optional on `BenchmarkReading`; older saved reports without it must remain renderable.
- `SERIES_MAX_POINTS = 48` points per stage.
- `/api/benchmark-history` list response shape unchanged (summaries stay light).
- Tests run with `npx vitest run <path>`; typecheck with `npm run typecheck`.
- Chart accessibility: legend toggles use `aria-pressed`, each chart has `role="img"` + label, data-table `<details>` fallback, no reliance on color alone (dash patterns + labels), no automatic animations.

## Review Focus

- Legacy saved report lacking `series`, `bankDutyMean`, or `profileDefinitions`: Graph View must still render (fallback/omitted columns) and inline report must load without throwing.
- Unknown/custom profile id in a saved report not present in the built-in registry: `getProfile` lookups must not crash report rendering.
- Full-suite runs split across scenario worker slices: assembled readings keep `series` aligned to the right stage index.
- Report fetch failure/404 in leaderboard expansion: inline error with Retry, row remains usable.
- Re-expanding rows / switching rows: per-report cache returns the correct report id, not a stale one from another row.

---

### Task 1: Telemetry series module (`benchmarkSeries.ts`)

**Files:**
- Create: `src/lib/physics/benchmarkSeries.ts`
- Test: `src/lib/physics/benchmarkSeries.test.ts`

**Interfaces:**
- Produces:
  - `SERIES_MAX_POINTS = 48`
  - `interface BenchmarkStageSeries` with `t: number[]` plus columns:
    `cpu, hotspot, edge, vram, ssd, dimm, coolant, caseAir, caseShell, psu, noise,`
    `rpmRadiator, rpmTop, rpmBottom, rpmAerodeck, rpmPump, rpmGpu,`
    `dutyRadiator, dutyTop, dutyBottom, dutyAerodeck, dutyPump, dutyGpu,`
    `rejectedW, powerW, unfilteredCfm, netIntake, netExhaust, backflowCfm, bypassPct,`
    `casePressurePa, stagnantHotPct, dustRateMgHr` (all `number[]`).
  - `type BenchmarkSeriesColumn = Exclude<keyof BenchmarkStageSeries, 't'>`
  - `const BENCHMARK_SERIES_COLUMNS: readonly BenchmarkSeriesColumn[]`
  - `interface SeriesPerformanceSample { noiseDba: number; rejectedW: number; powerW: number }`
  - `function createSeriesCollector(): BenchmarkStageSeries`
  - `function appendSeriesSample(series: BenchmarkStageSeries, sample: CFDMetrics, performance: SeriesPerformanceSample, t: number): void`
  - `function finalizeSeries(raw: BenchmarkStageSeries, maxPoints?: number): BenchmarkStageSeries | undefined`
  - `interface LegacyStageReading { seconds: number; cpuPeakC: number; hotspotPeakC: number; edgePeakC: number; vramPeakC: number; ssdPeakC: number; dimmPeakC: number; coolantPeakC: number; caseAirPeakC?: number; caseShellPeakC?: number; psuPeakC?: number; noiseMeanDba: number; bankDutyMean?: Partial<Record<'radiator' | 'top' | 'bottom' | 'aerodeck' | 'pump', number>> }`
  - `interface LegacyFanCurves { radiator: CurvePoint[]; top: CurvePoint[]; bottom: CurvePoint[]; aerodeck: CurvePoint[]; pump: CurvePoint[] }`
  - `function resolveLegacyFanCurves(profile: Pick<ProfileDefinition, 'fanHardware'> | undefined): LegacyFanCurves`
  - `function buildLegacyStageSeries(reading: LegacyStageReading, curves: LegacyFanCurves): BenchmarkStageSeries`
- Consumes: `CFDMetrics` from `./cfdSolver`; `DEFAULT_BANK_HARDWARE` from `@/lib/fanHardware`; `RPM_CALIBRATION`, `interpolateCurve`, `CurvePoint`, `ProfileDefinition` from `@/lib/fanProfiles`.

- [ ] **Step 1: Write the failing test `src/lib/physics/benchmarkSeries.test.ts`**

Assertions:
```ts
import { describe, expect, it } from 'vitest';
import {
  BENCHMARK_SERIES_COLUMNS, SERIES_MAX_POINTS, appendSeriesSample, buildLegacyStageSeries,
  createSeriesCollector, finalizeSeries, resolveLegacyFanCurves,
} from './benchmarkSeries';

// appendSeriesSample: using a minimal CFDMetrics-like fixture (cast as CFDMetrics),
// after one append every column length === 1; t[0] === 1.25;
// rpm values rounded to integers (e.g. rpmRadiator 1030.6 -> 1031),
// temps/noise rounded to 1 decimal, duty rounded to 1 decimal.

// finalizeSeries: append 200 samples (t = i * 0.25, constant cpu = 60);
// result length === SERIES_MAX_POINTS; t[0] === raw.t[0]; t.at(-1) === raw.t.at(-1);
// t non-decreasing; cpu every entry === 60; empty collector -> undefined;
// <= 48 samples returns all points unchanged in length.

// buildLegacyStageSeries: reading with all peaks, noiseMeanDba 33.5,
// seconds 20, bankDutyMean { radiator: 24, top: 50, bottom: 18, aerodeck: 30, pump: 100 };
// curves = resolveLegacyFanCurves(undefined);
// result.t deep-equals [10]; cpu[0] === reading.cpuPeakC; noise[0] === 33.5;
// rpmRadiator[0] ≈ interpolateCurve(curves.radiator, 24) (closeTo 0 decimal);
// rpmPump[0] ≈ interpolateCurve(curves.pump, 100);
// when bankDutyMean is undefined, rpmRadiator[0] is NaN and unfilteredCfm[0] is NaN.
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/physics/benchmarkSeries.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `src/lib/physics/benchmarkSeries.ts`**

- `appendSeriesSample` pushes: `t`; `sample.physicalTemps.{cpu,hotspot,edge,vram,ssd,dimm1/dimm3 -> dimm: Math.max(dimm1,dimm3)}`; `sample.coolantC`; `sample.diagnostics.{meanAirTempC, caseShellTempC, psuC, noiseDba, unfilteredIntakeCfm, dustIngressMgHr, stagnantHotPct, backflowCfm, bypassPct}`; `sample.pressuresPa.caseMean`; `sample.flowsCfm.{netIntake, netExhaust}`; `sample.rpms.{radiator,top,bottom ?? 0,aerodeck ?? 0,pump,gpu}`; `sample.duties.{radiator,top,bottom ?? 0,aerodeck ?? 0,pump,gpu}`; `performance.{noiseDba, rejectedW, powerW}`.
- Rounding: `Math.round` for RPM; `Number(x.toFixed(1))` for temps/noise/duty/flows/stagnant/watts; `Number(x.toFixed(2))` for `casePressurePa`, `dustRateMgHr`; non-finite → `0`.
- `finalizeSeries`: return `undefined` when `raw.t.length === 0`; return a copy unchanged when length ≤ `maxPoints`; else partition raw indices into `maxPoints` contiguous buckets (`start = Math.floor(i * n / maxPoints)`, `end = Math.max(start + 1, Math.floor((i + 1) * n / maxPoints))`), average each column over the bucket (mean of finite values, `t` averaged too).
- `resolveLegacyFanCurves`: for `radiator/top/bottom/aerodeck` use `(profile?.fanHardware?.[bank] ?? DEFAULT_BANK_HARDWARE[bank]).rpmByPwm`; `pump: RPM_CALIBRATION.pump`.
- `buildLegacyStageSeries`: one sample at `t = reading.seconds / 2`; temps from `*PeakC` (optional fields default `NaN`); `noise = noiseMeanDba`; chassis RPM via `duty <= 0 || duty < points[0][0] ? 0 : interpolateCurve(points, duty)`; pump via `interpolateCurve(curves.pump, duty)`; duty columns from `bankDutyMean`; `rpmGpu`, `dutyGpu`, power/airflow/pressure/dust columns `NaN`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/physics/benchmarkSeries.test.ts`
Expected: PASS.

---

### Task 2: Capture series in benchmark runs and reports

**Files:**
- Modify: `src/lib/physics/benchmark.ts` (`BenchmarkReading` near line 212; `runBenchmarkGenerator` near lines 783-1103)
- Modify: `src/lib/benchmarkHistory.ts` (`BenchmarkHistoryReport` near line 123; `buildBenchmarkReport` near line 1053)
- Test: extend `src/lib/physics/benchmarkSeries.test.ts`

**Interfaces:**
- Consumes: `createSeriesCollector`, `appendSeriesSample`, `finalizeSeries`, `BenchmarkStageSeries` from Task 1.
- Produces: `BenchmarkReading.series?: BenchmarkStageSeries`; stage telemetry in `BenchmarkHistoryReport` omits `series` (`Omit<BenchmarkResult['readings'][number], 'score' | 'subScores' | 'series'>`).

- [ ] **Step 1: Write failing test (append to `benchmarkSeries.test.ts`)**

```ts
import { benchmarkSteps, type BenchmarkResult } from './benchmark';
import { buildBenchmarkReport } from '@/lib/benchmarkHistory';
import { DEFAULT_UNCERTAINTIES } from './cfdSolver';

it('records per-stage series in benchmark results and strips it from report stage telemetry', () => {
  const stages = [{ workload: 'gaming' as const, seconds: 3, category: 'gaming' as const }];
  const inputs = {
    ambientC: 25, profileId: 'stable', cpuWatts: 76, gpuWatts: 235,
    uncertainties: DEFAULT_UNCERTAINTIES, faults: {}, gpuZeroRpm: false,
  } as never; // build via existing test helper shape if stricter typing is needed
  const steps = benchmarkSteps({ inputs, profiles: ['stable'] }, stages);
  let next = steps.next();
  while (!next.done) next = steps.next();
  const result: BenchmarkResult = next.value[0];
  const series = result.readings[0].series;
  expect(series).toBeDefined();
  expect(series!.t.length).toBeLessThanOrEqual(SERIES_MAX_POINTS);
  for (const col of BENCHMARK_SERIES_COLUMNS) expect(series![col].length).toBe(series!.t.length);
  expect(series!.t[0]).toBeGreaterThanOrEqual(0);
  expect(series!.t.at(-1)).toBeGreaterThan(series!.t[0]!);

  const report = buildBenchmarkReport({
    results: [result], suiteId: 'full', inputs, speed: 'instant', wallMs: null,
    fromCache: false, profileName: () => 'Stable', stages: stages as never,
  });
  expect(report.results[0].readings[0].series).toBeDefined();
  expect('series' in report.profiles[0].stages[0].telemetry).toBe(false);
});
```
(Use the same `SimulationInputs` shape as `src/lib/physics/benchmarkScenarios.test.ts` so typecheck passes; construct `BENCHMARK_SUITES.full.stages.slice(0, 1)` overridden to `{ ...first, seconds: 3 }` only if needed — `stagesOverride` should match the single-stage array passed to `benchmarkSteps`.)

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/physics/benchmarkSeries.test.ts`
Expected: FAIL (`series` undefined / property missing).

- [ ] **Step 3: Implement capture**

- `benchmark.ts`:
  - Import from `./benchmarkSeries`; add `series?: BenchmarkStageSeries;` to `BenchmarkReading`.
  - In each stage before tick loop: `const rawSeries = createSeriesCollector();`.
  - Change `recordSampleMetrics(sample, dt, weight)` to `recordSampleMetrics(sample, dt, weight, t: number)`; call `appendSeriesSample(rawSeries, sample, performance, t)` inside.
  - Yield branch call: `recordSampleMetrics(sample, bDt, weight, bEndSec)`; non-yield branch: `recordSampleMetrics(sample, dt, weight, endSec)`; macro branch: `recordSampleMetrics(sample, chunkDt, chunkDt / effectiveDuration, sampleEnd + (c + 1) * chunkDt)`.
  - Before `reading.issues = [...issueMap.values()]; readings.push(reading);`: `const series = finalizeSeries(rawSeries); if (series) reading.series = series;`.
- `benchmarkHistory.ts`:
  - Update `BenchmarkHistoryReport.profiles[].stages[].telemetry` type to omit `'series'` too.
  - In `buildBenchmarkReport` stage mapping destructure `series: _series` out: `readings.map(({ score, subScores: stageSubScores, series: _series, ...telemetry }, index)`.

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/physics/benchmarkSeries.test.ts src/lib/benchmarkHistory.test.ts src/app/api/benchmark-history/route.test.ts src/lib/physics/benchmarkScenarios.test.ts`
Expected: PASS.

---

### Task 3: Extract `BenchmarkReportView` from `BenchmarkDialog`

**Files:**
- Create: `src/components/BenchmarkReportView.tsx`
- Modify: `src/components/BenchmarkDialog.tsx` (remove moved code, import view, shrink `BenchmarkResults`)

**Interfaces:**
- Produces:
  - `type BenchmarkReportTabId = 'overview' | 'leaderboard' | 'badmetrics' | 'stress' | 'stages'` (Task 4 adds `'graphs'`)
  - `function BenchmarkReportView(props: { results: BenchmarkResult[]; suiteId: BenchmarkSuiteId; inputs: SimulationInputs; speed: BenchmarkSpeed; wallMs: number | null; fromCache: boolean; profiles: readonly ProfileDefinition[]; savedHistoryId: string | null; stagesOverride?: readonly BenchmarkStage[]; toolbar?: React.ReactNode; leaderboardSlot?: React.ReactNode }): JSX.Element`
  - `export function buildMarkdownSummary(ranked: ReturnType<typeof rankBenchmark>, suiteLabel: string, inputs: SimulationInputs, stages: readonly BenchmarkStage[]): string`
  - `export function stageEnvironmentLabel(inputs: SimulationInputs, stage: BenchmarkStage): string`
  - `export { profileChannelTag }`
- Consumes: existing imports from `BenchmarkDialog.tsx` for the moved helpers (`deltaC`, `stageHasSevereOverrun`, `stageHasCriticalFault`, `sortStageRows`, `IssueRow`, `GradeBadge`, `PROFILE_CHANNEL_TAGS`, `benchmarkStageEnvironment`, etc.).

- [ ] **Step 1: Create `BenchmarkReportView.tsx`**

- Move from `BenchmarkDialog.tsx`: `profileChannelTag`/`PROFILE_CHANNEL_TAGS`, `stageEnvironmentLabel`, `deltaC`, `stageHasSevereOverrun`, `stageHasCriticalFault`, `sortStageRows`, `IssueRow`, `GradeBadge`, `buildMarkdownSummary`, and the tabs/panels from `BenchmarkResults` (tab state `activeTab`, `scenarioFilter`, `issuesOnly`, `copyStatus`/`manualCopyText` stay in `BenchmarkDialog` only if toolbar needs them — keep copy toolbar in `BenchmarkDialog`; `BenchmarkReportView` owns tab state and the `toolbar` prop rendered above the tablist).
- Build tabs dynamically in order: `overview`, `leaderboard` only when `leaderboardSlot` is provided, `badmetrics`, `stress`, `stages`. Keyboard arrow handling preserved.
- Overview panel uses props `savedHistoryId`, `fromCache`, `wallMs`, `speed`, `inputs`; compute `ranked`, `allScores`, `winning`, `scenarios`, `insights` inside the view. Profile lookup for channel tags: `profiles.find(p => p.id === result.profileId) ?? (try getProfile catch undefined)` so custom/unknown ids never throw.
- Keep all existing CSS class names/markup for the four panels unchanged.
- Render `{toolbar}` above the tablist and `{activeTab === 'leaderboard' && leaderboardSlot}` in its tabpanel.

- [ ] **Step 2: Update `BenchmarkDialog.tsx`**

- `BenchmarkResults` keeps: `ranked`, `stages`, `leaderboardEntries`, `currentProfileIds`, copy JSON/Markdown handlers + `copyStatus`/`manualCopyText`, save button, and `manualCopyText` textarea.
- Replace its tablist + panels with `<BenchmarkReportView ... toolbar={...} leaderboardSlot={<FdsLeaderboard variant="embedded" entries={leaderboardEntries} currentProfileIds={currentProfileIds} />} />`.
- Keep `loadHistoryReport`, save, delete, history view, live stats untouched.
- Import `stageEnvironmentLabel`, `profileChannelTag`, `buildMarkdownSummary` back from `./BenchmarkReportView` (or for `buildMarkdownSummary` keep a small wrapper if needed; avoid duplication).

- [ ] **Step 3: Verify**

Run: `npm run typecheck`
Expected: PASS (no errors).
Run: `npm test`
Expected: PASS.

---

### Task 4: Timeline builder + Graph View tab

**Files:**
- Create: `src/lib/physics/benchmarkTelemetryView.ts`
- Create: `src/lib/physics/benchmarkTelemetryView.test.ts`
- Create: `src/components/BenchmarkTelemetryCharts.tsx`
- Modify: `src/components/BenchmarkReportView.tsx` (add `'graphs'` tab after `overview`, render `<BenchmarkTelemetryCharts results stages profiles />`)
- Modify: `src/app/globals.css` (append `.wb-graph-*` styles)

**Interfaces:**
- Consumes: `BenchmarkStageSeries`, `BenchmarkSeriesColumn`, `BENCHMARK_SERIES_COLUMNS`, `buildLegacyStageSeries`, `resolveLegacyFanCurves` from Task 1/2.
- Produces:
  - `interface TelemetryTimelinePoint extends Record<BenchmarkSeriesColumn, number> { t: number }`
  - `interface TelemetryTimelineStage { index: number; label: string; startSec: number; endSec: number; category?: BenchmarkStageCategory; legacy: boolean }`
  - `interface TelemetryTimeline { points: TelemetryTimelinePoint[]; stages: TelemetryTimelineStage[]; legacy: boolean; durationSec: number; availableColumns: BenchmarkSeriesColumn[] }`
  - `function buildTelemetryTimeline(profileId: ProfileId, results: readonly BenchmarkResult[], stages: readonly BenchmarkStage[], scenarioIndices: readonly number[], selectedStageIndex?: number | null, fanProfile?: Pick<ProfileDefinition, 'fanHardware'> | undefined): TelemetryTimeline | null`
  - `function nearestTimelineIndex(points: ReadonlyArray<{ t: number }>, timeSec: number): number`

- [ ] **Step 1: Write failing test `benchmarkTelemetryView.test.ts`**

Assertions:
```ts
// buildTelemetryTimeline with synthetic BenchmarkResult whose readings[stageIndex].series
// contains 2 points per stage and stages of 20s/30s:
// - stage 0 offset 0, stage 1 offset 20; points carry t = stageOffset + series.t;
// - stages spans startSec/endSec and legacy === false;
// - durationSec === 50; availableColumns excludes columns containing NaN;
// - selectedStageIndex = 1 returns only stage 1 with t relative to stage start (0..30);
// - readings without `series` but with bankDutyMean produce legacy === true and a point per stage.
// nearestTimelineIndex: clamps below first / above last, returns nearest point index.
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/physics/benchmarkTelemetryView.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `benchmarkTelemetryView.ts`**

- Resolve selected result by `profileId`; selected stage indices = `selectedStageIndex != null ? [selectedStageIndex] : scenarioIndices`; return `null` when empty or result missing.
- For each stage index: get reading; if reading has `series` use it, else build legacy series via `buildLegacyStageSeries(reading, resolveLegacyFanCurves(fanProfile))` (t = seconds/2). Offset each scenario-relative stage by the cumulative sum of stage.seconds among selected stages; when a single stage selected, offset starts at 0. Map each sample into a column-keyed point object (`t` plus all columns; missing columns use `NaN`).
- `availableColumns`: columns where every point value is finite.
- `nearestTimelineIndex`: linear scan comparing absolute `t - timeSec`.

- [ ] **Step 4: Implement `BenchmarkTelemetryCharts.tsx`**

- Load the `dataviz` skill and run `ui-ux-pro-max` `--domain chart` search for line-chart guidance before writing chart colors/CSS.
- Component props: `{ results: BenchmarkResult[]; stages: readonly BenchmarkStage[]; profiles: readonly ProfileDefinition[] }`.
- State: selected profile (default `results[0]?.profileId`), selected scenario (from `partitionBenchmarkScenarios(stages)`; use `'all'` single group labelled `All stages` when one scenario), selected stage (`null` = whole scenario), cursor index, `playing`, hidden-series `Set<BenchmarkSeriesColumn>`, `showTargets` (default true).
- Controls row: profile `<select>`, scenario `<select>`, stage `<select>`, Play/Pause button, range scrubber (`aria-label="Timeline position"`), time readout formatted `mm:ss`/`h:mm:ss` (short stage seconds).
- Play loop: `setInterval`/`requestAnimationFrame` advances cursor index (~120 ms per point), stops at last index; cleared on unmount/controls change; works with reduced motion because it is user-triggered.
- Chart definitions (8 charts, each with own `<svg viewBox="0 0 640 190">`, shared x domain `0..durationSec`, stage boundary lines + short stage labels, shared cursor vertical line):
  1. Fan & pump RPM (`rpmRadiator/rpmTop/rpmBottom/rpmAerodeck/rpmPump/rpmGpu`, unit RPM, precision 0)
  2. PWM duty (`dutyRadiator/dutyTop/dutyBottom/dutyAerodeck/dutyPump/dutyGpu`, `%`, precision 0)
  3. Temperatures (`cpu/hotspot/edge/vram/ssd/dimm/coolant/caseAir/caseShell/psu`, `°C`, precision 1; dashed target lines for `cpu 95, hotspot 110, edge 83, vram 92, ssd 70, dimm 85, coolant 50` when `showTargets`)
  4. Noise (`noise`, dBA)
  5. Heat & power (`rejectedW, powerW`, W)
  6. Airflow (`netIntake, netExhaust, backflowCfm, unfilteredCfm`, CFM)
  7. Pressure (`casePressurePa`, Pa)
  8. Dust & stagnation (`dustRateMgHr` mg/h, `stagnantHotPct` %; only render this card if either column available)
- Only render/allow series whose column is in `timeline.availableColumns`; default visible = all available series in the chart. Legend entries are buttons toggling visibility with `aria-pressed`, colored swatch line with matching `strokeDasharray`, label, and value at cursor. Use at least 6 distinct accessible colors plus distinct dash patterns; text labels always present.
- Y-scale: min/max across visible series over the timeline, padded 8%, fallback `[0,1]`; 3 horizontal grid ticks with formatted values + unit; x-axis start/mid/end time labels.
- Hover/touch: transparent overlay `<rect>` with `onPointerMove` computing nearest index from x; `onPointerLeave` keeps last cursor (or stops playback? keep cursor). Keyboard: scrubber range handles arrows; each chart `tabIndex={0}` handles `ArrowLeft/ArrowRight` moving cursor.
- Each chart has `role="img"` and `aria-label` summarizing title + active scenario/stage + cursor readout; a `<details>` "Data table" with a table of visible series values at every sample (scrollable wrapper).
- Legacy notice when `timeline.legacy`: `"Legacy report: no time series was recorded. Showing stage-aggregate peaks/means; RPM is estimated from mean PWM duty. Run a new benchmark for time-resolved telemetry."` rendered as a `role="status"` hint card.
- Empty state when no timeline: `"No telemetry data is available for the selected profile/stage."`
- Add CSS: `.wb-graph-controls`, `.wb-graph-readout`, `.wb-graph-grid` (responsive `grid-template-columns: repeat(auto-fit, minmax(340px, 1fr))`), `.wb-graph-card`, `.wb-graph-svg` (`width:100%; height:auto; display:block`), `.wb-graph-axis`, `.wb-graph-gridline`, `.wb-graph-stage-line`, `.wb-graph-cursor`, `.wb-graph-legend`, `.wb-graph-legend-btn`, `.wb-graph-data-table`, `.wb-graph-notice`. Use existing tokens (`var(--text)`, `var(--muted)`, `var(--border)`, `var(--panel-elevated)`, `var(--font-code)`) and focus-visible outlines.

- [ ] **Step 5: Integrate tab into `BenchmarkReportView.tsx`**

- Add `'graphs'` to `BenchmarkReportTabId`; tab entry `{ id: 'graphs', label: 'Graph View' }` placed after `overview`; panel:
```tsx
<section id="wb-bench-panel-graphs" role="tabpanel" aria-labelledby="wb-bench-tab-graphs">
  <h3>Telemetry Graph View</h3>
  <BenchmarkTelemetryCharts results={results} stages={stages} profiles={profiles} />
</section>
```
Note: when `BenchmarkReportView` is rendered inside leaderboard inline without leaderboard tab, tabs become Overview, Graph View, Diagnostic Matrix, Stress Tests, Switches & Stages.

- [ ] **Step 6: Verify**

Run: `npx vitest run src/lib/physics/benchmarkTelemetryView.test.ts`
Expected: PASS.
Run: `npm run typecheck`
Expected: PASS.

---

### Task 5: Inline full report in leaderboard + remove history hand-off

**Files:**
- Modify: `src/components/FdsLeaderboard.tsx`
- Modify: `src/components/FanControlWorkbench.tsx` (remove `onOpenReport` prop at line ~661)
- Modify: `src/components/BenchmarkDialog.tsx` (remove `openSavedReport` from `BenchmarkDialogHandle`/implementation if no callers remain)
- Modify: `src/app/globals.css` (append `.wb-lb-inline-report` styles)

**Interfaces:**
- Consumes: `BenchmarkReportView` from Task 3; `BenchmarkHistoryReport` type from `@/lib/benchmarkHistory`.
- Produces: leaderboard rows fetch `/api/benchmark-history?id=<reportId>` and render inline `BenchmarkReportView`; `FdsLeaderboard` prop `onOpenReport` removed.

- [ ] **Step 1: Add lazy report loading state to `FdsLeaderboard`**

- Remove `onOpenReport` from props/destructuring/usage.
- Add:
  ```ts
  type InlineReportState =
    | { status: 'loading' }
    | { status: 'ready'; report: BenchmarkHistoryReport }
    | { status: 'error'; message: string };
  const [inlineReports, setInlineReports] = useState<Record<string, InlineReportState>>({});
  const [rowReportId, setRowReportId] = useState<Partial<Record<ProfileId, string>>>({});
  ```
- `const loadInlineReport = (reportId: string, force = false) => { ... }`: skip if cached ready/loading and !force; set loading; `fetch('/api/benchmark-history?id=' + encodeURIComponent(reportId))`; on !ok throw error text from JSON if available else `'Could not load saved benchmark report.'`; parse `{ entry }`; set ready; on catch set error. Avoid state updates after unmount with a `mountedRef` or request token check.
- `openInlineReport(profileId, reportId)`: set `rowReportId[profileId] = reportId`, add profileId to `expandedIds`, call `loadInlineReport(reportId)`, scroll row into view (`requestAnimationFrame` + `scrollIntoView({behavior:'smooth', block:'nearest'})`). Clear search/filter when called from hero ("Inspect Report") like `focusChampion`.
- In `toggleExpand(profileId)`: when expanding and row has `bestReportId`, call `openInlineReport(profileId, row.bestReportId)` (so expanding automatically loads).
- In `useEffect` on `initialExpandedProfileId`: existing behavior; also load that row's `bestReportId` if present.
- Cache eviction: after adding a new ready report, if more than 6 report ids are stored delete the oldest key (insertion order of object keys is fine).

- [ ] **Step 2: Render inline report in expanded row**

- Active report id for a row = `rowReportId[row.profileId] ?? row.bestReportId`.
- At the bottom of `{isExpanded && (<div className="wb-lb-detail"> ... )}`, add:
```tsx
{row.bestReportId ? (
  <section className="wb-lb-inline-report" aria-label={`Full benchmark report for ${row.profile}`}>
    <div className="wb-lb-inline-report-head">
      <h4>Full Benchmark Report</h4>
      <span>{activeReportId}</span>
    </div>
    {state?.status === 'loading' && <p role="status">Loading full benchmark report…</p>}
    {state?.status === 'error' && (
      <div role="alert" className="wb-lb-inline-error">
        <span>{state.message}</span>
        <button type="button" className="wb-btn" onClick={() => loadInlineReport(activeReportId, true)}>Retry</button>
      </div>
    )}
    {state?.status === 'ready' && (
      <BenchmarkReportView
        results={state.report.results}
        suiteId={state.report.suite.id}
        inputs={state.report.inputs}
        speed={state.report.speed}
        wallMs={state.report.wallTimeMs}
        fromCache={state.report.reusedMatchingBenchmark}
        profiles={Object.values(state.report.profileDefinitions ?? {})}
        savedHistoryId={activeReportId}
        stagesOverride={state.report.profiles[0]?.stages.map((s) => s.conditions)}
      />
    )}
  </section>
) : (
  <p className="wb-empty-note" style={{ margin: 0 }}>
    This run has not been saved yet — save the report to view its full report inline.
  </p>
)}
```
(If `!stats` legacy branch still renders summary; inline report section is independent of stats.)
- `Object.values(report.profileDefinitions ?? {})` avoided `undefined` crash; if empty pass `[]` (BenchmarkReportView falls back to `getProfile` inside try/catch).
- Replace buttons:
  - Hero "Inspect Report" (`onOpenReport` block at ~1031): render when `champions.overall.bestReportId`; `onClick={() => openInlineReport(champions.overall.profileId, champions.overall.bestReportId!)}`; label "Inspect Report".
  - Row detail "Open Saved Report" button (~1651): `onClick={() => openInlineReport(row.profileId, row.bestReportId!)}`, label "Open Full Report".
  - Suite hero "Open Suite Report" (~1680): `onClick={() => openInlineReport(row.profileId, row.bestOverallSuite!.reportId!)}`.
  - Suite table "Open" link (~1731): `onClick={() => openInlineReport(row.profileId, s.reportId!)}`.
  - Remove `onOpenReport &&` conditions so buttons render whenever a report id exists (embedded leaderboard now works).
- CSS `.wb-lb-inline-report { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border); }` and `.wb-lb-inline-report-head { display:flex; justify-content:space-between; gap:8px; align-items:baseline; }` plus `.wb-lb-inline-error { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }`.

- [ ] **Step 3: Remove hand-off**

- `FanControlWorkbench.tsx`: delete `onOpenReport={(reportId) => benchmarkDialogRef.current?.openSavedReport(reportId)}` line.
- `BenchmarkDialog.tsx`: remove `openSavedReport` from `BenchmarkDialogHandle` and implementation if `grep -rn "openSavedReport" src` shows no remaining callers (history list `loadHistoryReport` stays).

- [ ] **Step 4: Verify**

Run: `npm run typecheck`
Expected: PASS.
Run: `npm test`
Expected: PASS.

---

### Task 6: Final verification

- [ ] **Step 1: Full test + typecheck + build**

Run: `npm test && npm run typecheck && npm run build`
Expected: all pass, no circular-import/compilation errors.

- [ ] **Step 2: Smoke check in running app**

Run `npm run dev`, open the app in a browser, open FDS Leaderboard, expand a leaderboard row: confirm full report renders inline, Graph View tab shows charts, Play/Pause and scrubber move the cursor across all charts, legend toggles and data tables work, old saved reports show the legacy notice instead of crashing. Run a quick benchmark (e.g. standard suite) or inspect a new report if practical to confirm fresh runs record series.

- [ ] **Step 3: Report results**

Summarize changed files, tests run, and any manual checks not performed.
