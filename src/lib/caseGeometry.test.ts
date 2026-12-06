import { describe, expect, it } from 'vitest';
import {
  AERODECK_DEPTH_MM,
  VERTICAL_CASE_DEPTH_MM,
  VERTICAL_DESK_GAP_MM,
  VERTICAL_STAND_HEIGHT_MM,
  VERTICAL_TABLE_Y_MM,
  buildCaseGeometry,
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
});
