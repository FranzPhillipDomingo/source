import { describe, expect, it } from 'vitest';
import { PROFILES } from '@/lib/fanProfiles';
import { GET } from './route';

describe('GET /api/profiles', () => {
  it('detects both beta releases, deeper documentation, and baseline configs', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      files: Array<{ relPath: string }>;
      profiles: Array<{ id: string; label: string; curves: unknown[] }>;
      profileSources: Array<{ id: string; relPath: string }>;
    };

    const ids = new Set(body.profiles.map((p) => p.id));
    expect(body.profileSources.find((s) => s.relPath === 'stable/1.0.0/fancontrol-b4-matx.json')?.id).toBe('stable');
    expect(body.profiles.find((p) => p.id === 'stable')).toEqual(PROFILES.stable);
    expect(body.profileSources.find((s) => s.relPath === 'stable/1.0.0-lite/fancontrol-b4-matx.json')?.id).toBe('stableLite');
    expect(body.profiles.find((p) => p.id === 'stableLite')).toEqual(PROFILES.stableLite);
    expect(body.profileSources.find((s) => s.relPath === 'beta/0.1.0-beta.3/fancontrol-b4-matx.json')?.id).toBe('beta3');
    expect(body.profiles.find((p) => p.id === 'beta3')).toEqual(PROFILES.beta3);
    expect(body.profileSources.find((s) => s.relPath === 'beta/0.1.0-beta.2/fancontrol-b4-matx.json')?.id).toBe('beta2');
    expect(body.profiles.find((p) => p.id === 'beta2')).toEqual(PROFILES.beta2);
    expect(ids.has('profileAlpha')).toBe(true);
    expect(ids.has('alpha4')).toBe(true);
    expect(ids.has('alpha3')).toBe(true);
    expect(ids.has('main')).toBe(true);
    expect(ids.has('average')).toBe(true);
    expect(ids.has('basic')).toBe(true);
    expect(ids.has('amateur')).toBe(true);
    expect(body.profiles.filter((p) => p.id.startsWith('custom:profile-')).length).toBe(0);
    expect(ids.has('average')).toBe(true);
    expect(ids.has('basic')).toBe(true);
    expect(ids.has('amateur')).toBe(true);

    const relPaths = new Set(body.files.map((f) => f.relPath));
    expect(relPaths.has('beta/0.1.0-beta.1/fancontrol-b4-matx.json')).toBe(true);
    expect(relPaths.has('beta/0.1.0-beta.1/README.md')).toBe(true);
    expect(relPaths.has('beta/0.1.0-beta.1/fans/positions/side-rear.md')).toBe(true);
    expect(relPaths.has('profile alpha.json')).toBe(true);

    const detectedBeta = body.profileSources.find((s) => s.relPath === 'beta/0.1.0-beta.1/fancontrol-b4-matx.json');
    expect(detectedBeta?.id).toBe('profileAlpha');
  });
});
