import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { PROFILES, type ProfileDefinition } from '@/lib/fanProfiles';
import { cloneProfileAsDraft } from '@/lib/profileEditor';
import { GET, POST } from './route';

function makePostRequest(body: unknown) {
  return new NextRequest('http://localhost/api/profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/profiles', () => {
  it('saves a tuned profile to test-profiles/, preserves native calibration, and returns it in GET', async () => {
    const slug = 'vitest-manual-save-test';
    const targetDir = path.join(process.cwd(), 'test-profiles', slug);
    try {
      const draft = cloneProfileAsDraft(PROFILES.stable230Extreme);
      draft.controls.radiator.manualControl = true;
      draft.controls.radiator.manualValue = 66;
      draft.controls.top.minPercent = 18;

      const res = await POST(
        makePostRequest({
          channel: 'testing',
          slug,
          label: 'Vitest Tuned Profile',
          profile: draft,
          sourceProfileId: 'stable230Extreme',
          inheritEnvironment: true,
        }),
      );
      expect(res.status).toBe(201);
      const saved = (await res.json()) as {
        ok: boolean;
        id: string;
        relPath: string;
        profile: ProfileDefinition;
      };
      expect(saved.ok).toBe(true);
      expect(saved.relPath).toBe(`test-profiles/${slug}/fancontrol-b4-matx.json`);
      expect(saved.profile.controls.radiator.manualControl).toBe(true);
      expect(saved.profile.controls.radiator.manualValue).toBe(66);
      expect(saved.profile.controls.top.minPercent).toBe(18);
      expect(fs.existsSync(path.join(targetDir, 'fancontrol-b4-matx.json'))).toBe(true);
      expect(fs.existsSync(path.join(targetDir, 'fancontrol-b4-matx.hardware.json'))).toBe(true);
      expect(fs.existsSync(path.join(targetDir, 'environment.mjs'))).toBe(true);

      // 409 Conflict without overwrite
      const conflict = await POST(
        makePostRequest({
          channel: 'testing',
          slug,
          label: 'Vitest Tuned Profile',
          profile: draft,
        }),
      );
      expect(conflict.status).toBe(409);

      // 201 with overwrite: true
      const overwritten = await POST(
        makePostRequest({
          channel: 'testing',
          slug,
          label: 'Vitest Tuned Profile v2',
          profile: draft,
          overwrite: true,
        }),
      );
      expect(overwritten.status).toBe(201);

      // GET /api/profiles includes the newly saved profile
      const listRes = await GET();
      const list = (await listRes.json()) as { profiles: ProfileDefinition[] };
      const found = list.profiles.find((p) => p.id === saved.id);
      expect(found).toBeDefined();
      expect(found?.label).toBe('Vitest Tuned Profile v2');
    } finally {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
  });

  it('rejects path traversal and non-semver stable slugs', async () => {
    const draft = cloneProfileAsDraft(PROFILES.stable);
    const traversal = await POST(
      makePostRequest({
        channel: 'testing',
        slug: '../evil',
        label: 'Bad',
        profile: draft,
      }),
    );
    expect(traversal.status).toBe(400);

    const badStable = await POST(
      makePostRequest({
        channel: 'stable',
        slug: 'not-a-semver',
        label: 'Bad Stable',
        profile: draft,
      }),
    );
    expect(badStable.status).toBe(400);
  });
});
