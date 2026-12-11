import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildBenchmarkReport } from '@/lib/benchmarkHistory';
import { BENCHMARK_SUITES, runBenchmark } from '@/lib/physics/benchmark';
import { DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES, WORKLOAD_PRESETS } from '@/lib/physics/cfdSolver';
import { BENCHMARK_HISTORY_DIR, DELETE, GET, POST } from './route';

describe('benchmark-history workspace API', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-bench-history-'));
    vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('saves, lists, loads, and deletes benchmark reports inside workspace benchmark-history/', async () => {
    const emptyRes = await GET(new NextRequest('http://localhost/api/benchmark-history'));
    expect(emptyRes.status).toBe(200);
    expect(await emptyRes.json()).toEqual({ dir: BENCHMARK_HISTORY_DIR, entries: [] });

    const inputs = {
      profileId: 'stable',
      ambientC: 25,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const fastStages = [
      ...BENCHMARK_SUITES.gaming1080p.stages.slice(0, 2).map((stage) => ({ ...stage, seconds: 0.25 })),
      { workload: 'cpu' as const, seconds: 0.5, faults: { loseCpuSensor: true }, category: 'sensorFault' as const },
    ];
    const results = runBenchmark({ inputs, profiles: ['stable', 'amateur'] }, () => {}, fastStages);
    const report = buildBenchmarkReport({
      results,
      suiteId: 'gaming1080p',
      inputs,
      speed: '4x',
      wallMs: 420,
      fromCache: false,
      profileName: (id) => id,
      savedAt: '2026-11-27T07:50:00.000Z',
    });

    const postRes = await POST(
      new NextRequest('http://localhost/api/benchmark-history', {
        method: 'POST',
        body: JSON.stringify({ report }),
        headers: { 'content-type': 'application/json' },
      }),
    );
    expect(postRes.status).toBe(201);
    const postBody = (await postRes.json()) as {
      ok: boolean;
      id: string;
      relPath: string;
      summary: {
        suiteId: string;
        winnerScore: number;
        simulatedSeconds?: number;
        gpuZeroRpm?: boolean;
        profiles: Array<{
          profileId: string;
          score: number;
          stats?: { peakTemps: { cpu: number }; subScores: { thermal: number }; noiseMeanDba: number; overTargetSec: number };
          hardware?: { caseLayout: string; totalChassisFans: number; curveCount: number; banks: unknown[] };
        }>;
      };
    };
    expect(postBody.ok).toBe(true);
    expect(postBody.relPath).toBe(`benchmark-history/${postBody.id}`);
    expect(fs.existsSync(path.join(tmpDir, 'benchmark-history', postBody.id))).toBe(true);
    expect(postBody.summary.profiles.map((profile) => profile.profileId).sort()).toEqual(['amateur', 'stable']);
    expect(postBody.summary.simulatedSeconds).toBeGreaterThan(0);
    expect(postBody.summary.gpuZeroRpm).toBe(true);
    for (const summaryProfile of postBody.summary.profiles) {
      const reportProfile = report.profiles.find((profile) => profile.profileId === summaryProfile.profileId);
      expect(summaryProfile.score).toBeCloseTo(reportProfile?.scoredResults.averageScore ?? -1, 8);
      expect(Number.isFinite(summaryProfile.stats?.peakTemps.cpu)).toBe(true);
      expect(Number.isFinite(summaryProfile.stats?.subScores.thermal)).toBe(true);
      expect(Number.isFinite(summaryProfile.stats?.noiseMeanDba)).toBe(true);
      expect(Number.isFinite(summaryProfile.stats?.overTargetSec)).toBe(true);
      expect(summaryProfile.hardware?.banks.length).toBeGreaterThan(0);
      expect(summaryProfile.hardware?.totalChassisFans).toBeGreaterThan(0);
      expect(summaryProfile.hardware?.curveCount).toBeGreaterThan(0);
    }

    const listRes = await GET(new NextRequest('http://localhost/api/benchmark-history'));
    const listBody = (await listRes.json()) as {
      entries: Array<{ id: string; winnerScore: number; profiles: Array<{ profileId: string }> }>;
    };
    expect(listBody.entries).toHaveLength(1);
    expect(listBody.entries[0].id).toBe(postBody.id);
    expect(listBody.entries[0].winnerScore).toBeCloseTo(report.profiles[0].scoredResults.averageScore, 8);
    expect(listBody.entries[0].profiles.map((profile) => profile.profileId).sort()).toEqual(['amateur', 'stable']);

    const loadRes = await GET(
      new NextRequest(`http://localhost/api/benchmark-history?id=${encodeURIComponent(postBody.id)}`),
    );
    expect(loadRes.status).toBe(200);
    const loadBody = (await loadRes.json()) as { entry: typeof report };
    expect(loadBody.entry.results).toHaveLength(2);
    expect(loadBody.entry.profileDefinitions.stable.curves.length).toBeGreaterThan(0);
    expect(loadBody.entry.profileDefinitions.amateur.gpuAdrenalinCurve.length).toBeGreaterThan(0);
    for (const profileEntry of loadBody.entry.profiles) {
      expect(profileEntry.scoredResults.exactAverageScore).toBe(profileEntry.scoredResults.averageScore.toFixed(5));
      for (const flaw of profileEntry.detectedFlawsAndRisks) {
        expect(typeof flaw.title).toBe('string');
        expect(typeof flaw.description).toBe('string');
        expect(flaw.description.length).toBeGreaterThan(0);
      }
    }
    const amateurEntry = loadBody.entry.profiles.find((p) => p.profileId === 'amateur');
    expect(amateurEntry?.detectedFlawsAndRisks.length).toBeGreaterThan(0);

    const badRes = await GET(
      new NextRequest('http://localhost/api/benchmark-history?id=..%2Fpackage.json'),
    );
    expect(badRes.status).toBe(400);

    const delRes = await DELETE(
      new NextRequest(`http://localhost/api/benchmark-history?id=${encodeURIComponent(postBody.id)}`),
    );
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(path.join(tmpDir, 'benchmark-history', postBody.id))).toBe(false);
  });

  it('rebuilds reports from stored stage conditions so entries predating the current stage list stay aligned', async () => {
    const inputs = {
      profileId: 'stable',
      ambientC: 25,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    // Simulate an old entry whose stored stages differ from the live gaming1080p suite.
    const fastStages = [
      { workload: 'idle' as const, seconds: 0.25, category: 'baseline' as const, startsScenario: true },
      { workload: 'gaming' as const, seconds: 0.25, category: 'gaming' as const },
    ];
    const results = runBenchmark({ inputs, profiles: ['stable'] }, () => {}, fastStages);
    const report = buildBenchmarkReport({
      results,
      suiteId: 'gaming1080p',
      inputs,
      speed: '4x',
      wallMs: null,
      fromCache: false,
      profileName: (id) => id,
    });
    const storedStages = report.profiles[0].stages.map((s) => s.conditions);
    expect(storedStages).toHaveLength(2);

    const rebuilt = buildBenchmarkReport({
      results,
      suiteId: 'gaming1080p',
      inputs,
      speed: '4x',
      wallMs: null,
      fromCache: false,
      profileName: (id) => id,
      stages: storedStages,
    });
    expect(rebuilt.profiles[0].stages.map((s) => s.conditions)).toEqual(storedStages);
    expect(rebuilt.profiles[0].stages.map((s) => s.label)).toEqual(report.profiles[0].stages.map((s) => s.label));
  });
});
