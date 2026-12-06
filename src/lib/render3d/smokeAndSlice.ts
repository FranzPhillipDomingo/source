import * as THREE from 'three';
import { CaseLayoutId, Vec3, clamp } from '@/lib/caseGeometry';
import { SliceAxis, SliceTextureData, gridBoundsForLayout, slicePositionMm } from '@/lib/physics/airflowField';
import { buildNormalizedColorLut, FIELD_SCALES } from '@/lib/physics/fieldColors';
import { ROOM_PARTICLE_COUNT, SMOKE_PARTICLE_COUNT, TracerParticle } from '@/lib/physics/smokeTracers';

const MAX_SMOKE_PARTICLES = SMOKE_PARTICLE_COUNT + ROOM_PARTICLE_COUNT;
const SMOKE_CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
const SHELL_GAPS = [701, 301, 132, 57, 23, 10, 4, 1] as const;
const SMOKE_TEMP_LUT = buildNormalizedColorLut(FIELD_SCALES.temp);

const VS_SMOKE = `
  attribute vec2 aCorner;
  attribute vec3 aVel;
  attribute vec4 aColor;
  attribute vec3 aMeta;
  uniform vec3 uRight;
  uniform vec3 uUp;
  varying vec2 vLocal;
  varying vec2 vNoiseUv;
  varying vec4 vColor;
  varying vec2 vSeedAge;
  varying mediump float vWorldY;

  void main() {
    float seed = aMeta.x;
    float age = aMeta.y;
    float radius = aMeta.z;

    float sx = dot(aVel, uRight);
    float sy = dot(aVel, uUp);
    float sLen = length(vec2(sx, sy));
    vec2 flowDir = sLen > 0.015 ? vec2(sx, sy) / sLen : vec2(1.0, 0.0);
    vec2 flowPerp = vec2(-flowDir.y, flowDir.x);

    float stretch = 1.0 + clamp(sLen * 0.42, 0.0, 0.85);
    float widthScale = 1.0 - clamp(sLen * 0.08, 0.0, 0.18);
    vec2 localOffset = flowDir * (aCorner.x * radius * stretch) + flowPerp * (aCorner.y * radius * widthScale);
    vec3 worldPos = position + uRight * localOffset.x + uUp * localOffset.y;

    float angle = seed * 6.2831853 + (seed - 0.5) * 2.4 * age;
    float ca = cos(angle);
    float sa = sin(angle);
    vNoiseUv = mat2(ca, -sa, sa, ca) * aCorner;
    vLocal = aCorner;
    vColor = aColor;
    vSeedAge = vec2(seed, age);
    vWorldY = worldPos.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
  }
`;

const FS_SMOKE = `
  #ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
  #else
  precision mediump float;
  #endif
  uniform float uTableY;
  varying vec2 vLocal;
  varying vec2 vNoiseUv;
  varying vec4 vColor;
  varying vec2 vSeedAge;
  varying float vWorldY;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.55;
    v += a * (0.5 + 0.5 * snoise(p));
    p = p * 2.07 + vec3(13.1, 7.7, 5.3);
    a *= 0.5;
    v += a * (0.5 + 0.5 * snoise(p));
    p = p * 2.03 + vec3(3.7, 19.3, 11.1);
    a *= 0.5;
    v += a * (0.5 + 0.5 * snoise(p));
    return v;
  }

  void main() {
    float r2 = dot(vLocal, vLocal);
    if (r2 >= 1.0 || vWorldY < uTableY) discard;

    float seed = vSeedAge.x;
    float age = vSeedAge.y;
    vec2 seedOffset = vec2(seed * 31.7, fract(seed * 19.37) * 29.1);
    vec3 curlCoord = vec3(vNoiseUv * 1.15 + seedOffset, age * 0.42 + seed * 13.0);

    float eps = 0.14;
    float n1 = snoise(curlCoord + vec3(0.0, eps, 0.0));
    float n2 = snoise(curlCoord - vec3(0.0, eps, 0.0));
    float n3 = snoise(curlCoord + vec3(eps, 0.0, 0.0));
    float n4 = snoise(curlCoord - vec3(eps, 0.0, 0.0));
    vec2 curl = vec2(n1 - n2, -(n3 - n4)) / (2.0 * eps);

    vec2 warped = vNoiseUv * 1.55 + seedOffset + curl * 0.34;
    float wispNoise = fbm3(vec3(warped, age * 0.28 + seed * 7.3));

    float radial = 1.0 - smoothstep(0.04, 1.0, r2);
    float wisp = smoothstep(0.18, 0.86, wispNoise * 0.84 + radial * 0.54 - 0.24 * r2);
    float density = exp(-1.55 * r2) * radial * wisp;
    float alpha = 1.0 - exp(-vColor.a * density * 1.9);
    if (alpha < 0.008) discard;

    vec3 col = vColor.rgb * (0.86 + 0.24 * wispNoise);
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
  }
`;

export function sliceQuadPositionsAndUvs(
  axis: SliceAxis,
  fraction: number,
  layout: CaseLayoutId = 'horizontal',
): { pos: Float32Array; uv: Float32Array } {
  const b = gridBoundsForLayout(layout);
  const position = slicePositionMm(axis, fraction, b);
  const x0 = b.xMinMm;
  const x1 = b.xMinMm + b.nx * 10;
  const y0 = b.yMinMm;
  const y1 = b.yMinMm + b.ny * 10;
  const z0 = b.zMinMm;
  const z1 = b.zMinMm + b.nz * 10;
  if (axis === 'x') {
    const x = position;
    return {
      pos: new Float32Array([x, y0, z0, x, y0, z1, x, y1, z1, x, y0, z0, x, y1, z1, x, y1, z0]),
      uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]),
    };
  }
  if (axis === 'y') {
    const y = position;
    return {
      pos: new Float32Array([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z0, x1, y, z1, x0, y, z1]),
      uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]),
    };
  }
  const z = position;
  return {
    pos: new Float32Array([x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z]),
    uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]),
  };
}

function sortIndicesByDepth(indices: Uint16Array, depths: Float32Array, count: number): void {
  for (const gap of SHELL_GAPS) {
    if (gap >= count) continue;
    for (let i = gap; i < count; i++) {
      const idx = indices[i];
      const depth = depths[idx];
      let j = i;
      while (j >= gap && depths[indices[j - gap]] > depth) {
        indices[j] = indices[j - gap];
        j -= gap;
      }
      indices[j] = idx;
    }
  }
}

export interface ThreeSmokeAndSlice {
  smokeMesh: THREE.Mesh;
  sliceMesh: THREE.Mesh;
  updateSlice: (
    enabled: boolean,
    axis: SliceAxis,
    fraction: number,
    layout: CaseLayoutId,
    texture: SliceTextureData | null,
  ) => void;
  updateSmoke: (
    visible: boolean,
    xray: boolean,
    right: Vec3,
    up: Vec3,
    dir: Vec3,
    tableY: number,
    particles: readonly TracerParticle[],
    roomParticles: readonly TracerParticle[],
  ) => void;
  dispose: () => void;
}

export function createThreeSmokeAndSlice(): ThreeSmokeAndSlice {
  // 1. Slice plane
  const sliceGeo = new THREE.BufferGeometry();
  const slicePos = new Float32Array(18);
  const sliceUv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
  const slicePosAttr = new THREE.BufferAttribute(slicePos, 3);
  slicePosAttr.setUsage(THREE.DynamicDrawUsage);
  sliceGeo.setAttribute('position', slicePosAttr);
  sliceGeo.setAttribute('uv', new THREE.BufferAttribute(sliceUv, 2));

  const sliceMat = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const sliceMesh = new THREE.Mesh(sliceGeo, sliceMat);
  sliceMesh.visible = false;
  sliceMesh.frustumCulled = false;
  sliceMesh.renderOrder = 10;

  let sliceDataTex: THREE.DataTexture | null = null;
  let lastSliceRef: SliceTextureData | null = null;

  // 2. Volumetric particle smoke
  const maxVerts = MAX_SMOKE_PARTICLES * 4;
  const posArr = new Float32Array(maxVerts * 3);
  const cornerArr = new Float32Array(maxVerts * 2);
  const velArr = new Float32Array(maxVerts * 3);
  const colArr = new Float32Array(maxVerts * 4);
  const metaArr = new Float32Array(maxVerts * 3);
  const indexArr = new Uint16Array(MAX_SMOKE_PARTICLES * 6);

  for (let p = 0; p < MAX_SMOKE_PARTICLES; p++) {
    const vBase = p * 4;
    const iBase = p * 6;
    indexArr[iBase] = vBase;
    indexArr[iBase + 1] = vBase + 1;
    indexArr[iBase + 2] = vBase + 2;
    indexArr[iBase + 3] = vBase;
    indexArr[iBase + 4] = vBase + 2;
    indexArr[iBase + 5] = vBase + 3;
    for (let c = 0; c < 4; c++) {
      cornerArr[(vBase + c) * 2] = SMOKE_CORNERS[c][0];
      cornerArr[(vBase + c) * 2 + 1] = SMOKE_CORNERS[c][1];
    }
  }

  const smokeGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(posArr, 3);
  const velAttr = new THREE.BufferAttribute(velArr, 3);
  const colAttr = new THREE.BufferAttribute(colArr, 4);
  const metaAttr = new THREE.BufferAttribute(metaArr, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  velAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  metaAttr.setUsage(THREE.DynamicDrawUsage);

  smokeGeo.setAttribute('position', posAttr);
  smokeGeo.setAttribute('aCorner', new THREE.BufferAttribute(cornerArr, 2));
  smokeGeo.setAttribute('aVel', velAttr);
  smokeGeo.setAttribute('aColor', colAttr);
  smokeGeo.setAttribute('aMeta', metaAttr);
  smokeGeo.setIndex(new THREE.BufferAttribute(indexArr, 1));
  smokeGeo.setDrawRange(0, 0);

  const smokeMat = new THREE.ShaderMaterial({
    vertexShader: VS_SMOKE,
    fragmentShader: FS_SMOKE,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uRight: { value: new THREE.Vector3(1, 0, 0) },
      uUp: { value: new THREE.Vector3(0, 1, 0) },
      uTableY: { value: -8 },
    },
  });

  const smokeMesh = new THREE.Mesh(smokeGeo, smokeMat);
  smokeMesh.visible = false;
  smokeMesh.frustumCulled = false;
  smokeMesh.renderOrder = 20;

  const smokePool: (TracerParticle | null)[] = new Array(MAX_SMOKE_PARTICLES).fill(null);
  const sortIdx = new Uint16Array(MAX_SMOKE_PARTICLES);
  const sortDepth = new Float32Array(MAX_SMOKE_PARTICLES);

  return {
    smokeMesh,
    sliceMesh,
    updateSlice(enabled, axis, fraction, layout, texture) {
      if (!enabled || !texture) {
        sliceMesh.visible = false;
        return;
      }
      const { pos } = sliceQuadPositionsAndUvs(axis, fraction, layout);
      slicePos.set(pos);
      slicePosAttr.needsUpdate = true;

      if (lastSliceRef !== texture) {
        if (sliceDataTex) sliceDataTex.dispose();
        sliceDataTex = new THREE.DataTexture(texture.rgba, texture.width, texture.height, THREE.RGBAFormat);
        sliceDataTex.colorSpace = THREE.SRGBColorSpace;
        sliceDataTex.magFilter = THREE.LinearFilter;
        sliceDataTex.minFilter = THREE.LinearFilter;
        sliceDataTex.wrapS = THREE.ClampToEdgeWrapping;
        sliceDataTex.wrapT = THREE.ClampToEdgeWrapping;
        sliceDataTex.flipY = false;
        sliceDataTex.needsUpdate = true;
        sliceMat.map = sliceDataTex;
        sliceMat.needsUpdate = true;
        lastSliceRef = texture;
      }
      sliceMesh.visible = true;
    },
    updateSmoke(visible, xray, right, up, dir, tableY, particles, roomParticles) {
      if (!visible) {
        smokeMesh.visible = false;
        smokeGeo.setDrawRange(0, 0);
        return;
      }
      const [dx, dy, dz] = dir;
      let activeCount = 0;
      for (let i = 0; i < particles.length && activeCount < MAX_SMOKE_PARTICLES; i++) {
        const p = particles[i];
        if (!p.active) continue;
        smokePool[activeCount] = p;
        sortIdx[activeCount] = activeCount;
        sortDepth[activeCount] = p.x * dx + p.y * dy + p.z * dz;
        activeCount++;
      }
      for (let i = 0; i < roomParticles.length && activeCount < MAX_SMOKE_PARTICLES; i++) {
        const p = roomParticles[i];
        if (!p.active) continue;
        smokePool[activeCount] = p;
        sortIdx[activeCount] = activeCount;
        sortDepth[activeCount] = p.x * dx + p.y * dy + p.z * dz;
        activeCount++;
      }
      if (activeCount === 0) {
        smokeMesh.visible = false;
        smokeGeo.setDrawRange(0, 0);
        return;
      }

      sortIndicesByDepth(sortIdx, sortDepth, activeCount);
      const { min: lutMin, invSpan: lutInvSpan, steps: lutSteps, rgb: lutRgb } = SMOKE_TEMP_LUT;
      const lutMax = lutSteps - 1;

      for (let k = 0; k < activeCount; k++) {
        const p = smokePool[sortIdx[k]]!;
        const life = p.age / p.life;
        const opacity = 0.44 * Math.min(p.age / 0.045, 1) * (1 - life) ** 1.15;
        const radius = (5.4 + 8.6 * Math.sqrt(p.age)) * (0.78 + 0.44 * p.seed);
        const tNorm = clamp((p.tempC - lutMin) * lutInvSpan, 0, 1);
        const lutIdx = Math.round(tNorm * lutMax) * 3;
        const cr = lutRgb[lutIdx];
        const cg = lutRgb[lutIdx + 1];
        const cb = lutRgb[lutIdx + 2];

        const vBase = k * 4;
        for (let v = 0; v < 4; v++) {
          const vi3 = (vBase + v) * 3;
          const vi4 = (vBase + v) * 4;
          posArr[vi3] = p.x;
          posArr[vi3 + 1] = p.y;
          posArr[vi3 + 2] = p.z;
          velArr[vi3] = p.vx;
          velArr[vi3 + 1] = p.vy;
          velArr[vi3 + 2] = p.vz;
          colArr[vi4] = cr;
          colArr[vi4 + 1] = cg;
          colArr[vi4 + 2] = cb;
          colArr[vi4 + 3] = opacity;
          metaArr[vi3] = p.seed;
          metaArr[vi3 + 1] = p.age;
          metaArr[vi3 + 2] = radius;
        }
      }

      posAttr.needsUpdate = true;
      velAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      metaAttr.needsUpdate = true;
      smokeGeo.setDrawRange(0, activeCount * 6);
      smokeMat.uniforms.uRight.value.set(right[0], right[1], right[2]);
      smokeMat.uniforms.uUp.value.set(up[0], up[1], up[2]);
      smokeMat.uniforms.uTableY.value = tableY;
      smokeMat.depthTest = !xray;
      smokeMesh.visible = true;
    },
    dispose() {
      sliceGeo.dispose();
      sliceMat.dispose();
      if (sliceDataTex) {
        sliceDataTex.dispose();
        sliceDataTex = null;
      }
      smokeGeo.dispose();
      smokeMat.dispose();
    },
  };
}
