# Three.js Realistic 3D Materials & Live RPM-Driven Spinning Fans Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the untextured WebGL1 mesh pipeline with a Three.js PBR material renderer featuring procedural Canvas hardware textures, studio rim lighting, and live `metrics.rpms`-driven 3D fan rotors while keeping CFD smoke, slice overlays, Thermal/X-Ray modes, raycast picking, and Compare view intact.

**Architecture:** Keep [caseGeometry.ts](src/lib/caseGeometry.ts) and [thermalView.ts](src/lib/physics/thermalView.ts) purely numeric/Node-safe, extending `buildCaseGeometry()` with millimeter-scaled UVs, semantic `MaterialKey` spans, alpha-cutout vent panels, and split centered `FanRotorSpec` 3D blade/hub assemblies. A pure helper module (`src/lib/render3d/fanMotion.ts`) handles aliasing-safe RPM angular speeds and `makeBasis()`-exact camera matrix math, a browser-only module (`src/lib/render3d/proceduralMaterials.ts`) generates cached offscreen Canvas PBR maps and per-renderer Three.js textures/PMREM studio lighting, `src/lib/render3d/smokeAndSlice.ts` hosts the Three.js volumetric smoke shader and slice quad, and [AirflowViewport.tsx](src/components/AirflowViewport.tsx) orchestrates the Three.js scene, rotor animation loop, raycasting, and 2D overlays.

**Tech Stack:** TypeScript, React 19, Next.js 16, Three.js (`three`, `@types/three`), HTML5 Canvas 2D procedural textures, Vitest (`node` environment)

**Spec:** [2026-12-05-threejs-realistic-3d-fans-design.md](docs/superpowers/specs/2026-12-05-threejs-realistic-3d-fans-design.md)

## Global Constraints

- `vitest.config.ts` runs with `environment: 'node'`; `src/lib/caseGeometry.ts`, `src/lib/physics/thermalView.ts`, and `src/lib/render3d/fanMotion.ts` must never import DOM globals (`document`, `window`, `HTMLCanvasElement`) or assume a WebGL context.
- Preserve `MeshGroup.vertices` (6-float stride `[x, y, z, r, g, b]`), `MeshGroup.min` / `max`, `computeGroupShades()`, `getSharedCaseMeshData()`, and `writeThermalColors()` contracts expected by `src/lib/physics/thermalView.test.ts`.
- Keep `cameraRef` (`target`, `yaw`, `pitch`, `dist`, `ortho`, `xray`) and `makeBasis()` 1:1 aligned with Three.js camera projection/view matrices so dual Compare (`vsMode`) cameras and `ovCanvas` 2D overlays never drift.
- In Compare (`vsMode`), never share GPU `THREE.Texture` / `WebGLTexture` instances across two `WebGLRenderer`s—share only cached source `HTMLCanvasElement` canvases and create/dispose Three.js textures, PMREM `envMap`s, geometries, and materials per viewport instance.
- Keep `0 RPM` (GPU Zero RPM, stalled-fan faults, idle PSU Zero RPM) stationary, freeze rotor motion on `paused` or `prefers-reduced-motion: reduce`, and cap visual spin speed below stroboscopic backward-aliasing at 35–60 FPS.

## Review Focus

- **Layout & exhaust switch (`horizontal` vs `verticalAerodeck`, `hasBottomFans`, `radiatorDirection === 'exhaust'`):** Switching layouts/options updates rotor counts (`12`, `15`, `12`), transforms spin axes through `toVerticalCoords`, flips radiator `spinSign` on exhaust, and disposes previous scene meshes cleanly.
- **Zero-RPM, stalls, paused & reduced-motion handling:** `rpm <= 1` produces `0 rad/s`; `paused` or `reducedMotion` holds current rotor angles fixed without resetting phase; visible rotating fans wake the rAF loop even when Smoke and Schematic Arrows are off.
- **Dual-renderer `vsMode` resource isolation:** Creating and disposing two `createViewportMaterialSet(renderer)` instances on separate renderers produces independent `CanvasTexture`/`envMap` objects backed by shared source canvases without cross-context errors.
- **Perspective & Ortho camera matrix parity:** Synced `THREE.PerspectiveCamera` and `THREE.OrthographicCamera` projection × view matrices project 3D points identically to `makeBasis().mvp` within `< 1e-4` normalized clip tolerance.
- **Thermal View (`Heat`) color clamping & rotor tinting:** `resolveRotorColorRgb()` produces finite `[0, 1]` RGB tuples across extreme/out-of-range temperatures and vertical coordinates without `NaN`s.

---

### Task 1: Install Three.js and Add Pure Fan Motion & Camera Matrix Parity Helpers

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `src/lib/render3d/fanMotion.ts`
- Test: `src/lib/render3d/fanMotion.test.ts`

**Interfaces:**
- Consumes: `CameraState` fields (`target`, `yaw`, `pitch`, `dist`, `ortho`), `Vec3`, `add`, `cross`, `dot`, `mul`, `unit` from `@/lib/caseGeometry`, `CFDMetrics['rpms']` shape (`radiator`, `top`, `bottom?`, `aerodeck?`, `gpu`, `psu`).
- Produces:
  - `export type FanBankKey = 'radiator' | 'top' | 'bottom' | 'aerodeck' | 'gpu' | 'psu';`
  - `export interface ViewBasis { right: Vec3; up: Vec3; dir: Vec3; eye: Vec3; aspect: number; halfH: number; tanHalfFov: number; mvp: Float32Array; }`
  - `export function makeBasis(cam: { target: Vec3; yaw: number; pitch: number; dist: number; ortho: boolean }, w: number, h: number, mvpOut?: Float32Array): ViewBasis`
  - `export function projectPoint(pt: Vec3, mvp: Float32Array, w: number, h: number): [number, number, number] | null`
  - `export function rotorAngularVelocityRadPerSec(rpm: number): number`
  - `export function bankRpmFromMetrics(bank: FanBankKey, rpms?: Partial<Record<FanBankKey, number>>): number`
  - `export function syncThreeCameraFromBasis(persp: PerspectiveCamera, ortho: OrthographicCamera, cam: { target: Vec3; yaw: number; pitch: number; dist: number; ortho: boolean }, basis: ViewBasis): PerspectiveCamera | OrthographicCamera`

- [ ] **Step 1: Install `three` and `@types/three` in `source/`**

Run: `npm install three && npm install -D @types/three` in `C:\Users\Franz\Documents\fancontrol\source`.
Expected: `package.json` includes `"three"` in `dependencies` and `"@types/three"` in `devDependencies`.

- [ ] **Step 2: Write the failing unit test `src/lib/render3d/fanMotion.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  bankRpmFromMetrics,
  makeBasis,
  projectPoint,
  rotorAngularVelocityRadPerSec,
  syncThreeCameraFromBasis,
} from './fanMotion';

describe('fanMotion and camera matrix parity', () => {
  it('returns 0 rad/s at 0 RPM or <= 1 RPM and increases monotonically without stroboscopic aliasing', () => {
    expect(rotorAngularVelocityRadPerSec(0)).toBe(0);
    expect(rotorAngularVelocityRadPerSec(1)).toBe(0);
    expect(rotorAngularVelocityRadPerSec(-50)).toBe(0);

    const low = rotorAngularVelocityRadPerSec(425);
    const mid = rotorAngularVelocityRadPerSec(1500);
    const high = rotorAngularVelocityRadPerSec(3000);
    expect(low).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(low);
    expect(high).toBeGreaterThan(mid);
    // Keep peak speed below ~2.6 rev/s (~16.4 rad/s) so 35-60 FPS frames never strobe backwards
    expect(high).toBeLessThanOrEqual(16.5);
  });

  it('resolves per-bank RPMs safely with 0 fallback when missing', () => {
    const rpms = { radiator: 1200, top: 800, gpu: 0, psu: 750 };
    expect(bankRpmFromMetrics('radiator', rpms)).toBe(1200);
    expect(bankRpmFromMetrics('gpu', rpms)).toBe(0);
    expect(bankRpmFromMetrics('bottom', rpms)).toBe(0);
    expect(bankRpmFromMetrics('aerodeck', undefined)).toBe(0);
  });

  it('matches Three.js PerspectiveCamera and OrthographicCamera matrices with makeBasis().mvp', () => {
    const w = 1280;
    const h = 720;
    const persp = new THREE.PerspectiveCamera();
    const ortho = new THREE.OrthographicCamera();
    const testPoints: [number, number, number][] = [
      [0, 0, 0],
      [200, 144, 95.5],
      [396, 260, 180],
    ];

    for (const isOrtho of [false, true]) {
      const cam = { target: [200, 144, 95.5] as [number, number, number], yaw: -0.78, pitch: 0.42, dist: 800, ortho: isOrtho };
      const basis = makeBasis(cam, w, h);
      const activeCam = syncThreeCameraFromBasis(persp, ortho, cam, basis);
      activeCam.updateMatrixWorld(true);
      const threeMvp = new THREE.Matrix4().multiplyMatrices(activeCam.projectionMatrix, activeCam.matrixWorldInverse);

      for (const pt of testPoints) {
        const expected = projectPoint(pt, basis.mvp, w, h)!;
        const ndc = new THREE.Vector3(pt[0], pt[1], pt[2]).applyMatrix4(threeMvp);
        const sx = (ndc.x * 0.5 + 0.5) * w;
        const sy = (0.5 - ndc.y * 0.5) * h;
        expect(Math.abs(sx - expected[0])).toBeLessThan(0.05);
        expect(Math.abs(sy - expected[1])).toBeLessThan(0.05);
        expect(Math.abs(ndc.z - expected[2])).toBeLessThan(1e-4);
      }
    }
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/lib/render3d/fanMotion.test.ts` (in `source/`).
Expected: FAIL because `./fanMotion` does not exist yet.

- [ ] **Step 4: Implement `src/lib/render3d/fanMotion.ts`**

Move `makeBasis`, `mulMat4Into`, `projectPoint`, and `ViewBasis` out of `AirflowViewport.tsx` into `src/lib/render3d/fanMotion.ts`, add `rotorAngularVelocityRadPerSec(rpm: number): number` (`rpm <= 1 ? 0 : Math.min(2.6, Math.max(0.28, 0.28 + (rpm / 3000) * 2.32)) * Math.PI * 2`), `bankRpmFromMetrics()`, and `syncThreeCameraFromBasis(persp, ortho, cam, basis)` setting:
- `persp`: `fov = (2 * Math.atan(basis.tanHalfFov) * 180) / Math.PI`, `aspect = basis.aspect`, `near = 8`, `far = 4500`
- `ortho`: `left = -basis.halfH * basis.aspect`, `right = basis.halfH * basis.aspect`, `top = basis.halfH`, `bottom = -basis.halfH`, `near = -4000`, `far = 4000`
- Both: `position.set(...basis.eye)`, `up.set(...basis.up)`, `lookAt(...cam.target)`, `updateProjectionMatrix()`, `updateMatrixWorld(true)`.
Import only `type { PerspectiveCamera, OrthographicCamera }` (or `Vector3`? No runtime DOM needed—`three` math classes work in Node too, or pass camera objects duck-typed / `import type` so zero DOM globals are touched!).

- [ ] **Step 5: Run test and typecheck to verify they pass**

Run: `npx vitest run src/lib/render3d/fanMotion.test.ts; npm run typecheck`
Expected: PASS (all 3 test cases pass, zero TypeScript errors).

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/lib/render3d/fanMotion.ts src/lib/render3d/fanMotion.test.ts
git commit -m "feat(3d): add three.js dependency and pure fanMotion/camera parity helpers"
```

---

### Task 2: Split Static/Rotor Fan Geometry, 3D Swept Blades, UVs & Material Spans in `caseGeometry.ts`

**Files:**
- Modify: `src/lib/caseGeometry.ts`
- Create: `src/lib/caseGeometry.test.ts`

**Interfaces:**
- Consumes: Existing `CaseLayoutId`, `RadiatorDirection`, `Vec3`, `MeshGroup`, `toVerticalCoords`, `buildCaseGeometry()` in `src/lib/caseGeometry.ts`.
- Produces:
  - `export type MaterialKey = 'chassisAnodized' | 'chassisAccent' | 'steelMesh' | 'dustFilter' | 'temperedGlass' | 'pcbDark' | 'heatsinkBrushed' | 'copperHeatpipe' | 'radiatorCore' | 'gpuShroud' | 'pumpCap' | 'braidedHose' | 'braidedCable' | 'velcroStrap' | 'fanShroud' | 'fanBlade' | 'fanHub' | 'psuBody' | 'psuLabel' | 'dimmBody' | 'dimmDiffuser' | 'ssdHeatsink' | 'deskWalnut' | 'roomSlate';`
  - `export interface MaterialSpan { material: MaterialKey; startVert: number; count: number; }`
  - `export interface FanRotorSpec { id: string; partId: 'side' | 'top' | 'bottom' | 'aerodeck' | 'gpu' | 'psu'; bank: 'radiator' | 'top' | 'bottom' | 'aerodeck' | 'gpu' | 'psu'; center: Vec3; axis: Vec3; spinSign: 1 | -1; radiusMm: number; hubVertices: number[]; hubUvs: number[]; bladeVertices: number[]; bladeUvs: number[]; hubMaterial: MaterialKey; bladeMaterial: MaterialKey; }`
  - Extended `MeshGroup` with `uvs: number[]` and `materialSpans: MaterialSpan[]` (preserving existing `vertices: number[]` 6-float stride and `min`/`max`).
  - Extended `buildCaseGeometry(...)` return type: `{ groups: MeshGroup[]; obj: Record<string, MeshGroup>; flows: FlowGroup[]; air: Record<string, FlowGroup>; rotors: FanRotorSpec[] }`.

- [ ] **Step 1: Write the failing test `src/lib/caseGeometry.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { buildCaseGeometry } from './caseGeometry';

describe('buildCaseGeometry split rotors, UVs, and material spans', () => {
  it('emits 12 rotors horizontally, 15 in verticalAeroDeck, 12 without bottom fans, and flips side spinSign on exhaust', () => {
    const horiz = buildCaseGeometry('horizontal', true, 'intake');
    expect(horiz.rotors).toHaveLength(12);
    expect(horiz.rotors.filter((r) => r.bank === 'radiator')).toHaveLength(3);
    expect(horiz.rotors.filter((r) => r.bank === 'top')).toHaveLength(2);
    expect(horiz.rotors.filter((r) => r.bank === 'bottom')).toHaveLength(3);
    expect(horiz.rotors.filter((r) => r.bank === 'gpu')).toHaveLength(3);
    expect(horiz.rotors.filter((r) => r.bank === 'psu')).toHaveLength(1);

    // Gigabyte WINDFORCE alternating center fan
    const gpuSigns = horiz.rotors.filter((r) => r.bank === 'gpu').map((r) => r.spinSign);
    expect(gpuSigns).toEqual([1, -1, 1]);

    const exhaust = buildCaseGeometry('horizontal', true, 'exhaust');
    const horizRadSign = horiz.rotors.find((r) => r.bank === 'radiator')!.spinSign;
    const exhRadSign = exhaust.rotors.find((r) => r.bank === 'radiator')!.spinSign;
    expect(exhRadSign).toBe(-horizRadSign);

    const vertFull = buildCaseGeometry('verticalAerodeck', true, 'intake');
    expect(vertFull.rotors).toHaveLength(15);
    expect(vertFull.rotors.filter((r) => r.bank === 'aerodeck')).toHaveLength(3);
    // Horizontal Y-axis fans ('top', 'bottom', 'gpu') rotate to (-X) in vertical mode
    const vertTopAxis = vertFull.rotors.find((r) => r.bank === 'top')!.axis;
    expect(Math.abs(vertTopAxis[0])).toBeCloseTo(1, 5);
    expect(Math.abs(vertTopAxis[1])).toBeLessThan(1e-5);
    expect(Math.abs(vertTopAxis[2])).toBeLessThan(1e-5);

    const vertNoBottom = buildCaseGeometry('verticalAerodeck', false, 'intake');
    expect(vertNoBottom.rotors).toHaveLength(12);
    expect(vertNoBottom.rotors.filter((r) => r.bank === 'bottom')).toHaveLength(0);
  });

  it('produces valid UVs, full material span coverage, and finite rotor meshes', () => {
    const geom = buildCaseGeometry('verticalAerodeck', true, 'intake');
    for (const g of geom.groups) {
      const vertCount = g.vertices.length / 6;
      expect(g.uvs).toHaveLength(vertCount * 2);
      expect(g.uvs.every((n) => Number.isFinite(n))).toBe(true);
      const covered = g.materialSpans.reduce((acc, s) => acc + s.count, 0);
      expect(covered).toBe(vertCount);
    }
    for (const r of geom.rotors) {
      expect(Math.hypot(...r.axis)).toBeCloseTo(1, 5);
      expect(r.hubVertices.length).toBeGreaterThan(0);
      expect(r.bladeVertices.length).toBeGreaterThan(0);
      expect(r.hubVertices.length % 18).toBe(0);
      expect(r.bladeVertices.length % 18).toBe(0);
      expect(r.hubUvs).toHaveLength((r.hubVertices.length / 6) * 2);
      expect(r.bladeUvs).toHaveLength((r.bladeVertices.length / 6) * 2);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/caseGeometry.test.ts`
Expected: FAIL because `rotors`, `uvs`, and `materialSpans` are not on `buildCaseGeometry()`.

- [ ] **Step 3: Implement UVs, `materialSpans`, enhanced hardware geometry, alpha-cutout `meshPanel`, and split 3D `fan()` rotors in `src/lib/caseGeometry.ts`**

Key implementation rules in `src/lib/caseGeometry.ts`:
- Update `emitPoly(id, points, hex, materialKey, uvs?)`:
  - Computes face tangent basis `(uAxis, vAxis)` from `points[0..2]` (or accepts explicit `uvs` for tubes/blades/board) to emit `[u, v]` per triangle vertex in millimeter-scaled coordinates (e.g., `/ 80` for world-aligned tileable textures, `[0..1]` for board/PSU label/hub).
  - Appends/extends `g.materialSpans` coalescing consecutive triangles sharing `materialKey`.
  - Updates `g.min`/`g.max` on emitted points AND expands `g.min`/`g.max` by `[center ± radiusMm]` across `rotors` belonging to `id` so `focusPart` and selection highlights include fan blades.
- Upgrade `meshPanel(...)`:
  - Emit perimeter beveled steel frame bars (`chassisAnodized` / `chassisAccent`), then emit a single UV-mapped panel quad (`uv: [0,0]..[width/120, height/120]`) tagged as `dustFilter` (when `id === 'sideFilter' || id === 'floor'` or AeroDeck filter) or `steelMesh` (for `shell`, `sideMesh`, `frame`).
- Upgrade `fan(...)` into `fanAssembly(spec)`:
  - Emits static fan shroud (beveled outer frame + inner airflow bore ring + 4 corner rubber mounts + rear stator struts) into `obj[id]` with `fanShroud`.
  - Builds local `[0,0,0]`-centered rotor around local `+Y`:
    - Beveled cylindrical hub (`hubVertices`/`hubUvs`, `fanHub` material with `[0..1]` polar UVs for crisp center hub cap markings).
    - Multi-segment cambered/twisted 3D blades (`bladeVertices`/`bladeUvs`, `fanBlade` material):
      - `radiator` (`Corsair RS120`): 9 swept dark blades
      - `top` (`Lian Li B4 slim`): 9 shallow-pitch slim blades
      - `bottom` (`ARCTIC P12 Pro Reverse`): 5 broad high-static-pressure blades with reverse pitch (`reverseBlades: true`)
      - `aerodeck` (`ARCTIC P12 Pro PST CO`): 5 broad high-static-pressure blades
      - `gpu` (`WINDFORCE`): 9 swept blades (`spinSign` `[1, -1, 1]` across the 3 fans)
      - `psu` (`92 mm FDB`): 9 compact blades
  - Computes final `center` and unit `axis` using the exact same `RADIATOR_X_SHIFT_MM`, `PSU_X_SHIFT_MM`, `CASE_X_SCALE` (if applicable—note fans aren't `chassisGroups`, only `psu` shifts by `PSU_X_SHIFT_MM` and `side` shifts by `RADIATOR_X_SHIFT_MM`), and `toVerticalCoords` transformation used by `poly()`, so vertical mode automatically maps `y` axes (`top`, `bottom`, `gpu`) to `[-1, 0, 0]` and `x` (`psu`) to `[0, 1, 0]` while keeping `aerodeck` in world space!
- Upgrade realistic hardware palette & detail across components:
  - Replace washed-out CAD pastels with realistic dark hardware base colors + dedicated `MaterialKey` tags (`chassisAnodized` dark matte gunmetal/black `#1f242b`, `chassisAccent` `#3d4652`, `pcbDark` `#151b1e`, `heatsinkBrushed` `#7d8794`, `copperHeatpipe` `#c2784a`, `radiatorCore` `#242b33`, `gpuShroud` `#232830`, `pumpCap` `#1a1d24`, `braidedHose` `#20252d`, `braidedCable` `#262c35`, `psuBody` `#1c2026`, `psuLabel` `#d6dce3`, `dimmBody` `#242a33`, `dimmDiffuser` `#8da0b3`, `ssdHeatsink` `#272e36`, `deskWalnut` `#2d241e`, `roomSlate` `#161a1f`) and add realistic geometry details (GPU copper heatpipes & deeper Screen Cooling fin cutout reveal, motherboard PCIe steel armor/VRM heatsink ribs/CPU retention frame, 14-segment smooth braided hoses, AeroDeck tempered glass strips).

- [ ] **Step 4: Run tests to verify `caseGeometry.test.ts` and `thermalView.test.ts` pass**

Run: `npx vitest run src/lib/caseGeometry.test.ts src/lib/physics/thermalView.test.ts`
Expected: PASS on all tests in both files!

- [ ] **Step 5: Commit**

```bash
git add src/lib/caseGeometry.ts src/lib/caseGeometry.test.ts
git commit -m "feat(3d): split static shrouds and 3D swept fan rotors with UVs and PBR material spans"
```

---

### Task 3: Extend `thermalView.ts` with Rotor Thermal Color Resolution

**Files:**
- Modify: `src/lib/physics/thermalView.ts`
- Modify: `src/lib/physics/thermalView.test.ts`

**Interfaces:**
- Consumes: `FanRotorSpec` from `@/lib/caseGeometry`, `resolvePartTemperature`, `sampleGridTemp`, `COMPONENT_TEMP_LUT`, `AirflowSnapshot`, `CFDMetrics`, `GridBounds` in `src/lib/physics/thermalView.ts`.
- Produces:
  - `export function resolveRotorColorRgb(rotor: Pick<FanRotorSpec, 'partId' | 'center'>, tempGrid: Float32Array, bounds: GridBounds, ambientC: number, metrics: CFDMetrics): [number, number, number]`

- [ ] **Step 1: Add a failing test in `src/lib/physics/thermalView.test.ts`**

Append a test verifying `resolveRotorColorRgb()` returns finite `[0..1]` RGB tuples for every rotor in both `'horizontal'` and `'verticalAerodeck'` layouts (including synthetic extreme out-of-range temperatures like `-20 °C` and `250 °C` without producing `NaN`s), and shows higher red/warm channel on the hot GPU/top exhaust rotors than cool floor/AeroDeck intake rotors under combined load (`cpuWatts: 120, gpuWatts: 250`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/physics/thermalView.test.ts`
Expected: FAIL because `resolveRotorColorRgb` is not exported yet.

- [ ] **Step 3: Implement `resolveRotorColorRgb` in `src/lib/physics/thermalView.ts`**

Sample `localAir = sampleGridTemp(tempGrid, rotor.center[0], rotor.center[1], rotor.center[2], bounds)`, compute `tempC = resolvePartTemperature(rotor.partId, rotor.center[0], rotor.center[1], rotor.center[2], localAir, ambientC, metrics, bounds.layout)`, and look up `[r, g, b]` in `COMPONENT_TEMP_LUT` with `clamp` so NaN/out-of-range temperatures cannot occur.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/physics/thermalView.test.ts`
Expected: PASS (all tests including existing + new rotor thermal test pass).

- [ ] **Step 5: Commit**

```bash
git add src/lib/physics/thermalView.ts src/lib/physics/thermalView.test.ts
git commit -m "feat(3d): support per-rotor thermal color sampling in thermalView"
```

---

### Task 4: Build Procedural Canvas PBR Texture & Studio Environment Module

**Files:**
- Create: `src/lib/render3d/proceduralMaterials.ts`
- Test: `src/lib/render3d/proceduralMaterials.test.ts`

**Interfaces:**
- Consumes: `MaterialKey` from `@/lib/caseGeometry`, `THREE` from `three`.
- Produces:
  - `export interface MaterialPair { normal: THREE.MeshStandardMaterial; thermal: THREE.MeshStandardMaterial; }`
  - `export interface ViewportMaterialSet { envMap: THREE.Texture; getPartMaterials: (partId: string, keys: readonly MaterialKey[]) => { normal: THREE.MeshStandardMaterial[]; thermal: THREE.MeshStandardMaterial[] }; createRotorMaterials: (rotorId: string, partId: string, hubKey: MaterialKey, bladeKey: MaterialKey) => { hub: MaterialPair; blade: MaterialPair }; applyXray: (xray: boolean, selectedPart: string | null) => void; disposeGeometryMaterials: () => void; dispose: () => void; }`
  - `export function createViewportMaterialSet(renderer: THREE.WebGLRenderer): ViewportMaterialSet`
  - `export function buildProceduralTexturePixels(kind: MaterialKey, width?: number, height?: number): Uint8ClampedArray`

- [ ] **Step 1: Write failing pure unit test `src/lib/render3d/proceduralMaterials.test.ts`**

Test that `buildProceduralTexturePixels` is deterministic across calls and produces valid `Uint8ClampedArray` RGBA buffers (`steelMesh` containing both opaque stamped metal `alpha = 255` and perforated holes `alpha = 0`; `dustFilter` containing fine crosshatch alpha variation; `pcbDark`, `deskWalnut`, `braidedHose`, `radiatorCore`, `fanHub` producing non-flat multi-tone textures), and test that two separate `ViewportMaterialSet` mocks/instances keep part/rotor material opacity overrides isolated by `partId` (`selectedPart` gets `0.56`, unselected gets `0.21` in X-Ray mode, and restores native `transparent`/`opacity`/`depthWrite` when exiting X-Ray) plus `disposeGeometryMaterials()` clears cloned materials without disposing base textures.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/render3d/proceduralMaterials.test.ts`
Expected: FAIL because `./proceduralMaterials` does not exist yet.

- [ ] **Step 3: Implement `src/lib/render3d/proceduralMaterials.ts`**

Design cleanly:
- Pure deterministic PRNG + pixel/pattern synthesizers (working via `Uint8ClampedArray` or `CanvasRenderingContext2D`) so pattern logic is 100% deterministic and Node-testable, cached as offscreen `HTMLCanvasElement`s per `MaterialKey` (`albedo`, `roughness`, `bump`, `alpha`).
- Texture detail set:
  - `steelMesh`: staggered hex/circular hole pattern (`alphaMap` with crisp circles `alpha=0` and dark gunmetal stamped metal `alpha=255`, raised bevel bump, metallic sheen `metalness: 0.72, roughness: 0.44`, `side: THREE.DoubleSide`, `alphaTest: 0.45`).
  - `dustFilter`: fine diagonal nylon crosshatch (`alphaMap` + subtle matte charcoal tint, `transparent: true, opacity: 0.65, side: THREE.DoubleSide`).
  - `temperedGlass`: `MeshPhysicalMaterial` (or `MeshStandardMaterial` with `transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.12`).
  - `pcbDark`: `512×512` dark matte PCB with diagonal differential copper/slate traces, VRM choke pads, gold contact pins, silkscreen markings, and solder-mask roughness.
  - `heatsinkBrushed` / `radiatorCore`: fine anisotropic brushed metal / 20-FPI louvered fin ribs (`bumpMap` + `roughnessMap`).
  - `copperHeatpipe`: warm brushed metallic copper (`metalness: 0.88, roughness: 0.26`).
  - `braidedHose` / `braidedCable`: crisp 45° herringbone nylon weave (`map` + `bumpMap` + `roughnessMap`).
  - `fanBlade` / `fanHub` / `fanShroud`: matte textured PBT polymer blades + spun concentric metallic hub cap ring.
  - `gpuShroud`, `chassisAnodized`, `chassisAccent`, `psuBody`, `psuLabel`, `pumpCap`, `dimmBody`, `dimmDiffuser`, `ssdHeatsink`, `velcroStrap`, `deskWalnut`, `roomSlate`.
- Studio environment: generate a `512×256` equirectangular softbox studio canvas and convert via `THREE.PMREMGenerator(renderer).fromEquirectangular(tex).texture` (disposing intermediate equirectangular texture and `PMREMGenerator` immediately!).
- Create per-renderer `THREE.CanvasTexture` instances (`SRGBColorSpace` for `map`, default linear for `bumpMap`/`roughnessMap`/`alphaMap`, `RepeatWrapping`, max anisotropy capped at 8).
- Create `thermal` material variants (`vertexColors: true`, soft neutral gray albedo texture or desaturated detail so `writeThermalColors` hues read vividly with preserved bump/roughness/alpha cutouts!).
- Note on X-Ray & Thermal isolation: `getPartMaterials(partId, keys)` and `createRotorMaterials(rotorId, partId, hubKey, bladeKey)` return lightweight cloned `MeshStandardMaterial` instances sharing the renderer's `CanvasTexture`s and recording each material's native `(baseTransparent, baseOpacity, baseDepthWrite)` in `userData`. That way `applyXray(xray, selectedPart)` sets per-part `0.56` vs `0.21` opacity cleanly and restores native transparency (`dustFilter` / `temperedGlass`) on exit, each rotor's `thermal` material tint updates independently without affecting other rotors, and `disposeGeometryMaterials()` disposes cloned materials on layout switches without touching the base textures or `envMap`.

- [ ] **Step 4: Run test and typecheck to verify they pass**

Run: `npx vitest run src/lib/render3d/proceduralMaterials.test.ts; npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/render3d/proceduralMaterials.ts src/lib/render3d/proceduralMaterials.test.ts
git commit -m "feat(3d): add procedural Canvas PBR materials and studio PMREM generator"
```

---

### Task 5: Extract Three.js Smoke & Slice Pass Helper (`smokeAndSlice.ts`)

**Files:**
- Create: `src/lib/render3d/smokeAndSlice.ts`
- Test: `src/lib/render3d/smokeAndSlice.test.ts`

**Interfaces:**
- Consumes: `AirflowSnapshot`, `SliceAxis`, `SliceTextureData`, `gridBoundsForLayout`, `slicePositionMm` from `@/lib/physics/airflowField`, `ROOM_PARTICLE_COUNT`, `SMOKE_PARTICLE_COUNT`, `TracerParticle` from `@/lib/physics/smokeTracers`, `buildNormalizedColorLut`, `FIELD_SCALES` from `@/lib/physics/fieldColors`, `CaseLayoutId`, `clamp` from `@/lib/caseGeometry`, `THREE` from `three`.
- Produces:
  - `export function sliceQuadPositionsAndUvs(axis: SliceAxis, fraction: number, layout?: CaseLayoutId): { pos: Float32Array; uv: Float32Array }`
  - `export interface ThreeSmokeAndSlice { smokeMesh: THREE.Mesh; sliceMesh: THREE.Mesh; updateSlice: (enabled: boolean, axis: SliceAxis, fraction: number, layout: CaseLayoutId, texture: SliceTextureData | null) => void; updateSmoke: (visible: boolean, xray: boolean, right: Vec3, up: Vec3, dir: Vec3, tableY: number, particles: readonly TracerParticle[], roomParticles: readonly TracerParticle[]) => void; dispose: () => void; }`
  - `export function createThreeSmokeAndSlice(): ThreeSmokeAndSlice`

- [ ] **Step 1: Write failing unit test `src/lib/render3d/smokeAndSlice.test.ts`**

Verify `sliceQuadPositionsAndUvs` returns 18 finite floats for positions and 12 floats (`[0..1]`) for UVs across `'x' | 'y' | 'z'` axes in both `'horizontal'` and `'verticalAerodeck'` layouts, and verify `createThreeSmokeAndSlice()` creates valid `BufferGeometry`/`ShaderMaterial`/`Mesh` objects, depth-sorts particles in `updateSmoke` with `drawRange.count === activeCount * 6`, and disposes cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/render3d/smokeAndSlice.test.ts`
Expected: FAIL because `./smokeAndSlice` does not exist yet.

- [ ] **Step 3: Implement `src/lib/render3d/smokeAndSlice.ts`**

Port `VS_SMOKE` / `FS_SMOKE` into `THREE.ShaderMaterial` (mapping Three.js `position` + `projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0)` while preserving exact curl-noise FBM smoke look, `transparent: true, depthWrite: false, side: THREE.DoubleSide`), maintain dynamic `BufferAttribute`s and Shell-sort depth ordering on `index`, and manage the slice `Mesh` + `DataTexture` (`RGBAFormat`, `LinearFilter`, `flipY = false`).

- [ ] **Step 4: Run test and typecheck to verify they pass**

Run: `npx vitest run src/lib/render3d/smokeAndSlice.test.ts; npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/render3d/smokeAndSlice.ts src/lib/render3d/smokeAndSlice.test.ts
git commit -m "feat(3d): wrap volumetric curl-noise smoke and CFD slice overlay for Three.js"
```

---

### Task 6: Migrate `AirflowViewport.tsx` to Three.js with Live RPM-Driven Spinning Rotors

**Files:**
- Modify: `src/components/AirflowViewport.tsx`

**Interfaces:**
- Consumes:
  - `buildCaseGeometry`, `MeshGroup`, `FanRotorSpec`, `MaterialKey` from `@/lib/caseGeometry`
  - `getSharedCaseMeshData`, `writeThermalColors`, `buildExpandedAirTempGrid`, `resolveRotorColorRgb` from `@/lib/physics/thermalView`
  - `makeBasis`, `projectPoint`, `rotorAngularVelocityRadPerSec`, `bankRpmFromMetrics`, `syncThreeCameraFromBasis` from `@/lib/render3d/fanMotion`
  - `createViewportMaterialSet` from `@/lib/render3d/proceduralMaterials`
  - `createThreeSmokeAndSlice` from `@/lib/render3d/smokeAndSlice`
- Produces: Unchanged public API (`AirflowViewport`, `AirflowViewportProps`, `AirflowViewportHandle`, `CameraState`, `CameraPresetKey`, `SliceOverlayConfig`) wired to Three.js rendering, live fan rotor animation, `Heat` thermal mode, `X-Ray` mode, `Raycaster` picking, and synchronized `ovCanvas` + `gzCanvas`.

- [ ] **Step 1: Verify existing test suite & typecheck baseline before editing `AirflowViewport.tsx`**

Run: `npm test; npm run typecheck`
Expected: All existing tests pass cleanly.

- [ ] **Step 2: Refactor `AirflowViewport.tsx` to build and render the Three.js scene graph**

Implement cleanly in `src/components/AirflowViewport.tsx`:
- Initialize `THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, powerPreference: 'high-performance' })` with `SRGBColorSpace`, `ACESFilmicToneMapping`, `toneMappingExposure = 1.15`, and `THREE.Scene` with studio PMREM `scene.environment`, `HemisphereLight`, warm key `DirectionalLight`, cool rear-left rim `DirectionalLight`, and subtle interior `PointLight` (shifted to `CASE_CENTER` / `VERTICAL_CASE_CENTER`).
- Build helper `rebuildCaseScene(layout, hasBottomFans, radDir)`:
  - Disposes any prior static/rotor geometries and per-part cloned materials.
  - Uses `getSharedCaseMeshData(layout, hasBottomFans, radDir)` (`geom.groups` + `geom.rotors`).
  - For each `MeshGroup`: creates one `THREE.Mesh` (`userData.partId = g.id`) with a `BufferGeometry` containing `position`, `normal`, `uv`, and a `color` `BufferAttribute` (for Thermal View), plus `geometry.addGroup(span.startVert, span.count, matIdx)` mapped to `materialSet.getPartMaterials(g.id, spanKeys)` so every sub-surface uses its realistic PBR texture while sharing one `color` attribute per part.
  - For each `FanRotorSpec`: creates a `THREE.Group` positioned at `rotor.center`, quaternion `setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...rotor.axis))`, containing child pivot `rotorPivot` holding `hubMesh` and `bladeMesh` (with `position`, `normal`, `uv`, and materials from `materialSet.createRotorMaterials(rotor.id, rotor.partId, rotor.hubMaterial, rotor.bladeMaterial)` tagged `userData.partId = rotor.partId`).
- Replace raw WebGL1 `pickPart`:
  - Configure `THREE.Raycaster` from `(sx / w) * 2 - 1`, `1 - (sy / h) * 2` and the active Three.js camera, intersecting only visible hardware static + rotor meshes (excluding `desk`, `roomFloor`, `smokeMesh`, `sliceMesh`), picking the nearest hit's `userData.partId ?? null`.
- Implement live RPM rotor animation in `frame(now)`:
  - Keep `rotorAngles: Record<FanBankKey, number>` initialized to `0`.
  - Check whether any visible rotor bank has `bankRpmFromMetrics(bank, st.thermalMetrics?.rpms) > 1`.
  - Include `hasSpinningFans && !st.paused && !reducedMotion.matches` in the idle early-exit guard so fans spin smoothly even if Smoke and Schematic Arrows are disabled (using `minFrameGap = interacting || hasSpinningFans ? 14 : 28`).
  - Integrate `dt = clamp(frameElapsed, 0, 0.05)`: when `!st.paused && !reducedMotion.matches`, advance `rotorAngles[bank] = (rotorAngles[bank] + rotorAngularVelocityRadPerSec(rpm) * dt) % (Math.PI * 2)` and update `rotorPivot.rotation.y = rotorAngles[bank] * rotor.spinSign`.
- Handle `thermalView` (`Heat`) and `cam.xray` (`Z`):
  - When `st.thermalView && st.smokeField && st.thermalMetrics`: recompute `writeThermalColors` when field/metrics change, copy slices into each static part's `color` attribute (`needsUpdate = true`), tint each rotor's `thermal` material `.color.setRGB(...)` via `resolveRotorColorRgb(...)`, and assign each static/rotor mesh's `material` to its `thermal` material pair; otherwise assign its `normal` material pair.
  - When `cam.xray` or `st.selectedPart` changes: call `materialSet.applyXray(cam.xray, st.selectedPart)`.
- Handle `desk` / `roomFloor` visibility culling (`basis.eye[1] >= level`) and `st.visibleParts[partId]` toggles across both static part groups and rotor groups.
- Call `syncThreeCameraFromBasis(perspCam, orthoCam, cam, basis)`, `smokeAndSlice.updateSlice(...)`, `smokeAndSlice.updateSmoke(...)`, `renderer.render(scene, activeCam)`, and keep `ovCanvas` + `gzCanvas` 2D overlays untouched.
- Dispose renderer, geometries, materials, textures, PMREM `envMap`, and `smokeAndSlice` cleanly in cleanup.

- [ ] **Step 3: Run full Vitest test suite, TypeScript check, and production Next.js build**

Run (in `C:\Users\Franz\Documents\fancontrol\source`):
`npm test; npm run typecheck; npm run build`
Expected: All Vitest tests pass, `tsc --noEmit` exits 0, `next build` succeeds cleanly.

- [ ] **Step 4: Live browser visual verification across all modes and fan states**

Start the Next.js server (`npm run dev` or `npm run start`), open the workbench in a headless or live browser check (checking console errors = 0), and verify visually:
1. Default horizontal layout renders realistic dark PBR hardware, readable rims against `#050505`, clear mesh perforations, and spinning chassis fans (while GPU Zero RPM fans stay stationary at idle!).
2. Raising GPU/CPU wattage or selecting a Gaming/Combined workload spins up GPU WINDFORCE fans (with center fan spinning in alternate direction) and increases radiator/top/bottom spin speed visibly.
3. Switching to `2.0.0-aerodeck` (`verticalAerodeck`) renders all 15 spinning fans (AeroDeck + inner front + radiator + back slim + GPU + PSU) with right axes, and switching to an exhaust/no-bottom profile updates smoothly.
4. `Pause`, `Open Case`, `Heat`, `X-Ray`, `Ortho`, `Slice`, `Smoke`, `Compare profiles` (`vsMode` dual renderers with zero WebGL warnings/errors), and click-selecting parts all behave accurately.

- [ ] **Step 5: Commit**

```bash
git add src/components/AirflowViewport.tsx
git commit -m "feat(3d): migrate AirflowViewport to Three.js PBR scene with spinning RPM fans"
```
