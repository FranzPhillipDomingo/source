import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  bankRpmFromMetrics,
  makeBasis,
  projectPoint,
  rotorAngularVelocityRadPerSec,
  rotorRpmFromMetrics,
  syncThreeCameraFromBasis,
} from './fanMotion';

describe('fanMotion and camera matrix parity', () => {
  it('returns 0 rad/s at 0 RPM or <= 1 RPM and increases monotonically without stroboscopic aliasing', () => {
    expect(rotorAngularVelocityRadPerSec(0)).toBe(0);
    expect(rotorAngularVelocityRadPerSec(1)).toBe(0);
    expect(rotorAngularVelocityRadPerSec(-50)).toBe(0);

    const low = rotorAngularVelocityRadPerSec(425);
    const mid = rotorAngularVelocityRadPerSec(1500);
    const high = rotorAngularVelocityRadPerSec(3000);
    expect(low).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(low);
    expect(high).toBeGreaterThan(mid);
    // Keep peak speed below ~2.6 rev/s (~16.4 rad/s) so 35-60 FPS frames never strobe backwards
    expect(high).toBeLessThanOrEqual(16.5);
  });

  it('resolves per-bank RPMs safely with 0 fallback when missing', () => {
    const rpms = { radiator: 1200, top: 800, gpu: 0, psu: 750 };
    expect(bankRpmFromMetrics('radiator', rpms)).toBe(1200);
    expect(bankRpmFromMetrics('gpu', rpms)).toBe(0);
    expect(bankRpmFromMetrics('bottom', rpms)).toBe(0);
    expect(bankRpmFromMetrics('aerodeck', undefined)).toBe(0);
    expect(rotorRpmFromMetrics('side-1', 'radiator', rpms, { 'side-0': 2000, 'side-1': 0 })).toBe(0);
    expect(rotorRpmFromMetrics('side-2', 'radiator', rpms, { 'side-0': 2000, 'side-1': 0 })).toBe(1200);
  });

  it('matches Three.js PerspectiveCamera and OrthographicCamera matrices with makeBasis().mvp', () => {
    const w = 1280;
    const h = 720;
    const persp = new THREE.PerspectiveCamera();
    const ortho = new THREE.OrthographicCamera();
    const testPoints: [number, number, number][] = [
      [0, 0, 0],
      [200, 144, 95.5],
      [396, 260, 180],
    ];

    for (const isOrtho of [false, true]) {
      const cam = {
        target: [200, 144, 95.5] as [number, number, number],
        yaw: -0.78,
        pitch: 0.42,
        dist: 800,
        ortho: isOrtho,
      };
      const basis = makeBasis(cam, w, h);
      const activeCam = syncThreeCameraFromBasis(persp, ortho, cam, basis);
      activeCam.updateMatrixWorld(true);
      const threeMvp = new THREE.Matrix4().multiplyMatrices(activeCam.projectionMatrix, activeCam.matrixWorldInverse);

      for (const pt of testPoints) {
        const expected = projectPoint(pt, basis.mvp, w, h)!;
        const ndc = new THREE.Vector3(pt[0], pt[1], pt[2]).applyMatrix4(threeMvp);
        const sx = (ndc.x * 0.5 + 0.5) * w;
        const sy = (0.5 - ndc.y * 0.5) * h;
        expect(Math.abs(sx - expected[0])).toBeLessThan(0.05);
        expect(Math.abs(sy - expected[1])).toBeLessThan(0.05);
        expect(Math.abs(ndc.z - expected[2])).toBeLessThan(1e-4);
      }
    }
  });
});
