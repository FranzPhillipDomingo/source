import { AirflowSnapshot, GRID_DX, GRID_NX, GRID_NY, GRID_TOTAL, uIndex, vIndex, wIndex } from './airflowField';

type FaceArrays = [Float32Array, Float32Array, Float32Array];
type BoundaryFaces = [Uint8Array, Uint8Array, Uint8Array];
const SLAB = GRID_NX * GRID_NY;

/** Staggered-grid pressure projection with a diagonally preconditioned CG solve. */
export class PressureProjector {
  private readonly diag = new Float32Array(GRID_TOTAL);
  private readonly inverse = new Float32Array(GRID_TOTAL);
  private readonly weights = new Float32Array(GRID_TOTAL * 6);
  private readonly pressure = new Float32Array(GRID_TOTAL + 2 * SLAB);
  private readonly direction = new Float32Array(GRID_TOTAL + 2 * SLAB);
  private readonly residual = new Float32Array(GRID_TOTAL);
  private readonly product = new Float32Array(GRID_TOTAL);
  private readonly faceX = new Uint32Array(GRID_TOTAL);
  private readonly faceY = new Uint32Array(GRID_TOTAL);
  private readonly ventWeight = new Float64Array(GRID_TOTAL);
  private ventWeightSum = 0;

  rebuild(cells: Uint32Array, [cx, cy, cz]: FaceArrays, [ax, ay, az]: BoundaryFaces) {
    this.ventWeightSum = 0;
    for (const c of cells) {
      const i = c % GRID_NX;
      const j = Math.floor(c / GRID_NX) % GRID_NY;
      const k = Math.floor(c / SLAB);
      const x = uIndex(i, j, k), y = vIndex(i, j, k), z = wIndex(i, j, k);
      this.faceX[c] = x;
      this.faceY[c] = y;
      const d = cx[x] + cx[x + 1] + cy[y] + cy[y + GRID_NX] + cz[z] + cz[z + SLAB];
      this.diag[c] = d;
      this.inverse[c] = d > 0 ? 1 / d : 0;
      const o = c * 6;
      const ventWeight = (ax[x] ? cx[x] : 0) + (ax[x + 1] ? cx[x + 1] : 0)
        + (ay[y] ? cy[y] : 0) + (ay[y + GRID_NX] ? cy[y + GRID_NX] : 0)
        + (az[z] ? cz[z] : 0) + (az[z + SLAB] ? cz[z + SLAB] : 0);
      this.ventWeight[c] = ventWeight;
      this.ventWeightSum += ventWeight;
      this.weights[o] = ax[x] ? 0 : cx[x];
      this.weights[o + 1] = ax[x + 1] ? 0 : cx[x + 1];
      this.weights[o + 2] = ay[y] ? 0 : cy[y];
      this.weights[o + 3] = ay[y + GRID_NX] ? 0 : cy[y + GRID_NX];
      this.weights[o + 4] = az[z] ? 0 : cz[z];
      this.weights[o + 5] = az[z + SLAB] ? 0 : cz[z + SLAB];
    }
  }

  project(
    field: AirflowSnapshot,
    cells: Uint32Array,
    conductances: FaceArrays,
    boundaries: BoundaryFaces,
    density: number,
    dt: number,
    iterations: number,
  ) {
    const pressure = this.pressure, direction = this.direction;
    const residual = this.residual, product = this.product;
    const diag = this.diag, inverse = this.inverse, w = this.weights;
    const paPerMs = density * GRID_DX / dt;
    pressure.set(field.p, SLAB);
    let rr = 0;
    let netRhs = 0;
    for (let index = 0; index < cells.length; index++) {
      const c = cells[index], x = this.faceX[c], y = this.faceY[c];
      const o = c * 6, s = c + SLAB;
      const div = field.u[x + 1] - field.u[x] + field.v[y + GRID_NX] - field.v[y] + field.w[c + SLAB] - field.w[c];
      const ap = diag[c] * pressure[s]
        - w[o] * pressure[s - 1] - w[o + 1] * pressure[s + 1]
        - w[o + 2] * pressure[s - GRID_NX] - w[o + 3] * pressure[s + GRID_NX]
        - w[o + 4] * pressure[s - SLAB] - w[o + 5] * pressure[s + SLAB];
      const r = -div * paPerMs - ap;
      netRhs -= div * paPerMs;
      residual[c] = r;
      direction[s] = r * inverse[c];
      rr += r * direction[s];
    }

    // Absolute tolerance is expressed in physical RMS divergence (1/s).
    const tolerance = cells.length * (0.06 * GRID_DX * paPerMs) ** 2;
    for (let iteration = 0; iteration < iterations && rr > tolerance; iteration++) {
      let denom = 0;
      for (let index = 0; index < cells.length; index++) {
        const c = cells[index], s = c + SLAB, o = c * 6;
        const aq = diag[c] * direction[s]
          - w[o] * direction[s - 1] - w[o + 1] * direction[s + 1]
          - w[o + 2] * direction[s - GRID_NX] - w[o + 3] * direction[s + GRID_NX]
          - w[o + 4] * direction[s - SLAB] - w[o + 5] * direction[s + SLAB];
        product[c] = aq;
        denom += direction[s] * aq;
      }
      if (denom <= 1e-14) break;
      const alpha = rr / denom;
      let next = 0;
      for (let index = 0; index < cells.length; index++) {
        const c = cells[index];
        pressure[c + SLAB] += alpha * direction[c + SLAB];
        residual[c] -= alpha * product[c];
        next += residual[c] ** 2 * inverse[c];
      }
      const beta = next / rr;
      for (let index = 0; index < cells.length; index++) {
        const c = cells[index];
        direction[c + SLAB] = residual[c] * inverse[c] + beta * direction[c + SLAB];
      }
      rr = next;
    }

    // Solve the remaining constant-pressure mode against the ambient vents.
    // An equal shift in case pressure preserves interior gradients and closes global flow.
    let ventPressure = 0;
    for (const c of cells) ventPressure += this.ventWeight[c] * pressure[c + SLAB];
    const offset = this.ventWeightSum > 0 ? (netRhs - ventPressure) / this.ventWeightSum : 0;
    for (const c of cells) field.p[c] = pressure[c + SLAB] + offset;
    this.correctFaces(field, conductances, boundaries, 1 / paPerMs);
  }

  private correctFaces(
    field: AirflowSnapshot,
    [cx, cy, cz]: FaceArrays,
    [ax, ay, az]: BoundaryFaces,
    msPerPa: number,
  ) {
    const { u, v, w, p } = field;
    for (let f = 0; f < u.length; f++) {
      if (!cx[f]) continue;
      const right = f - Math.floor(f / (GRID_NX + 1));
      const leftP = ax[f] === 1 ? 0 : p[right - 1];
      const rightP = ax[f] === 2 ? 0 : p[right];
      u[f] -= msPerPa * cx[f] * (rightP - leftP);
    }
    for (let f = 0; f < v.length; f++) {
      if (!cy[f]) continue;
      const top = f - GRID_NX * Math.floor(f / ((GRID_NY + 1) * GRID_NX));
      const bottomP = ay[f] === 1 ? 0 : p[top - GRID_NX];
      const topP = ay[f] === 2 ? 0 : p[top];
      v[f] -= msPerPa * cy[f] * (topP - bottomP);
    }
    for (let f = 0; f < w.length; f++) {
      if (!cz[f]) continue;
      const backP = az[f] === 1 ? 0 : p[f - SLAB];
      const frontP = az[f] === 2 ? 0 : p[f];
      w[f] -= msPerPa * cz[f] * (frontP - backP);
    }
  }
}
