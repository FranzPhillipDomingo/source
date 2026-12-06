import { AirflowSnapshot, CELL_AMBIENT, CELL_MM, ROOM_VENT_STRIDE, getFieldBounds, gridCellAt, isFluid, sampleAirScalar, sampleVelocity } from './airflowField';
import { CASE_FRONT_MM, VERTICAL_CASE_DEPTH_MM, layoutTableYMm, nearestFloorEdge } from '@/lib/caseGeometry';

export const SMOKE_PARTICLE_COUNT = 920;
export const ROOM_PARTICLE_COUNT = 480;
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
    const cell = gridCellAt(x, y, z, getFieldBounds(field));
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

interface RoomParticle extends TracerParticle {
  vent: number;
  distance: number;
  phase: number;
  spreadA: number;
  spreadB: number;
}

/** Exterior pathlines extrapolated from signed CFD vent flux, with room-air entrainment. */
export class RoomSmoke {
  private field: AirflowSnapshot | null = null;
  private radius = 0;
  readonly particles: RoomParticle[] = Array.from({ length: ROOM_PARTICLE_COUNT }, (_, index) => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, tempC: 0, age: 0, life: 1.8, active: false,
    vent: 0, distance: 0, seed: ((index * 0.61803398875) % 1),
    phase: (index * 0.754877666) % 1,
    spreadA: 2 * ((index * 0.41421356237) % 1) - 1,
    spreadB: 2 * ((index * 0.73205080757) % 1) - 1,
  }));

  updateField(field: AirflowSnapshot | null, radius: number, restart: boolean) {
    const reseed = restart || !this.field?.roomVents.length || radius !== this.radius;
    this.field = field;
    for (const p of this.particles) {
      if (reseed) {
        p.distance = radius * (0.02 + 0.96 * p.phase);
      }
      if (field?.roomVents.length && radius > 0) this.place(p, field.roomVents, field.ambientC, radius);
      else p.active = false;
    }
    this.radius = radius;
  }

  step(seconds: number) {
    const field = this.field;
    if (!field?.roomVents.length || this.radius <= 0) return;
    const vents = field.roomVents;
    for (const p of this.particles) {
      const speed = vents[p.vent + 5];
      p.distance += Math.min(seconds, 0.06) * 1000 * speed / (1 + p.distance / 100);
      if (p.distance > this.radius || p.distance < 0) {
        p.distance = speed > 0 ? 1 : this.radius - 1;
      }
      this.place(p, vents, field.ambientC, this.radius);
    }
  }

  private place(p: RoomParticle, vents: Float32Array, ambientC: number, radius: number) {
    const target = p.seed * vents[vents.length - 1];
    let lo = 0;
    let hi = vents.length / ROOM_VENT_STRIDE - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (target < vents[mid * ROOM_VENT_STRIDE + 7]) hi = mid;
      else lo = mid + 1;
    }
    const i = p.vent = lo * ROOM_VENT_STRIDE;
    const b = getFieldBounds(this.field);
    const tableY = layoutTableYMm(b.layout);
    const axis = vents[i + 3], sign = vents[i + 4], speed = vents[i + 5], distance = p.distance;
    const spread = 3 + distance * (speed > 0 ? 0.17 : 0.10);
    const a = p.spreadA * spread, c = p.spreadB * spread, normal = sign * distance;
    p.x = vents[i] + (axis === 0 ? normal : a);
    p.y = vents[i + 1] + (axis === 1 ? normal : axis === 0 ? a : c);
    p.z = vents[i + 2] + (axis === 2 ? normal : c);
    const velocity = sign * speed / (1 + distance / 100);
    p.vx = axis === 0 ? velocity : 0;
    p.vy = axis === 1 ? velocity : 0;
    p.vz = axis === 2 ? velocity : 0;
    if (axis === 1 && sign < 0) {
      const maxX = b.layout === 'verticalAerodeck' ? VERTICAL_CASE_DEPTH_MM : CASE_FRONT_MM;
      const { axis: across, sign: edgeSign, distanceMm } = nearestFloorEdge(vents[i], vents[i + 2], maxX);
      const spreadAlongEdge = p.spreadA * Math.min(distance, 30) * 0.12;
      const along = Math.max(0, distance - 3);
      p.x = vents[i] + (across === 0 ? edgeSign * along : spreadAlongEdge);
      p.y = Math.max(tableY + 1, vents[i + 1] - Math.min(distance, 3));
      p.z = vents[i + 2] + (across === 2 ? edgeSign * along : spreadAlongEdge);
      if (along > distanceMm) p.y += Math.min((along - distanceMm) * 0.08, 9);
      p.vx = across === 0 ? -edgeSign * velocity : 0;
      p.vy = distance <= 3 ? velocity : 0;
      p.vz = across === 2 ? -edgeSign * velocity : 0;
    }
    p.tempC = ambientC + (vents[i + 6] - ambientC) / (1 + distance / 85);
    p.age = Math.min(p.life, 0.12 + distance / radius * 1.6);
    const cell = gridCellAt(p.x, p.y, p.z, b);
    p.active = p.y >= tableY && (cell < 0 || this.field?.cellType[cell] === CELL_AMBIENT);
  }
}
