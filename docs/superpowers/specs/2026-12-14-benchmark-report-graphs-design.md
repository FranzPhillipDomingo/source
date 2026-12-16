# Design: Inline Full Benchmark Report + Telemetry Graph Playback

## 1. Intent & Why
The user wants to see the **full benchmark report directly in the UI** — from the benchmark results and from the leaderboard — instead of navigating to the saved benchmark history list / opening the benchmark dialog and replacing its state. The leaderboard's "Inspect Report / Open Saved Report" flow currently hands off to the benchmark dialog / history, and in the embedded leaderboard (inside benchmark results) those buttons are not even rendered because no handler is passed.

They also want **a graph view of everything that happened during the benchmark** ("view it how it played"): RPM over time for every fan bank and pump, temperatures for every sensor, noise, PWM duty, power/heat, airflow, pressure, and dust — with enough controls to inspect any moment of any scenario/stage. Today the benchmark only stores per-stage aggregates (`bankDutyMean`, peak temps, mean noise); no time series exists, so no RPM/temperature-over-time graphs are possible.

## 2. Goals
- Record compact per-stage telemetry time series during every new benchmark run (fan/pump RPM, PWM duty, all temperatures, noise, power/heat, airflow, pressure, dust) as an optional backward-compatible field on each `BenchmarkReading`.
- Add a **Graph View** tab to the full report with synchronized SVG charts (no new dependencies), scenario/stage/profile selectors, per-series legend toggles, a shared time scrubber with play/pause playback, hover/keyboard readout, and a data-table fallback.
- Show the complete report (including Graph View) **inline in the leaderboard** when a profile row is expanded or "Inspect Report" is clicked — lazy-loaded from `/api/benchmark-history?id=...`, cached per report, never touching current benchmark state.
- Keep old saved reports working: reports without `series` render stage-level aggregate graphs (peaks per stage, mean noise, duty-implied RPM) with a visible "legacy stage-summary" note.

## 3. Non-Goals
- No live-streaming charts while a benchmark is still running (charts are for completed reports and saved reports).
- No changes to scoring, ranking, leaderboard conditions, or the saved summary API payload shape (history list stays light; full reports stay lazily fetched).
- No new chart library; no changes to existing benchmark suites or worker protocol beyond the added series data.

## 4. Anti-Goals
- Do not silently replace or discard an unsaved benchmark result when opening a saved report from the leaderboard.
- Do not bloat the `/api/benchmark-history` list response with full series data.
- Do not break reports saved before this change (missing `series`, older telemetry fields, custom profiles).

## 5. Approaches Considered
- **A (Selected):** Capture a downsampled columnar `BenchmarkStageSeries` per stage inside `benchmark.ts` (`BenchmarkReading.series?: BenchmarkStageSeries`), excluded from duplicated report stage telemetry; lazy-load full saved reports in the leaderboard on expand; reuse one extracted report-view component for both benchmark results and inline leaderboard reports.
- **B (Rejected):** Include time-series in leaderboard summary entries returned by `GET /api/benchmark-history`. Bloats every history fetch by megabytes.
- **C (Rejected):** Charts from per-stage aggregates only. No real RPM/time curves; does not satisfy "view it how it played".

## 6. Detailed Design

### 6.1 Telemetry series capture (`src/lib/physics/benchmark.ts`, new `src/lib/physics/benchmarkSeries.ts`)
- New type `BenchmarkStageSeries` (columnar arrays, all same length `n ≤ MAX_SERIES_POINTS = 48` per stage):
  - `t` (seconds from stage start, non-decreasing, covers `0..stage.seconds`; macro chunks included)
  - temperatures: `cpu, hotspot, edge, vram, ssd, dimm, coolant, caseAir, caseShell, psu`
  - `noise` (dBA)
  - `rpmRadiator, rpmTop, rpmBottom, rpmAerodeck, rpmPump, rpmGpu`
  - `dutyRadiator, dutyTop, dutyBottom, dutyAerodeck, dutyPump, dutyGpu`
  - `rejectedW, powerW` (from `coolingPerformance`)
  - `unfilteredCfm, netIntake, netExhaust, backflowCfm, bypassPct, casePressurePa, stagnantHotPct, dustRateMgHr`
  - Values rounded (integers for RPM, 1 decimal for °C/dBA/duty/flows, 2 for pressure) to keep JSON small.
- During each stage, record one raw sample per tick (both yield and non-yield branches) and per macro chunk using the already-computed `sample: CFDMetrics` and `performance`. Add stage-local time argument to `recordSampleMetrics`.
- At stage end, downsample the raw samples to ≤ 48 points by uniform index bucketing (arithmetic mean per column, mean time), preserving the first and last sample; attach as `reading.series`.
- `buildBenchmarkReport` strips `series` from `profiles[].stages[].telemetry` (keep it only in `results[].readings[]`) to avoid doubling report size. Type for stage telemetry updated accordingly.
- `summarizeBenchmarkProfile` keeps `series` in readings; slice assembly in `benchmarkQueue.ts` already preserves readings, so full-suite scenario slices need no change.
- Legacy fallback helper `buildLegacyStageSeries(reading, stage, fanModels)`: one sample per stage at stage midpoint using per-stage peaks/means and RPM estimated from `bankDutyMean` via `rpmByPwm` interpolation (pump uses pump RPM curve; GPU omitted if unavailable). Marks the series as inferred.

### 6.2 Graph View UI (new `src/components/BenchmarkTelemetryCharts.tsx`)
- Props: `results`, `stages`, `profiles` (for fan hardware lookup), optional `inputs`.
- Controls:
  - Profile selector (if >1 profile), Scenario selector (`partitionBenchmarkScenarios(stages)`), Stage selector ("Whole scenario" default or one stage). Concatenated scenario timeline with stage boundary markers/labels when showing a whole scenario.
  - Shared timeline scrubber (`<input type="range">` over sample index/time) + Play/Pause button replaying the cursor along the timeline; hovering any chart updates the same cursor; arrow keys move the scrubber when focused.
  - Global readout strip showing cursor time, active scenario/stage, and values for visible series.
- Charts (stacked responsive grid; each an SVG with subtle grid, y-axis ticks/units, x-axis time ticks, stage boundaries, shared vertical cursor):
  1. Fan & pump RPM (RPM) — radiator/top/bottom/aerodeck/pump/GPU.
  2. Fan & pump PWM duty (%).
  3. Component temperatures (°C) — all sensors; dashed thermal-target reference lines when targets toggle is on.
  4. Noise (dBA).
  5. Heat rejected & fan power (W).
  6. Airflow (CFM) — net intake/exhaust, backflow, unfiltered intake.
  7. Pressure (Pa).
  8. Dust rate (mg/h) & stagnant hot air (%).
- Legend items are buttons toggling series visibility (`aria-pressed`), showing the cursor value; series use distinct color + dash pattern + labeled legend (never color alone). Each chart has an accessible `role="img"` summary label and a `<details>` data-table fallback with sample values. No entrance animations; playback only on user action (reduced-motion safe).
- Legacy reports: if any displayed stage lacks `series`, use the inferred stage-level samples and show a clear notice that time-resolved curves require a new run.

### 6.3 Full report extraction (`src/components/BenchmarkReportView.tsx`)
- Extract the existing report tab UI (Overview & Scorecard, Diagnostic Matrix, Stress Tests, Switches & Stages, plus helpers) out of `BenchmarkDialog.tsx` into `BenchmarkReportView`:
  - Props: `results`, `stages`, `inputs`, `profiles`, `toolbar?: ReactNode`, `leaderboardSlot?: ReactNode`, optional `initialTab`.
  - Adds the new **Graph View** tab (second tab, after Overview).
  - Keeps the existing leaderboard tab when `leaderboardSlot` is supplied.
- `BenchmarkResults` in `BenchmarkDialog.tsx` keeps the copy JSON / copy Markdown / save-report toolbar and passes the embedded `FdsLeaderboard` as `leaderboardSlot`.
- Export `BenchmarkResults` (or the needed pieces) so the same complete report view is reused for saved reports.

### 6.4 Inline leaderboard report (`FdsLeaderboard.tsx`)
- Add lazy report loading state (per report id: loading / error / loaded report, small in-component cache) using `GET /api/benchmark-history?id=`.
- Expanding a row or clicking "Inspect Report" expands/focuses the row and shows an inline "Full Benchmark Report" section rendering `BenchmarkReportView` from the fetched report (`results`, stages from `report.profiles[0].stages[].conditions`, inputs, profile definitions, `savedHistoryId=reportId` context).
- "Open Saved Report" / "Open Suite Report" / suite table "Open" buttons load that report inline in the same row (or a dedicated inline slot) instead of calling `onOpenReport`; `onOpenReport` hand-off and `openSavedReport` handle are removed from the leaderboard page wiring.
- Loading/error states with retry inside the inline section. The `/api/benchmark-history` list payload is unchanged.

### 6.5 Tests / Verification
- Unit tests `src/lib/physics/benchmarkSeries.test.ts`: downsampling cap/endpoints/time ordering, rounding/columnar shape, legacy fallback RPM interpolation and finite values.
- Existing benchmark/history/API tests still pass; add a history-report test asserting `series` survives `buildBenchmarkReport` in `results` and is stripped from `profiles[].stages[].telemetry`.
- `npm run typecheck` and `npm test`; manual verification by running the app, generating/opening a report, and checking Graph View + inline leaderboard report.

## 7. Open decisions left to builder
- Exact chart color/dash palette and layout details (follow `dataviz` / `ui-ux-pro-max` chart guidance).
- Precise helper placement inside `BenchmarkReportView.tsx` during extraction, as long as existing report behavior and tests stay intact.
- Cache eviction policy for loaded reports (recommend cap at ~6 entries).
