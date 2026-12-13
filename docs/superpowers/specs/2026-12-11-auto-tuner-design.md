# Design: Multi-Worker Auto-Tuner with RPM Diminishing-Returns Analysis

## 1. Intent & Why
Hand-tuning 20–52 curves across 4–5 coupled fan/pump banks is slow and easy to over-crank—pushing RPM past a cooling plateau buys almost no temperature drop while spiking noise, cubic wattage, negative-pressure dust ingress, backflow, or series-fan interference.

This adds a thorough, in-app **Auto-Tuner** matching the Benchmarker's multi-worker architecture (`Auto` / manual threads, pace, WebGPU thermal assist, conditions, safety pause) that:
1. Sweeps RPM steps per bank to map where diminishing returns turn bad, then
2. Searches thoroughly (minutes to hours, with early **Stop & Keep Best**) for the best, fault-free config staying **nearest to the starting profile**.

## 2. Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Works from any loaded profile or active unsaved draft (`horizontal` and `verticalAerodeck`, simple presets like `main`/`basic`/`amateur` through 52-curve profiles like `2.5.0 - extreme`).
  - Explicitly tests per-bank RPM steps and reports each bank's diminishing-returns knee (`°C / +100 RPM`, `°C / +dBA`, `°C / +W`, negative-pressure / backflow / series-interference onset).
  - Reuses the Benchmarker's worker pool, `Auto` thread scaling, WebGPU hub, pace controls, and `monitorBenchmarkSafety` safety pause.
  - Shows Original vs. Auto-Tuned benchmark comparison, RPM knee breakdown, and exact changed parameters, with one-click **Load into Profile Tuner (Draft)** (reusing `ProfileTunerPanel.tsx`'s existing Save drawer and `/api/profiles`).
- **Non-Goals:** Changing hardware layout/fan models/airflow directions, rewiring curve mix graphs, altering the Adrenalin GPU curve, or persisting auto-tune run history separately from saved profiles.
- **Anti-Goals:** Never modify telemetry-loss fallback curves or clip their safety floors; never trade thermal safety/fault resilience for quietness; never lose progress when stopping a long run early.

## 3. Approaches Considered
- **Approach A (Selected):** Two-Phase Knee-Guided Search on the existing Benchmarker worker pool (`benchmark.worker.ts` + `benchmarkQueue.ts`). Reuses GPU hub, safety monitor, and exact benchmark scoring with minimal extra worker code (`kind: 'rpmSweep'`).
- **Approach B (Rejected):** Separate async evolutionary worker pool (`autoTune.worker.ts`). Duplicates GPU/safety/queue plumbing and drifts further from the starting profile.
- **Approach C (Rejected):** Knee-only curve rescaling + 1–2 quick polish passes. Too shallow for multi-hour quality.

## 4. Detailed Design

### Phase 1 — Parallel RPM Diminishing-Returns Sweep
- **Worker support (`benchmark.worker.ts`):** Add a lightweight `kind: 'rpmSweep'` request reusing the worker's existing `B4CFDSolver`, WebGPU hub slot, and pace slicing (`BENCHMARK_SPEEDS[speed].workerDuty`).
- **Execution:**
  1. Settle the starting profile under two reference workloads (`gaming` 1440p and `combined` full load, using the user's selected ambient/dust/uncertainties) to capture natural baseline duties `baseDuties`.
  2. Dispatch parallel `(workload, enabledBank)` sweep jobs across up to `workerLimit` workers, stepping each bank from its minimum spinning duty (`0%` for pump) to `100%` in ~10% increments while holding other banks at `baseDuties`. Each point runs a fast deterministic steady-state soak (`stepThermalMacro`, ~100 s simulated).
- **Knee & Diminishing-Returns Analysis (`analyzeRpmSweep`):**
  - For each consecutive step, measure marginal cooling on that bank's primary cooled sensors (`radiator`/`pump`: CPU/coolant/SSD; `bottom`/`aerodeck`: GPU hotspot/edge/VRAM/SSD; `top`: SSD/hotspot/CPU/DIMM/caseAir): `°C / 100 RPM`, `°C / dBA`, `°C / W`, `deltaScore`, plus `negativePressurePa > 0.02`, `backflowCfm > 0.35`, and verticalAeroDeck series interference (`bottomRpm > aerodeckRpm - 50`).
  - Flag a step as **bad diminishing returns** (when focus thermal headroom at the previous step is `>= 4 °C`) if:
    - Cooling is flat/regressive (`deltaTempC <= 0.02 °C`), **or**
    - `°C / 100 RPM < 0.18` (`< 0.12` for pump) AND (`deltaScore < 0` or `°C / W < 0.25`), **or**
    - New negative pressure or backflow begins while `deltaScore < 0`.
  - Compute each bank's `gamingKneeDuty` and `combinedKneeDuty` plus a plain-English verdict comparing the knee against the starting profile's load duty.

### Phase 2 — Multi-Round Nearest-Profile Search (`benchmarkQueue.ts`)
- **What can be tuned vs. protected (`extractTunableTargets`):**
  - *Tuned:* Active thermal `graph` curve points & hysteresis/delays, active `trigger` curves, `stepUp`/`stepDown`, `pump.minPercent` (down to `0%`), and non-fallback direct/floor `flat` curves (so `main`/`basic`/`average`/`amateur` pump floors can be tuned).
  - *Protected:* Hardware metadata, `baseProfileId`, mix topology, all telemetry-loss fallback curves, `0%` logic flats, cool-idle anchors, and `control.offset` / `control.maxPercent`.
  - *Pre-dispatch safety gate:* Every candidate passes a fast synchronous `FanControlRuntime` sensor-loss fallback check before entering the worker queue.
- **Smart Mutation Operators (`generateCandidateBatch`):**
  - *Round 1 seeds:* Knee-aligned curve reshapes at 30% / 60% / 100% pull toward `gamingKneeDuty`/`combinedKneeDuty` (keeping late emergency ramps near `COOLING_TARGETS - 3 °C`), plus a pressure-balance seed if `top` hit a negative-pressure knee.
  - *Rounds 2..R (top-2 elites, adaptive step decay):* Mix of single-bank duty/temperature shifts, mid-curve bends, **coupled intake/exhaust pressure moves**, **coupled AeroDeck + Bottom series moves** (preserving AeroDeck RPM lead), **diagnostic-driven moves** targeting the incumbent's specific issues, and fine point-level polish as search radius shrinks.
- **Screening Suite & Multi-Fidelity Schedule:**
  - When `targetSuiteId === 'full'`, extend `BenchmarkRequest` with an optional internal `stagesOverride` (leaving `BENCHMARK_SUITES` and `BenchmarkDialog` unchanged) to screen rounds on a **3-scenario composite slice**: (1) Clean sweep + micro-burst + cooldown, (2) Warm room + 55% dust + cooldown, (3) Compact sensor-loss & stall stress.
  - When another suite is chosen, Phase 2 evaluates directly on that suite.
  - **Depth presets:** `Quick` (4 rounds × 6), `Deep` (12 rounds × 8), `Thorough (Hours)` (up to 40 rounds × 10, early convergence stop, plus periodic `full` verification every 8 rounds that re-anchors elites on `full` findings).
- **Clean-Stage Diminishing-Returns Penalty & Objective (`scoreAutoTuneCandidate`):**
  - Extend `BenchmarkReading` in `benchmark.ts` with optional `bankDutyMean` (backward-compatible with saved `benchmark-history/` JSONs).
  - *Hard safety tiers:* Critical fault (`-1000`), severe thermal overrun (`-500`).
  - *Primary score:* Exact Benchmarker `averageScore`.
  - *Diminishing-returns guard (up to `-2.0` pts):* Applied only on **clean non-fault, non-dustStress load stages** when a bank's `bankDutyMean` exceeds its bad-diminishing-returns knee while its *own* focus sensors have `>= 6 °C` headroom (tapering to `0` at `3 °C` headroom).
  - *Soft guards & proximity tether:* Small soft penalties for `overTargetSec > 0`, `maxNegativePressurePa > 0.01`, `backflowCfmMean > 0.25`, `seriesInterferenceSec > 0`, minus `proximityWeight * profileDistance(candidate, base)` (`Stay Close: 0.9`, `Balanced: 0.4`, `Explore: 0.1`).
  - *No raw-score regression rule:* Unless the starting profile has a critical fault, thermal overrun, or negative-pressure/backflow fault that the tuned profile fixes, Auto-Tune will not select a final winner whose verified raw `averageScore` is worse than the starting profile.

### Phase 3, Early Stop & UI (`AutoTuneDialog.tsx`)
- **Entry points:** `Auto-Tune` button next to `Benchmark` in `FanControlWorkbench.tsx` header + `Auto-Tune…` button in `ProfileTunerPanel.tsx`.
- **Stop & Keep Best:** Stops workers immediately and shows the best candidate found so far (using its last `full`-verified checkpoint if up-to-date, or screening results + a one-click **`Verify on Full Suite`** button).
- **Results:** Side-by-side Original vs. Tuned table, expandable per-bank RPM sweep tables, exact changed-parameter diff, **`Load into Profile Tuner (Draft)`**, **`Load & Save…`**, and **`Copy Markdown`**.

## 5. Key Decisions
1. **No raw-score regression:** Tuned winner must beat (or tie with better efficiency) the starting profile's raw `averageScore` unless fixing an active fault/overrun/neg-pressure issue.
2. **3-scenario screening slice for `Full` suite:** Covers clean sweep + burst, warm/dust soak, and compact sensor-loss/stall stress.
3. **Clean-stage per-bank headroom:** Evaluates each bank's knee against its own sensors on clean load stages.
4. **Control `offset` & `maxPercent` untouched; `pump.minPercent` & direct floor `flat` curves tunable.**
5. **Immediate Stop & Keep Best + optional `Verify on Full Suite` button.**
