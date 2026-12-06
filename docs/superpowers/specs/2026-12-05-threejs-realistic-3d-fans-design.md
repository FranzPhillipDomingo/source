# Realistic Three.js 3D Hardware Materials & Live RPM-Driven Spinning Fans

**Date:** 2026-12-05
**Size:** Project (multi-module 3D pipeline upgrade across geometry, procedural PBR materials, and WebGL viewport)
**Scope:** `package.json`, `src/lib/caseGeometry.ts`, `src/lib/physics/thermalView.ts`, `src/lib/render3d/` (new client material/scene helpers), `src/components/AirflowViewport.tsx`, `src/lib/physics/thermalView.test.ts`

## Intent & Why

The interactive 3D viewport in the Airflow Workbench ([AirflowViewport.tsx](src/components/AirflowViewport.tsx)) currently renders raw flat-shaded triangles from [caseGeometry.ts](src/lib/caseGeometry.ts) with uniform per-triangle RGB vertex colors, blocky strip-quad grids for perforated vents, and no textures, roughness/metalness differentiation, or ambient occlusion. Additionally, all fan blades are baked statically into each component's vertex array and drawn under a single `STATIC_DRAW` buffer with one global `uMvp` matrix—so `metrics.rpms` is never used to animate any fan rotors, even when fans ramp up or hit Zero RPM / stalled-fan faults.

Upgrading the 3D pipeline to **Three.js** with a **procedural Canvas PBR texture atlas** and **split static/rotor fan assemblies** delivers realistic dark PC hardware visuals (anodized chassis rails, real alpha-cutout perforated mesh and woven dust filters, detailed motherboard PCB traces/slots, GPU heatsink fins/copper heatpipes/Screen Cooling, braided AIO hoses/cables, textured fan blades with center hub caps, and studio rim lighting) alongside smooth live spinning across every fan bank.

## Goals, Non-Goals & Anti-Goals

- **Goals:**
  - Migrate the 3D scene pass in [AirflowViewport.tsx](src/components/AirflowViewport.tsx) to **Three.js** (`WebGLRenderer`, `Scene`, `PerspectiveCamera` / `OrthographicCamera`, `MeshStandardMaterial` / `MeshPhysicalMaterial`, studio environment lighting, `Raycaster` picking, and Three.js-hosted CFD smoke and slice passes) while preserving the component's exact external props, `AirflowViewportHandle` imperative API, pointer/wheel/keyboard navigation, 2D overlay (`ovCanvas`), and 3D axis gizmo (`gzCanvas`).
  - Split every fan (`side` 3×, `top` 2×, `bottom` 3×, `aerodeck` 3×, `gpu` 3×, `psu` 1×) into a static shroud/frame and an independent 3D rotor mesh anchored at its local center and spin axis (properly transformed for both `horizontal` and `verticalAerodeck` layouts, plus `radiatorDirection === 'exhaust'`).
  - Drive per-bank rotor angular velocity from live `thermalMetrics.rpms`, with `0 RPM` (GPU Zero RPM, stalled-fan faults, idle PSU Zero RPM) holding completely still, `paused` or `prefers-reduced-motion: reduce` freezing rotor motion, and continuous animation even when Smoke and Schematic Arrows are toggled off.
  - Generate deterministic procedural 2D Canvas PBR textures (`map`, `roughnessMap`, `bumpMap`, `alphaMap`) plus a procedural studio equirectangular `PMREMGenerator` environment map so dark realistic components separate crisply from the `#050505` backdrop and reflect metal/acrylic highlights authentically.
  - Replace coarse strip-quad `meshPanel` bars with recessed frames + fine alpha-cutout perforated steel mesh and semi-translucent nylon dust filter weave so interior hardware, spinning fans, and CFD smoke remain legible through closed panels.
  - Keep **Thermal (`Heat`) view**, **X-Ray (`Z`) mode**, **Compare Profiles (`vsMode`)** synchronized dual viewports, **CFD volumetric smoke**, **3D field slices**, and **`vitest` Node unit tests** (`thermalView.test.ts`) working seamlessly.
- **Non-Goals:**
  - Do not change CFD fluid/thermal physics, fan curves, benchmark scoring, or profile JSON files.
  - Do not bundle external binary `.glb` / `.png` texture assets over the network or bloat the repo.
  - Do not alter the standalone legacy static file `layout.html` outside `src/`.
- **Anti-Goals:**
  - Do not let dark realistic albedo crush chassis/GPU silhouettes into the `#050505` UI background (studio rim lights, subtle floor/desk contrast, and material speculars must keep edges sharp).
  - Do not allow Two-Viewport Compare (`vsMode`) to fail with cross-context WebGL errors by sharing GPU `WebGLTexture` instances across two `WebGLRenderer`s.
  - Do not allow high fan RPMs (up to `3,000 RPM`) to suffer stroboscopic wagon-wheel backward aliasing at 35–60 FPS.
  - Do not import browser DOM / WebGL / `three` runtime classes into [caseGeometry.ts](src/lib/caseGeometry.ts) or [thermalView.ts](src/lib/physics/thermalView.ts) in a way that breaks Node `vitest` tests.

## Constraints

- **Node `vitest` test environment:** [vitest.config.ts](vitest.config.ts) runs with `environment: 'node'`. `buildCaseGeometry()`, `getSharedCaseMeshData()`, and `writeThermalColors()` must remain pure TypeScript/numeric routines with zero DOM (`document`/`HTMLCanvasElement`/`window`) requirements.
- **Existing `MeshGroup` & `thermalView` contract:** [thermalView.test.ts](src/lib/physics/thermalView.test.ts) expects `geom.groups`, `geom.obj.<part>.min/max`, `g.vertices` (6-float stride `[x, y, z, r, g, b]` when tested directly), `computeGroupShades(groups)`, `getSharedCaseMeshData(...)`, and `writeThermalColors(...)` to produce finite `[0..1]` RGBs and exact bounds for horizontal and vertical AeroDeck layouts.
- **Synchronized Camera & 2D Canvas Overlay:** `FanControlWorkbench.tsx` shares a single `cameraRef` (`target`, `yaw`, `pitch`, `dist`, `ortho`, `xray`) between Profile A and Profile B viewports, and `AirflowViewport.tsx` draws `ovCanvas` 2D overlays (temperature probe crosshair, schematic flow arrows, selected bounding box) using `projectPoint()`. Three.js camera projection/view matrices must match `makeBasis()` 1:1 so 3D meshes and 2D overlays never drift by even a pixel.
- **Dual WebGL Contexts in Compare Mode:** In `vsMode`, two `AirflowViewport` instances run side by side on separate `<canvas>` elements (two distinct WebGL contexts). Offscreen `HTMLCanvasElement` texture images may be generated once and cached globally, but each `AirflowViewport` instance must construct and dispose its own Three.js `CanvasTexture`, `DataTexture`, `PMREM` environment texture, `Material`, `BufferGeometry`, and `WebGLRenderer`.

## Approaches Considered

1. **Custom WebGL1 + Procedural Canvas Texture Atlas (No Three.js):** Keep the hand-rolled WebGL1 shaders in `AirflowViewport.tsx`, add UV/material attributes, and upload a procedural Canvas texture atlas with per-rotor uniform matrices. *Tradeoff:* Zero new package dependencies, but building PBR roughness/metalness, normal/bump mapping, PMREM reflections, double-sided alpha-cutout sorting, and raycasting in raw WebGL1 duplicates standard scene-graph infrastructure.
2. **Pure Fragment-Shader Procedural Patterns (No Texture Atlas):** Compute wood, PCB lines, mesh holes, and brushed metal purely in GLSL math. *Tradeoff:* Cannot easily express crisp hardware markings (motherboard traces/slots/silkscreen, fan hub badges, PSU spec markings, braided weaves) and incurs heavy per-pixel noise overhead alongside `FS_SMOKE` curl-noise.
3. **Three.js + Procedural Canvas PBR Texture Atlas & Split Rotor Assemblies *(Picked by user)*:** Install `three` (`+ @types/three`), keep pure geometry/rotor separation in `caseGeometry.ts`, generate deterministic offscreen Canvas PBR maps (`map`, `roughnessMap`, `bumpMap`, `alphaMap`) + procedural studio PMREM environment, render static hardware + spinning rotors + CFD slice + volumetric smoke inside a single Three.js `WebGLRenderer` per viewport, and keep `cameraRef` / `ovCanvas` / `gzCanvas` synchronized. *Tradeoff:* Adds `three` to `package.json` and requires careful matrix parity with `makeBasis()`, but delivers authentic PBR materials, crisp hardware details, clean rotor transforms, and unified depth-buffer compositing with smoke and slices.

## Architecture & Design

### 1. Geometry, UVs, Material Slots & Split Fan Rotors (`src/lib/caseGeometry.ts`)

- **Preserve & Extend `MeshGroup`:**
  - Keep `vertices: number[]` (`x, y, z, r, g, b`) and `min` / `max` bounds intact for backward compatibility with `thermalView.ts` and `thermalView.test.ts`.
  - Add parallel geometry metadata on `MeshGroup` (or a sibling `uvs: number[]` + `materialSpans: Array<{ material: MaterialKey; startVert: number; count: number }>`):
    - `uvs`: 2 floats per vertex generated deterministically in local part/face coordinates (millimeter-scaled planar/cylindrical mapping for boxes, tubes, and blades so brick/grid/weave scale is physically consistent across parts without stretching!).
    - `materialSpans`: contiguous triangle-vertex runs tagged with a semantic `MaterialKey` (e.g., `chassisAnodized`, `chassisAccent`, `steelMesh`, `dustFilter`, `temperedGlass`, `pcbDark`, `heatsinkBrushed`, `copperHeatpipe`, `gpuShroud`, `pumpCap`, `braidedHose`, `braidedCable`, `velcroStrap`, `fanShroud`, `psuBody`, `psuLabel`, `dimmBody`, `dimmDiffuser`, `ssdHeatsink`, `deskWalnut`, `roomSlate`).
- **Fan Rotor Separation (`FanRotorSpec[]`):**
  - `buildCaseGeometry()` returns `rotors: FanRotorSpec[]` alongside `groups`, `obj`, `flows`, `air`.
  - Each `FanRotorSpec` includes:
    - `id: string` (e.g., `side-0`, `gpu-1`, `aerodeck-2`)
    - `partId: 'side' | 'top' | 'bottom' | 'aerodeck' | 'gpu' | 'psu'`
    - `bank: 'radiator' | 'top' | 'bottom' | 'aerodeck' | 'gpu' | 'psu'`
    - `center: Vec3` (already transformed via `RADIATOR_X_SHIFT_MM` / `PSU_X_SHIFT_MM` / `toVerticalCoords` when in `verticalAerodeck` mode)
    - `axis: Vec3` (unit spin vector in final scene coordinates: e.g., `[0, 0, 1]` for horizontal radiator, `[0, 1, 0]` for horizontal top/bottom/GPU, `[1, 0, 0]` for horizontal PSU & AeroDeck; mapped via `toVerticalCoords` direction delta for rotated vertical parts)
    - `spinSign: 1 | -1` (accounts for intake vs exhaust orientation on `side`, Gigabyte WINDFORCE alternating center fan `[1, -1, 1]` on `gpu`, and reverse-blade `bottom` fans)
    - `radiusMm: number`
    - `hubVertices: number[]`, `hubUvs: number[]`, `bladeVertices: number[]`, `bladeUvs: number[]`, `hubMaterial: MaterialKey`, `bladeMaterial: MaterialKey` (centered around `[0, 0, 0]` along local `+Y` spin axis, oriented at render time by quaternion aligning local `+Y` to `rotor.axis`).
  - **Realistic 3D Fan Geometry Upgrade:**
    - Static shroud in `fan()` gets beveled octagonal/circular inner airflow ring, corner anti-vibration rubber pad accents, and thin rear stator struts connecting the outer ring to the motor frame.
    - Rotor hub gets a beveled cylinder + center metallic/badge cap (`Corsair`, `ARCTIC`, `Lian Li`, `GIGABYTE`-style minimalist geometric hub texture without trademark issues or crisp ring markings).
    - Blades upgrade from flat 2D polygons to multi-segment twisted/swept 3D cambered blades (distinct blade profiles: 9 swept blades for RS120 / WINDFORCE / PSU; 5–7 wide high-static-pressure blades for ARCTIC P12 Pro / Reverse with inverted pitch for `bottom` reverse-flow fans; 9 shallow-pitch slim blades for B4 stock slim `top` fans).
  - Update `g.min` / `g.max` on the parent `MeshGroup` to also encompass its static + rotor bounding extents so `focusPart()` and selection boxes remain exact.
- **Realistic Geometry & Texture Detail Enhancements per Hardware Group:**
  - `meshPanel`: Instead of hundreds of flat grid strips, emit a crisp perimeter bevel frame + a single quad with millimeter-scaled UVs assigned to `steelMesh` (for `shell`, `sideMesh`, `frame` deck vents) or `dustFilter` (for `sideFilter`, `floor`, AeroDeck PVC filter).
  - `board`: Dark matte X870M PCB with VRM/chipset brushed gunmetal heatsinks, metallic CPU retention bracket, PCIe armored x16 slot, 4 DIMM slots, capacitor rows, and detailed PCB canvas texture (copper trace buses, mounting holes, silkscreen headers).
  - `gpu`: Multi-tone dark matte Gigabyte Gaming OC shroud, brushed gunmetal backplate with open Screen Cooling flow-through aperture revealing dense transverse aluminum fin stack (`heatsinkBrushed` + fin texture) and visible copper heatpipes (`copperHeatpipe`), dual 8-pin headers, and stamped stainless rear I/O bracket.
  - `pump` & `side`: Matte dark Nautilus block with glossy/frosted acrylic center cap + subtle cool-white radial ring detail, rotary metallic `-X` fittings, higher-segment S-fold tubes (`14` radial segments) with woven `braidedHose` sleeve UVs, and radiator core with dense 20-FPI louvered aluminum fin texture inside dark anodized end tanks.
  - `psu` & `cables`: Matte powder-coated SP850 V2 SFX body, top/side brushed nameplate texture, perforated top exhaust grille over the 92 mm rotor, modular sockets, and individually textured `braidedCable` harnesses + woven `velcroStrap`.
  - `desk` & `roomFloor`: Dark architectural walnut/charcoal desk surface (subtle warm wood grain & satin sheen so the black chassis sits grounded with natural contact contrast) and subtle matte dark slate room floor fading into `#050505`.

### 2. Procedural Canvas PBR Texture & Studio Environment Library (`src/lib/render3d/proceduralMaterials.ts`)

- **Offscreen Canvas Atlas / Tileable PBR Textures (Browser-only):**
  - Generate crisp, deterministic (seeded PRNG, no `Math.random()`) tileable offscreen `<canvas>` surfaces (`256×256` to `512×512`) once per browser session, cached at module level as plain `HTMLCanvasElement` pairs (`albedo`, `roughness`, `bump`, optional `alpha`):
    1. **Anodized Brushed Metal / Chassis Powder-Coat** (`chassisAnodized`, `chassisAccent`): fine micro-bead powder coat & directional aluminum grain (`roughness: 0.42–0.58`, `metalness: 0.55–0.75`).
    2. **Perforated Steel Mesh (`steelMesh`)**: high-DPI staggered circular hole pattern (`alphaMap` + `alphaTest: 0.45` + raised stamping `bumpMap` + metallic rim specular) with `DoubleSide` so interior fans and smoke shine directly through case panels!
    3. **Magnetic Nylon Dust Filter (`dustFilter`)**: fine woven crosshatch mesh (`alphaMap` + subtle matte nylon shading, semi-transparent weave) clearly visually distinct from the stamped steel mesh underneath.
    4. **Motherboard PCB (`pcbDark`)**: dedicated `512×512` procedural layout texture matching the mATX board coordinates (diagonal differential trace pairs, VRM choke/cap silkscreen, memory channel bus lines, M.2 Silkscreen, dark solder-mask sheen).
    5. **Heatsink Fins & Radiator Core (`heatsinkBrushed`, `radiatorCore`)**: dense vertical micro-fin stripes (`bumpMap` + `roughnessMap`) giving convincing 20-FPI radiator and GPU fin-stack depth without millions of triangles.
    6. **Braided Nylon Sleeves (`braidedHose`, `braidedCable`)**: crisp 45° herringbone paracord weave (`map` + `bumpMap` + `roughnessMap`) mapped along tube arc length & circumference.
    7. **Fan Hub Cap (`fanHub`) & Matte Fan Blade (`fanBlade`)**: concentric spun-aluminum / matte PBT plastic micro-grain with crisp radial hub ring & subtle center emblem.
    8. **Desk Walnut / Matte Pad (`deskWalnut`) & Room Slate (`roomSlate`)**: organic muted dark walnut grain (`#261e19`–`#342922`, satin `roughness: 0.62`) + dark architectural concrete/tile (`#15181c`) with smooth radial distance fog/fade matching the existing far-distance vignette.
- **Procedural Studio Environment Map:**
  - Generate an equirectangular studio softbox canvas (`512×256`) with crisp top lightbars, soft cool-neutral side fill panels, and dark floor bounce; feed it through `THREE.PMREMGenerator` once per `WebGLRenderer` and assign `scene.environment` (`environmentIntensity ~0.85`). This ensures dark anodized steel, copper heatpipes, brushed aluminum, and acrylic pump caps look genuinely 3D and metallic rather than black blobs.
- **Material Factory per Renderer Instance:**
  - `createViewportMaterials(renderer)` builds `THREE.CanvasTexture` instances (with `SRGBColorSpace` for albedo maps, linear space for bump/roughness/alpha, `anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())`, `RepeatWrapping` on tileable UVs) and disposes every texture & material cleanly on unmount.
  - Also pre-builds **Thermal View** material variants (`vertexColors: true`, desaturated light-gray detail/bump/roughness so `writeThermalColors` temperatures stay accurate and legible) and applies **X-Ray** overrides cleanly (`transparent: true`, `opacity: selected ? 0.56 : 0.22`, `depthWrite: false`).

### 3. Three.js Viewport, Camera Parity, Smoke, Slice & Picking (`src/components/AirflowViewport.tsx`)

- **Renderer & Tone Mapping:**
  - Mount `new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true, powerPreference: 'high-performance' })` with `outputColorSpace = THREE.SRGBColorSpace`, `toneMapping = THREE.ACESFilmicToneMapping`, `toneMappingExposure = 1.15`, `setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))`, `setSize(rect.width, rect.height, false)`.
  - Lighting rig:
    - `scene.environment` (studio softbox PMREM)
    - `HemisphereLight(0xdce6f2, 0x1e242b, 0.55)`
    - Key `DirectionalLight(0xfff8f0, 1.55)` from upper-front-right
    - Cool rim `DirectionalLight(0xc2d8ff, 0.95)` from rear-left (separates dark hardware edges cleanly from `#050505`)
    - Subtle interior `PointLight(0xeef4ff, 0.55, 500, 1.2)` placed gently near case center so internal GPU fins, RAM, SSD, and motherboard traces stay crisp through perforated panels.
- **Exact Camera Sync (`cameraRef` + `makeBasis()`):**
  - Keep `cameraRef` and `makeBasis(cam, w, h)` as the single source of truth for pointer orbit/pan/zoom, `Numpad` presets, `gizmo` clicks, `applyPreset`, `focusPart`, and `ovCanvas` 2D overlays.
  - Sync both `THREE.PerspectiveCamera` and `THREE.OrthographicCamera` directly from `makeBasis()` (computing vertical FOV `2 * atan(tanHalfFov)` for perspective, `halfH * aspect` / `halfH` bounds for ortho, near/far matching `8..4500` / `-4000..4000`, `position = eye`, `up = up`, `lookAt(target)`), calling `updateMatrixWorld(true)`.
  - Verify mathematically (and with an automated unit check!) that `camera.projectionMatrix * camera.matrixWorldInverse` matches `makeBasis().mvp` so `projectPoint()` in `ovCanvas` aligns with Three.js meshes down to sub-pixel accuracy.
- **Static Hardware & Rotor Scene Graph:**
  - Static parts: Group by `partId` (`THREE.Group`), containing sub-meshes split by `MaterialKey` so each sub-mesh uses its exact PBR `MeshStandardMaterial` (or `MeshPhysicalMaterial` for `temperedGlass` / `pumpCap`), with `userData.partId = g.id`.
  - Rotors: Each `FanRotorSpec` becomes a `THREE.Group` positioned at `rotor.center`, oriented so local `+Y` aligns with `rotor.axis`, containing a `hubMesh` and `bladeMesh`, tagged with `userData.partId = rotor.partId` and `userData.bank = rotor.bank`.
  - Visibility: Respect `st.visibleParts[partId]` on both static part groups and rotor groups, and respect `basis.eye[1] >= level` for `desk` and `roomFloor` (matching current floor culling when looking up from underneath!).
- **Live RPM Fan Rotation Loop:**
  - Track per-bank cumulative phase angles `rotorAngles: Record<string, number>` in `AirflowViewport`.
  - On each frame (`dt = Math.min(frameElapsed, 0.05)`):
    - Read `rpms = st.thermalMetrics?.rpms`.
    - Map bank → RPM (`radiator`, `top`, `bottom`, `aerodeck`, `gpu`, `psu`).
    - Convert `rpm` to aliasing-safe visual angular velocity `omega`:
      - `rpm <= 1` → `0 rad/s` (completely stopped during GPU Zero RPM or fan stall faults).
      - `rpm > 1` → `omega = Math.min(2.6, Math.max(0.25, (rpm / 1200) * 1.1)) * Math.PI * 2` (`~1.57..16.3 rad/s`, monotonic with RPM so `500 RPM` vs `1,500 RPM` vs `3,000 RPM` show obvious speed differences without stroboscopic backward rotation at 35–60 FPS!).
    - When `!st.paused && !reducedMotion.matches`, advance each bank's angle by `omega * dt` and update `rotorPivot.rotation.y = angle * rotor.spinSign` (since the rotor pivot aligns local `+Y` to `rotor.axis`).
  - Update the `frame()` idle-skip check: keep rendering when any visible fan bank has `rpm > 1` and `!st.paused && !reducedMotion.matches` (at smooth ~60 FPS / `minFrameGap = 15 ms` while rotating or interacting; 0 FPS sleep when paused / all fans 0 RPM / smoke & arrows inactive).
- **Thermal View (`Heat`), Slice Plane & Volumetric Smoke Inside Three.js:**
  - **Thermal View (`Heat`):** When `st.thermalView && st.smokeField && st.thermalMetrics`, run `writeThermalColors` into a per-part vertex `color` `BufferAttribute` on static meshes (`needsUpdate = true`) and update each rotor's cloned/shared thermal material color via `resolvePartTemperature(rotor.partId, ...rotor.center, ...)` mapped through `COMPONENT_TEMP_LUT`.
  - **Slice Overlay (`sliceOverlay`):** Maintain a `THREE.Mesh` quad whose vertex positions come from `sliceQuadCoords(axis, fraction, activeLayout)` and `THREE.DataTexture` updated only when `st.sliceOverlay.texture` changes (`flipY = false`, `RGBAFormat`, `LinearFilter`, `needsUpdate = true`).
  - **Volumetric Smoke (`VS_SMOKE` / `FS_SMOKE`):** Keep the exact custom GLSL curl-noise volumetric smoke shader wrapped in `THREE.ShaderMaterial` (`transparent: true`, `depthWrite: false`, `side: THREE.DoubleSide`, `uniforms: { uRight, uUp, uTableY }`) attached to a `THREE.Mesh` with dynamic `BufferGeometry` (`pos`, `aCorner`, `aVel`, `aColor`, `aMeta`) and depth-sorted `index` (`drawRange.count = activeCount * 6`), toggling `smokeMaterial.depthTest = !cam.xray`. Note: because Three.js `ShaderMaterial` provides `projectionMatrix`, `modelViewMatrix`, and `position` automatically, rename `aPos` → `position` and use `projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0)` inside `VS_SMOKE`!
- **Raycasting (`pickPart`) & Disposal:**
  - Replace manual ray-triangle loop with `THREE.Raycaster` over visible static + rotor meshes (excluding `desk`, `roomFloor`, smoke, and slice), reading normalized device coords `(sx / w) * 2 - 1` and `1 - (sy / h) * 2` against the active Three.js camera, returning `hit[0].object.userData.partId ?? null`.
  - Properly dispose all Three.js geometries, materials, textures, PMREM target/env, and `WebGLRenderer` in `useEffect` cleanup.

### 4. What's Left to the Builder

- Exact tuning of procedural canvas texture pixel patterns, roughness/metalness values, tone-mapping exposure, and light intensities so every component (including white/silver accents vs matte black shroud/chassis) looks sharp in both Assembled and Interior views.
- Exact airfoil curve points for the 3D swept blades and whether to pre-merge rotor `hub` + `blade` sub-meshes under one `THREE.Group` per fan.
- Confirming `three` version compatibility with Next.js 16 Turbopack + TypeScript 7 (`tsc --noEmit`).

### 5. Verification Plan

- **Unit tests:** Run existing `vitest run` suite (`src/lib/physics/thermalView.test.ts` and all physics/profile tests) plus new unit tests verifying:
  - `buildCaseGeometry()` splits rotors cleanly across all banks in both `horizontal` (12 rotors: 3 side, 2 top, 3 bottom, 3 GPU, 1 PSU) and `verticalAerodeck` (15 rotors with `hasBottomFans = true`, 12 with `hasBottomFans = false`), with valid unit spin axes and local UVs.
  - `rotorAngularVelocityRadPerSec(rpm)` returns `0` for `rpm <= 0`, increases monotonically with `rpm`, and stays below aliasing threshold.
  - Three.js camera projection/view matrix sync matches `makeBasis().mvp` within floating-point tolerance (`< 1e-4`).
- **Typecheck & Build:** Run `npm run typecheck` and `npm run build` in `source/` to confirm zero TypeScript or Next.js bundler errors.
- **Live Browser Verification:** Start the dev server (`npm run dev` or production preview), visually inspect the 3D viewport in a browser across:
  - Horizontal & Vertical AeroDeck (`2.0.0-aerodeck`) layouts
  - Idle (`GPU Zero RPM` stopped vs spinning chassis fans) and Gaming/Stress loads (visibly faster spin)
  - `Open Case` / closed mesh panels (verifying transparency through perforated mesh/filter)
  - `Heat` (Thermal View), `X-Ray`, `Ortho`, `Slice`, `Smoke`, `Compare profiles` (`vsMode` dual renderers), and part click picking!
