import { describe, expect, it } from 'vitest';
import type { TracerParticle } from '@/lib/physics/smokeTracers';
import { createThreeSmokeAndSlice, sliceQuadPositionsAndUvs } from './smokeAndSlice';

describe('smokeAndSlice Three.js wrappers', () => {
  it('builds valid slice quad positions and UVs across x, y, z axes for horizontal and vertical layouts', () => {
    for (const layout of ['horizontal', 'verticalAerodeck'] as const) {
      for (const axis of ['x', 'y', 'z'] as const) {
        const { pos, uv } = sliceQuadPositionsAndUvs(axis, 0.5, layout);
        expect(pos).toHaveLength(18);
        expect(uv).toHaveLength(12);
        expect(Array.from(pos).every((v) => Number.isFinite(v))).toBe(true);
        expect(Array.from(uv).every((v) => v >= 0 && v <= 1)).toBe(true);
      }
    }
  });

  it('depth-sorts active smoke particles back-to-front and manages visibility and disposal', () => {
    const helper = createThreeSmokeAndSlice();
    const pNear: TracerParticle = {
      x: 100, y: 100, z: 180, vx: 0.4, vy: 0.1, vz: 0, tempC: 32, age: 0.3, life: 1.2, seed: 0.25, active: true,
    };
    const pFar: TracerParticle = {
      x: 100, y: 100, z: 20, vx: 0.2, vy: 0.5, vz: 0, tempC: 48, age: 0.5, life: 1.2, seed: 0.75, active: true,
    };
    const pInactive: TracerParticle = {
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, tempC: 25, age: 0, life: 1, seed: 0.5, active: false,
    };

    helper.updateSmoke(
      true,
      false,
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      -8,
      [pNear, pInactive],
      [pFar],
    );

    expect(helper.smokeMesh.visible).toBe(true);
    expect(helper.smokeMesh.geometry.drawRange.count).toBe(12);
    const posAttr = helper.smokeMesh.geometry.getAttribute('position');
    const idxAttr = helper.smokeMesh.geometry.getIndex()!;
    // First drawn particle index points to the farthest particle along dir = [0, 0, 1] -> pFar (z=20)
    const firstParticleVert = idxAttr.getX(0);
    expect(posAttr.getZ(firstParticleVert)).toBeCloseTo(20, 4);

    helper.updateSmoke(false, true, [1, 0, 0], [0, 1, 0], [0, 0, 1], -8, [pNear], [pFar]);
    expect(helper.smokeMesh.visible).toBe(false);

    helper.updateSlice(true, 'z', 0.5, 'horizontal', {
      width: 2,
      height: 2,
      values: new Float32Array(4).fill(30),
      solidMask: new Uint8Array(4),
      rgba: new Uint8Array(16).fill(200),
      positionMm: 95,
      minVal: 20,
      maxVal: 60,
    });
    expect(helper.sliceMesh.visible).toBe(true);
    helper.updateSlice(false, 'z', 0.5, 'horizontal', null);
    expect(helper.sliceMesh.visible).toBe(false);

    helper.dispose();
  });
});
