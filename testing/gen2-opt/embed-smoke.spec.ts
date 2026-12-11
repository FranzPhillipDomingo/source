import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/profiles/route';
import { getAllProfiles, getProfile } from '@/lib/fanProfiles';

describe('static embed parity', () => {
  it('resolves stable202Gen2Opt and stable220Gen2Opt without any registration and matches the API definition', async () => {
    const { profiles } = (await (await GET()).json()) as { profiles: typeof getAllProfiles extends () => infer T ? T : never };
    for (const [id, label] of [
      ['stable202Gen2Opt', '2.0.2-gen2-opt'],
      ['stable220Gen2Opt', '2.2.0-gen2-opt'],
    ] as const) {
      const embedded = getProfile(id);
      expect(embedded.label).toBe(label);
      expect(embedded.baseProfileId).toBe('stable110');
      expect(embedded.caseLayout).toBe('verticalAerodeck');
      expect(embedded.curves).toHaveLength(50);

      const served = profiles.find((candidate) => candidate.id === id);
      expect(JSON.stringify(served)).toBe(JSON.stringify(embedded));
    }
  });
});
