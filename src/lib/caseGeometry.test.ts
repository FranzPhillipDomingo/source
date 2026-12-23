import { describe, expect, it } from 'vitest';
import {
  AERODECK_DEPTH_MM,
  VERTICAL_CASE_DEPTH_MM,
  VERTICAL_DESK_GAP_MM,
  VERTICAL_STAND_HEIGHT_MM,
  VERTICAL_TABLE_Y_MM,
  buildCaseGeometry,
  getCaseSpecs,
} from './caseGeometry';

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
    const vertTopIntake = buildCaseGeometry('verticalAerodeck', true, 'intake', 'intake');
    const vertRadExhaustTopIntake = buildCaseGeometry('verticalAerodeck', true, 'exhaust', 'intake');
    const vertTopExhaustSign = vertFull.rotors.find((r) => r.bank === 'top')!.spinSign;
    const vertTopIntakeSign = vertTopIntake.rotors.find((r) => r.bank === 'top')!.spinSign;
    const vertRadIntakeSign = vertFull.rotors.find((r) => r.bank === 'radiator')!.spinSign;
    expect(vertTopIntakeSign).toBe(-vertTopExhaustSign);
    expect(vertRadExhaustTopIntake.rotors.find((r) => r.bank === 'top')!.spinSign).toBe(-vertTopExhaustSign);
    expect(vertRadExhaustTopIntake.rotors.find((r) => r.bank === 'radiator')!.spinSign).toBe(-vertRadIntakeSign);
    expect(vertRadExhaustTopIntake.obj.sideFilter).toBeUndefined();
    const exTopArrow = vertFull.air.top.paths[0].p;
    const inTopArrow = vertTopIntake.air.top.paths[0].p;
    const bothTopArrow = vertRadExhaustTopIntake.air.top.paths[0].p;
    const bothSideArrow = vertRadExhaustTopIntake.air.side.paths[0].p;
    expect(exTopArrow[exTopArrow.length - 1][0]).toBeLessThan(exTopArrow[0][0]);
    expect(inTopArrow[inTopArrow.length - 1][0]).toBeGreaterThan(inTopArrow[0][0]);
    expect(bothTopArrow[bothTopArrow.length - 1][0]).toBeGreaterThan(bothTopArrow[0][0]);
    expect(bothSideArrow[bothSideArrow.length - 1][2]).toBeGreaterThan(bothSideArrow[0][2]);

    const specsBoth = getCaseSpecs('verticalAerodeck', true, undefined, 'exhaust', 'intake');
    expect(specsBoth.components.some((c) => c.id === 'sideFilter')).toBe(false);
    expect(specsBoth.reasoning.find((r) => r.id === 'r-side')?.fix).toContain('back slim intake');
    expect(specsBoth.reasoning.find((r) => r.id === 'r-back-slim')?.flow).toContain('side radiator exhaust');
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

    // Check vertical mode transformed axes for PSU (+Y) and AeroDeck (+X)
    const vertPsuAxis = vertFull.rotors.find((r) => r.bank === 'psu')!.axis;
    expect(vertPsuAxis[1]).toBeCloseTo(1, 5);
    const vertAdAxis = vertFull.rotors.find((r) => r.bank === 'aerodeck')!.axis;
    expect(vertAdAxis[0]).toBeCloseTo(1, 5);
  });

  it('orients psuLabel outward (-X) and all GPU Screen Cooling backplate gussets upward (+Y)', () => {
    const geom = buildCaseGeometry('horizontal', true, 'intake');
    const psu = geom.obj.psu;
    const labelSpan = psu.materialSpans.find((s) => s.material === 'psuLabel');
    expect(labelSpan).toBeDefined();
    for (let v = labelSpan!.startVert; v < labelSpan!.startVert + labelSpan!.count; v += 3) {
      const i = v * 6;
      const ax = psu.vertices[i + 6] - psu.vertices[i];
      const ay = psu.vertices[i + 7] - psu.vertices[i + 1];
      const az = psu.vertices[i + 8] - psu.vertices[i + 2];
      const bx = psu.vertices[i + 12] - psu.vertices[i];
      const by = psu.vertices[i + 13] - psu.vertices[i + 1];
      const bz = psu.vertices[i + 14] - psu.vertices[i + 2];
      const nx = ay * bz - az * by;
      const ny = az * bx - ax * bz;
      const nz = ax * by - ay * bx;
      const len = Math.hypot(nx, ny, nz);
      expect(nx / len).toBeLessThan(-0.99);
    }

    const gpu = geom.obj.gpu;
    let gussetTris = 0;
    for (let i = 0; i < gpu.vertices.length; i += 18) {
      const y0 = gpu.vertices[i + 1];
      const y1 = gpu.vertices[i + 7];
      const y2 = gpu.vertices[i + 13];
      if (Math.abs(y0 - 96) < 1e-4 && Math.abs(y1 - 96) < 1e-4 && Math.abs(y2 - 96) < 1e-4) {
        const ax = gpu.vertices[i + 6] - gpu.vertices[i];
        const ay = gpu.vertices[i + 7] - gpu.vertices[i + 1];
        const az = gpu.vertices[i + 8] - gpu.vertices[i + 2];
        const bx = gpu.vertices[i + 12] - gpu.vertices[i];
        const by = gpu.vertices[i + 13] - gpu.vertices[i + 1];
        const bz = gpu.vertices[i + 14] - gpu.vertices[i + 2];
        const ny = az * bx - ax * bz;
        const len = Math.hypot(ay * bz - az * by, ny, ax * by - ay * bx);
        expect(ny / len).toBeGreaterThan(0.99);
        gussetTris++;
      }
    }
    expect(gussetTris).toBeGreaterThanOrEqual(4);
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

  it('uses compact 22 mm vertical chassis feet flush with the tabletop and adds 13 walnut wood slats over front steelMesh on the AeroDeck', () => {
    expect(VERTICAL_DESK_GAP_MM).toBe(52);
    expect(VERTICAL_STAND_HEIGHT_MM).toBeLessThanOrEqual(24);
    expect(VERTICAL_TABLE_Y_MM).toBe(-VERTICAL_STAND_HEIGHT_MM);

    const geom = buildCaseGeometry('verticalAerodeck', true, 'intake');
    expect(geom.obj.case.min[1]).toBeCloseTo(VERTICAL_TABLE_Y_MM, 4);
    expect(geom.obj.desk.max[1]).toBeCloseTo(VERTICAL_TABLE_Y_MM + 0.05, 4);

    const aerodeck = geom.obj.aerodeck;
    expect(aerodeck.min[0]).toBeGreaterThanOrEqual(VERTICAL_CASE_DEPTH_MM);
    expect(aerodeck.min[1]).toBeCloseTo(12.38, 1);
    expect(aerodeck.max[1]).toBeCloseTo(400.2, 1);
    expect(aerodeck.max[0]).toBeGreaterThan(VERTICAL_CASE_DEPTH_MM + AERODECK_DEPTH_MM);

    const walnutVerts = aerodeck.materialSpans
      .filter((s) => s.material === 'walnutWood')
      .reduce((acc, s) => acc + s.count, 0);
    const meshVerts = aerodeck.materialSpans
      .filter((s) => s.material === 'steelMesh')
      .reduce((acc, s) => acc + s.count, 0);
    const filterVerts = aerodeck.materialSpans
      .filter((s) => s.material === 'dustFilter')
      .reduce((acc, s) => acc + s.count, 0);

    // 13 solid rectangular walnut slats * 36 vertices per box = 468 vertices
    expect(walnutVerts).toBe(13 * 36);
    expect(meshVerts).toBeGreaterThan(0);
    expect(filterVerts).toBeGreaterThan(0);
  });

  it('mounts the 120 mm louvered GPU deflector on the GPU-facing side of the upper inner-front fan without colliding with GPU', () => {
    const baseline = buildCaseGeometry('verticalAerodeck', true, 'intake', 'exhaust');
    const modded = buildCaseGeometry('verticalAerodeck', true, 'intake', 'exhaust', 'upperGpuLouver');

    expect(baseline.obj.bottom.min[0]).toBeGreaterThan(254);
    expect(modded.obj.bottom.min[0]).toBeLessThan(248);
    expect(modded.obj.bottom.min[0]).toBeGreaterThan(243);
    expect(modded.obj.bottom.vertices.length).toBeGreaterThan(baseline.obj.bottom.vertices.length + 200);

    // Upper slot schematic path deflects downward (-Y) toward the GPU instead of bypassing straight at Y=285
    const upperFlow = modded.air.bottom.paths[2].p;
    expect(upperFlow.at(-1)![1]).toBeLessThan(265);

    for (const g of modded.groups) {
      const vertCount = g.vertices.length / 6;
      expect(g.uvs).toHaveLength(vertCount * 2);
      expect(g.uvs.every((n) => Number.isFinite(n))).toBe(true);
      const covered = g.materialSpans.reduce((acc, s) => acc + s.count, 0);
      expect(covered).toBe(vertCount);
    }

    const specs = getCaseSpecs('verticalAerodeck', true, undefined, 'intake', 'exhaust', 'upperGpuLouver');
    expect(specs.components.find((c) => c.id === 'bottom')?.name).toContain('Louver');
    expect(specs.reasoning.find((r) => r.id === 'r-aerodeck')?.flow).toContain('louver');
  });

  it('adds 12 mm GPU-side spacers above the lower and middle P12 Pro Reverse fans without shifting fans or colliding with GPU', () => {
    const louverOnly = buildCaseGeometry('verticalAerodeck', true, 'intake', 'exhaust', 'upperGpuLouver');
    const withSpacers = buildCaseGeometry('verticalAerodeck', true, 'intake', 'exhaust', 'upperGpuLouver', true);

    // Spacers extend from fan outlet X=257 (yh=31) to X=245 (yh=43), 2 mm from GPU shroud (X=243), while fans stay at X=257..284
    expect(withSpacers.obj.bottom.min[0]).toBeCloseTo(245, 3);
    expect(withSpacers.obj.bottom.max[0]).toBeCloseTo(louverOnly.obj.bottom.max[0], 3);
    expect(withSpacers.obj.bottom.vertices.length).toBeGreaterThan(louverOnly.obj.bottom.vertices.length + 500);

    const botRotors = withSpacers.rotors.filter((r) => r.bank === 'bottom');
    expect(botRotors).toHaveLength(3);
    for (const r of botRotors) {
      expect(r.center[0]).toBeCloseTo(270.5, 3);
    }

    for (const g of withSpacers.groups) {
      const vertCount = g.vertices.length / 6;
      expect(g.uvs).toHaveLength(vertCount * 2);
      expect(g.uvs.every((n) => Number.isFinite(n))).toBe(true);
      const covered = g.materialSpans.reduce((acc, s) => acc + s.count, 0);
      expect(covered).toBe(vertCount);
    }

    const specs = getCaseSpecs('verticalAerodeck', true, undefined, 'intake', 'exhaust', 'upperGpuLouver', true);
    expect(specs.components.find((c) => c.id === 'bottom')?.name).toContain('Spacers');
    expect(specs.reasoning.find((r) => r.id === 'r-aerodeck')?.flow).toContain('spacer');
  });

  it('replaces RS120 references in getCaseSpecs when arcticP12ProPst is installed on radiator', async () => {
    const { readFanHardware } = await import('./fanHardware');
    const specs = getCaseSpecs('verticalAerodeck', true, readFanHardware({ radiator: 'arcticP12ProPst' }));
    expect(specs.components.find((c) => c.id === 'side')?.name).toContain('ARCTIC P12 Pro PST');
    expect(specs.components.find((c) => c.id === 'sideMesh')?.detail).toContain('ARCTIC P12 Pro PST');
    expect(specs.components.find((c) => c.id === 'ram')?.detail).toContain('ARCTIC P12 Pro PST');
    expect(specs.flows.find((f) => f.id === 'side')?.name).toContain('ARCTIC P12 Pro PST');
    expect(specs.reasoning.find((r) => r.id === 'r-side')?.title).toContain('ARCTIC P12 Pro PST');
    for (const item of [...specs.components, ...specs.flows]) {
      expect(item.name).not.toContain('RS120');
    }
  });

  it('models GPU-top cable pile and PSU-side USB/Audio cables with ioCableJacket and updated specs in both layouts', () => {
    for (const layout of ['horizontal', 'verticalAerodeck'] as const) {
      const geom = buildCaseGeometry(layout, true, 'intake', 'exhaust');
      const cables = geom.obj.cables;
      const vertCount = cables.vertices.length / 6;
      expect(cables.uvs).toHaveLength(vertCount * 2);
      expect(cables.uvs.every((n) => Number.isFinite(n))).toBe(true);
      expect(cables.materialSpans.reduce((acc, s) => acc + s.count, 0)).toBe(vertCount);
      expect(cables.materialSpans.some((s) => s.material === 'ioCableJacket')).toBe(true);

      let screenZoneVerts = 0;
      let psuSideVerts = 0;
      for (let i = 0; i < cables.vertices.length; i += 6) {
        const vx = cables.vertices[i];
        const vy = cables.vertices[i + 1];
        const vz = cables.vertices[i + 2];
        const [hx, hy, hz] = layout === 'verticalAerodeck' ? [vy, 288 - vx, vz] : [vx, vy, vz];
        if (hx >= 237 && hx <= 286 && hy >= 96 && hy <= 128 && hz >= 38 && hz <= 121) screenZoneVerts++;
        if (hx >= 295 && hx <= 325 && hy >= 110 && hy <= 265) psuSideVerts++;
      }
      expect(screenZoneVerts).toBeGreaterThan(200);
      expect(psuSideVerts).toBeGreaterThan(200);

      const specs = getCaseSpecs(layout);
      const cableSpec = specs.components.find((c) => c.id === 'cables');
      expect(cableSpec?.detail).toContain('USB');
      expect(cableSpec?.detail).toContain('Audio');
      expect(specs.reasoning.some((r) => r.id === 'r-cables')).toBe(true);
    }
  });
});
