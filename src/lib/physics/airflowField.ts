import { clamp } from '@/lib/caseGeometry';
import { FIELD_SCALES, sampleFieldColor } from './fieldColors';

export const GRID_NX = 44;
export const GRID_NY = 29;
export const GRID_NZ = 19;
export const GRID_DX = 0.01; // meters
export const CELL_MM = GRID_DX * 1000;
export const ROOM_VENT_STRIDE = 8;
export const GRID_TOTAL = GRID_NX * GRID_NY * GRID_NZ;
export const X_MIN_MM = -20;

export const CELL_AIR = 0;
export const CELL_SOLID = 1;
export const CELL_POROUS_RAD = 2;
export const CELL_POROUS_GPU_FINS = 3;
export const CELL_POROUS_MESH = 4;
export const CELL_AMBIENT = 5;

export type SliceAxis = 'x' | 'y' | 'z';
export type SliceMetric = 'temp' | 'speed' | 'pressure';

export interface AirflowSnapshot {
  ambientC: number;
  cellType: Uint8Array;
  u: Float32Array;
  v: Float32Array;
  w: Float32Array;
  p: Float32Array;
  temp: Float32Array;
  inlets: Float32Array; // x, y, z, face normal axis (0/1/2), cumulative inward volume flux
  roomVents: Float32Array; // room-side x/y/z, normal axis/sign, outward m/s, air °C, cumulative absolute flux
}

export function cellIndex(i: number, j: number, k: number): number {
  return i + GRID_NX * (j + GRID_NY * k);
}
export function uIndex(i: number, j: number, k: number): number {
  return i + (GRID_NX + 1) * (j + GRID_NY * k);
}
export function vIndex(i: number, j: number, k: number): number {
  return i + GRID_NX * (j + (GRID_NY + 1) * k);
}
export const wIndex = cellIndex;

export function isFluid(type: number) {
  return type !== CELL_SOLID && type !== CELL_AMBIENT;
}

export function gridCellAt(x: number, y: number, z: number) {
  const i = Math.floor((x - X_MIN_MM) / CELL_MM);
  const j = Math.floor(y / CELL_MM);
  const k = Math.floor(z / CELL_MM);
  if (i < 0 || i >= GRID_NX || j < 0 || j >= GRID_NY || k < 0 || k >= GRID_NZ) return -1;
  return cellIndex(i, j, k);
}

export function slicePositionMm(axis: SliceAxis, fraction: number) {
  const count = axis === 'x' ? GRID_NX : axis === 'y' ? GRID_NY : GRID_NZ;
  return (axis === 'x' ? X_MIN_MM : 0) + (Math.round(clamp(fraction, 0, 1) * (count - 1)) + 0.5) * CELL_MM;
}

// Trilinear interpolation on the component's staggered lattice.
function sampleFace(field: Float32Array, x: number, y: number, z: number, nx: number, ny: number, nz: number) {
  const fx = clamp(x, 0, nx - 1.00001);
  const fy = clamp(y, 0, ny - 1.00001);
  const fz = clamp(z, 0, nz - 1.00001);
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const k = Math.floor(fz);
  const tx = fx - i;
  const ty = fy - j;
  const tz = fz - k;
  const slab = nx * ny;
  const a = i + nx * j + slab * k;
  const b = a + nx;
  const low = (field[a] + tx * (field[a + 1] - field[a])) * (1 - ty)
    + (field[b] + tx * (field[b + 1] - field[b])) * ty;
  const high = (field[a + slab] + tx * (field[a + slab + 1] - field[a + slab])) * (1 - ty)
    + (field[b + slab] + tx * (field[b + slab + 1] - field[b + slab])) * ty;
  return low + tz * (high - low);
}

export function sampleVelocity(field: AirflowSnapshot, x: number, y: number, z: number, out: Float32Array) {
  const gx = (x - X_MIN_MM) / CELL_MM;
  const gy = y / CELL_MM;
  const gz = z / CELL_MM;
  out[0] = sampleFace(field.u, gx, gy - 0.5, gz - 0.5, GRID_NX + 1, GRID_NY, GRID_NZ);
  out[1] = sampleFace(field.v, gx - 0.5, gy, gz - 0.5, GRID_NX, GRID_NY + 1, GRID_NZ);
  out[2] = sampleFace(field.w, gx - 0.5, gy - 0.5, gz, GRID_NX, GRID_NY, GRID_NZ + 1);
}

export function sampleAirScalar(field: AirflowSnapshot, scalar: Float32Array, x: number, y: number, z: number) {
  const fx = clamp((x - X_MIN_MM) / CELL_MM - 0.5, 0, GRID_NX - 1.00001);
  const fy = clamp(y / CELL_MM - 0.5, 0, GRID_NY - 1.00001);
  const fz = clamp(z / CELL_MM - 0.5, 0, GRID_NZ - 1.00001);
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const k = Math.floor(fz);
  const tx = fx - i;
  const ty = fy - j;
  const tz = fz - k;
  let weighted = 0;
  let sum = 0;
  for (let dz = 0; dz <= 1; dz++) {
    for (let dy = 0; dy <= 1; dy++) {
      for (let dx = 0; dx <= 1; dx++) {
        const index = cellIndex(i + dx, j + dy, k + dz);
        if (!isFluid(field.cellType[index])) continue;
        const weight = (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty) * (dz ? tz : 1 - tz);
        weighted += scalar[index] * weight;
        sum += weight;
      }
    }
  }
  return weighted / sum;
}

export function probeAir(field: AirflowSnapshot, x: number, y: number, z: number) {
  const index = gridCellAt(x, y, z);
  if (index < 0 || field.cellType[index] === CELL_AMBIENT) {
    return { kind: 'room' as const, tempC: field.ambientC, speedMs: 0, pressurePa: 0 };
  }
  if (field.cellType[index] === CELL_SOLID) return { kind: 'solid' as const };
  const velocity = new Float32Array(3);
  sampleVelocity(field, x, y, z, velocity);
  return {
    kind: 'air' as const,
    tempC: sampleAirScalar(field, field.temp, x, y, z),
    speedMs: Math.hypot(velocity[0], velocity[1], velocity[2]),
    pressurePa: sampleAirScalar(field, field.p, x, y, z),
  };
}

export interface SliceTextureData {
  width: number;
  height: number;
  positionMm: number;
  minVal: number;
  maxVal: number;
  values: Float32Array;
  solidMask: Uint8Array;
  rgba: Uint8Array;
}

function cellSpeed(field: AirflowSnapshot, i: number, j: number, k: number): number {
  const uC = 0.5 * (field.u[uIndex(i, j, k)] + field.u[uIndex(i + 1, j, k)]);
  const vC = 0.5 * (field.v[vIndex(i, j, k)] + field.v[vIndex(i, j + 1, k)]);
  const wC = 0.5 * (field.w[wIndex(i, j, k)] + field.w[wIndex(i, j, k + 1)]);
  return Math.hypot(uC, vC, wC);
}

export function extractAirSlice(field: AirflowSnapshot, axis: SliceAxis, fraction01: number, metric: SliceMetric): SliceTextureData {
  const f = clamp(fraction01, 0, 1);
  let width = GRID_NX;
  let height = GRID_NY;
  let fixedIdx = 0;
  if (axis === 'x') {
    width = GRID_NZ;
    height = GRID_NY;
    fixedIdx = clamp(Math.round(f * (GRID_NX - 1)), 0, GRID_NX - 1);
  } else if (axis === 'y') {
    width = GRID_NX;
    height = GRID_NZ;
    fixedIdx = clamp(Math.round(f * (GRID_NY - 1)), 0, GRID_NY - 1);
  } else {
    width = GRID_NX;
    height = GRID_NY;
    fixedIdx = clamp(Math.round(f * (GRID_NZ - 1)), 0, GRID_NZ - 1);
  }

  const len = width * height;
  const values = new Float32Array(len);
  const solidMask = new Uint8Array(len);
  const rgba = new Uint8Array(len * 4);

  const colors = FIELD_SCALES[metric];
  const minVal = colors[0][0];
  const maxVal = colors[colors.length - 1][0];
  const rgb = new Float32Array(3);

  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      let i = 0;
      let j = 0;
      let k = 0;
      if (axis === 'x') {
        i = fixedIdx;
        k = col;
        j = row;
      } else if (axis === 'y') {
        j = fixedIdx;
        i = col;
        k = row;
      } else {
        k = fixedIdx;
        i = col;
        j = row;
      }
      const idx = cellIndex(i, j, k);
      const ct = field.cellType[idx];
      const outIdx = row * width + col;
      solidMask[outIdx] = ct === CELL_SOLID ? 1 : ct === CELL_AMBIENT ? 2 : 0;

      let val = 0;
      if (metric === 'temp') val = field.temp[idx];
      else if (metric === 'speed') val = cellSpeed(field, i, j, k);
      else val = field.p[idx];
      values[outIdx] = val;

      const px = outIdx * 4;
      if (ct === CELL_SOLID) {
        rgba[px] = 46;
        rgba[px + 1] = 56;
        rgba[px + 2] = 68;
        rgba[px + 3] = 85;
      } else if (ct !== CELL_AMBIENT) {
        sampleFieldColor(colors, val, rgb);
        rgba[px] = Math.round(rgb[0]);
        rgba[px + 1] = Math.round(rgb[1]);
        rgba[px + 2] = Math.round(rgb[2]);
        rgba[px + 3] = 190;
      }
    }
  }

  return { width, height, positionMm: slicePositionMm(axis, f), minVal, maxVal, values, solidMask, rgba };
}
