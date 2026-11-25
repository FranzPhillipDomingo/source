import { AirflowSnapshot, CELL_MM, gridCellAt, isFluid, sampleAirScalar, sampleVelocity } from './airflowField';

export const SMOKE_PARTICLE_COUNT = 720;
const INLET_STRIDE = 5;

export interface TracerParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  tempC: number;
  age: number;
  life: number;
  seed: number;
  active: boolean;
}

/** A passive virtual smoke source at the room-side inflow faces. */
export class SmokeTracers {
  private field: AirflowSnapshot | null = null;
  private randomState = 86401;
  private readonly velocity = new Float32Array(3);
  readonly particles: TracerParticle[] = Array.from({ length: SMOKE_PARTICLE_COUNT }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, tempC: 0, age: 0, life: 0, seed: 0, active: false,
  }));

  setField(field: AirflowSnapshot | null, restart = false) {
    this.field = field;
    if (restart) this.randomState = 86401;
    for (const p of this.particles) {
      if (restart || !field || !this.inAir(field, p.x, p.y, p.z)) p.active = false;
      else if (p.active) this.observe(field, p);
    }
  }

  private random() {
    this.randomState = (Math.imul(this.randomState, 1664525) + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }

  private inAir(field: AirflowSnapshot, x: number, y: number, z: number) {
    const cell = gridCellAt(x, y, z);
    return cell >= 0 && isFluid(field.cellType[cell]);
  }

  private emit(field: AirflowSnapshot, p: TracerParticle) {
    const inlets = field.inlets;
    if (!inlets.length) return false;
    const mass = this.random() * inlets[inlets.length - 1];
    let low = 0;
    let high = inlets.length / INLET_STRIDE - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (mass < inlets[mid * INLET_STRIDE + 4]) high = mid;
      else low = mid + 1;
    }
    const i = low * INLET_STRIDE;
    const axis = inlets[i + 3];
    p.x = inlets[i] + (axis === 0 ? 0 : (this.random() - 0.5) * 8);
    p.y = inlets[i + 1] + (axis === 1 ? 0 : (this.random() - 0.5) * 8);
    p.z = inlets[i + 2] + (axis === 2 ? 0 : (this.random() - 0.5) * 8);
    p.seed = this.random();
    p.life = 0.7 + 1.4 * this.random();
    p.age = 0;
    p.active = true;
    return true;
  }

  private observe(field: AirflowSnapshot, p: TracerParticle) {
    const v = this.velocity;
    p.tempC = sampleAirScalar(field, field.temp, p.x, p.y, p.z);
    sampleVelocity(field, p.x, p.y, p.z, v);
    p.vx = v[0];
    p.vy = v[1];
    p.vz = v[2];
  }

  step(seconds: number) {
    const field = this.field;
    if (!field || seconds <= 0) return;
    const dt = Math.min(0.06, seconds);
    const v = this.velocity;
    for (const p of this.particles) {
      if (!p.active && !this.emit(field, p)) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }

      let left = dt;
      while (left > 1e-5) {
        sampleVelocity(field, p.x, p.y, p.z, v);
        const h = Math.min(left, CELL_MM * 0.32 / (1000 * Math.max(0.05, Math.hypot(v[0], v[1], v[2]))));
        const midX = p.x + 500 * h * v[0], midY = p.y + 500 * h * v[1], midZ = p.z + 500 * h * v[2];
        if (!this.inAir(field, midX, midY, midZ)) {
          p.active = false;
          break;
        }
        sampleVelocity(field, midX, midY, midZ, v);
        const x = p.x + 1000 * h * v[0], y = p.y + 1000 * h * v[1], z = p.z + 1000 * h * v[2];
        if (!this.inAir(field, x, y, z)) {
          p.active = false;
          break;
        }
        p.x = x;
        p.y = y;
        p.z = z;
        left -= h;
      }
      if (p.active) this.observe(field, p);
    }
  }
}
