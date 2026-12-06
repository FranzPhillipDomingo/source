import { clamp } from '@/lib/caseGeometry';
import type { CaseLayoutId } from '@/lib/fanHardware';
import { FIELD_SCALES, sampleFieldColor } from './fieldColors';

export const GRID_NX = 44;
export const GRID_NY = 29;
export const GRID_NZ = 19;
export const GRID_DX = 0.01; // meters
export const CELL_MM = GRID_DX * 1000;
export const ROOM_VENT_STRIDE = 8;
export const GRID_TOTAL = GRID_NX * GRID_NY * GRID_NZ;
export const X_MIN_MM = -20;

export interface GridBounds {
  layout: CaseLayoutId;
  nx: number;
  ny: number;
  nz: number;
  slab: number;
  total: number;
  xMinMm: number;
  yMinMm: number;
  zMinMm: number;
}

export const HORIZONTAL_GRID_BOUNDS: GridBounds = {
  layout: 'horizontal',
  nx: GRID_NX,
  ny: GRID_NY,
  nz: GRID_NZ,
  slab: GRID_NX * GRID_NY,
  total: GRID_TOTAL,
  xMinMm: X_MIN_MM,
  yMinMm: 0,
  zMinMm: 0,
};

// Vertical mode (288 × 400 × 191 mm) + 41.2 mm front AeroDeck (-20..340 in X, -20..410 in Y, 0..190 in Z).
export const VERTICAL_AERODECK_GRID_BOUNDS: GridBounds = {
  layout: 'verticalAerodeck',
  nx: 36,
  ny: 43,
  nz: 19,
  slab: 36 * 43,
  total: 36 * 43 * 19,
  xMinMm: -20,
  yMinMm: -20,
  zMinMm: 0,
};

export const MAX_GRID_TOTAL = Math.max(
  HORIZONTAL_GRID_BOUNDS.nx * HORIZONTAL_GRID_BOUNDS.ny * HORIZONTAL_GRID_BOUNDS.nz,
  VERTICAL_AERODECK_GRID_BOUNDS.nx * VERTICAL_AERODECK_GRID_BOUNDS.ny * VERTICAL_AERODECK_GRID_BOUNDS.nz,
);

export const MAX_GRID_SLAB = Math.max(
  HORIZONTAL_GRID_BOUNDS.nx * HORIZONTAL_GRID_BOUNDS.ny,
  VERTICAL_AERODECK_GRID_BOUNDS.nx * VERTICAL_AERODECK_GRID_BOUNDS.ny,
);

export function gridBoundsForLayout(layout: CaseLayoutId = 'horizontal'): GridBounds {
  return layout === 'verticalAerodeck' ? VERTICAL_AERODECK_GRID_BOUNDS : HORIZONTAL_GRID_BOUNDS;
}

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
  layout?: CaseLayoutId;
  nx?: number;
  ny?: number;
  nz?: number;
  xMinMm?: number;
  yMinMm?: number;
  zMinMm?: number;
  cellType: Uint8Array;
  u: Float32Array;
  v: Float32Array;
  w: Float32Array;
  p: Float32Array;
  temp: Float32Array;
  inlets: Float32Array; // x, y, z, face normal axis (0/1/2), cumulative inward volume flux
  roomVents: Float32Array; // room-side x/y/z, normal axis/sign, outward m/s, air °C, cumulative absolute flux
}

export function getFieldBounds(
  field?: Pick<AirflowSnapshot, 'layout' | 'nx' | 'ny' | 'nz' | 'xMinMm' | 'yMinMm' | 'zMinMm'> | null,
): GridBounds {
  if (!field || (field.nx === undefined && field.layout === undefined)) return HORIZONTAL_GRID_BOUNDS;
  const fallback = gridBoundsForLayout(field.layout);
  const nx = field.nx ?? fallback.nx;
  const ny = field.ny ?? fallback.ny;
  const nz = field.nz ?? fallback.nz;
  return {
    layout: field.layout ?? fallback.layout,
    nx,
    ny,
    nz,
    slab: nx * ny,
    total: nx * ny * nz,
    xMinMm: field.xMinMm ?? fallback.xMinMm,
    yMinMm: field.yMinMm ?? fallback.yMinMm,
    zMinMm: field.zMinMm ?? fallback.zMinMm,
  };
}

export function cellIndex(i: number, j: number, k: number, nx = GRID_NX, ny = GRID_NY): number {
  return i + nx * (j + ny * k);
}
export function uIndex(i: number, j: number, k: number, nx = GRID_NX, ny = GRID_NY): number {
  return i + (nx + 1) * (j + ny * k);
}
export function vIndex(i: number, j: number, k: number, nx = GRID_NX, ny = GRID_NY): number {
  return i + nx * (j + (ny + 1) * k);
}
export const wIndex = cellIndex;

export function isFluid(type: number) {
  return type !== CELL_SOLID && type !== CELL_AMBIENT;
}

export function gridCellAt(x: number, y: number, z: number, bounds: GridBounds = HORIZONTAL_GRID_BOUNDS) {
  const i = Math.floor((x - bounds.xMinMm) / CELL_MM);
  const j = Math.floor((y - bounds.yMinMm) / CELL_MM);
  const k = Math.floor((z - bounds.zMinMm) / CELL_MM);
  if (i < 0 || i >= bounds.nx || j < 0 || j >= bounds.ny || k < 0 || k >= bounds.nz) return -1;
  return cellIndex(i, j, k, bounds.nx, bounds.ny);
}

export function slicePositionMm(axis: SliceAxis, fraction: number, bounds: GridBounds = HORIZONTAL_GRID_BOUNDS) {
  const count = axis === 'x' ? bounds.nx : axis === 'y' ? bounds.ny : bounds.nz;
  const minMm = axis === 'x' ? bounds.xMinMm : axis === 'y' ? bounds.yMinMm : bounds.zMinMm;
  return minMm + (Math.round(clamp(fraction, 0, 1) * (count - 1)) + 0.5) * CELL_MM;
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
  const b = getFieldBounds(field);
  const gx = (x - b.xMinMm) / CELL_MM;
  const gy = (y - b.yMinMm) / CELL_MM;
  const gz = (z - b.zMinMm) / CELL_MM;
  out[0] = sampleFace(field.u, gx, gy - 0.5, gz - 0.5, b.nx + 1, b.ny, b.nz);
  out[1] = sampleFace(field.v, gx - 0.5, gy, gz - 0.5, b.nx, b.ny + 1, b.nz);
  out[2] = sampleFace(field.w, gx - 0.5, gy - 0.5, gz, b.nx, b.ny, b.nz + 1);
}

export function sampleAirScalar(field: AirflowSnapshot, scalar: Float32Array, x: number, y: number, z: number) {
  const b = getFieldBounds(field);
  const fx = clamp((x - b.xMinMm) / CELL_MM - 0.5, 0, b.nx - 1.00001);
  const fy = clamp((y - b.yMinMm) / CELL_MM - 0.5, 0, b.ny - 1.00001);
  const fz = clamp((z - b.zMinMm) / CELL_MM - 0.5, 0, b.nz - 1.00001);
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
        const index = cellIndex(i + dx, j + dy, k + dz, b.nx, b.ny);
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
  const b = getFieldBounds(field);
  const index = gridCellAt(x, y, z, b);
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

function cellSpeed(field: AirflowSnapshot, i: number, j: number, k: number, nx: number, ny: number): number {
  const uIdx = uIndex(i, j, k, nx, ny);
  const vIdx = vIndex(i, j, k, nx, ny);
  const wIdx = wIndex(i, j, k, nx, ny);
  const uC = 0.5 * (field.u[uIdx] + field.u[uIdx + 1]);
  const vC = 0.5 * (field.v[vIdx] + field.v[vIdx + nx]);
  const wC = 0.5 * (field.w[wIdx] + field.w[wIdx + nx * ny]);
  return Math.hypot(uC, vC, wC);
}

export function extractAirSlice(field: AirflowSnapshot, axis: SliceAxis, fraction01: number, metric: SliceMetric): SliceTextureData {
  const b = getFieldBounds(field);
  const f = clamp(fraction01, 0, 1);
  let width = b.nx;
  let height = b.ny;
  let fixedIdx = 0;
  if (axis === 'x') {
    width = b.nz;
    height = b.ny;
    fixedIdx = clamp(Math.round(f * (b.nx - 1)), 0, b.nx - 1);
  } else if (axis === 'y') {
    width = b.nx;
    height = b.nz;
    fixedIdx = clamp(Math.round(f * (b.ny - 1)), 0, b.ny - 1);
  } else {
    width = b.nx;
    height = b.ny;
    fixedIdx = clamp(Math.round(f * (b.nz - 1)), 0, b.nz - 1);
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
      const idx = cellIndex(i, j, k, b.nx, b.ny);
      const ct = field.cellType[idx];
      const outIdx = row * width + col;
      solidMask[outIdx] = ct === CELL_SOLID ? 1 : ct === CELL_AMBIENT ? 2 : 0;

      let val = 0;
      if (metric === 'temp') val = field.temp[idx];
      else if (metric === 'speed') val = cellSpeed(field, i, j, k, b.nx, b.ny);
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

  return { width, height, positionMm: slicePositionMm(axis, f, b), minVal, maxVal, values, solidMask, rgba };
}
