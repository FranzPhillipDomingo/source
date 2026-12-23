import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DELETE, GET, POST } from './route';

describe('/api/run-checkpoints', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(path.join(os.tmpdir(), 'run-checkpoints-'));
    vi.spyOn(process, 'cwd').mockReturnValue(tmpDir);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns null when no checkpoint exists', async () => {
    const req = new NextRequest('http://localhost/api/run-checkpoints?kind=benchmark');
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ checkpoint: null });
  });

  it('saves, reads, and deletes a checkpoint', async () => {
    const payload = { version: 1, savedAt: '2026-01-01T00:00:00.000Z', progress: { completedResults: [] } };
    const postReq = new NextRequest('http://localhost/api/run-checkpoints?kind=benchmark', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
    });
    const postRes = await POST(postReq);
    expect(postRes.status).toBe(200);
    expect(await postRes.json()).toEqual({ ok: true });

    const getReq = new NextRequest('http://localhost/api/run-checkpoints?kind=benchmark');
    const getRes = await GET(getReq);
    expect(getRes.status).toBe(200);
    expect(await getRes.json()).toEqual({ checkpoint: payload });

    const delReq = new NextRequest('http://localhost/api/run-checkpoints?kind=benchmark', { method: 'DELETE' });
    const delRes = await DELETE(delReq);
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ ok: true });

    const afterDelRes = await GET(new NextRequest('http://localhost/api/run-checkpoints?kind=benchmark'));
    expect(await afterDelRes.json()).toEqual({ checkpoint: null });
  });

  it('rejects invalid checkpoint kind', async () => {
    const req = new NextRequest('http://localhost/api/run-checkpoints?kind=invalid');
    const res = await GET(req);
    expect(res.status).toBe(400);
  });
});
