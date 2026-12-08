import { BottomFanMod, buildCaseGeometry, CaseLayoutId, clamp, cross, dot, FanDirection, FanRotorSpec, MeshGroup, RadiatorDirection, sub, toHorizontalCoords, unit, Vec3 } from '@/lib/caseGeometry';
import {
  AirflowSnapshot,
  CELL_MM,
  GridBounds,
  cellIndex,
  getFieldBounds,
  isFluid,
} from './airflowField';
import type { CFDMetrics } from './cfdSolver';
import { buildNormalizedColorLut, COMPONENT_TEMP_SCALE, sampleFieldColor } from './fieldColors';

const CAD_LIGHT = unit([0.4, 1, 0.75]);
const COMPONENT_TEMP_LUT = buildNormalizedColorLut(COMPONENT_TEMP_SCALE);

export interface SharedCaseMeshData {
  geom: ReturnType<typeof buildCaseGeometry>;
  shades: Float32Array;
  /** Interleaved [x, y, z, r, g, b, nx, ny, nz] (9 floats per vertex) with unshaded base RGB. */
  vertices: Float32Array;
  meshBuffers: Array<{ g: MeshGroup; offset: number; count: number }>;
  totalVertices: number;
}

const cachedSharedMeshes = new Map<string, SharedCaseMeshData>();

/** Builds and caches shared CAD geometry, vertex normals, and unshaded base colors across viewports. */
export function getSharedCaseMeshData(
  layout: CaseLayoutId = 'horizontal',
  hasBottomFans = true,
  radiatorDirection: RadiatorDirection = 'intake',
  topDirection: FanDirection = 'exhaust',
  bottomMod?: BottomFanMod,
  bottomSpacers = false,
): SharedCaseMeshData {
  const key = `${layout}:${hasBottomFans ? 'bottom' : 'nobottom'}:${radiatorDirection}:${topDirection}:${bottomMod ?? 'none'}:${bottomSpacers ? 'spacers' : 'nospacers'}`;
  const existing = cachedSharedMeshes.get(key);
  if (existing) return existing;
  const geom = buildCaseGeometry(layout, hasBottomFans, radiatorDirection, topDirection, bottomMod, bottomSpacers);
  let totalVertices = 0;
  for (const g of geom.groups) totalVertices += g.vertices.length / 6;

  const shades = new Float32Array(totalVertices);
  const vertices = new Float32Array(totalVertices * 9);
  const meshBuffers: Array<{ g: MeshGroup; offset: number; count: number }> = [];
  let vertOffset = 0;

  for (const g of geom.groups) {
    const v = g.vertices;
    const count = v.length / 6;
    meshBuffers.push({ g, offset: vertOffset, count });
    for (let i = 0; i < v.length; i += 18) {
      const p0: Vec3 = [v[i], v[i + 1], v[i + 2]];
      const p1: Vec3 = [v[i + 6], v[i + 7], v[i + 8]];
      const p2: Vec3 = [v[i + 12], v[i + 13], v[i + 14]];
      const normal = unit(cross(sub(p1, p0), sub(p2, p0)));
      const shade = 0.63 + Math.max(0, dot(normal, CAD_LIGHT)) * 0.34;
      const invShade = 1 / shade;
      for (let corner = 0; corner < 3; corner++) {
        const src = i + corner * 6;
        const dst = (vertOffset + corner) * 9;
        shades[vertOffset + corner] = shade;
        vertices[dst] = v[src];
        vertices[dst + 1] = v[src + 1];
        vertices[dst + 2] = v[src + 2];
        vertices[dst + 3] = clamp(v[src + 3] * invShade, 0, 1);
        vertices[dst + 4] = clamp(v[src + 4] * invShade, 0, 1);
        vertices[dst + 5] = clamp(v[src + 5] * invShade, 0, 1);
        vertices[dst + 6] = normal[0];
        vertices[dst + 7] = normal[1];
        vertices[dst + 8] = normal[2];
      }
      vertOffset += 3;
    }
  }

  const shared = { geom, shades, vertices, meshBuffers, totalVertices };
  cachedSharedMeshes.set(key, shared);
  return shared;
}

/** Precomputes the CAD directional face shade (0.63..0.97) for each vertex across mesh groups. */
export function computeGroupShades(groups: readonly MeshGroup[]): Float32Array {
  let totalVertices = 0;
  for (const group of groups) totalVertices += group.vertices.length / 6;
  const shades = new Float32Array(totalVertices);
  let vertOffset = 0;
  for (const group of groups) {
    const v = group.vertices;
    for (let i = 0; i < v.length; i += 18) {
      const p0: Vec3 = [v[i], v[i + 1], v[i + 2]];
      const p1: Vec3 = [v[i + 6], v[i + 7], v[i + 8]];
      const p2: Vec3 = [v[i + 12], v[i + 13], v[i + 14]];
      const normal = unit(cross(sub(p1, p0), sub(p2, p0)));
      const shade = 0.63 + Math.max(0, dot(normal, CAD_LIGHT)) * 0.34;
      shades[vertOffset++] = shade;
      shades[vertOffset++] = shade;
      shades[vertOffset++] = shade;
    }
  }
  return shades;
}

/** Expands fluid air temperatures into adjacent solid/ambient boundary cells for smooth surface sampling. */
export function buildExpandedAirTempGrid(
  field: AirflowSnapshot,
  out?: Float32Array,
): Float32Array {
  const { nx, ny, nz, slab, total } = getFieldBounds(field);
  const grid = out && out.length >= total ? out : new Float32Array(total);
  const known = new Uint8Array(total);
  const nextTemps = new Float32Array(total);
  const nextKnown = new Uint8Array(total);

  for (let c = 0; c < total; c++) {
    if (isFluid(field.cellType[c])) {
      grid[c] = field.temp[c];
      known[c] = 1;
    } else {
      grid[c] = 0;
    }
  }

  for (let pass = 0; pass < 2; pass++) {
    nextTemps.set(grid.subarray(0, total));
    nextKnown.set(known);
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const c = cellIndex(i, j, k, nx, ny);
          if (known[c]) continue;
          let sum = 0;
          let count = 0;
          if (i > 0 && known[c - 1]) { sum += grid[c - 1]; count++; }
          if (i < nx - 1 && known[c + 1]) { sum += grid[c + 1]; count++; }
          if (j > 0 && known[c - nx]) { sum += grid[c - nx]; count++; }
          if (j < ny - 1 && known[c + nx]) { sum += grid[c + nx]; count++; }
          if (k > 0 && known[c - slab]) { sum += grid[c - slab]; count++; }
          if (k < nz - 1 && known[c + slab]) { sum += grid[c + slab]; count++; }
          if (count > 0) {
            nextTemps[c] = sum / count;
            nextKnown[c] = 1;
          }
        }
      }
    }
    grid.set(nextTemps);
    known.set(nextKnown);
  }

  for (let c = 0; c < total; c++) {
    if (!known[c]) grid[c] = field.ambientC;
  }
  return grid;
}

/** Trilinearly samples an expanded air temperature grid at world millimeter coordinates. */
export function sampleGridTemp(
  tempGrid: Float32Array,
  x: number,
  y: number,
  z: number,
  boundsOrField: GridBounds | AirflowSnapshot = getFieldBounds(),
): number {
  const b: GridBounds = 'slab' in boundsOrField ? boundsOrField : getFieldBounds(boundsOrField);
  const fx = clamp((x - b.xMinMm) / CELL_MM - 0.5, 0, b.nx - 1.00001);
  const fy = clamp((y - b.yMinMm) / CELL_MM - 0.5, 0, b.ny - 1.00001);
  const fz = clamp((z - b.zMinMm) / CELL_MM - 0.5, 0, b.nz - 1.00001);
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const k = Math.floor(fz);
  const tx = fx - i;
  const ty = fy - j;
  const tz = fz - k;
  const a = cellIndex(i, j, k, b.nx, b.ny);
  const bIdx = a + b.nx;
  const low = (tempGrid[a] + tx * (tempGrid[a + 1] - tempGrid[a])) * (1 - ty)
    + (tempGrid[bIdx] + tx * (tempGrid[bIdx + 1] - tempGrid[bIdx])) * ty;
  const high = (tempGrid[a + b.slab] + tx * (tempGrid[a + b.slab + 1] - tempGrid[a + b.slab])) * (1 - ty)
    + (tempGrid[bIdx + b.slab] + tx * (tempGrid[bIdx + b.slab + 1] - tempGrid[bIdx + b.slab])) * ty;
  return low + tz * (high - low);
}

function mixTemp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/** Resolves the modeled temperature (°C) at a vertex on a given CAD component or case panel. */
export function resolvePartTemperature(
  partId: string,
  x: number,
  y: number,
  z: number,
  localAir: number,
  ambientC: number,
  metrics: CFDMetrics,
  layout: CaseLayoutId = 'horizontal',
): number {
  const t = metrics.physicalTemps;
  const diag = metrics.diagnostics;
  let cx = x;
  let cy = y;
  let cz = z;
  if (layout === 'verticalAerodeck') {
    [cx, cy, cz] = toHorizontalCoords([x, y, z]);
  }
  switch (partId) {
    case 'case':
      return y < 0 ? mixTemp(ambientC, diag.caseShellTempC, 0.45) : mixTemp(diag.caseShellTempC, localAir, 0.35);
    case 'aerodeck':
      return mixTemp(diag.caseShellTempC, localAir, 0.55);
    case 'shell':
    case 'sideMesh':
      return mixTemp(diag.caseShellTempC, localAir, 0.4);
    case 'sideFilter':
    case 'floor':
      return ambientC + 0.45 * (localAir - ambientC);
    case 'frame':
    case 'cables':
      return mixTemp(diag.caseShellTempC, localAir, 0.5);
    case 'top':
    case 'bottom':
      return localAir;
    case 'side':
      return cz < 158 ? metrics.coolantC : mixTemp(localAir, metrics.coolantC, 0.25);
    case 'pump': {
      const inBlock = cx >= 96 && cx <= 158 && cy >= 182 && cy <= 236 && cz <= 82;
      if (!inBlock) return metrics.coolantC;
      const capFrac = clamp((cz - 22) / 46, 0, 1);
      return mixTemp(t.cpu, metrics.coolantC, capFrac);
    }
    case 'ssd':
      return t.ssd;
    case 'ram':
      return cx < 189 ? t.dimm1 : t.dimm3;
    case 'psu':
      return diag.psuC;
    case 'gpu': {
      if (cy < 52) return mixTemp(localAir, diag.gpuHeatsinkC, 0.35);
      if (cx >= 237) return mixTemp(diag.gpuHeatsinkC, localAir, clamp((cx - 237) / 63, 0, 0.85));
      const coreDist = Math.hypot((cx - 118) / 72, (cz - 75) / 48);
      const baseTemp = cy >= 72 ? mixTemp(t.edge, diag.gpuHeatsinkC, clamp(coreDist, 0, 1)) : diag.gpuHeatsinkC;
      const coreBoost = cy >= 72 ? Math.max(0, 1 - coreDist * 1.45) : 0;
      const vramRing = cy >= 72 ? clamp(1 - Math.abs(coreDist - 0.72) * 2.2, 0, 1) * 0.45 : 0;
      return mixTemp(mixTemp(baseTemp, t.vram, vramRing), t.hotspot, coreBoost);
    }
    case 'board': {
      const dimmAvg = 0.5 * (t.dimm1 + t.dimm3);
      const nearCpu = Math.max(0, 1 - Math.hypot(cx - 128, cy - 209) / 60) * 0.38;
      const nearSsd = Math.max(0, 1 - Math.hypot(cx - 156, cy - 121) / 45) * 0.38;
      const nearRam = Math.max(0, 1 - Math.hypot(cx - 189, cy - 192) / 55) * 0.32;
      let boardTemp = localAir;
      boardTemp = mixTemp(boardTemp, metrics.coolantC, nearCpu);
      boardTemp = mixTemp(boardTemp, t.ssd, nearSsd);
      boardTemp = mixTemp(boardTemp, dimmAvg, nearRam);
      return boardTemp;
    }
    default:
      return localAir;
  }
}

/** Resolves a finite [0..1] thermal RGB tuple for a spinning fan rotor from its center air/part temperature. */
export function resolveRotorColorRgb(
  rotor: Pick<FanRotorSpec, 'partId' | 'center'>,
  tempGrid: Float32Array,
  boundsOrField: GridBounds | AirflowSnapshot,
  ambientC: number,
  metrics: CFDMetrics,
): [number, number, number] {
  const b: GridBounds = 'slab' in boundsOrField ? boundsOrField : getFieldBounds(boundsOrField);
  const localAir = sampleGridTemp(tempGrid, rotor.center[0], rotor.center[1], rotor.center[2], b);
  const rawTemp = resolvePartTemperature(rotor.partId, rotor.center[0], rotor.center[1], rotor.center[2], localAir, ambientC, metrics, b.layout);
  const tempC = Number.isFinite(rawTemp) ? rawTemp : ambientC;
  const { min, invSpan, steps, rgb } = COMPONENT_TEMP_LUT;
  const lutIdx = Math.round(clamp((tempC - min) * invSpan, 0, 1) * (steps - 1)) * 3;
  return [rgb[lutIdx], rgb[lutIdx + 1], rgb[lutIdx + 2]];
}

/** Populates per-vertex RGB colors (0..1) for the 3D Thermal View buffer. */
export function writeThermalColors(
  groups: readonly MeshGroup[],
  shades: Float32Array,
  field: AirflowSnapshot,
  metrics: CFDMetrics,
  outRgb: Float32Array,
  tempGridScratch?: Float32Array,
  applyShading = true,
): void {
  const bounds = getFieldBounds(field);
  const tempGrid = buildExpandedAirTempGrid(field, tempGridScratch);
  const { min, invSpan, steps, rgb } = COMPONENT_TEMP_LUT;
  const maxIdx = steps - 1;
  let vertIndex = 0;
  let rgbIndex = 0;

  for (const group of groups) {
    const v = group.vertices;
    const skip = group.id === 'desk' || group.id === 'roomFloor';
    for (let i = 0; i < v.length; i += 6) {
      if (skip) {
        outRgb[rgbIndex++] = v[i + 3];
        outRgb[rgbIndex++] = v[i + 4];
        outRgb[rgbIndex++] = v[i + 5];
        vertIndex++;
        continue;
      }
      const x = v[i];
      const y = v[i + 1];
      const z = v[i + 2];
      const localAir = sampleGridTemp(tempGrid, x, y, z, bounds);
      const tempC = resolvePartTemperature(group.id, x, y, z, localAir, field.ambientC, metrics, bounds.layout);
      const lutIdx = Math.round(clamp((tempC - min) * invSpan, 0, 1) * maxIdx) * 3;
      const lit = applyShading ? shades[vertIndex] / 0.85 : 1;
      vertIndex++;
      outRgb[rgbIndex++] = clamp(rgb[lutIdx] * lit, 0, 1);
      outRgb[rgbIndex++] = clamp(rgb[lutIdx + 1] * lit, 0, 1);
      outRgb[rgbIndex++] = clamp(rgb[lutIdx + 2] * lit, 0, 1);
    }
  }
}
