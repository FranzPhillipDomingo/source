import { describe, expect, it } from 'vitest';
import { FanControlRuntime, PROFILES, registerProfiles, type SensorReadings } from '@/lib/fanProfiles';
import { isFallbackPlumbingCurve } from '@/lib/profileEditor';
import {
  AUTO_TUNE_PROXIMITIES,
  AUTO_TUNE_SCREENING_STAGES,
  analyzeActiveCurves,
  describeProfileDiff,
  diagnoseIncumbent,
  enforceCurveMonotonicity,
  enforceSeriesIntakeLead,
  estimateBankRpm,
  evaluateDiminishingReturnsPenalty,
  extractTunableTargets,
  generateCandidateBatch,
  passesStaticSafetyCheck,
  scoreAutoTuneCandidate,
  selectFinalWinner,
  type EvaluatedCandidate,
} from './autoTune';
import {
  analyzeBankWorkloadSweep,
  analyzeRpmSweep,
  buildBankSweepDuties,
  runRpmSweepPoint,
  type RpmSweepSummary,
} from './autoTuneSweep';
import { runBenchmark, type BenchmarkReading, type BenchmarkResult, type BenchmarkStage } from './benchmark';
import { B4CFDSolver, DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES, type SimulationInputs } from './cfdSolver';

function stubReading(overrides: Partial<BenchmarkReading> = {}): BenchmarkReading {
  return {
    coolantStartC: 28,
    caseShellStartC: 26,
    caseAirStartC: 26,
    caseShellPeakC: 30,
    caseAirPeakC: 32,
    psuPeakC: 34,
    caseAirTailC: 28,
    caseShellTailC: 27,
    psuTailC: 30,
    caseAirRiseMeanC: 2,
    heatSoakClimbC: 3,
    score: 82,
    subScores: { thermal: 84, heatSoak: 84, acousticPower: 80, airflowDust: 88, stability: 95 },
    overTargetSec: 0,
    thermalViolationDegSec: 0,
    lowMarginSec: 0,
    heatJ: 1000,
    coolingJ: 100,
    noiseMeanDba: 30,
    noisePeakDba: 34,
    dustIngressMg: 0.01,
    unfilteredIntakeCfmMean: 0.1,
    maxNegativePressurePa: 0,
    stagnantHotPctMean: 0.5,
    recirculationMeanC: 0.5,
    backflowCfmMean: 0,
    bypassPctMean: 2,
    rpmReversals: 0,
    rpmJitterPerMin: 0.1,
    fanStallSec: 0,
    fanZeroCycles: 0,
    unsafeFallbackSec: 0,
    seriesInterferenceSec: 0,
    burstWasteRpm: 0,
    cpuStartC: 54,
    hotspotStartC: 40,
    cpuSwitchPeakC: 60,
    hotspotSwitchPeakC: 55,
    cpuSwitchEndC: 58,
    hotspotSwitchEndC: 52,
    cpuPeakC: 72,
    hotspotPeakC: 74,
    edgePeakC: 62,
    vramPeakC: 64,
    ssdPeakC: 48,
    dimmPeakC: 42,
    coolantPeakC: 35,
    cpuTailC: 68,
    hotspotTailC: 70,
    coolantTailC: 34,
    bankDutyMean: { radiator: 50, top: 25, bottom: 30, aerodeck: 40, pump: 75 },
    issues: [],
    ...overrides,
  };
}

function stubResult(averageScore: number, overrides: Partial<BenchmarkResult> = {}): BenchmarkResult {
  return {
    profileId: 'test',
    readings: [stubReading()],
    averageScore,
    grade: 'A',
    subScores: {
      thermal: 84,
      heatSoak: 84,
      acousticPower: 80,
      airflowDust: 88,
      stability: 95,
      faultResilience: 95,
      dustResilience: 85,
    },
    overTargetSec: 0,
    thermalViolationDegSec: 0,
    lowMarginSec: 0,
    efficiency: 10,
    noiseMeanDba: 30,
    noisePeakDba: 34,
    dustIngressMg: 0.01,
    unfilteredIntakeCfmMean: 0.1,
    stagnantHotPctMean: 0.5,
    recirculationMeanC: 0.5,
    backflowCfmMean: 0,
    rpmReversals: 0,
    rpmJitterPerMin: 0.1,
    fanStallCycles: 0,
    fanStallSec: 0,
    unsafeFallbackSec: 0,
    maxNegativePressurePa: 0,
    minHeadroomC: 18,
    peakTemps: { cpu: 72, hotspot: 74, edge: 62, vram: 64, ssd: 48, dimm: 42, coolant: 35 },
    badFindings: [],
    ...overrides,
  };
}

const emptySweep: RpmSweepSummary = {
  workloads: ['gaming', 'combined'],
  baseDutiesByWorkload: {},
  banks: [
    {
      bank: 'radiator',
      label: 'Radiator Fans',
      fanModelName: 'RS120',
      gamingSweep: null,
      combinedSweep: null,
      gamingKneeDuty: 60,
      gamingKneeRpm: 1255,
      combinedKneeDuty: 70,
      combinedKneeRpm: 1460,
      gamingOptimalDuty: 55,
      gamingOptimalRpm: 1150,
      combinedOptimalDuty: 65,
      combinedOptimalRpm: 1350,
      recommendedCeilingDuty: 70,
      recommendedTargetDuty: 65,
      sweetSpotDeltaDuty: 20,
      profileGamingDuty: 65,
      profileCombinedDuty: 85,
      profileMaxDuty: 85,
      badDiminishingReturns: true,
      profileExceedsKnee: true,
      status: 'excessive',
      verdict: 'Exceeds knee',
    },
    {
      bank: 'aerodeck',
      label: 'Vertical AeroDeck',
      fanModelName: 'P12 Pro PST CO',
      gamingSweep: null,
      combinedSweep: null,
      gamingKneeDuty: 50,
      gamingKneeRpm: 1720,
      combinedKneeDuty: 55,
      combinedKneeRpm: 1850,
      gamingOptimalDuty: 45,
      gamingOptimalRpm: 1580,
      combinedOptimalDuty: 50,
      combinedOptimalRpm: 1720,
      recommendedCeilingDuty: 55,
      recommendedTargetDuty: 50,
      sweetSpotDeltaDuty: 25,
      profileGamingDuty: 70,
      profileCombinedDuty: 75,
      profileMaxDuty: 75,
      badDiminishingReturns: true,
      profileExceedsKnee: true,
      status: 'excessive',
      verdict: 'Exceeds knee',
    },
  ],
};

describe('autoTune', () => {
  it('excludes fallback plumbing curves on 52-curve 2.3.0-extreme and preserves env shift inheritance', () => {
    const base = PROFILES.stable230Extreme;
    const targets = extractTunableTargets(base);
    expect(targets.graphs.length).toBeGreaterThan(0);
    for (const g of targets.graphs) {
      const curve = base.curves.find((c) => c.name === g.curveName)!;
      expect(isFallbackPlumbingCurve(curve)).toBe(false);
    }

    const baseline: EvaluatedCandidate = {
      profile: base,
      result: stubResult(81.4),
      score: {
        objective: 81.4,
        rawScore: 81.4,
        hardPenalty: 0,
        diminishingReturnsPenalty: 0,
        softGuardPenalty: 0,
        proximityPenalty: 0,
        goalBonus: 0,
        distance: 0,
        overKneeBanks: [],
      },
      changeSummary: 'Baseline',
      round: 0,
    };

    const batch = generateCandidateBatch({
      round: 1,
      batchSize: 6,
      baseProfile: base,
      elites: [baseline],
      sweep: emptySweep,
      targets,
      proximity: 'close',
      sigma: 1.0,
      seed: 42,
    });
    expect(batch.length).toBeGreaterThan(0);

    const origRt = new FanControlRuntime();
    const candRt = new FanControlRuntime();
    const hotReadings: SensorReadings = { cpu: 76, edge: 68, hotspot: 82, vram: 72, ssd: 56, dimm1: 50, dimm3: 50 };
    const env = { ambientC: 30, dustBuildup: 0.55 };

    for (const { profile } of batch) {
      expect(profile.baseProfileId).toBe(base.id);
      expect(profile.controls.radiator.offset).toBe(base.controls.radiator.offset);
      expect(profile.controls.radiator.maxPercent).toBe(base.controls.radiator.maxPercent);
      expect(passesStaticSafetyCheck(profile, base)).toBe(true);

      // Verify candidate inherits environment shift chain via baseProfileId
      registerProfiles([profile]);
      origRt.reset();
      candRt.reset();
      const o = origRt.step(base, hotReadings, 1, true, env);
      const c = candRt.step(profile, hotReadings, 1, true, env);
      expect(Number.isFinite(c.radiator)).toBe(true);
      expect(Math.abs(c.radiator - o.radiator)).toBeLessThanOrEqual(20);
    }
  });

  it('unlocks pump.minPercent and direct flat curves on amateur while keeping chassis minPercent locked', () => {
    const targets = extractTunableTargets(PROFILES.amateur);
    const pumpCtrl = targets.controls.find((c) => c.bank === 'pump')!;
    const radCtrl = targets.controls.find((c) => c.bank === 'radiator')!;
    expect(pumpCtrl.canTuneMinPercent).toBe(true);
    expect(radCtrl.canTuneMinPercent).toBe(false);
    expect(targets.flats.some((f) => f.banks.includes('pump'))).toBe(true);
  });

  it('isolates clean-stage diminishing-returns penalty from hot dustStress stages', () => {
    const cleanStage = AUTO_TUNE_SCREENING_STAGES.find((s) => s.category === 'gaming' && !s.faults && !s.dustBuildup && !s.ambientDeltaC)!;
    const dustStage = AUTO_TUNE_SCREENING_STAGES.find((s) => s.category === 'dustStress' && s.workload === 'combined')!;
    const stages = [cleanStage, dustStage];
    const cleanGaming = stubReading({
      cpuPeakC: 72,
      hotspotPeakC: 76,
      edgePeakC: 62,
      vramPeakC: 64,
      ssdPeakC: 48,
      coolantPeakC: 35,
      bankDutyMean: { radiator: 50, aerodeck: 80 }, // aerodeck exceeds 55% knee with >20C headroom
    });
    const hotDust = stubReading({
      cpuPeakC: 94.0, // < 3C headroom on CPU!
      hotspotPeakC: 76,
      bankDutyMean: { radiator: 95, aerodeck: 50 },
    });
    const res = stubResult(81.0, { readings: [cleanGaming, hotDust] });
    const evalRes = evaluateDiminishingReturnsPenalty(res, stages, emptySweep);
    expect(evalRes.overKneeBanks.some((b) => b.bank === 'aerodeck')).toBe(true);
    expect(evalRes.overKneeBanks.some((b) => b.bank === 'radiator')).toBe(false);
    expect(evalRes.penalty).toBeGreaterThan(0);
  });

  it('rejects raw-score regression when baseline is healthy, but allows fixing baseline faults', () => {
    const base = PROFILES.main;
    const tunedCopy = structuredClone(base);
    tunedCopy.id = 'autotune:r1:c0';
    const healthyBase: EvaluatedCandidate = {
      profile: base,
      result: stubResult(82.0),
      score: { objective: 80.5, rawScore: 82.0, hardPenalty: 0, diminishingReturnsPenalty: 1.5, softGuardPenalty: 0, proximityPenalty: 0, goalBonus: 0, distance: 0, overKneeBanks: [] },
      changeSummary: 'Baseline',
      round: 0,
    };
    const lowerRawHigherObj: EvaluatedCandidate = {
      profile: tunedCopy,
      result: stubResult(81.5),
      score: { objective: 81.4, rawScore: 81.5, hardPenalty: 0, diminishingReturnsPenalty: 0, softGuardPenalty: 0, proximityPenalty: 0.1, goalBonus: 0, distance: 0.1, overKneeBanks: [] },
      changeSummary: 'Lower raw',
      round: 1,
    };
    expect(selectFinalWinner(healthyBase, [lowerRawHigherObj])).toBe(healthyBase);

    const flawedBase: EvaluatedCandidate = {
      ...healthyBase,
      result: stubResult(82.0, { overTargetSec: 3.0 }),
    };
    expect(selectFinalWinner(flawedBase, [lowerRawHigherObj])).toBe(lowerRawHigherObj);
  });

  it('enforces shelfEndIdx, 0.1% precision, emergency ceiling, and series intake lead', () => {
    const basePts: [number, number][] = [[25, 20], [59, 20], [77, 50], [95, 100]];
    const shifted = enforceCurveMonotonicity(
      [[25, 30], [59, 25], [77, 42.34], [95, 80]],
      basePts,
      1,
      20,
      100,
      28,
      8,
      90,
      'cpu',
      false,
    );
    expect(shifted[0]).toEqual([25, 20]);
    expect(shifted[1][1]).toBe(20); // idle shelf never increases
    expect(shifted[2][1]).toBe(42.3); // 0.1% precision preserved
    expect(shifted[3][1]).toBe(100); // emergency ceiling locked

    const base = PROFILES.stable230Extreme;
    const targets = extractTunableTargets(base);
    const cand = structuredClone(base);
    // Deliberately crank bottom curve higher than aerodeck
    const botCurve = cand.curves.find((c) => c.kind === 'graph' && targets.graphs.some((g) => g.curveName === c.name && g.banks.includes('bottom')));
    if (botCurve?.kind === 'graph') {
      botCurve.points = botCurve.points.map(([t]) => [t, 90]);
    }
    enforceSeriesIntakeLead(cand, base, targets, AUTO_TUNE_PROXIMITIES.explore);
    if (botCurve?.kind === 'graph') {
      const adCurve = cand.curves.find((c) => c.kind === 'graph' && c.sensor === botCurve.sensor && targets.graphs.some((g) => g.curveName === c.name && g.banks.includes('aerodeck')));
      if (adCurve?.kind === 'graph') {
        for (const [t, d] of botCurve.points) {
          const adDuty = adCurve.points.find(([at]) => at >= t)?.[1] ?? adCurve.points.at(-1)![1];
          if (adDuty < 99) {
            const adRpm = estimateBankRpm(cand, 'aerodeck', adDuty);
            const botRpm = estimateBankRpm(cand, 'bottom', d);
            expect(botRpm).toBeLessThanOrEqual(adRpm - 70);
          }
        }
      }
    }
  });

  it('computes active curve weights, diagnostics, polish probes, and diff summaries', () => {
    const base = PROFILES.stable230Extreme;
    const targets = extractTunableTargets(base);
    const stages = AUTO_TUNE_SCREENING_STAGES.slice(0, 4);
    const readings = stages.map(() =>
      stubReading({
        cpuPeakC: 88,
        hotspotPeakC: 92,
        edgePeakC: 76,
        vramPeakC: 78,
        ssdPeakC: 55,
        dimmPeakC: 44,
      }),
    );
    const res = stubResult(80.5, {
      readings,
      noiseMeanDba: 36,
      peakTemps: { cpu: 90, hotspot: 92, edge: 76, vram: 78, ssd: 55, dimm: 44, coolant: 38 },
      minHeadroomC: 5,
    });
    const active = analyzeActiveCurves(base, targets, res, stages, { ambientC: 25, uncertainties: DEFAULT_UNCERTAINTIES });
    const cpuGraph = targets.graphs.find((g) => g.banks.includes('radiator') && g.sensor === 'cpu')!;
    const dimmGraph = targets.graphs.find((g) => g.banks.includes('top') && g.sensor === 'dimm1')!;
    expect(active[cpuGraph.curveName].activityWeight).toBeGreaterThan(active[dimmGraph.curveName].activityWeight);

    const score = scoreAutoTuneCandidate(base, base, res, stages, emptySweep, 'balanced', targets, 'quiet');
    expect(score.goalBonus).toBeLessThan(0); // noisy baseline penalized under quiet goal

    const diag = diagnoseIncumbent(res, score, emptySweep, stages);
    expect(diag.needsThermal).toBe(true);
    expect(diag.needsQuiet).toBe(true);

    const elite: EvaluatedCandidate = { profile: base, result: res, score, changeSummary: 'Baseline', round: 0 };
    const polishBatch = generateCandidateBatch({
      round: 2,
      batchSize: 8,
      baseProfile: base,
      elites: [elite],
      sweep: emptySweep,
      targets,
      proximity: 'balanced',
      sigma: 0.25,
      seed: 7,
      activeCurves: active,
      mode: 'polish',
      goal: 'balanced',
      stages,
    });
    expect(polishBatch.length).toBeGreaterThan(0);
    expect(polishBatch.some((p) => p.operator.startsWith('polish'))).toBe(true);

    const diff = describeProfileDiff(base, polishBatch[0].profile);
    expect(diff.length).toBeGreaterThan(0);

    // Surgical bank seeds & dormant-curve guard on 52-curve 2.3.0-extreme
    const r1Batch = generateCandidateBatch({
      round: 1,
      batchSize: 8,
      baseProfile: base,
      elites: [elite],
      sweep: emptySweep,
      targets,
      proximity: 'balanced',
      sigma: 1.0,
      seed: 12,
      activeCurves: active,
      stages,
    });
    const surgical = r1Batch.find((p) => p.operator === 'surgical-bank-seed');
    expect(surgical).toBeDefined();
    const surgicalDiffs = describeProfileDiff(base, surgical!.profile);
    expect(surgicalDiffs.length).toBeGreaterThan(0);
    // Dormant DIMM curve should remain untouched
    expect(surgicalDiffs.some((d) => d.target === dimmGraph.curveName)).toBe(false);
  });

  it('improves PROFILES.amateur in a real CFD auto-tune pass', { timeout: 60000 }, async () => {
    const base = PROFILES.amateur;
    const inputs: SimulationInputs = {
      profileId: base.id,
      ambientC: 25,
      cpuWatts: 76,
      gpuWatts: 235,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const compactStages: readonly BenchmarkStage[] = [
      { workload: 'idle', seconds: 8, category: 'baseline', startsScenario: true },
      { workload: 'gaming', seconds: 12, category: 'gaming' },
      { workload: 'combined', seconds: 12, category: 'torture' },
    ];

    const solver = new B4CFDSolver(inputs);
    const settle = await runRpmSweepPoint(solver, base, inputs, 'gaming', null, 0);
    const radDuties = buildBankSweepDuties(base, 'radiator', settle.duties.radiator);
    const radPts = [];
    for (const d of radDuties.filter((_, idx) => idx % 2 === 0 || idx === radDuties.length - 1)) {
      radPts.push(await runRpmSweepPoint(solver, base, inputs, 'gaming', 'radiator', d, settle.duties));
    }
    const sweep = analyzeRpmSweep(
      base,
      [analyzeBankWorkloadSweep('radiator', 'gaming', radPts, settle.duties.radiator ?? 50)],
      { gaming: settle.duties },
    );

    const [baseRes] = runBenchmark({ inputs, profiles: [base.id], customProfiles: [base] }, () => {}, compactStages);
    const targets = extractTunableTargets(base);
    const baseScore = scoreAutoTuneCandidate(base, base, baseRes, compactStages, sweep, 'balanced', targets);
    const baseline: EvaluatedCandidate = { profile: base, result: baseRes, score: baseScore, changeSummary: 'Base', round: 0 };

    const proposals = generateCandidateBatch({
      round: 1,
      batchSize: 6,
      baseProfile: base,
      elites: [baseline],
      sweep,
      targets,
      proximity: 'balanced',
      sigma: 1.0,
      seed: 99,
      stages: compactStages,
    });
    expect(proposals.length).toBeGreaterThan(0);

    const candResults = runBenchmark(
      { inputs, profiles: proposals.map((p) => p.profile.id), customProfiles: [base, ...proposals.map((p) => p.profile)] },
      () => {},
      compactStages,
    );
    const evaluated: EvaluatedCandidate[] = candResults.map((res, idx) => ({
      profile: proposals[idx].profile,
      result: res,
      score: scoreAutoTuneCandidate(proposals[idx].profile, base, res, compactStages, sweep, 'balanced', targets),
      changeSummary: proposals[idx].changeSummary,
      round: 1,
    }));

    const winner = selectFinalWinner(baseline, evaluated, 'balanced');
    expect(winner.profile.id).not.toBe(base.id);
    expect(winner.score.objective).toBeGreaterThan(baseline.score.objective);
  });

  it('scores, selects winners, and orders Round-1 seeds distinctly for coolEfficient, cooling, efficiency, and quiet', () => {
    const base = PROFILES.stable230Extreme;
    const targets = extractTunableTargets(base);
    const stages = AUTO_TUNE_SCREENING_STAGES.slice(0, 4);

    const makeCand = (
      id: string,
      opts: {
        rawScore: number;
        thermal: number;
        heatSoak: number;
        acousticPower: number;
        minHeadroomC: number;
        efficiency: number;
        noiseMeanDba: number;
        noisePeakDba: number;
        overKnee?: boolean;
      },
      goal: Parameters<typeof scoreAutoTuneCandidate>[7],
    ): EvaluatedCandidate => {
      const p = structuredClone(base);
      p.id = id;
      const res = stubResult(opts.rawScore, {
        readings: stages.map(() =>
          stubReading({
            bankDutyMean: { radiator: opts.overKnee ? 90 : 60, aerodeck: 50 },
          }),
        ),
        subScores: {
          thermal: opts.thermal,
          heatSoak: opts.heatSoak,
          acousticPower: opts.acousticPower,
          airflowDust: 90,
          stability: 95,
          faultResilience: 95,
          dustResilience: 85,
        },
        minHeadroomC: opts.minHeadroomC,
        efficiency: opts.efficiency,
        noiseMeanDba: opts.noiseMeanDba,
        noisePeakDba: opts.noisePeakDba,
      });
      return {
        profile: p,
        result: res,
        score: scoreAutoTuneCandidate(p, base, res, stages, emptySweep, 'balanced', targets, goal),
        changeSummary: id,
        round: 1,
      };
    };

    // coolEfficient: prefers cool & knee-respecting over under-cooled quiet baseline and over-knee wasteful candidate
    const ceBase = makeCand(base.id, { rawScore: 82, thermal: 76, heatSoak: 84, acousticPower: 82, minHeadroomC: 8, efficiency: 45, noiseMeanDba: 29, noisePeakDba: 33 }, 'coolEfficient');
    const ceWinnerCand = makeCand('ce-knee', { rawScore: 82.5, thermal: 86, heatSoak: 88, acousticPower: 74, minHeadroomC: 13, efficiency: 38, noiseMeanDba: 32, noisePeakDba: 36 }, 'coolEfficient');
    const ceWasteful = makeCand('ce-waste', { rawScore: 79, thermal: 87, heatSoak: 88, acousticPower: 52, minHeadroomC: 13.5, efficiency: 18, noiseMeanDba: 40, noisePeakDba: 44, overKnee: true }, 'coolEfficient');
    expect(selectFinalWinner(ceBase, [ceWinnerCand, ceWasteful], 'coolEfficient').profile.id).toBe('ce-knee');

    // cooling: prefers max thermal headroom
    const coolBase = makeCand(base.id, { rawScore: 82, thermal: 78, heatSoak: 84, acousticPower: 80, minHeadroomC: 8, efficiency: 40, noiseMeanDba: 30, noisePeakDba: 34 }, 'cooling');
    const coolMax = makeCand('cool-max', { rawScore: 81.5, thermal: 91, heatSoak: 90, acousticPower: 60, minHeadroomC: 15, efficiency: 22, noiseMeanDba: 37, noisePeakDba: 41 }, 'cooling');
    expect(selectFinalWinner(coolBase, [coolMax], 'cooling').profile.id).toBe('cool-max');

    // efficiency: prefers higher J/J while preserving safe margin
    const effBase = makeCand(base.id, { rawScore: 81, thermal: 82, heatSoak: 85, acousticPower: 68, minHeadroomC: 12, efficiency: 22, noiseMeanDba: 35, noisePeakDba: 39 }, 'efficiency');
    const effBest = makeCand('eff-best', { rawScore: 81.5, thermal: 80, heatSoak: 84, acousticPower: 82, minHeadroomC: 10, efficiency: 46, noiseMeanDba: 30, noisePeakDba: 34 }, 'efficiency');
    expect(selectFinalWinner(effBase, [effBest], 'efficiency').profile.id).toBe('eff-best');

    // Round-1 seed ordering per goal
    const makeBatch = (goal: Parameters<typeof scoreAutoTuneCandidate>[7]) =>
      generateCandidateBatch({
        round: 1,
        batchSize: 6,
        baseProfile: base,
        elites: [ceBase],
        sweep: emptySweep,
        targets,
        proximity: 'balanced',
        sigma: 1.0,
        seed: 42,
        goal,
        stages,
      });

    expect(makeBatch('coolEfficient').some((p) => p.operator === 'cool-efficient-seed')).toBe(true);
    expect(makeBatch('cooling').some((p) => p.operator === 'thermal-seed')).toBe(true);
    expect(makeBatch('efficiency').some((p) => p.operator === 'knee-seed')).toBe(true);
    expect(makeBatch('quiet').some((p) => p.operator === 'acoustic-seed')).toBe(true);
  });
});
