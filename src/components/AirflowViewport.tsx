'use client';

import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import {
  CASE_CENTER,
  PSU_X_SHIFT_MM,
  RADIATOR_X_SHIFT_MM,
  ROOM_FLOOR_Y_MM,
  TABLE_Y_MM,
  FlowGroup,
  MeshGroup,
  Vec3,
  add,
  buildCaseGeometry,
  clamp,
  cross,
  dot,
  mix,
  mul,
  sub,
  unit,
} from '@/lib/caseGeometry';
import type { SliceAxis, SliceMetric, SliceTextureData } from '@/lib/physics/cfdSolver';
import { AirflowSnapshot, slicePositionMm } from '@/lib/physics/airflowField';
import { FIELD_SCALES, sampleFieldColor } from '@/lib/physics/fieldColors';
import { ROOM_PARTICLE_COUNT, RoomSmoke, SMOKE_PARTICLE_COUNT, SmokeTracers, TracerParticle } from '@/lib/physics/smokeTracers';

export interface CameraState {
  target: Vec3;
  yaw: number;
  pitch: number;
  dist: number;
  ortho: boolean;
  xray: boolean;
}

export type CameraPresetKey =
  | 'assembled'
  | 'room'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'bottomEdge'
  | 'screen'
  | 'sideIntake'
  | 'interior'
  | 'wiring';

const ASSEMBLED_TARGET: Vec3 = [CASE_CENTER[0], 130, CASE_CENTER[2]];
const CAMERA_PRESETS: Record<CameraPresetKey, Partial<CameraState>> = {
  assembled: { target: ASSEMBLED_TARGET, yaw: -0.78, pitch: 0.42, dist: 800 },
  room: { target: [CASE_CENTER[0], -250, CASE_CENTER[2]], yaw: -0.68, pitch: 0.28, dist: 2550 },
  front: { target: [...CASE_CENTER], yaw: Math.PI / 2, pitch: 0.04, dist: 640 },
  back: { target: [...CASE_CENTER], yaw: -Math.PI / 2, pitch: 0.04, dist: 640 },
  left: { target: [...CASE_CENTER], yaw: Math.PI, pitch: 0.04, dist: 640 },
  right: { target: [...CASE_CENTER], yaw: 0, pitch: 0.04, dist: 640 },
  top: { target: [...CASE_CENTER], yaw: 0, pitch: Math.PI / 2 - 0.001, dist: 640 },
  bottom: { target: [...CASE_CENTER], yaw: 0, pitch: -Math.PI / 2 + 0.001, dist: 640 },
  bottomEdge: { target: [165, 48, 95], yaw: 0.37, pitch: 0.14, dist: 590 },
  screen: { target: [248, 86, 86], yaw: -0.58, pitch: 0.72, dist: 270 },
  sideIntake: { target: [215 + RADIATOR_X_SHIFT_MM, 186, 155], yaw: 0.42, pitch: 0.24, dist: 460 },
  interior: { target: [165, 165, 92], yaw: -0.72, pitch: 0.36, dist: 410 },
  wiring: { target: [345 + PSU_X_SHIFT_MM, 175, 86], yaw: 0.56, pitch: 0.26, dist: 380 },
};

const VS_MESH = `
  attribute vec3 aPos, aCol;
  uniform mat4 uMvp;
  varying vec3 vCol;
  void main() {
    vCol = aCol;
    gl_Position = uMvp * vec4(aPos, 1.0);
  }
`;
const FS_MESH = `
  precision mediump float;
  uniform float uAlpha;
  varying vec3 vCol;
  void main() {
    gl_FragColor = vec4(vCol, uAlpha);
  }
`;
const VS_SLICE = `
  attribute vec3 aPos;
  attribute vec2 aUv;
  uniform mat4 uMvp;
  varying vec2 vUv;
  void main() {
    vUv = aUv;
    gl_Position = uMvp * vec4(aPos, 1.0);
  }
`;
const FS_SLICE = `
  precision mediump float;
  uniform sampler2D uTex;
  varying vec2 vUv;
  void main() {
    gl_FragColor = texture2D(uTex, vUv);
  }
`;
const VS_SMOKE = `
  attribute vec3 aPos;
  attribute vec2 aUv;
  attribute vec3 aColor;
  attribute vec3 aMeta; // optical thickness, seed, age
  uniform mat4 uMvp;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec3 vMeta;
  varying mediump float vWorldY;
  void main() {
    vUv = aUv;
    vColor = aColor;
    vMeta = aMeta;
    vWorldY = aPos.y;
    gl_Position = uMvp * vec4(aPos, 1.0);
  }
`;
const FS_SMOKE = `
  precision mediump float;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec3 vMeta;
  varying mediump float vWorldY;

  float hash(vec2 p) {
    p = fract(p * vec2(23.34, 56.21));
    p += dot(p, p + 4.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
      mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0)), f.x), f.y);
  }
  void main() {
    float r2 = dot(vUv, vUv);
    if (r2 >= 1.0 || vWorldY < ${TABLE_Y_MM.toFixed(1)}) discard;
    vec2 p = vUv * 2.1 + vec2(11.0, 19.0) * vMeta.y + vec2(0.15, -0.23) * vMeta.z;
    float detail = 0.6 * noise(p) + 0.27 * noise(p * 2.1) + 0.13 * noise(p * 4.3);
    float density = exp(-2.2 * r2) * (1.0 - smoothstep(0.28, 1.0, r2)) * smoothstep(0.12, 0.83, detail);
    float opacity = 1.0 - exp(-vMeta.x * density);
    gl_FragColor = vec4(vColor, opacity);
  }
`;

const SMOKE_FLOATS_PER_VERT = 11;
const SMOKE_QUAD = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];

export interface SliceOverlayConfig {
  enabled: boolean;
  axis: SliceAxis;
  fraction: number;
  metric: SliceMetric;
  texture: SliceTextureData | null;
}

export interface AirflowViewportHandle {
  applyPreset: (preset: CameraPresetKey) => void;
  focusPart: (partId: string) => void;
  toggleOrtho: () => void;
  toggleXray: () => void;
  flipView: () => void;
  setOrbitAngles: (yaw: number, pitch: number) => void;
}

export interface AirflowViewportProps {
  cameraRef: React.RefObject<CameraState>;
  handleKeyboard?: boolean;
  label?: string;
  visibleParts: Record<string, boolean>;
  visibleFlows: Record<string, boolean>;
  showSchematicArrows: boolean;
  showCfdParticles: boolean;
  paused?: boolean;
  suspended?: boolean;
  selectedPart: string | null;
  onSelectPart: (partId: string | null) => void;
  onCameraFlagsChange?: (flags: { ortho: boolean; xray: boolean }) => void;
  flowSpeeds: Record<string, number>;
  sliceOverlay: SliceOverlayConfig;
  smokeField: AirflowSnapshot | null;
  runId: number;
  probePoint: Vec3 | null;
  roomRadius: number;
}

interface ViewBasis {
  right: Vec3;
  up: Vec3;
  dir: Vec3;
  eye: Vec3;
  aspect: number;
  halfH: number;
  tanHalfFov: number;
  mvp: Float32Array;
}

const _scratchMvp = new Float32Array(16);

function makeBasis(cam: CameraState, w: number, h: number, mvpOut = new Float32Array(16)): ViewBasis {
  const cp = Math.cos(cam.pitch);
  const dir: Vec3 = [cp * Math.sin(cam.yaw), Math.sin(cam.pitch), cp * Math.cos(cam.yaw)];
  const right = unit(Math.abs(dir[1]) > 0.999 ? [1, 0, 0] : cross([0, 1, 0], dir));
  const up = cross(dir, right);
  const eye = add(cam.target, mul(dir, cam.dist));
  const aspect = w / Math.max(h, 1);
  const fit = 1 / Math.min(aspect / 1.12, 1);
  const halfH = cam.dist * 0.42 * fit;
  const tanHalfFov = Math.tan(0.36) * fit;

  if (cam.ortho) {
    const hw = halfH * aspect;
    const n = -4000;
    const f = 4000;
    const p = [1 / hw, 0, 0, 0, 0, 1 / halfH, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1];
    const m = [
      right[0], up[0], dir[0], 0,
      right[1], up[1], dir[1], 0,
      right[2], up[2], dir[2], 0,
      -dot(right, eye), -dot(up, eye), -dot(dir, eye), 1,
    ];
    mulMat4Into(p, m, mvpOut);
  } else {
    const f = 1 / tanHalfFov;
    const nf = 1 / (8 - 4500);
    const p = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, 4508 * nf, -1, 0, 0, 72000 * nf, 0];
    const m = [
      right[0], up[0], dir[0], 0,
      right[1], up[1], dir[1], 0,
      right[2], up[2], dir[2], 0,
      -dot(right, eye), -dot(up, eye), -dot(dir, eye), 1,
    ];
    mulMat4Into(p, m, mvpOut);
  }

  return { right, up, dir, eye, aspect, halfH, tanHalfFov, mvp: mvpOut };
}

function mulMat4Into(a: number[], b: number[], out: Float32Array) {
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

function projectPoint(pt: Vec3, mvp: Float32Array, w: number, h: number): [number, number, number] | null {
  const x = mvp[0] * pt[0] + mvp[4] * pt[1] + mvp[8] * pt[2] + mvp[12];
  const y = mvp[1] * pt[0] + mvp[5] * pt[1] + mvp[9] * pt[2] + mvp[13];
  const z = mvp[2] * pt[0] + mvp[6] * pt[1] + mvp[10] * pt[2] + mvp[14];
  const cw = mvp[3] * pt[0] + mvp[7] * pt[1] + mvp[11] * pt[2] + mvp[15];
  if (cw <= 0.001) return null;
  return [(x / cw * 0.5 + 0.5) * w, (0.5 - y / cw * 0.5) * h, z / cw];
}

function sliceQuadCoords(axis: SliceAxis, fraction: number): { pos: Float32Array; uv: Float32Array } {
  const position = slicePositionMm(axis, fraction);
  if (axis === 'x') {
    const x = position;
    return {
      pos: new Float32Array([x, 0, 0, x, 0, 190, x, 290, 190, x, 0, 0, x, 290, 190, x, 290, 0]),
      uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]),
    };
  }
  if (axis === 'y') {
    const y = position;
    return {
      pos: new Float32Array([-20, y, 0, 420, y, 0, 420, y, 190, -20, y, 0, 420, y, 190, -20, y, 190]),
      uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]),
    };
  }
  const z = position;
  return {
    pos: new Float32Array([-20, 0, z, 420, 0, z, 420, 290, z, -20, 0, z, 420, 290, z, -20, 290, z]),
    uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]),
  };
}

export const AirflowViewport = React.forwardRef<AirflowViewportHandle, AirflowViewportProps>(function AirflowViewport(
  {
    cameraRef: camRef,
    handleKeyboard = true,
    label = 'Interactive 3D case viewport',
    visibleParts,
    visibleFlows,
    showSchematicArrows,
    showCfdParticles,
    paused = false,
    suspended = false,
    selectedPart,
    onSelectPart,
    onCameraFlagsChange,
    flowSpeeds,
    sliceOverlay,
    smokeField,
    runId,
    probePoint,
    roomRadius,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const ovCanvasRef = useRef<HTMLCanvasElement>(null);
  const gzCanvasRef = useRef<HTMLCanvasElement>(null);
  const setRenderingRef = useRef<((active: boolean) => void) | null>(null);

  const [geom] = useState(() => buildCaseGeometry());

  const propsRef = useRef({
    visibleParts,
    visibleFlows,
    showSchematicArrows,
    showCfdParticles,
    paused,
    suspended,
    selectedPart,
    onSelectPart,
    onCameraFlagsChange,
    flowSpeeds,
    sliceOverlay,
    smokeField,
    runId,
    probePoint,
    roomRadius,
  });
  propsRef.current = {
    visibleParts,
    visibleFlows,
    showSchematicArrows,
    showCfdParticles,
    paused,
    suspended,
    selectedPart,
    onSelectPart,
    onCameraFlagsChange,
    flowSpeeds,
    sliceOverlay,
    smokeField,
    runId,
    probePoint,
    roomRadius,
  };

  useImperativeHandle(ref, () => ({
    applyPreset(preset: CameraPresetKey) {
      const cfg = CAMERA_PRESETS[preset];
      camRef.current = {
        ...camRef.current,
        ...cfg,
        target: cfg.target ? ([...cfg.target] as Vec3) : camRef.current.target,
      };
    },
    focusPart(partId: string) {
      const g = geom.obj[partId];
      if (!g) return;
      camRef.current.target = mul(add(g.min, g.max), 0.5);
      camRef.current.dist = Math.max(240, Math.hypot(...sub(g.max, g.min)) * 1.9);
    },
    toggleOrtho() {
      camRef.current.ortho = !camRef.current.ortho;
    },
    toggleXray() {
      camRef.current.xray = !camRef.current.xray;
    },
    flipView() {
      camRef.current.yaw += Math.PI;
      camRef.current.pitch = -camRef.current.pitch;
    },
    setOrbitAngles(yaw: number, pitch: number) {
      camRef.current.yaw = yaw;
      camRef.current.pitch = clamp(pitch, -1.56, 1.56);
    },
  }));

  useLayoutEffect(() => {
    setRenderingRef.current?.(!suspended);
  }, [suspended]);

  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const ovCanvas = ovCanvasRef.current;
    const gzCanvas = gzCanvasRef.current;
    const container = containerRef.current;
    if (!glCanvas || !ovCanvas || !gzCanvas || !container) return;

    const gl = glCanvas.getContext('webgl', { alpha: true, antialias: true });
    const ov = ovCanvas.getContext('2d');
    const gz = gzCanvas.getContext('2d');
    if (!ov || !gz) return;

    // WebGL geometry and smoke buffers
    let meshProg: WebGLProgram | null = null;
    let sliceProg: WebGLProgram | null = null;
    let smokeProg: WebGLProgram | null = null;
    let meshVbo: WebGLBuffer | null = null;
    let slicePosVbo: WebGLBuffer | null = null;
    let sliceUvVbo: WebGLBuffer | null = null;
    let sliceTex: WebGLTexture | null = null;
    let smokeVbo: WebGLBuffer | null = null;
    let meshLocs: { aPos: number; aCol: number; uMvp: WebGLUniformLocation | null; uAlpha: WebGLUniformLocation | null } | null = null;
    let sliceLocs: { aPos: number; aUv: number; uMvp: WebGLUniformLocation | null; uTex: WebGLUniformLocation | null } | null = null;
    let smokeLocs: { aPos: number; aUv: number; aColor: number; aMeta: number; uMvp: WebGLUniformLocation | null } | null = null;
    const smokeVerts = new Float32Array((SMOKE_PARTICLE_COUNT + ROOM_PARTICLE_COUNT) * 6 * SMOKE_FLOATS_PER_VERT);
    const smoke = new SmokeTracers();
    const roomSmoke = new RoomSmoke();
    const smokeOrder: TracerParticle[] = [];
    const smokeRgb = new Float32Array(3);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const meshBuffers: Array<{ g: MeshGroup; offset: number; count: number }> = [];

    if (gl) {
      const compile = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
      };
      const mkProg = (vs: string, fs: string) => {
        const p = gl.createProgram()!;
        gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
        gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
        gl.linkProgram(p);
        return p;
      };
      meshProg = mkProg(VS_MESH, FS_MESH);
      sliceProg = mkProg(VS_SLICE, FS_SLICE);
      smokeProg = mkProg(VS_SMOKE, FS_SMOKE);

      meshLocs = {
        aPos: gl.getAttribLocation(meshProg, 'aPos'),
        aCol: gl.getAttribLocation(meshProg, 'aCol'),
        uMvp: gl.getUniformLocation(meshProg, 'uMvp'),
        uAlpha: gl.getUniformLocation(meshProg, 'uAlpha'),
      };
      sliceLocs = {
        aPos: gl.getAttribLocation(sliceProg, 'aPos'),
        aUv: gl.getAttribLocation(sliceProg, 'aUv'),
        uMvp: gl.getUniformLocation(sliceProg, 'uMvp'),
        uTex: gl.getUniformLocation(sliceProg, 'uTex'),
      };
      smokeLocs = {
        aPos: gl.getAttribLocation(smokeProg, 'aPos'),
        aUv: gl.getAttribLocation(smokeProg, 'aUv'),
        aColor: gl.getAttribLocation(smokeProg, 'aColor'),
        aMeta: gl.getAttribLocation(smokeProg, 'aMeta'),
        uMvp: gl.getUniformLocation(smokeProg, 'uMvp'),
      };

      // Concatenate static geometry once
      const allFloats: number[] = [];
      let vertOffset = 0;
      for (const g of geom.groups) {
        const count = g.vertices.length / 6;
        meshBuffers.push({ g, offset: vertOffset, count });
        for (let i = 0; i < g.vertices.length; i++) allFloats.push(g.vertices[i]);
        vertOffset += count;
      }
      meshVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, meshVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(allFloats), gl.STATIC_DRAW);

      slicePosVbo = gl.createBuffer();
      sliceUvVbo = gl.createBuffer();
      sliceTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, sliceTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      smokeVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, smokeVbo);
      gl.bufferData(gl.ARRAY_BUFFER, smokeVerts.byteLength, gl.DYNAMIC_DRAW);
    }

    // Ray-triangle picking helper
    const pickPart = (sx: number, sy: number) => {
      const w = ovCanvas.width;
      const h = ovCanvas.height;
      const basis = makeBasis(camRef.current, w, h);
      const nx = (sx / w) * 2 - 1;
      const ny = 1 - (sy / h) * 2;
      let ro: Vec3;
      let rd: Vec3;
      if (camRef.current.ortho) {
        ro = add(
          camRef.current.target,
          add(mul(basis.right, nx * basis.halfH * basis.aspect), mul(basis.up, ny * basis.halfH)),
        );
        ro = add(ro, mul(basis.dir, 1200));
        rd = mul(basis.dir, -1);
      } else {
        ro = basis.eye;
        const th = basis.tanHalfFov;
        rd = unit(add(mul(basis.dir, -1), add(mul(basis.right, nx * th * basis.aspect), mul(basis.up, ny * th))));
      }
      let bestT = Infinity;
      let hitId: string | null = null;
      for (const g of geom.groups) {
        if (!propsRef.current.visibleParts[g.id]) continue;
        const v = g.vertices;
        for (let i = 0; i < v.length; i += 18) {
          const p0: Vec3 = [v[i], v[i + 1], v[i + 2]];
          const e1 = sub([v[i + 6], v[i + 7], v[i + 8]], p0);
          const e2 = sub([v[i + 12], v[i + 13], v[i + 14]], p0);
          const hVec = cross(rd, e2);
          const det = dot(e1, hVec);
          if (Math.abs(det) < 1e-6) continue;
          const s = sub(ro, p0);
          const u = dot(s, hVec) / det;
          if (u < 0 || u > 1) continue;
          const q = cross(s, e1);
          const vv = dot(rd, q) / det;
          if (vv < 0 || u + vv > 1) continue;
          const t = dot(e2, q) / det;
          if (t > 0 && t < bestT) {
            bestT = t;
            hitId = g.id;
          }
        }
      }
      propsRef.current.onSelectPart(hitId);
    };

    // Blender-style pointer interaction (MMB/Left orbit, Shift pan, Ctrl+MMB / Wheel zoom, multi-touch)
    const pointers = new Map<number, [number, number]>();
    let gesture: { start: [number, number]; button: number; moved: boolean } | null = null;

    const rotateView = (dx: number, dy: number) => {
      const cam = camRef.current;
      cam.yaw -= dx * 0.008;
      cam.pitch = clamp(cam.pitch + dy * 0.008, -1.56, 1.56);
    };

    const panView = (dx: number, dy: number) => {
      const cam = camRef.current;
      const b = makeBasis(cam, ovCanvas.width, ovCanvas.height);
      const s = (cam.dist * 0.85) / Math.max(container.clientHeight, 1);
      cam.target = add(cam.target, add(mul(b.right, -dx * s), mul(b.up, dy * s)));
    };

    const zoomView = (scale: number) => {
      camRef.current.dist = clamp(camRef.current.dist * scale, 110, 3300);
    };

    const onMouseDown = (e: MouseEvent) => {
      // Prevent Windows Chromium middle-mouse autoscroll compass overlay
      if (e.button === 1) e.preventDefault();
    };

    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault();
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
      e.preventDefault();
      ovCanvas.focus({ preventScroll: true });
      try {
        ovCanvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture error if pointer already released
      }
      const pt: [number, number] = [e.clientX, e.clientY];
      pointers.set(e.pointerId, pt);
      if (pointers.size === 1) {
        gesture = { start: pt, button: e.button, moved: false };
      } else if (gesture) {
        gesture.moved = true;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId) || !gesture) return;
      const prev = pointers.get(e.pointerId)!;
      const curr: [number, number] = [e.clientX, e.clientY];
      const other = Array.from(pointers.entries()).find(([id]) => id !== e.pointerId)?.[1];
      pointers.set(e.pointerId, curr);
      const dx = curr[0] - prev[0];
      const dy = curr[1] - prev[1];

      if (other) {
        const d1 = Math.hypot(prev[0] - other[0], prev[1] - other[1]);
        const d2 = Math.hypot(curr[0] - other[0], curr[1] - other[1]);
        if (d1 > 3 && d2 > 3) zoomView(d1 / d2);
        panView(dx * 0.5, dy * 0.5);
        return;
      }

      if (!gesture.moved) {
        if (Math.hypot(curr[0] - gesture.start[0], curr[1] - gesture.start[1]) <= 4) return;
        gesture.moved = true;
      }

      if (e.shiftKey) panView(dx, dy);
      else if (e.ctrlKey) zoomView(Math.exp(dy * 0.008));
      else rotateView(dx, dy);
    };

    const onPointerEnd = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId) || !gesture || pointers.size > 0) return;
      if (e.type === 'pointerup' && !gesture.moved && gesture.button === 0) {
        const rect = ovCanvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        pickPart((e.clientX - rect.left) * dpr, (e.clientY - rect.top) * dpr);
      }
      gesture = null;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const ch = Math.max(container.clientHeight, 1);
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? ch : 1);
      zoomView(Math.exp(clamp(delta, -300, 300) * 0.00145));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (propsRef.current.suspended || e.altKey || e.metaKey) return;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const cam = camRef.current;
      const views: Record<string, [CameraPresetKey, CameraPresetKey]> = {
        Numpad1: ['front', 'back'],
        Numpad3: ['right', 'left'],
        Numpad7: ['top', 'bottom'],
      };
      const nudges: Record<string, [number, number]> = {
        Numpad4: [32, 0],
        Numpad6: [-32, 0],
        Numpad8: [0, 32],
        Numpad2: [0, -32],
        ArrowLeft: [32, 0],
        ArrowRight: [-32, 0],
        ArrowUp: [0, 32],
        ArrowDown: [0, -32],
      };

      if (views[e.code]) {
        const preset = CAMERA_PRESETS[views[e.code][e.ctrlKey ? 1 : 0]];
        Object.assign(cam, preset, { target: preset.target ? ([...preset.target] as Vec3) : cam.target });
      } else if (e.code === 'Numpad5') {
        cam.ortho = !cam.ortho;
        propsRef.current.onCameraFlagsChange?.({ ortho: cam.ortho, xray: cam.xray });
      } else if (e.code === 'Numpad9') {
        cam.yaw += Math.PI;
        cam.pitch = -cam.pitch;
      } else if (e.code === 'Home') {
        Object.assign(cam, CAMERA_PRESETS.assembled, { target: [...ASSEMBLED_TARGET] });
      } else if (e.code === 'NumpadDecimal' || ((e.code === 'KeyF' || e.key === 'f' || e.key === 'F') && !e.ctrlKey)) {
        const sel = propsRef.current.selectedPart;
        if (sel && geom.obj[sel]) {
          const g = geom.obj[sel];
          cam.target = mul(add(g.min, g.max), 0.5);
          cam.dist = Math.max(240, Math.hypot(...sub(g.max, g.min)) * 1.9);
        }
      } else if ((e.code === 'KeyZ' || e.key === 'z' || e.key === 'Z') && !e.ctrlKey) {
        cam.xray = !cam.xray;
        propsRef.current.onCameraFlagsChange?.({ ortho: cam.ortho, xray: cam.xray });
      } else if (e.code === 'NumpadAdd' || e.key === '+') {
        zoomView(0.88);
      } else if (e.code === 'NumpadSubtract' || e.key === '-') {
        zoomView(1.14);
      } else if (nudges[e.code]) {
        const [nx, ny] = nudges[e.code];
        if (e.shiftKey) panView(nx, ny);
        else rotateView(nx, ny);
      } else {
        return;
      }
      e.preventDefault();
    };

    const onGizmoClick = (e: MouseEvent) => {
      const rect = gzCanvas.getBoundingClientRect();
      const px = e.clientX - rect.left - 48;
      const py = e.clientY - rect.top - 48;
      const b = makeBasis(camRef.current, ovCanvas.width, ovCanvas.height);
      let best: [string, Vec3, number, number] | null = null;
      let bestDist = Infinity;
      const dirs: Array<[string, Vec3, number, number]> = [
        ['X', [1, 0, 0], Math.PI / 2, 0.04],
        ['-X', [-1, 0, 0], -Math.PI / 2, 0.04],
        ['Y', [0, 1, 0], 0, Math.PI / 2 - 0.001],
        ['-Y', [0, -1, 0], 0, -Math.PI / 2 + 0.001],
        ['Z', [0, 0, 1], 0, 0.04],
        ['-Z', [0, 0, -1], Math.PI, 0.04],
      ];
      for (const entry of dirs) {
        const sx = dot(entry[1], b.right) * 28;
        const sy = -dot(entry[1], b.up) * 28;
        const d = Math.hypot(px - sx, py - sy);
        if (d < bestDist) {
          bestDist = d;
          best = entry;
        }
      }
      if (best && bestDist < 20) {
        camRef.current.yaw = best[2];
        camRef.current.pitch = best[3];
      }
    };

    ovCanvas.addEventListener('mousedown', onMouseDown);
    ovCanvas.addEventListener('auxclick', onAuxClick);
    ovCanvas.addEventListener('contextmenu', onContextMenu);
    ovCanvas.addEventListener('pointerdown', onPointerDown);
    ovCanvas.addEventListener('pointermove', onPointerMove);
    ovCanvas.addEventListener('pointerup', onPointerEnd);
    ovCanvas.addEventListener('pointercancel', onPointerEnd);
    ovCanvas.addEventListener('lostpointercapture', onPointerEnd);
    ovCanvas.addEventListener('wheel', onWheel, { passive: false });
    gzCanvas.addEventListener('click', onGizmoClick);
    if (handleKeyboard) window.addEventListener('keydown', onKeyDown);

    let rafId: number | null = null;
    let lastTick = performance.now();
    let lastDraw = 0;
    let lastUploadedSlice: SliceTextureData | null = null;
    let lastYaw = NaN;
    let lastPitch = NaN;
    let lastDist = NaN;
    let lastTx = NaN;
    let lastTy = NaN;
    let lastTz = NaN;
    let lastXray = false;
    let lastOrtho = false;
    let lastSelected: string | null = null;
    let lastSliceRef: SliceTextureData | null = null;
    let lastSliceEnabled = false;
    let lastSliceAxis: SliceAxis = 'z';
    let lastSliceFrac = -1;
    let lastVisiblePartsRef: Record<string, boolean> | null = null;
    let lastShowSmoke = true;
    let lastShowArrows = false;
    let lastSmokeField: AirflowSnapshot | null = null;
    let lastRoomRadius = -1;
    let lastRunId = -1;
    let lastProbePoint: Vec3 | null = null;
    let lastPaused = false;
    const flowPhase: Record<string, number> = {};
    let viewportResized = true;
    const resizeObserver = new ResizeObserver(() => { viewportResized = true; });
    resizeObserver.observe(container);

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      if (document.hidden) {
        lastTick = now;
        return;
      }

      const st = propsRef.current;
      const cam = camRef.current;
      const frameElapsed = (now - lastTick) / 1000;

      const camChanged =
        cam.yaw !== lastYaw ||
        cam.pitch !== lastPitch ||
        cam.dist !== lastDist ||
        cam.target[0] !== lastTx ||
        cam.target[1] !== lastTy ||
        cam.target[2] !== lastTz ||
        cam.xray !== lastXray ||
        cam.ortho !== lastOrtho;
      const propChanged =
        st.selectedPart !== lastSelected ||
        st.visibleParts !== lastVisiblePartsRef ||
        st.showCfdParticles !== lastShowSmoke ||
        st.showSchematicArrows !== lastShowArrows ||
        st.sliceOverlay.enabled !== lastSliceEnabled ||
        st.sliceOverlay.texture !== lastSliceRef ||
        st.sliceOverlay.axis !== lastSliceAxis ||
        st.sliceOverlay.fraction !== lastSliceFrac ||
        st.probePoint !== lastProbePoint ||
        st.paused !== lastPaused ||
        st.smokeField !== lastSmokeField ||
        st.roomRadius !== lastRoomRadius ||
        st.runId !== lastRunId;

      const interacting = pointers.size > 0;
      const minFrameGap = interacting ? 0 : 28; // ~35 FPS cap when camera idle to save GPU/CPU
      if (!camChanged && !propChanged && !viewportResized) {
        const moving = !st.paused && !reducedMotion.matches && (st.showSchematicArrows || (st.showCfdParticles && st.smokeField));
        if (!moving || now - lastDraw < minFrameGap) return;
      }

      const fieldChanged = st.smokeField !== lastSmokeField || st.runId !== lastRunId;
      if (fieldChanged) {
        smoke.setField(st.smokeField, st.runId !== lastRunId);
      }
      if (fieldChanged || st.roomRadius !== lastRoomRadius) {
        roomSmoke.updateField(st.smokeField, st.roomRadius, st.runId !== lastRunId);
      }
      if (st.showCfdParticles && !st.paused && !reducedMotion.matches) roomSmoke.step(frameElapsed);
      if (st.showCfdParticles && st.smokeField?.inlets.length) {
        if (!st.paused && !reducedMotion.matches) {
          smoke.step(frameElapsed);
        } else if (!smoke.particles.some((p) => p.active)) {
          // Populate one still image at the current flow when the run starts paused.
          for (let frame = 0; frame < 8; frame++) smoke.step(0.045);
        } else if (fieldChanged && !reducedMotion.matches) {
          smoke.step(0.045);
        }
      }
      lastTick = now;
      lastSmokeField = st.smokeField;
      lastRoomRadius = st.roomRadius;
      lastRunId = st.runId;
      lastProbePoint = st.probePoint;
      lastPaused = st.paused;
      lastDraw = now;
      lastYaw = cam.yaw;
      lastPitch = cam.pitch;
      lastDist = cam.dist;
      lastTx = cam.target[0];
      lastTy = cam.target[1];
      lastTz = cam.target[2];
      lastXray = cam.xray;
      lastOrtho = cam.ortho;
      lastSelected = st.selectedPart;
      lastVisiblePartsRef = st.visibleParts;
      lastShowSmoke = st.showCfdParticles;
      lastShowArrows = st.showSchematicArrows;
      lastSliceEnabled = st.sliceOverlay.enabled;
      lastSliceRef = st.sliceOverlay.texture;
      lastSliceAxis = st.sliceOverlay.axis;
      lastSliceFrac = st.sliceOverlay.fraction;

      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      viewportResized = false;
      if (glCanvas.width !== w || glCanvas.height !== h) {
        glCanvas.width = w;
        glCanvas.height = h;
        ovCanvas.width = w;
        ovCanvas.height = h;
      }

      const basis = makeBasis(cam, w, h, _scratchMvp);

      // 1. WebGL geometry, optional slice plane, and volumetric smoke pass
      if (gl && meshProg && meshVbo && meshLocs) {
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        gl.useProgram(meshProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, meshVbo);
        gl.enableVertexAttribArray(meshLocs.aPos);
        gl.enableVertexAttribArray(meshLocs.aCol);
        gl.vertexAttribPointer(meshLocs.aPos, 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(meshLocs.aCol, 3, gl.FLOAT, false, 24, 12);
        gl.uniformMatrix4fv(meshLocs.uMvp, false, basis.mvp);

        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.uniform1f(meshLocs.uAlpha, 1);
        for (const surface of meshBuffers) {
          const level = surface.g.id === 'roomFloor' ? ROOM_FLOOR_Y_MM : surface.g.id === 'desk' ? TABLE_Y_MM : null;
          if (level !== null && basis.eye[1] >= level) gl.drawArrays(gl.TRIANGLES, surface.offset, surface.count);
        }

        if (cam.xray) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.disable(gl.DEPTH_TEST);
          gl.depthMask(false);
          gl.uniform1f(meshLocs.uAlpha, 0.24);
        } else {
          gl.disable(gl.BLEND);
          gl.enable(gl.DEPTH_TEST);
          gl.depthMask(true);
          gl.uniform1f(meshLocs.uAlpha, 1.0);
        }

        for (const mb of meshBuffers) {
          if (mb.g.id === 'desk' || mb.g.id === 'roomFloor' || !st.visibleParts[mb.g.id]) continue;
          if (cam.xray) {
            gl.uniform1f(meshLocs.uAlpha, mb.g.id === st.selectedPart ? 0.56 : 0.21);
          }
          gl.drawArrays(gl.TRIANGLES, mb.offset, mb.count);
        }
        gl.disableVertexAttribArray(meshLocs.aPos);
        gl.disableVertexAttribArray(meshLocs.aCol);

        // Volumetric 3D CFD heatmap slice quad (only uploads texture when changed)
        if (st.sliceOverlay.enabled && st.sliceOverlay.texture && sliceProg && sliceLocs && slicePosVbo && sliceUvVbo && sliceTex) {
          const { pos, uv } = sliceQuadCoords(st.sliceOverlay.axis, st.sliceOverlay.fraction);
          gl.useProgram(sliceProg);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.enable(gl.DEPTH_TEST);
          gl.depthMask(false);

          gl.uniformMatrix4fv(sliceLocs.uMvp, false, basis.mvp);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, sliceTex);
          if (lastUploadedSlice !== st.sliceOverlay.texture) {
            gl.texImage2D(
              gl.TEXTURE_2D,
              0,
              gl.RGBA,
              st.sliceOverlay.texture.width,
              st.sliceOverlay.texture.height,
              0,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              st.sliceOverlay.texture.rgba,
            );
            lastUploadedSlice = st.sliceOverlay.texture;
          }
          gl.uniform1i(sliceLocs.uTex, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, slicePosVbo);
          gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
          gl.enableVertexAttribArray(sliceLocs.aPos);
          gl.vertexAttribPointer(sliceLocs.aPos, 3, gl.FLOAT, false, 0, 0);

          gl.bindBuffer(gl.ARRAY_BUFFER, sliceUvVbo);
          gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
          gl.enableVertexAttribArray(sliceLocs.aUv);
          gl.vertexAttribPointer(sliceLocs.aUv, 2, gl.FLOAT, false, 0, 0);

          gl.drawArrays(gl.TRIANGLES, 0, 6);
          gl.disableVertexAttribArray(sliceLocs.aPos);
          gl.disableVertexAttribArray(sliceLocs.aUv);
          gl.depthMask(true);
        }

        if (st.showCfdParticles && smokeProg && smokeLocs && smokeVbo) {
          smokeOrder.length = 0;
          for (const p of smoke.particles) {
            if (p.active) smokeOrder.push(p);
          }
          for (const p of roomSmoke.particles) {
            if (p.active) smokeOrder.push(p);
          }
          const [dx, dy, dz] = basis.dir;
          smokeOrder.sort((a, b) => (a.x - b.x) * dx + (a.y - b.y) * dy + (a.z - b.z) * dz);
          let ptr = 0;
          for (const p of smokeOrder) {
            const life = p.age / p.life;
            const opacity = 0.67 * Math.min(p.age / 0.045, 1) * (1 - life) ** 1.15;
            const radius = 6 + 8 * Math.sqrt(p.age);
            const screenX = p.vx * basis.right[0] + p.vy * basis.right[1] + p.vz * basis.right[2];
            const screenY = p.vx * basis.up[0] + p.vy * basis.up[1] + p.vz * basis.up[2];
            const screenSpeed = Math.hypot(screenX, screenY);
            const cx = screenSpeed > 0.02 ? screenX / screenSpeed : 1;
            const cy = screenSpeed > 0.02 ? screenY / screenSpeed : 0;
            const length = radius * (1 + Math.min(0.75, screenSpeed * 0.45));
            sampleFieldColor(FIELD_SCALES.temp, p.tempC, smokeRgb);
            for (let vertex = 0; vertex < 6; vertex++) {
              const sx = SMOKE_QUAD[vertex * 2], sy = SMOKE_QUAD[vertex * 2 + 1];
              const h = cx * length * sx - cy * radius * sy;
              const v = cy * length * sx + cx * radius * sy;
              smokeVerts[ptr++] = p.x + h * basis.right[0] + v * basis.up[0];
              smokeVerts[ptr++] = p.y + h * basis.right[1] + v * basis.up[1];
              smokeVerts[ptr++] = p.z + h * basis.right[2] + v * basis.up[2];
              smokeVerts[ptr++] = sx;
              smokeVerts[ptr++] = sy;
              smokeVerts[ptr++] = smokeRgb[0] / 255;
              smokeVerts[ptr++] = smokeRgb[1] / 255;
              smokeVerts[ptr++] = smokeRgb[2] / 255;
              smokeVerts[ptr++] = opacity;
              smokeVerts[ptr++] = p.seed;
              smokeVerts[ptr++] = p.age;
            }
          }
          if (ptr > 0) {
            gl.useProgram(smokeProg);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            if (cam.xray) gl.disable(gl.DEPTH_TEST);
            else gl.enable(gl.DEPTH_TEST);
            gl.depthMask(false);
            gl.uniformMatrix4fv(smokeLocs.uMvp, false, basis.mvp);
            gl.bindBuffer(gl.ARRAY_BUFFER, smokeVbo);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, smokeVerts.subarray(0, ptr));
            const stride = SMOKE_FLOATS_PER_VERT * Float32Array.BYTES_PER_ELEMENT;
            gl.enableVertexAttribArray(smokeLocs.aPos);
            gl.enableVertexAttribArray(smokeLocs.aUv);
            gl.enableVertexAttribArray(smokeLocs.aColor);
            gl.enableVertexAttribArray(smokeLocs.aMeta);
            gl.vertexAttribPointer(smokeLocs.aPos, 3, gl.FLOAT, false, stride, 0);
            gl.vertexAttribPointer(smokeLocs.aUv, 2, gl.FLOAT, false, stride, 12);
            gl.vertexAttribPointer(smokeLocs.aColor, 3, gl.FLOAT, false, stride, 20);
            gl.vertexAttribPointer(smokeLocs.aMeta, 3, gl.FLOAT, false, stride, 32);
            gl.drawArrays(gl.TRIANGLES, 0, ptr / SMOKE_FLOATS_PER_VERT);
            gl.disableVertexAttribArray(smokeLocs.aPos);
            gl.disableVertexAttribArray(smokeLocs.aUv);
            gl.disableVertexAttribArray(smokeLocs.aColor);
            gl.disableVertexAttribArray(smokeLocs.aMeta);
            gl.depthMask(true);
          }
        }
      }

      // 2. 2D Overlay: Grid floor, selection outline, real CFD 3D tracer particles, schematic flow arrows
      ov.clearRect(0, 0, w, h);

      if (st.probePoint) {
        const pt = projectPoint(st.probePoint, basis.mvp, w, h);
        if (pt) {
          const [x, y] = pt;
          const r = 8 * dpr;
          ov.beginPath();
          ov.moveTo(x - r, y); ov.lineTo(x + r, y);
          ov.moveTo(x, y - r); ov.lineTo(x, y + r);
          ov.strokeStyle = '#0b1319';
          ov.lineWidth = 4 * dpr;
          ov.stroke();
          ov.strokeStyle = '#f9f3da';
          ov.lineWidth = 1.5 * dpr;
          ov.stroke();
        }
      }

      // Schematic animated guide ribbons (optional toggle)
      if (st.showSchematicArrows) {
        for (const fg of geom.flows as FlowGroup[]) {
          if (!st.visibleFlows[fg.id]) continue;
          const spd = st.flowSpeeds[fg.id] ?? 0.4;
          const advance = st.paused || reducedMotion.matches ? 0 : 0.011 * spd;
          flowPhase[fg.id] = ((flowPhase[fg.id] ?? 0) + advance) % 1;
          ov.strokeStyle = fg.color;
          ov.lineWidth = Math.max(1.5, dpr * 1.4);
          ov.globalAlpha = 0.65;
          for (const path of fg.paths) {
            ov.beginPath();
            let started = false;
            for (const pt of path.p) {
              const p2 = projectPoint(pt, basis.mvp, w, h);
              if (!p2) continue;
              if (!started) {
                ov.moveTo(p2[0], p2[1]);
                started = true;
              } else {
                ov.lineTo(p2[0], p2[1]);
              }
            }
            ov.stroke();

            // Moving arrowheads along schematic route
            const pOffset = flowPhase[fg.id];
            for (const dotIdx of [0, 0.5]) {
              const dist = ((pOffset + dotIdx) % 1) * path.total;
              const seg = path.segments.find((s) => dist >= s.offset && dist <= s.offset + s.length) ?? path.segments[0];
              if (!seg) continue;
              const localT = clamp((dist - seg.offset) / (seg.length || 1), 0, 1);
              const tip3 = mix(seg.start, seg.end, localT);
              const tail3 = mix(seg.start, seg.end, Math.max(0, localT - 0.14));
              const tip = projectPoint(tip3, basis.mvp, w, h);
              const tail = projectPoint(tail3, basis.mvp, w, h);
              if (tip && tail) {
                const ang = Math.atan2(tip[1] - tail[1], tip[0] - tail[0]);
                const sz = 6.5 * dpr;
                ov.fillStyle = fg.color;
                ov.beginPath();
                ov.moveTo(tip[0], tip[1]);
                ov.lineTo(tip[0] - Math.cos(ang - 0.52) * sz, tip[1] - Math.sin(ang - 0.52) * sz);
                ov.lineTo(tip[0] - Math.cos(ang + 0.52) * sz, tip[1] - Math.sin(ang + 0.52) * sz);
                ov.closePath();
                ov.fill();
              }
            }
          }
          ov.globalAlpha = 1;
        }
      }

      // Selected component bounding box highlight
      if (st.selectedPart && geom.obj[st.selectedPart]) {
        const g = geom.obj[st.selectedPart];
        const [x0, y0, z0] = g.min;
        const [x1, y1, z1] = g.max;
        const corners: Vec3[] = [
          [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
          [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
        ];
        const edges = [
          [0, 1], [1, 2], [2, 3], [3, 0],
          [4, 5], [5, 6], [6, 7], [7, 4],
          [0, 4], [1, 5], [2, 6], [3, 7],
        ];
        ov.strokeStyle = '#62d9f7';
        ov.lineWidth = Math.max(1.5, dpr * 1.5);
        ov.setLineDash([5 * dpr, 4 * dpr]);
        ov.beginPath();
        for (const [a, b] of edges) {
          const pa = projectPoint(corners[a], basis.mvp, w, h);
          const pb = projectPoint(corners[b], basis.mvp, w, h);
          if (pa && pb) {
            ov.moveTo(pa[0], pa[1]);
            ov.lineTo(pb[0], pb[1]);
          }
        }
        ov.stroke();
        ov.setLineDash([]);
      }

      // 3. Top-right 3D axis gizmo
      const gDpr = window.devicePixelRatio || 1;
      const gSize = Math.round(96 * gDpr);
      if (gzCanvas.width !== gSize || gzCanvas.height !== gSize) {
        gzCanvas.width = gSize;
        gzCanvas.height = gSize;
      }
      gz.clearRect(0, 0, gSize, gSize);
      const gc = gSize / 2;
      const axes: Array<[string, Vec3, string]> = [
        ['X', [1, 0, 0], '#ff7a7a'],
        ['Y', [0, 1, 0], '#8aeac3'],
        ['Z', [0, 0, 1], '#62d9f7'],
      ];
      axes.sort((a, b) => dot(a[1], basis.dir) - dot(b[1], basis.dir));
      for (const [label, v, col] of axes) {
        const sx = gc + dot(v, basis.right) * 28 * gDpr;
        const sy = gc - dot(v, basis.up) * 28 * gDpr;
        gz.strokeStyle = col;
        gz.lineWidth = 2 * gDpr;
        gz.beginPath();
        gz.moveTo(gc, gc);
        gz.lineTo(sx, sy);
        gz.stroke();
        gz.fillStyle = col;
        gz.beginPath();
        gz.arc(sx, sy, 9 * gDpr, 0, Math.PI * 2);
        gz.fill();
        gz.fillStyle = '#0c1218';
        gz.font = `bold ${Math.round(10 * gDpr)}px sans-serif`;
        gz.textAlign = 'center';
        gz.textBaseline = 'middle';
        gz.fillText(label, sx, sy + 0.5);
      }

    };

    const setRendering = (active: boolean) => {
      if (!active) {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = null;
      } else if (rafId === null) {
        lastTick = performance.now();
        viewportResized = true;
        rafId = requestAnimationFrame(frame);
      }
    };
    setRenderingRef.current = setRendering;
    setRendering(!propsRef.current.suspended);

    return () => {
      setRendering(false);
      setRenderingRef.current = null;
      resizeObserver.disconnect();
      ovCanvas.removeEventListener('mousedown', onMouseDown);
      ovCanvas.removeEventListener('auxclick', onAuxClick);
      ovCanvas.removeEventListener('contextmenu', onContextMenu);
      ovCanvas.removeEventListener('pointerdown', onPointerDown);
      ovCanvas.removeEventListener('pointermove', onPointerMove);
      ovCanvas.removeEventListener('pointerup', onPointerEnd);
      ovCanvas.removeEventListener('pointercancel', onPointerEnd);
      ovCanvas.removeEventListener('lostpointercapture', onPointerEnd);
      ovCanvas.removeEventListener('wheel', onWheel);
      gzCanvas.removeEventListener('click', onGizmoClick);
      window.removeEventListener('keydown', onKeyDown);
      if (gl) {
        if (meshVbo) gl.deleteBuffer(meshVbo);
        if (slicePosVbo) gl.deleteBuffer(slicePosVbo);
        if (sliceUvVbo) gl.deleteBuffer(sliceUvVbo);
        if (smokeVbo) gl.deleteBuffer(smokeVbo);
        if (sliceTex) gl.deleteTexture(sliceTex);
        if (meshProg) gl.deleteProgram(meshProg);
        if (sliceProg) gl.deleteProgram(sliceProg);
        if (smokeProg) gl.deleteProgram(smokeProg);
      }
    };
  }, [camRef, geom, handleKeyboard]);

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', height: '100%', visibility: suspended ? 'hidden' : undefined }}>
      <canvas ref={glCanvasRef} className="wb-gl" />
      <canvas
        ref={ovCanvasRef}
        className="wb-ov"
        tabIndex={0}
        aria-label={label}
        title="Drag to orbit · Shift+drag to pan · Scroll to zoom"
        aria-description={handleKeyboard ? 'Drag to orbit. Shift-drag to pan. Scroll to zoom. Use the number pad to switch views, F to focus, and Z for X-ray.' : undefined}
      />
      <canvas ref={gzCanvasRef} className="wb-gizmo" title="Click axis to snap camera" />
    </div>
  );
});
