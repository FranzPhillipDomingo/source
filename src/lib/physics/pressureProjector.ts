import {
  AirflowSnapshot, GRID_DX, GRID_NX, GRID_NY, MAX_GRID_SLAB, MAX_GRID_TOTAL,
  VERTICAL_AERODECK_GRID_BOUNDS, uIndex, vIndex, wIndex,
} from './airflowField';

type FaceArrays = [Float32Array, Float32Array, Float32Array];
type BoundaryFaces = [Uint8Array, Uint8Array, Uint8Array];
const MAX_U_FACES = Math.max((GRID_NX + 1) * 29 * 19, (VERTICAL_AERODECK_GRID_BOUNDS.nx + 1) * VERTICAL_AERODECK_GRID_BOUNDS.ny * VERTICAL_AERODECK_GRID_BOUNDS.nz);
const MAX_V_FACES = Math.max(GRID_NX * 30 * 19, VERTICAL_AERODECK_GRID_BOUNDS.nx * (VERTICAL_AERODECK_GRID_BOUNDS.ny + 1) * VERTICAL_AERODECK_GRID_BOUNDS.nz);
const MAX_W_FACES = Math.max(GRID_NX * 29 * 20, VERTICAL_AERODECK_GRID_BOUNDS.nx * VERTICAL_AERODECK_GRID_BOUNDS.ny * (VERTICAL_AERODECK_GRID_BOUNDS.nz + 1));

interface AxisCorrection {
  count: number;
  faces: Uint32Array;
  negIdx: Uint32Array;
  posIdx: Uint32Array;
  cond: Float32Array;
}

function createAxisCorrection(maxFaces: number): AxisCorrection {
  return {
    count: 0,
    faces: new Uint32Array(maxFaces),
    negIdx: new Uint32Array(maxFaces),
    posIdx: new Uint32Array(maxFaces),
    cond: new Float32Array(maxFaces),
  };
}

function applyAxisCorrection(velocity: Float32Array, pPadded: Float32Array, corr: AxisCorrection, msPerPa: number) {
  const { count, faces, negIdx, posIdx, cond } = corr;
  for (let i = 0; i < count; i++) {
    const f = faces[i];
    velocity[f] -= msPerPa * cond[i] * (pPadded[posIdx[i]] - pPadded[negIdx[i]]);
  }
}

/** Staggered-grid pressure projection with a diagonally preconditioned CG solve. */
export class PressureProjector {
  private readonly diag = new Float32Array(MAX_GRID_TOTAL);
  private readonly inverse = new Float32Array(MAX_GRID_TOTAL);
  private readonly weights = new Float32Array(MAX_GRID_TOTAL * 6);
  private readonly pressure = new Float32Array(MAX_GRID_TOTAL + 2 * MAX_GRID_SLAB);
  private readonly direction = new Float32Array(MAX_GRID_TOTAL + 2 * MAX_GRID_SLAB);
  private readonly pPadded = new Float32Array(MAX_GRID_TOTAL + 1);
  private readonly residual = new Float32Array(MAX_GRID_TOTAL);
  private readonly precond = new Float32Array(MAX_GRID_TOTAL);
  private readonly product = new Float32Array(MAX_GRID_TOTAL);
  private readonly sCells = new Uint32Array(MAX_GRID_TOTAL);
  private readonly faceX = new Uint32Array(MAX_GRID_TOTAL);
  private readonly faceY = new Uint32Array(MAX_GRID_TOTAL);
  private readonly ventWeight = new Float64Array(MAX_GRID_TOTAL);
  private readonly corrU = createAxisCorrection(MAX_U_FACES);
  private readonly corrV = createAxisCorrection(MAX_V_FACES);
  private readonly corrW = createAxisCorrection(MAX_W_FACES);
  private nx = GRID_NX;
  private ny = GRID_NY;
  private slab = GRID_NX * GRID_NY;
  private ventWeightSum = 0;

  rebuild(cells: Uint32Array, [cx, cy, cz]: FaceArrays, [ax, ay, az]: BoundaryFaces, nx = GRID_NX, ny = GRID_NY) {
    this.nx = nx;
    this.ny = ny;
    const slab = nx * ny;
    this.slab = slab;
    this.pressure.fill(0);
    this.direction.fill(0);
    this.ventWeightSum = 0;
    const cellCount = cells.length;
    for (let index = 0; index < cellCount; index++) {
      const c = cells[index];
      const i = c % nx;
      const j = Math.floor(c / nx) % ny;
      const k = Math.floor(c / slab);
      const x = uIndex(i, j, k, nx, ny), y = vIndex(i, j, k, nx, ny), z = wIndex(i, j, k, nx, ny);
      this.sCells[index] = c + slab;
      this.faceX[index] = x;
      this.faceY[index] = y;
      const d = cx[x] + cx[x + 1] + cy[y] + cy[y + nx] + cz[z] + cz[z + slab];
      this.diag[index] = d;
      this.inverse[index] = d > 0 ? 1 / d : 0;
      const o = index * 6;
      const ventWeight = (ax[x] ? cx[x] : 0) + (ax[x + 1] ? cx[x + 1] : 0)
        + (ay[y] ? cy[y] : 0) + (ay[y + nx] ? cy[y + nx] : 0)
        + (az[z] ? cz[z] : 0) + (az[z + slab] ? cz[z + slab] : 0);
      this.ventWeight[index] = ventWeight;
      this.ventWeightSum += ventWeight;
      this.weights[o] = ax[x] ? 0 : cx[x];
      this.weights[o + 1] = ax[x + 1] ? 0 : cx[x + 1];
      this.weights[o + 2] = ay[y] ? 0 : cy[y];
      this.weights[o + 3] = ay[y + nx] ? 0 : cy[y + nx];
      this.weights[o + 4] = az[z] ? 0 : cz[z];
      this.weights[o + 5] = az[z + slab] ? 0 : cz[z + slab];
    }

    let uCount = 0;
    for (let f = 0; f < cx.length; f++) {
      const cond = cx[f];
      if (!cond) continue;
      const right = f - Math.floor(f / (nx + 1));
      this.corrU.faces[uCount] = f;
      this.corrU.negIdx[uCount] = ax[f] === 1 ? 0 : right;
      this.corrU.posIdx[uCount] = ax[f] === 2 ? 0 : right + 1;
      this.corrU.cond[uCount] = cond;
      uCount++;
    }
    this.corrU.count = uCount;

    let vCount = 0;
    for (let f = 0; f < cy.length; f++) {
      const cond = cy[f];
      if (!cond) continue;
      const top = f - nx * Math.floor(f / ((ny + 1) * nx));
      this.corrV.faces[vCount] = f;
      this.corrV.negIdx[vCount] = ay[f] === 1 ? 0 : top - nx + 1;
      this.corrV.posIdx[vCount] = ay[f] === 2 ? 0 : top + 1;
      this.corrV.cond[vCount] = cond;
      vCount++;
    }
    this.corrV.count = vCount;

    let wCount = 0;
    for (let f = 0; f < cz.length; f++) {
      const cond = cz[f];
      if (!cond) continue;
      this.corrW.faces[wCount] = f;
      this.corrW.negIdx[wCount] = az[f] === 1 ? 0 : f - slab + 1;
      this.corrW.posIdx[wCount] = az[f] === 2 ? 0 : f + 1;
      this.corrW.cond[wCount] = cond;
      wCount++;
    }
    this.corrW.count = wCount;
  }

  project(
    field: AirflowSnapshot,
    cells: Uint32Array,
    _conductances: FaceArrays,
    _boundaries: BoundaryFaces,
    density: number,
    dt: number,
    iterations: number,
  ) {
    const cellCount = cells.length;
    const nx = this.nx;
    const slab = this.slab;
    const pressure = this.pressure, direction = this.direction;
    const residual = this.residual, precond = this.precond, product = this.product;
    const diag = this.diag, inverse = this.inverse, w = this.weights;
    const sCells = this.sCells, faceX = this.faceX, faceY = this.faceY;
    const u = field.u, v = field.v, fW = field.w;
    const paPerMs = density * GRID_DX / dt;
    pressure.set(field.p, slab);
    let rr = 0;
    let netRhs = 0;
    for (let index = 0; index < cellCount; index++) {
      const c = cells[index], s = sCells[index], x = faceX[index], y = faceY[index], o = index * 6;
      const div = u[x + 1] - u[x] + v[y + nx] - v[y] + fW[c + slab] - fW[c];
      const ap = diag[index] * pressure[s]
        - w[o] * pressure[s - 1] - w[o + 1] * pressure[s + 1]
        - w[o + 2] * pressure[s - nx] - w[o + 3] * pressure[s + nx]
        - w[o + 4] * pressure[s - slab] - w[o + 5] * pressure[s + slab];
      const r = -div * paPerMs - ap;
      netRhs -= div * paPerMs;
      residual[index] = r;
      const dir = r * inverse[index];
      direction[s] = dir;
      rr += r * dir;
    }

    // Absolute tolerance is expressed in physical RMS divergence (1/s).
    const tolerance = cellCount * (0.06 * GRID_DX * paPerMs) ** 2;
    for (let iteration = 0; iteration < iterations && rr > tolerance; iteration++) {
      let denom = 0;
      for (let index = 0; index < cellCount; index++) {
        const s = sCells[index], o = index * 6;
        const d = direction[s];
        const aq = diag[index] * d
          - w[o] * direction[s - 1] - w[o + 1] * direction[s + 1]
          - w[o + 2] * direction[s - nx] - w[o + 3] * direction[s + nx]
          - w[o + 4] * direction[s - slab] - w[o + 5] * direction[s + slab];
        product[index] = aq;
        denom += d * aq;
      }
      if (denom <= 1e-14) break;
      const alpha = rr / denom;
      let next = 0;
      for (let index = 0; index < cellCount; index++) {
        const s = sCells[index];
        pressure[s] += alpha * direction[s];
        const r = residual[index] - alpha * product[index];
        residual[index] = r;
        const z = r * inverse[index];
        precond[index] = z;
        next += r * z;
      }
      const beta = next / rr;
      for (let index = 0; index < cellCount; index++) {
        const s = sCells[index];
        direction[s] = precond[index] + beta * direction[s];
      }
      rr = next;
    }

    // Solve the remaining constant-pressure mode against the ambient vents.
    // An equal shift in case pressure preserves interior gradients and closes global flow.
    let ventPressure = 0;
    const ventWeight = this.ventWeight;
    for (let index = 0; index < cellCount; index++) {
      ventPressure += ventWeight[index] * pressure[sCells[index]];
    }
    const offset = this.ventWeightSum > 0 ? (netRhs - ventPressure) / this.ventWeightSum : 0;
    const fp = field.p;
    const pPadded = this.pPadded;
    pPadded[0] = 0;
    for (let index = 0; index < cellCount; index++) {
      const c = cells[index];
      const pv = pressure[sCells[index]] + offset;
      fp[c] = pv;
      pPadded[c + 1] = pv;
    }
    const msPerPa = 1 / paPerMs;
    applyAxisCorrection(u, pPadded, this.corrU, msPerPa);
    applyAxisCorrection(v, pPadded, this.corrV, msPerPa);
    applyAxisCorrection(fW, pPadded, this.corrW, msPerPa);
  }
}
