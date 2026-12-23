import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { MaterialKey } from '@/lib/caseGeometry';
import {
  applyXrayToMaterialEntries,
  buildProceduralTexturePixels,
  createTrackedMaterialEntry,
  getMaterialParams,
} from './proceduralMaterials';

describe('proceduralMaterials deterministic textures and X-Ray tracking', () => {
  it('generates deterministic, high-contrast RGBA buffers for steel mesh perforations, dust filter, PCB, hoses, and wood desk', () => {
    const meshA = buildProceduralTexturePixels('steelMesh', 128, 128);
    const meshB = buildProceduralTexturePixels('steelMesh', 128, 128);
    expect(meshA.albedo).toHaveLength(128 * 128 * 4);
    expect(meshA.albedo).toEqual(meshB.albedo);
    expect(meshA.alpha).toEqual(meshB.alpha);

    // Steel mesh must have perforated hole pixels (alpha === 0) and stamped metal pixels (alpha === 255)
    let holes = 0;
    let solid = 0;
    for (let i = 3; i < meshA.alpha.length; i += 4) {
      if (meshA.alpha[i] === 0) holes++;
      else if (meshA.alpha[i] === 255) solid++;
    }
    expect(holes).toBeGreaterThan(1000);
    expect(solid).toBeGreaterThan(1000);

    const filter = buildProceduralTexturePixels('dustFilter', 128, 128);
    let minAlpha = 255;
    let maxAlpha = 0;
    for (let i = 3; i < filter.alpha.length; i += 4) {
      minAlpha = Math.min(minAlpha, filter.alpha[i]);
      maxAlpha = Math.max(maxAlpha, filter.alpha[i]);
    }
    expect(maxAlpha - minAlpha).toBeGreaterThan(60);

    const keys: MaterialKey[] = [
      'pcbDark',
      'radiatorCore',
      'braidedHose',
      'braidedCable',
      'ioCableJacket',
      'fanHub',
      'fanBlade',
      'psuLabel',
      'pumpCap',
      'deskWalnut',
      'walnutWood',
      'roomSlate',
      'copperHeatpipe',
    ];
    for (const key of keys) {
      const maps = buildProceduralTexturePixels(key, 128, 128);
      expect(maps.albedo).toHaveLength(128 * 128 * 4);
      expect(maps.roughness).toHaveLength(128 * 128 * 4);
      expect(maps.bump).toHaveLength(128 * 128 * 4);
      let minLum = 255;
      let maxLum = 0;
      for (let i = 0; i < maps.albedo.length; i += 4) {
        const lum = Math.round(0.299 * maps.albedo[i] + 0.587 * maps.albedo[i + 1] + 0.114 * maps.albedo[i + 2]);
        minLum = Math.min(minLum, lum);
        maxLum = Math.max(maxLum, lum);
      }
      expect(maxLum - minLum).toBeGreaterThanOrEqual(10);
    }
  });

  it('tracks native opacity/transparency per part and toggles X-Ray without leaking across parts', () => {
    const gpuMat = new THREE.MeshStandardMaterial({ transparent: false, opacity: 1, depthWrite: true });
    const filterMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.72, depthWrite: false });
    const entries = [
      createTrackedMaterialEntry('gpu', gpuMat),
      createTrackedMaterialEntry('sideFilter', filterMat),
    ];

    applyXrayToMaterialEntries(entries, true, 'gpu');
    expect(gpuMat.transparent).toBe(true);
    expect(gpuMat.opacity).toBeCloseTo(0.62, 3);
    expect(gpuMat.depthWrite).toBe(false);
    expect(gpuMat.emissive.getHex()).toBeGreaterThan(0);
    expect(filterMat.transparent).toBe(true);
    expect(filterMat.opacity).toBeCloseTo(0.28, 3);
    expect(filterMat.depthWrite).toBe(false);
    expect(filterMat.emissive.getHex()).toBeGreaterThan(0);
    expect(gpuMat.emissiveIntensity).toBeGreaterThan(filterMat.emissiveIntensity);

    // Exiting X-Ray restores each material's native transparency, depthWrite & emissive
    applyXrayToMaterialEntries(entries, false, 'gpu');
    expect(gpuMat.transparent).toBe(false);
    expect(gpuMat.opacity).toBe(1);
    expect(gpuMat.depthWrite).toBe(true);
    expect(gpuMat.emissive.getHex()).toBe(0);
    expect(gpuMat.emissiveIntensity).toBe(1);
    expect(filterMat.transparent).toBe(true);
    expect(filterMat.opacity).toBeCloseTo(0.72, 3);
    expect(filterMat.depthWrite).toBe(false);
    expect(filterMat.emissive.getHex()).toBe(0);
    expect(filterMat.emissiveIntensity).toBe(1);

    gpuMat.dispose();
    filterMat.dispose();
  });

  it('marks thin/inverted-axis surfaces like fanShroud, fanBlade, steelMesh, and dustFilter as DoubleSide', () => {
    expect(getMaterialParams('fanShroud').side).toBe(THREE.DoubleSide);
    expect(getMaterialParams('fanBlade').side).toBe(THREE.DoubleSide);
    expect(getMaterialParams('steelMesh').side).toBe(THREE.DoubleSide);
    expect(getMaterialParams('dustFilter').side).toBe(THREE.DoubleSide);
  });

  it('generates warm textured solid-walnut grain for AeroDeck wood slats distinct from deskWalnut', () => {
    const slat = buildProceduralTexturePixels('walnutWood', 128, 128);
    const desk = buildProceduralTexturePixels('deskWalnut', 128, 128);
    let slatRedSum = 0;
    let slatBlueSum = 0;
    let deskRedSum = 0;
    const pixels = 128 * 128;
    for (let i = 0; i < slat.albedo.length; i += 4) {
      slatRedSum += slat.albedo[i];
      slatBlueSum += slat.albedo[i + 2];
      deskRedSum += desk.albedo[i];
    }
    expect(slatRedSum / pixels).toBeGreaterThan(slatBlueSum / pixels + 35);
    expect(slatRedSum / pixels).toBeGreaterThan(deskRedSum / pixels + 45);
    expect(getMaterialParams('walnutWood').metalness).toBeLessThan(0.15);
    expect(getMaterialParams('ioCableJacket').metalness).toBeLessThan(0.2);
  });
});
