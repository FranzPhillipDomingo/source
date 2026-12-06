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
      summary: { suiteId: string; winnerScore: number };
    };
    expect(postBody.ok).toBe(true);
    expect(postBody.relPath).toBe(`benchmark-history/${postBody.id}`);
    expect(fs.existsSync(path.join(tmpDir, 'benchmark-history', postBody.id))).toBe(true);

    const listRes = await GET(new NextRequest('http://localhost/api/benchmark-history'));
    const listBody = (await listRes.json()) as { entries: Array<{ id: string; winnerScore: number }> };
    expect(listBody.entries).toHaveLength(1);
    expect(listBody.entries[0].id).toBe(postBody.id);
    expect(listBody.entries[0].winnerScore).toBeCloseTo(report.profiles[0].scoredResults.averageScore, 8);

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
});
