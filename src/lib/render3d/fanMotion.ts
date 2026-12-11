import type { OrthographicCamera, PerspectiveCamera } from 'three';
import { Vec3, add, cross, dot, mul, unit } from '@/lib/caseGeometry';

export type FanBankKey = 'radiator' | 'top' | 'bottom' | 'aerodeck' | 'gpu' | 'psu';

export interface CameraLike {
  target: Vec3;
  yaw: number;
  pitch: number;
  dist: number;
  ortho: boolean;
}

export interface ViewBasis {
  right: Vec3;
  up: Vec3;
  dir: Vec3;
  eye: Vec3;
  aspect: number;
  halfH: number;
  tanHalfFov: number;
  mvp: Float32Array;
}

function mulMat4Into(a: number[], b: number[], out: Float32Array): void {
  for (let c = 0; c < 4; c++) {
    for (let row = 0; row < 4; row++) {
      out[c * 4 + row] =
        a[row] * b[c * 4] +
        a[row + 4] * b[c * 4 + 1] +
        a[row + 8] * b[c * 4 + 2] +
        a[row + 12] * b[c * 4 + 3];
    }
  }
}

export function makeBasis(cam: CameraLike, w: number, h: number, mvpOut = new Float32Array(16)): ViewBasis {
  const cp = Math.cos(cam.pitch);
  const dir: Vec3 = [cp * Math.sin(cam.yaw), Math.sin(cam.pitch), cp * Math.cos(cam.yaw)];
  const right = unit(Math.abs(dir[1]) > 0.999 ? [1, 0, 0] : cross([0, 1, 0], dir));
  const up = cross(dir, right);
  const eye = add(cam.target, mul(dir, cam.dist));
  const aspect = w / Math.max(h, 1);
  const fit = 1 / Math.min(aspect / 1.12, 1);
  const halfH = cam.dist * 0.42 * fit;
  const tanHalfFov = Math.tan(0.36) * fit;

  const view = [
    right[0], up[0], dir[0], 0,
    right[1], up[1], dir[1], 0,
    right[2], up[2], dir[2], 0,
    -dot(right, eye), -dot(up, eye), -dot(dir, eye), 1,
  ];

  if (cam.ortho) {
    const hw = halfH * aspect;
    const n = -4000;
    const f = 4000;
    const proj = [1 / hw, 0, 0, 0, 0, 1 / halfH, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1];
    mulMat4Into(proj, view, mvpOut);
  } else {
    const f = 1 / tanHalfFov;
    const nf = 1 / (8 - 4500);
    const proj = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, 4508 * nf, -1, 0, 0, 72000 * nf, 0];
    mulMat4Into(proj, view, mvpOut);
  }

  return { right, up, dir, eye, aspect, halfH, tanHalfFov, mvp: mvpOut };
}

export function projectPoint(pt: Vec3, mvp: Float32Array, w: number, h: number): [number, number, number] | null {
  const x = mvp[0] * pt[0] + mvp[4] * pt[1] + mvp[8] * pt[2] + mvp[12];
  const y = mvp[1] * pt[0] + mvp[5] * pt[1] + mvp[9] * pt[2] + mvp[13];
  const z = mvp[2] * pt[0] + mvp[6] * pt[1] + mvp[10] * pt[2] + mvp[14];
  const cw = mvp[3] * pt[0] + mvp[7] * pt[1] + mvp[11] * pt[2] + mvp[15];
  if (cw <= 0.001) return null;
  return [(x / cw * 0.5 + 0.5) * w, (0.5 - y / cw * 0.5) * h, z / cw];
}

/**
 * Maps physical fan RPM to an aliasing-safe visual angular velocity (rad/s)
 * so 500 vs 1500 vs 3000 RPM visibly differ without backward wagon-wheel aliasing at 35-60 FPS.
 */
export function rotorAngularVelocityRadPerSec(rpm: number): number {
  if (!Number.isFinite(rpm) || rpm <= 1) return 0;
  const clampedRpm = Math.min(4000, rpm);
  const revPerSec = 0.35 + (clampedRpm / 3000) * 2.15;
  return Math.min(2.6, revPerSec) * Math.PI * 2;
}

export function bankRpmFromMetrics(
  bank: FanBankKey,
  rpms?: Partial<Record<FanBankKey, number>>,
): number {
  const val = rpms?.[bank];
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}

export function rotorRpmFromMetrics(
  rotorId: string,
  bank: FanBankKey,
  rpms?: Partial<Record<FanBankKey, number>>,
  rotorRpms?: Record<string, number>,
): number {
  const perRotor = rotorRpms?.[rotorId];
  if (typeof perRotor === 'number' && Number.isFinite(perRotor)) return perRotor;
  return bankRpmFromMetrics(bank, rpms);
}

export function syncThreeCameraFromBasis(
  persp: PerspectiveCamera,
  ortho: OrthographicCamera,
  cam: CameraLike,
  basis: ViewBasis,
): PerspectiveCamera | OrthographicCamera {
  if (cam.ortho) {
    const hw = basis.halfH * basis.aspect;
    ortho.left = -hw;
    ortho.right = hw;
    ortho.top = basis.halfH;
    ortho.bottom = -basis.halfH;
    ortho.near = -4000;
    ortho.far = 4000;
    ortho.zoom = 1;
    ortho.position.set(basis.eye[0], basis.eye[1], basis.eye[2]);
    ortho.up.set(basis.up[0], basis.up[1], basis.up[2]);
    ortho.lookAt(cam.target[0], cam.target[1], cam.target[2]);
    ortho.updateProjectionMatrix();
    ortho.updateMatrixWorld(true);
    return ortho;
  }

  persp.fov = (2 * Math.atan(basis.tanHalfFov) * 180) / Math.PI;
  persp.aspect = basis.aspect;
  persp.near = 8;
  persp.far = 4500;
  persp.position.set(basis.eye[0], basis.eye[1], basis.eye[2]);
  persp.up.set(basis.up[0], basis.up[1], basis.up[2]);
  persp.lookAt(cam.target[0], cam.target[1], cam.target[2]);
  persp.updateProjectionMatrix();
  persp.updateMatrixWorld(true);
  return persp;
}
