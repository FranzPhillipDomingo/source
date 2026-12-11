'use client';

import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  BottomFanMod,
  CASE_CENTER,
  CaseLayoutId,
  FanDirection,
  FanRotorSpec,
  MaterialKey,
  MeshGroup,
  PSU_X_SHIFT_MM,
  RADIATOR_X_SHIFT_MM,
  RadiatorDirection,
  VERTICAL_CASE_CENTER,
  FlowGroup,
  Vec3,
  add,
  clamp,
  cross,
  dot,
  layoutRoomFloorYMm,
  layoutTableYMm,
  mix,
  mul,
  sub,
  toVerticalCoords,
  unit,
} from '@/lib/caseGeometry';
import type { CFDMetrics, SliceAxis, SliceMetric, SliceTextureData } from '@/lib/physics/cfdSolver';
import { AirflowSnapshot, MAX_GRID_TOTAL, gridBoundsForLayout, slicePositionMm } from '@/lib/physics/airflowField';
import { ROOM_PARTICLE_COUNT, SMOKE_PARTICLE_COUNT, SmokeTracers, RoomSmoke } from '@/lib/physics/smokeTracers';
import { getSharedCaseMeshData, resolveRotorColorRgb, writeThermalColors } from '@/lib/physics/thermalView';
import {
  FanBankKey,
  makeBasis,
  projectPoint,
  rotorAngularVelocityRadPerSec,
  rotorRpmFromMetrics,
  syncThreeCameraFromBasis,
} from '@/lib/render3d/fanMotion';
import { MaterialPair, createViewportMaterialSet } from '@/lib/render3d/proceduralMaterials';
import { createThreeSmokeAndSlice } from '@/lib/render3d/smokeAndSlice';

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

const VERTICAL_CAMERA_PRESETS: Record<CameraPresetKey, Partial<CameraState>> = {
  assembled: { target: [...VERTICAL_CASE_CENTER], yaw: -0.78, pitch: 0.32, dist: 880 },
  room: { target: [VERTICAL_CASE_CENTER[0], -250, VERTICAL_CASE_CENTER[2]], yaw: -0.68, pitch: 0.28, dist: 2550 },
  front: { target: [...VERTICAL_CASE_CENTER], yaw: Math.PI / 2, pitch: 0.04, dist: 680 },
  back: { target: [...VERTICAL_CASE_CENTER], yaw: -Math.PI / 2, pitch: 0.04, dist: 680 },
  left: { target: [...VERTICAL_CASE_CENTER], yaw: Math.PI, pitch: 0.04, dist: 680 },
  right: { target: [...VERTICAL_CASE_CENTER], yaw: 0, pitch: 0.04, dist: 680 },
  top: { target: [...VERTICAL_CASE_CENTER], yaw: 0, pitch: Math.PI / 2 - 0.001, dist: 680 },
  bottom: { target: [...VERTICAL_CASE_CENTER], yaw: 0, pitch: -Math.PI / 2 + 0.001, dist: 680 },
  bottomEdge: { target: [292, 165, 95], yaw: 1.05, pitch: 0.22, dist: 610 },
  screen: { target: toVerticalCoords([248, 86, 86]), yaw: -0.82, pitch: 0.34, dist: 290 },
  sideIntake: { target: toVerticalCoords([215 + RADIATOR_X_SHIFT_MM, 186, 155]), yaw: 0.42, pitch: 0.24, dist: 460 },
  interior: { target: toVerticalCoords([165, 165, 92]), yaw: -0.72, pitch: 0.36, dist: 410 },
  wiring: { target: toVerticalCoords([345 + PSU_X_SHIFT_MM, 175, 86]), yaw: 0.56, pitch: 0.26, dist: 400 },
};

function getCameraPresets(layout: CaseLayoutId = 'horizontal'): Record<CameraPresetKey, Partial<CameraState>> {
  return layout === 'verticalAerodeck' ? VERTICAL_CAMERA_PRESETS : CAMERA_PRESETS;
}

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
  focusRotor: (rotorId: string) => void;
  toggleOrtho: () => void;
  toggleXray: () => void;
  flipView: () => void;
  setOrbitAngles: (yaw: number, pitch: number) => void;
}

export interface AirflowViewportProps {
  cameraRef: React.RefObject<CameraState>;
  caseLayout?: CaseLayoutId;
  hasBottomFans?: boolean;
  radiatorDirection?: RadiatorDirection;
  topDirection?: FanDirection;
  bottomMod?: BottomFanMod;
  bottomSpacers?: boolean;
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
  selectedRotorId?: string | null;
  onSelectRotor?: (rotorId: string | null) => void;
  manualRotorIds?: readonly string[];
  onCameraFlagsChange?: (flags: { ortho: boolean; xray: boolean }) => void;
  flowSpeeds: Record<string, number>;
  sliceOverlay: SliceOverlayConfig;
  smokeField: AirflowSnapshot | null;
  thermalView: boolean;
  thermalMetrics: CFDMetrics | null;
  runId: number;
  probePoint: Vec3 | null;
  roomRadius: number;
}

const _scratchMvp = new Float32Array(16);

function buildIndexedGeometry(
  vertices: readonly number[],
  uvs: readonly number[],
  withVertexColor: boolean,
): { geo: THREE.BufferGeometry; vertCount: number; colorAttr: THREE.BufferAttribute | null } {
  const vertCount = vertices.length / 6;
  const posArr = new Float32Array(vertCount * 3);
  const normArr = new Float32Array(vertCount * 3);
  const uvArr = new Float32Array(uvs);

  for (let i = 0; i < vertCount; i += 3) {
    const vBase = i * 6;
    const p0: Vec3 = [vertices[vBase], vertices[vBase + 1], vertices[vBase + 2]];
    const p1: Vec3 = [vertices[vBase + 6], vertices[vBase + 7], vertices[vBase + 8]];
    const p2: Vec3 = [vertices[vBase + 12], vertices[vBase + 13], vertices[vBase + 14]];
    const n = unit(cross(sub(p1, p0), sub(p2, p0)));
    for (let c = 0; c < 3; c++) {
      const dst = (i + c) * 3;
      const src = vBase + c * 6;
      posArr[dst] = vertices[src];
      posArr[dst + 1] = vertices[src + 1];
      posArr[dst + 2] = vertices[src + 2];
      normArr[dst] = n[0];
      normArr[dst + 1] = n[1];
      normArr[dst + 2] = n[2];
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));

  let colorAttr: THREE.BufferAttribute | null = null;
  if (withVertexColor) {
    const colArr = new Float32Array(vertCount * 3);
    colArr.fill(1);
    colorAttr = new THREE.BufferAttribute(colArr, 3);
    colorAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('color', colorAttr);
  }
  return { geo, vertCount, colorAttr };
}

interface StaticPartEntry {
  id: string;
  group: MeshGroup;
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  colorAttr: THREE.BufferAttribute;
  vertOffset: number;
  vertCount: number;
  normalMats: THREE.MeshStandardMaterial[];
  thermalMats: THREE.MeshStandardMaterial[];
}

interface RotorEntry {
  spec: FanRotorSpec;
  root: THREE.Group;
  pivot: THREE.Group;
  hubMesh: THREE.Mesh;
  bladeMesh: THREE.Mesh;
  hubGeo: THREE.BufferGeometry;
  bladeGeo: THREE.BufferGeometry;
  hubMats: MaterialPair;
  bladeMats: MaterialPair;
}

const TRANSPARENT_OVERLAY_PARTS = new Set(['sideFilter', 'floor', 'aerodeck']);

export const AirflowViewport = React.forwardRef<AirflowViewportHandle, AirflowViewportProps>(function AirflowViewport(
  {
    cameraRef: camRef,
    caseLayout = 'horizontal',
    hasBottomFans = true,
    radiatorDirection = 'intake',
    topDirection = 'exhaust',
    bottomMod,
    bottomSpacers = false,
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
    selectedRotorId = null,
    onSelectRotor,
    manualRotorIds,
    onCameraFlagsChange,
    flowSpeeds,
    sliceOverlay,
    smokeField,
    thermalView,
    thermalMetrics,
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

  const propsRef = useRef({
    caseLayout,
    hasBottomFans,
    radiatorDirection,
    topDirection,
    bottomMod,
    bottomSpacers,
    visibleParts,
    visibleFlows,
    showSchematicArrows,
    showCfdParticles,
    paused,
    suspended,
    selectedPart,
    onSelectPart,
    selectedRotorId,
    onSelectRotor,
    manualRotorIds,
    onCameraFlagsChange,
    flowSpeeds,
    sliceOverlay,
    smokeField,
    thermalView,
    thermalMetrics,
    runId,
    probePoint,
    roomRadius,
  });
  propsRef.current = {
    caseLayout,
    hasBottomFans,
    radiatorDirection,
    topDirection,
    bottomMod,
    bottomSpacers,
    visibleParts,
    visibleFlows,
    showSchematicArrows,
    showCfdParticles,
    paused,
    suspended,
    selectedPart,
    onSelectPart,
    selectedRotorId,
    onSelectRotor,
    manualRotorIds,
    onCameraFlagsChange,
    flowSpeeds,
    sliceOverlay,
    smokeField,
    thermalView,
    thermalMetrics,
    runId,
    probePoint,
    roomRadius,
  };

  useImperativeHandle(ref, () => ({
    applyPreset(preset: CameraPresetKey) {
      const cfg = getCameraPresets(propsRef.current.caseLayout)[preset];
      if (!cfg) return;
      camRef.current = {
        ...camRef.current,
        ...cfg,
        target: cfg.target ? ([...cfg.target] as Vec3) : camRef.current.target,
      };
    },
    focusPart(partId: string) {
      const g = getSharedCaseMeshData(
        propsRef.current.caseLayout,
        propsRef.current.hasBottomFans,
        propsRef.current.radiatorDirection,
        propsRef.current.topDirection,
        propsRef.current.bottomMod,
        propsRef.current.bottomSpacers,
      ).geom.obj[partId];
      if (!g) return;
      camRef.current.target = mul(add(g.min, g.max), 0.5);
      camRef.current.dist = Math.max(240, Math.hypot(...sub(g.max, g.min)) * 1.9);
    },
    focusRotor(rotorId: string) {
      const r = getSharedCaseMeshData(
        propsRef.current.caseLayout,
        propsRef.current.hasBottomFans,
        propsRef.current.radiatorDirection,
        propsRef.current.topDirection,
        propsRef.current.bottomMod,
        propsRef.current.bottomSpacers,
      ).geom.rotors.find((cand) => cand.id === rotorId);
      if (!r) return;
      camRef.current.target = [...r.center];
      camRef.current.dist = Math.max(220, r.radiusMm * 4.2);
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

    const ov = ovCanvas.getContext('2d');
    const gz = gzCanvas.getContext('2d');
    if (!ov || !gz) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: glCanvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      renderer = null;
    }

    const scene = new THREE.Scene();
    const perspCam = new THREE.PerspectiveCamera();
    const orthoCam = new THREE.OrthographicCamera();
    const caseRoot = new THREE.Group();
    scene.add(caseRoot);

    const matSet = renderer ? createViewportMaterialSet(renderer) : null;
    if (renderer && matSet) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.setClearColor(0x000000, 0);
      scene.environment = matSet.envMap;
    }

    // Studio key, cool edge rim, soft hemisphere, back-right fill, and gentle case-interior light
    const hemiLight = new THREE.HemisphereLight(0xe4edf7, 0x252c36, 0.92);
    const keyLight = new THREE.DirectionalLight(0xfff6eb, 1.85);
    keyLight.position.set(420, 620, 520);
    const rimLight = new THREE.DirectionalLight(0xb0cdff, 1.42);
    rimLight.position.set(-480, 340, -440);
    const frontFillLight = new THREE.DirectionalLight(0xd5e4f7, 0.85);
    frontFillLight.position.set(160, 140, 480);
    const backSideFill = new THREE.DirectionalLight(0xc2d4ea, 0.72);
    backSideFill.position.set(-340, 220, 440);
    const interiorLight = new THREE.PointLight(0xf2f6ff, 1.35, 560, 1.0);
    scene.add(hemiLight, keyLight, rimLight, frontFillLight, backSideFill, interiorLight);

    const smokeAndSlice = createThreeSmokeAndSlice();
    scene.add(smokeAndSlice.sliceMesh, smokeAndSlice.smokeMesh);

    const smoke = new SmokeTracers();
    const roomSmoke = new RoomSmoke();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let activeLayout: CaseLayoutId = propsRef.current.caseLayout;
    let activeBottomFans = propsRef.current.hasBottomFans;
    let activeRadDir: RadiatorDirection = propsRef.current.radiatorDirection;
    let activeTopDir: FanDirection = propsRef.current.topDirection;
    let activeBottomMod: BottomFanMod | undefined = propsRef.current.bottomMod;
    let activeBottomSpacers = propsRef.current.bottomSpacers;
    let activeMesh = getSharedCaseMeshData(activeLayout, activeBottomFans, activeRadDir, activeTopDir, activeBottomMod, activeBottomSpacers);
    let geom = activeMesh.geom;
    let groupShades = activeMesh.shades;
    let thermalRgb = new Float32Array(activeMesh.totalVertices * 3);
    const tempGridScratch = new Float32Array(MAX_GRID_TOTAL);

    const partEntries: StaticPartEntry[] = [];
    const rotorEntries: RotorEntry[] = [];
    const pickables: THREE.Object3D[] = [];
    const raycaster = new THREE.Raycaster();
    const ndcPointer = new THREE.Vector2();

    const upAxis = new THREE.Vector3(0, 1, 0);
    const tmpAxis = new THREE.Vector3();

    const rebuildCaseScene = () => {
      for (const p of partEntries) p.geo.dispose();
      for (const r of rotorEntries) {
        r.hubGeo.dispose();
        r.bladeGeo.dispose();
      }
      partEntries.length = 0;
      rotorEntries.length = 0;
      pickables.length = 0;
      caseRoot.clear();
      matSet?.disposeGeometryMaterials();

      const cPos = activeLayout === 'verticalAerodeck' ? VERTICAL_CASE_CENTER : CASE_CENTER;
      interiorLight.position.set(cPos[0], cPos[1] + 15, cPos[2] + 35);

      if (!matSet) return;

      let vertOffset = 0;
      for (const g of geom.groups) {
        const { geo, vertCount, colorAttr } = buildIndexedGeometry(g.vertices, g.uvs, true);
        const uniqueKeys: MaterialKey[] = [];
        const keyIndex = new Map<MaterialKey, number>();
        for (const span of g.materialSpans) {
          let idx = keyIndex.get(span.material);
          if (idx === undefined) {
            idx = uniqueKeys.length;
            uniqueKeys.push(span.material);
            keyIndex.set(span.material, idx);
          }
          geo.addGroup(span.startVert, span.count, idx);
        }
        if (g.materialSpans.length === 0) {
          uniqueKeys.push('chassisAnodized');
          geo.addGroup(0, vertCount, 0);
        }

        const { normal, thermal } = matSet.getPartMaterials(g.id, uniqueKeys);
        const mesh = new THREE.Mesh(geo, normal);
        mesh.userData.partId = g.id;
        if (TRANSPARENT_OVERLAY_PARTS.has(g.id)) mesh.renderOrder = 2;
        caseRoot.add(mesh);

        if (g.id !== 'desk' && g.id !== 'roomFloor') pickables.push(mesh);
        partEntries.push({
          id: g.id,
          group: g,
          mesh,
          geo,
          colorAttr: colorAttr!,
          vertOffset,
          vertCount,
          normalMats: normal,
          thermalMats: thermal,
        });
        vertOffset += vertCount;
      }

      for (const r of geom.rotors) {
        const { geo: hubGeo } = buildIndexedGeometry(r.hubVertices, r.hubUvs, false);
        const { geo: bladeGeo } = buildIndexedGeometry(r.bladeVertices, r.bladeUvs, false);
        const { hub: hubMats, blade: bladeMats } = matSet.createRotorMaterials(
          r.id,
          r.partId,
          r.hubMaterial,
          r.bladeMaterial,
        );
        const root = new THREE.Group();
        root.position.set(r.center[0], r.center[1], r.center[2]);
        tmpAxis.set(r.axis[0], r.axis[1], r.axis[2]).normalize();
        root.quaternion.setFromUnitVectors(upAxis, tmpAxis);

        const pivot = new THREE.Group();
        const hubMesh = new THREE.Mesh(hubGeo, hubMats.normal);
        const bladeMesh = new THREE.Mesh(bladeGeo, bladeMats.normal);
        hubMesh.userData.partId = r.partId;
        hubMesh.userData.rotorId = r.id;
        hubMesh.userData.bank = r.bank;
        bladeMesh.userData.partId = r.partId;
        bladeMesh.userData.rotorId = r.id;
        bladeMesh.userData.bank = r.bank;
        pivot.add(hubMesh, bladeMesh);
        root.add(pivot);
        caseRoot.add(root);

        pickables.push(hubMesh, bladeMesh);
        rotorEntries.push({
          spec: r,
          root,
          pivot,
          hubMesh,
          bladeMesh,
          hubGeo,
          bladeGeo,
          hubMats,
          bladeMats,
        });
      }

      matSet.applyXray(camRef.current.xray, propsRef.current.selectedPart);
    };

    rebuildCaseScene();

    const pickPart = (sx: number, sy: number) => {
      const w = ovCanvas.width;
      const h = ovCanvas.height;
      if (w <= 0 || h <= 0) return;
      const basis = makeBasis(camRef.current, w, h);
      const activeCam = syncThreeCameraFromBasis(perspCam, orthoCam, camRef.current, basis);
      ndcPointer.set((sx / w) * 2 - 1, 1 - (sy / h) * 2);
      raycaster.setFromCamera(ndcPointer, activeCam);
      const visibleObjs = pickables.filter((o) => {
        let cur: THREE.Object3D | null = o;
        while (cur) {
          if (!cur.visible) return false;
          cur = cur.parent;
        }
        return true;
      });
      const hits = raycaster.intersectObjects(visibleObjs, false);
      const hitId = (hits[0]?.object.userData.partId as string | undefined) ?? null;
      let hitRotorId = (hits[0]?.object.userData.rotorId as string | undefined) ?? null;
      if (!hitRotorId && hitId && hits[0]) {
        const pt = hits[0].point;
        let bestDist = Infinity;
        for (const r of rotorEntries) {
          if (!r.root.visible || r.spec.partId !== hitId) continue;
          const d = Math.hypot(
            pt.x - r.spec.center[0],
            pt.y - r.spec.center[1],
            pt.z - r.spec.center[2],
          );
          if (d <= r.spec.radiusMm * 1.45 && d < bestDist) {
            bestDist = d;
            hitRotorId = r.spec.id;
          }
        }
      }
      propsRef.current.onSelectPart(hitId);
      propsRef.current.onSelectRotor?.(hitRotorId);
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
      if (e.button === 1) e.preventDefault();
    };

    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault();
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (propsRef.current.suspended || (e.button !== 0 && e.button !== 1 && e.button !== 2)) return;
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
        const scaleX = rect.width > 0 ? ovCanvas.width / rect.width : 1;
        const scaleY = rect.height > 0 ? ovCanvas.height / rect.height : 1;
        pickPart((e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY);
      }
      gesture = null;
    };

    const onWheel = (e: WheelEvent) => {
      if (propsRef.current.suspended) return;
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
        const preset = getCameraPresets(propsRef.current.caseLayout)[views[e.code][e.ctrlKey ? 1 : 0]];
        Object.assign(cam, preset, { target: preset.target ? ([...preset.target] as Vec3) : cam.target });
      } else if (e.code === 'Numpad5') {
        cam.ortho = !cam.ortho;
        propsRef.current.onCameraFlagsChange?.({ ortho: cam.ortho, xray: cam.xray });
      } else if (e.code === 'Numpad9') {
        cam.yaw += Math.PI;
        cam.pitch = -cam.pitch;
      } else if (e.code === 'Home') {
        const home = getCameraPresets(propsRef.current.caseLayout).assembled;
        Object.assign(cam, home, { target: [...(home.target ?? ASSEMBLED_TARGET)] as Vec3 });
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
    let lastThermalUploadedField: AirflowSnapshot | null = null;
    let lastThermalUploadedMetrics: CFDMetrics | null = null;
    let lastYaw = NaN;
    let lastPitch = NaN;
    let lastDist = NaN;
    let lastTx = NaN;
    let lastTy = NaN;
    let lastTz = NaN;
    let lastXray = false;
    let lastOrtho = false;
    let lastSelected: string | null = null;
    let lastSelectedRotor: string | null = null;
    let lastManualRotors: readonly string[] | undefined = undefined;
    let lastSliceRef: SliceTextureData | null = null;
    let lastSliceEnabled = false;
    let lastSliceAxis: SliceAxis = 'z';
    let lastSliceFrac = -1;
    let lastVisiblePartsRef: Record<string, boolean> | null = null;
    let lastShowSmoke = true;
    let lastShowArrows = false;
    let lastSmokeField: AirflowSnapshot | null = null;
    let lastThermalView = false;
    let lastThermalMetrics: CFDMetrics | null = null;
    let lastRoomRadius = -1;
    let lastRunId = -1;
    let lastProbePoint: Vec3 | null = null;
    let lastPaused = false;
    const flowPhase: Record<string, number> = {};
    const rotorAngles = new Map<string, number>();
    let viewportResized = true;
    const resizeObserver = new ResizeObserver(() => { viewportResized = true; });
    resizeObserver.observe(container);

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      if (document.hidden || propsRef.current.suspended) {
        lastTick = now;
        return;
      }

      const st = propsRef.current;
      const layoutChanged =
        st.caseLayout !== activeLayout ||
        st.hasBottomFans !== activeBottomFans ||
        st.radiatorDirection !== activeRadDir ||
        st.topDirection !== activeTopDir ||
        st.bottomMod !== activeBottomMod ||
        st.bottomSpacers !== activeBottomSpacers;
      if (layoutChanged) {
        activeLayout = st.caseLayout;
        activeBottomFans = st.hasBottomFans;
        activeRadDir = st.radiatorDirection;
        activeTopDir = st.topDirection;
        activeBottomMod = st.bottomMod;
        activeBottomSpacers = st.bottomSpacers;
        activeMesh = getSharedCaseMeshData(activeLayout, activeBottomFans, activeRadDir, activeTopDir, activeBottomMod, activeBottomSpacers);
        geom = activeMesh.geom;
        groupShades = activeMesh.shades;
        thermalRgb = new Float32Array(activeMesh.totalVertices * 3);
        lastThermalUploadedField = null;
        lastThermalUploadedMetrics = null;
        rebuildCaseScene();
      }

      const cam = camRef.current;
      const frameElapsed = (now - lastTick) / 1000;
      const rpms = st.thermalMetrics?.rpms;
      const rotorRpms = st.thermalMetrics?.rotorRpms;
      const hasSpinningFans = rotorEntries.some(
        (r) => st.visibleParts[r.spec.partId] && rotorRpmFromMetrics(r.spec.id, r.spec.bank, rpms, rotorRpms) > 1,
      );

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
        layoutChanged ||
        st.selectedPart !== lastSelected ||
        st.selectedRotorId !== lastSelectedRotor ||
        st.manualRotorIds !== lastManualRotors ||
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
        st.thermalView !== lastThermalView ||
        st.thermalMetrics !== lastThermalMetrics ||
        st.roomRadius !== lastRoomRadius ||
        st.runId !== lastRunId;

      const interacting = pointers.size > 0;
      const minFrameGap = interacting || hasSpinningFans ? 0 : 28;
      if (!camChanged && !propChanged && !viewportResized) {
        const moving =
          !st.paused &&
          !reducedMotion.matches &&
          (st.showSchematicArrows || (st.showCfdParticles && st.smokeField) || hasSpinningFans);
        if (!moving || now - lastDraw < minFrameGap) return;
      }

      // Advance rotor phases proportionally to live per-rotor RPMs (frozen when paused / reduced motion / 0 RPM)
      if (!st.paused && !reducedMotion.matches) {
        const dt = clamp(frameElapsed, 0, 0.05);
        for (const r of rotorEntries) {
          const omega = rotorAngularVelocityRadPerSec(rotorRpmFromMetrics(r.spec.id, r.spec.bank, rpms, rotorRpms));
          if (omega > 0) {
            const prev = rotorAngles.get(r.spec.id) ?? 0;
            rotorAngles.set(r.spec.id, (prev + omega * dt) % (Math.PI * 2));
          }
        }
      }
      for (const r of rotorEntries) {
        r.root.visible = Boolean(st.visibleParts[r.spec.partId]);
        r.pivot.rotation.y = (rotorAngles.get(r.spec.id) ?? 0) * r.spec.spinSign;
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
          for (let f = 0; f < 8; f++) smoke.step(0.045);
        } else if (fieldChanged && !reducedMotion.matches) {
          smoke.step(0.045);
        }
      }

      if (matSet && (cam.xray !== lastXray || st.selectedPart !== lastSelected || layoutChanged)) {
        matSet.applyXray(cam.xray, st.selectedPart);
      }

      lastTick = now;
      lastSmokeField = st.smokeField;
      lastThermalView = st.thermalView;
      lastThermalMetrics = st.thermalMetrics;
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
      lastSelectedRotor = st.selectedRotorId;
      lastManualRotors = st.manualRotorIds;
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
        renderer?.setPixelRatio(1);
        renderer?.setSize(w, h, false);
        ovCanvas.width = w;
        ovCanvas.height = h;
      }

      const basis = makeBasis(cam, w, h, _scratchMvp);

      // 1. Three.js PBR scene, spinning rotors, slice plane, and volumetric smoke
      if (renderer && matSet) {
        const activeTableY = layoutTableYMm(activeLayout);
        const activeRoomFloorY = layoutRoomFloorYMm(activeLayout);
        for (const entry of partEntries) {
          if (entry.id === 'roomFloor') entry.mesh.visible = basis.eye[1] >= activeRoomFloorY;
          else if (entry.id === 'desk') entry.mesh.visible = basis.eye[1] >= activeTableY;
          else entry.mesh.visible = Boolean(st.visibleParts[entry.id]);
        }

        const thermalActive = Boolean(st.thermalView && st.smokeField && st.thermalMetrics);
        if (thermalActive && st.smokeField && st.thermalMetrics) {
          if (
            lastThermalUploadedField !== st.smokeField ||
            lastThermalUploadedMetrics !== st.thermalMetrics ||
            layoutChanged
          ) {
            writeThermalColors(geom.groups, groupShades, st.smokeField, st.thermalMetrics, thermalRgb, tempGridScratch, false);
            for (const entry of partEntries) {
              if (entry.id === 'desk' || entry.id === 'roomFloor') continue;
              const arr = entry.colorAttr.array as Float32Array;
              arr.set(thermalRgb.subarray(entry.vertOffset * 3, (entry.vertOffset + entry.vertCount) * 3));
              entry.colorAttr.needsUpdate = true;
            }
            for (const r of rotorEntries) {
              const rgb = resolveRotorColorRgb(
                r.spec,
                tempGridScratch,
                st.smokeField,
                st.smokeField.ambientC,
                st.thermalMetrics,
              );
              r.hubMats.thermal.color.setRGB(rgb[0], rgb[1], rgb[2]);
              r.bladeMats.thermal.color.setRGB(rgb[0], rgb[1], rgb[2]);
            }
            lastThermalUploadedField = st.smokeField;
            lastThermalUploadedMetrics = st.thermalMetrics;
          }
          for (const entry of partEntries) {
            entry.mesh.material = entry.id === 'desk' || entry.id === 'roomFloor' ? entry.normalMats : entry.thermalMats;
          }
          for (const r of rotorEntries) {
            r.hubMesh.material = r.hubMats.thermal;
            r.bladeMesh.material = r.bladeMats.thermal;
          }
        } else {
          for (const entry of partEntries) entry.mesh.material = entry.normalMats;
          for (const r of rotorEntries) {
            r.hubMesh.material = r.hubMats.normal;
            r.bladeMesh.material = r.bladeMats.normal;
          }
        }

        smokeAndSlice.updateSlice(
          st.sliceOverlay.enabled,
          st.sliceOverlay.axis,
          st.sliceOverlay.fraction,
          activeLayout,
          st.sliceOverlay.texture,
        );
        smokeAndSlice.updateSmoke(
          st.showCfdParticles,
          cam.xray,
          basis.right,
          basis.up,
          basis.dir,
          activeTableY,
          smoke.particles,
          roomSmoke.particles,
        );

        const activeCam = syncThreeCameraFromBasis(perspCam, orthoCam, cam, basis);
        renderer.render(scene, activeCam);
      }

      // 2. 2D Overlay: Probe crosshair, schematic flow arrows, selection bounding box
      ov.clearRect(0, 0, w, h);

      if (st.probePoint) {
        const pt = projectPoint(st.probePoint, basis.mvp, w, h);
        if (pt) {
          const [x, y] = pt;
          const r = 8 * dpr;
          ov.beginPath();
          ov.moveTo(x - r, y); ov.lineTo(x + r, y);
          ov.moveTo(x, y - r); ov.lineTo(x, y + r);
          ov.strokeStyle = '#050505';
          ov.lineWidth = 4 * dpr;
          ov.stroke();
          ov.strokeStyle = '#ffffff';
          ov.lineWidth = 1.5 * dpr;
          ov.stroke();
        }
      }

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
        ov.strokeStyle = '#ffffff';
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

      if (st.manualRotorIds?.length) {
        const manualSet = new Set(st.manualRotorIds);
        for (const r of rotorEntries) {
          if (!r.root.visible || !manualSet.has(r.spec.id)) continue;
          const pt = projectPoint(r.spec.center, basis.mvp, w, h);
          if (!pt) continue;
          const [cx, cy] = pt;
          ov.fillStyle = '#f59e0b';
          ov.beginPath();
          ov.arc(cx, cy, 4 * dpr, 0, Math.PI * 2);
          ov.fill();
          const duty = st.thermalMetrics?.rotorDuties?.[r.spec.id];
          if (typeof duty === 'number') {
            const labelText = `M ${Math.round(duty)}%`;
            ov.font = `700 ${Math.round(10 * dpr)}px ui-monospace, monospace`;
            const tw = ov.measureText(labelText).width;
            const px = cx + 7 * dpr;
            const py = cy - 7 * dpr;
            ov.fillStyle = 'rgba(10, 10, 10, 0.86)';
            ov.fillRect(px - 3 * dpr, py - 9 * dpr, tw + 6 * dpr, 13 * dpr);
            ov.fillStyle = '#fcd34d';
            ov.textAlign = 'left';
            ov.textBaseline = 'middle';
            ov.fillText(labelText, px, py - 2 * dpr);
          }
        }
      }

      if (st.selectedRotorId) {
        const r = rotorEntries.find((cand) => cand.spec.id === st.selectedRotorId && cand.root.visible);
        if (r) {
          const ax = unit(r.spec.axis);
          const refVec: Vec3 = Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
          const uVec = unit(cross(refVec, ax));
          const vVec = cross(ax, uVec);
          const segs = 28;
          ov.strokeStyle = '#ffffff';
          ov.lineWidth = Math.max(1.8, dpr * 1.8);
          ov.beginPath();
          let started = false;
          for (let i = 0; i <= segs; i++) {
            const ang = (i / segs) * Math.PI * 2;
            const pt3 = add(
              r.spec.center,
              add(mul(uVec, Math.cos(ang) * r.spec.radiusMm), mul(vVec, Math.sin(ang) * r.spec.radiusMm)),
            );
            const p2 = projectPoint(pt3, basis.mvp, w, h);
            if (!p2) continue;
            if (!started) {
              ov.moveTo(p2[0], p2[1]);
              started = true;
            } else {
              ov.lineTo(p2[0], p2[1]);
            }
          }
          ov.stroke();

          const center2d = projectPoint(r.spec.center, basis.mvp, w, h);
          if (center2d) {
            const duty = st.thermalMetrics?.rotorDuties?.[r.spec.id];
            const rpm = rotorRpmFromMetrics(r.spec.id, r.spec.bank, rpms, rotorRpms);
            const pill = `${r.spec.id}${typeof duty === 'number' ? ` · ${Math.round(duty)}%` : ''} · ${Math.round(rpm)} RPM`;
            ov.font = `700 ${Math.round(10.5 * dpr)}px ui-monospace, monospace`;
            const tw = ov.measureText(pill).width;
            const bx = center2d[0] - tw / 2 - 5 * dpr;
            const by = center2d[1] - r.spec.radiusMm * 0.35 - 16 * dpr;
            ov.fillStyle = 'rgba(5, 5, 5, 0.9)';
            ov.strokeStyle = '#ffffff';
            ov.lineWidth = 1 * dpr;
            ov.fillRect(bx, by, tw + 10 * dpr, 16 * dpr);
            ov.strokeRect(bx, by, tw + 10 * dpr, 16 * dpr);
            ov.fillStyle = '#ffffff';
            ov.textAlign = 'center';
            ov.textBaseline = 'middle';
            ov.fillText(pill, center2d[0], by + 8 * dpr);
          }
        }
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
        ['X', [1, 0, 0], '#f87171'],
        ['Y', [0, 1, 0], '#a3a3a3'],
        ['Z', [0, 0, 1], '#ffffff'],
      ];
      axes.sort((a, b) => dot(a[1], basis.dir) - dot(b[1], basis.dir));
      for (const [axisLabel, v, col] of axes) {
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
        gz.fillStyle = '#050505';
        gz.font = `700 ${Math.round(10 * gDpr)}px ui-monospace, monospace`;
        gz.textAlign = 'center';
        gz.textBaseline = 'middle';
        gz.fillText(axisLabel, sx, sy + 0.5);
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

      for (const p of partEntries) p.geo.dispose();
      for (const r of rotorEntries) {
        r.hubGeo.dispose();
        r.bladeGeo.dispose();
      }
      smokeAndSlice.dispose();
      matSet?.dispose();
      renderer?.dispose();
    };
  }, [camRef, handleKeyboard]);

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', height: '100%', visibility: suspended ? 'hidden' : undefined }}>
      <canvas ref={glCanvasRef} className="wb-gl" />
      <canvas
        ref={ovCanvasRef}
        className="wb-ov"
        tabIndex={handleKeyboard ? 0 : -1}
        aria-label={label}
        title="Drag to orbit · Shift+drag to pan · Scroll to zoom"
        aria-description={handleKeyboard ? 'Drag to orbit. Shift-drag to pan. Scroll to zoom. Use the number pad to switch views, F to focus, and Z for X-ray.' : undefined}
      />
      <canvas ref={gzCanvasRef} className="wb-gizmo" title="Click axis to snap camera" />
    </div>
  );
});
