import * as THREE from 'three';
import type { MaterialKey } from '@/lib/caseGeometry';

export interface ProceduralTextureBuffers {
  albedo: Uint8ClampedArray;
  roughness: Uint8ClampedArray;
  bump: Uint8ClampedArray;
  alpha: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface MaterialPair {
  normal: THREE.MeshStandardMaterial;
  thermal: THREE.MeshStandardMaterial;
}

export interface TrackedMaterialEntry {
  partId: string;
  material: THREE.MeshStandardMaterial;
  baseTransparent: boolean;
  baseOpacity: number;
  baseDepthWrite: boolean;
  baseEmissiveHex: number;
  baseEmissiveIntensity: number;
}

export interface ViewportMaterialSet {
  envMap: THREE.Texture;
  getPartMaterials: (
    partId: string,
    keys: readonly MaterialKey[],
  ) => { normal: THREE.MeshStandardMaterial[]; thermal: THREE.MeshStandardMaterial[] };
  createRotorMaterials: (
    rotorId: string,
    partId: string,
    hubKey: MaterialKey,
    bladeKey: MaterialKey,
  ) => { hub: MaterialPair; blade: MaterialPair };
  applyXray: (xray: boolean, selectedPart: string | null) => void;
  disposeGeometryMaterials: () => void;
  dispose: () => void;
}

function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function writeRgba(buf: Uint8ClampedArray, idx: number, r: number, g: number, b: number, a = 255): void {
  buf[idx] = clampByte(r);
  buf[idx + 1] = clampByte(g);
  buf[idx + 2] = clampByte(b);
  buf[idx + 3] = clampByte(a);
}

function writeGray(buf: Uint8ClampedArray, idx: number, v: number, a = 255): void {
  const b = clampByte(v);
  buf[idx] = b;
  buf[idx + 1] = b;
  buf[idx + 2] = b;
  buf[idx + 3] = clampByte(a);
}

const pixelCache = new Map<string, ProceduralTextureBuffers>();

/**
 * Generates deterministic RGBA pixel buffers for albedo, roughness, bump, and alpha maps.
 * Note: Three.js `alphaMap` reads the GREEN channel, so `writeGray` mirrors value into RGB as well as A.
 */
export function buildProceduralTexturePixels(
  kind: MaterialKey,
  width = kind === 'pcbDark' ? 512 : 256,
  height = kind === 'pcbDark' ? 512 : 256,
): ProceduralTextureBuffers {
  const cacheKey = `${kind}:${width}x${height}`;
  const cached = pixelCache.get(cacheKey);
  if (cached) return cached;

  const len = width * height * 4;
  const albedo = new Uint8ClampedArray(len);
  const roughness = new Uint8ClampedArray(len);
  const bump = new Uint8ClampedArray(len);
  const alpha = new Uint8ClampedArray(len);

  for (let py = 0; py < height; py++) {
    const v = (py + 0.5) / height;
    for (let px = 0; px < width; px++) {
      const u = (px + 0.5) / width;
      const idx = (py * width + px) * 4;
      const grain = (hash2d(px, py, 17) - 0.5) * 18;
      const fine = (hash2d(px >> 1, py >> 1, 53) - 0.5) * 14;

      switch (kind) {
        case 'steelMesh': {
          // Staggered hexagonal perforated stamped metal (~40% open circular holes)
          const cols = 16;
          const rows = 18;
          const gy = v * rows;
          const rowIdx = Math.floor(gy);
          const gx = u * cols + (rowIdx & 1 ? 0.5 : 0);
          const fu = gx - Math.floor(gx) - 0.5;
          const fv = gy - rowIdx - 0.5;
          const d = Math.hypot(fu, fv * 0.96);
          const rHole = 0.34;
          const rimW = 0.08;
          if (d < rHole) {
            writeRgba(albedo, idx, 18, 21, 25, 255);
            writeGray(roughness, idx, 140);
            writeGray(bump, idx, 20);
            writeGray(alpha, idx, 0, 0);
          } else if (d < rHole + rimW) {
            const t = (d - rHole) / rimW;
            const shade = 96 - t * 24 + grain * 0.35;
            writeRgba(albedo, idx, shade * 0.96, shade, shade * 1.06, 255);
            writeGray(roughness, idx, 90 + t * 25);
            writeGray(bump, idx, 225 - t * 60);
            writeGray(alpha, idx, 255, 255);
          } else {
            const base = 68 + grain * 0.4 + Math.sin(u * Math.PI * 16) * 2;
            writeRgba(albedo, idx, base * 0.94, base, base * 1.07, 255);
            writeGray(roughness, idx, 114 + grain * 0.5);
            writeGray(bump, idx, 145 + grain * 0.35);
            writeGray(alpha, idx, 255, 255);
          }
          break;
        }

        case 'dustFilter': {
          // Fine woven nylon crosshatch filter mesh
          const strands = 24;
          const wx = Math.abs(((u * strands) % 1) - 0.5);
          const wy = Math.abs(((v * strands) % 1) - 0.5);
          const onThread = wx < 0.16 || wy < 0.16;
          const crossOver = wx < 0.16 && wy < 0.16;
          if (onThread) {
            const shade = crossOver ? 56 : 42;
            writeRgba(albedo, idx, shade * 0.94, shade, shade * 1.08, 255);
            writeGray(roughness, idx, 188);
            writeGray(bump, idx, crossOver ? 225 : 170);
            writeGray(alpha, idx, crossOver ? 235 : 205, crossOver ? 235 : 205);
          } else {
            writeRgba(albedo, idx, 22, 26, 32, 255);
            writeGray(roughness, idx, 210);
            writeGray(bump, idx, 50);
            writeGray(alpha, idx, 28, 28);
          }
          break;
        }

        case 'pcbDark': {
          // Dark X870M PCB with copper differential trace buses, SMD arrays, mounting holes, silkscreen
          const weave = ((Math.sin(u * 180) * Math.sin(v * 180)) * 3) + grain * 0.25;
          let r = 32 + weave;
          let g = 40 + weave;
          let b = 42 + weave;
          let rough = 162;
          let bmp = 128 + weave * 2;

          // Diagonal and orthogonal PCB signal trace buses
          const busA = Math.abs(((u * 0.85 + v * 0.55) * 48) % 1 - 0.5);
          const busB = Math.abs(((u - v * 0.72 + 1) * 38) % 1 - 0.5);
          const inTraceZone =
            (u > 0.14 && u < 0.88 && v > 0.18 && v < 0.86) &&
            (Math.abs(u - 0.46) > 0.11 || Math.abs(v - 0.72) > 0.11);
          if (inTraceZone && (busA < 0.08 || (u > 0.56 && busB < 0.07))) {
            r += 24;
            g += 28;
            b += 24;
            rough = 96;
            bmp = 168;
          }

          // Silkscreen grid dividers and PCIe / M.2 outline markings
          const silkX = Math.abs(u - 0.13) < 0.004 || Math.abs(u - 0.62) < 0.003;
          const silkY = Math.abs(v - 0.34) < 0.003 || Math.abs(v - 0.52) < 0.003;
          if ((silkX && v > 0.08 && v < 0.92) || (silkY && u > 0.14 && u < 0.9)) {
            r = 148;
            g = 158;
            b = 168;
            rough = 185;
            bmp = 150;
          }

          // Gold/copper standoff mounting rings at corners & center
          for (const [mx, my] of [
            [0.05, 0.06], [0.52, 0.06], [0.95, 0.06],
            [0.05, 0.5], [0.52, 0.5], [0.95, 0.5],
            [0.05, 0.94], [0.52, 0.94], [0.95, 0.94],
          ]) {
            const md = Math.hypot(u - mx, v - my);
            if (md < 0.018 && md > 0.009) {
              r = 192;
              g = 158;
              b = 84;
              rough = 62;
              bmp = 195;
            } else if (md <= 0.009) {
              r = 14;
              g = 16;
              b = 18;
              bmp = 60;
            }
          }

          // Tiny SMD capacitor pad clusters
          const smdGrid = ((Math.floor(u * 64) + Math.floor(v * 64)) % 7 === 0) &&
            (u > 0.25 && u < 0.64 && v > 0.55 && v < 0.85);
          if (smdGrid && ((u * 64) % 1 > 0.32 && (u * 64) % 1 < 0.68) && ((v * 64) % 1 > 0.3 && (v * 64) % 1 < 0.7)) {
            r = 112;
            g = 96;
            b = 76;
            rough = 92;
            bmp = 205;
          }

          writeRgba(albedo, idx, r, g, b);
          writeGray(roughness, idx, rough);
          writeGray(bump, idx, bmp);
          writeGray(alpha, idx, 255);
          break;
        }


        case 'radiatorCore': {
          // 20-FPI louvered aluminum radiator core: coolant tubes + serpentine fin louvers
          const tubePhase = (v * 10) % 1;
          const isTube = tubePhase < 0.16;
          const finPhase = Math.sin(u * Math.PI * 64);
          if (isTube) {
            const shade = 52 + grain * 0.3;
            writeRgba(albedo, idx, shade, shade + 2, shade + 5);
            writeGray(roughness, idx, 126);
            writeGray(bump, idx, 180);
          } else {
            const louver = 64 + finPhase * 26 + grain * 0.25;
            writeRgba(albedo, idx, louver * 0.94, louver, louver * 1.05);
            writeGray(roughness, idx, 108 - finPhase * 25);
            writeGray(bump, idx, 128 + finPhase * 85);
          }
          writeGray(alpha, idx, 255);
          break;
        }


        case 'heatsinkBrushed': {
          const streak = (hash2d(px >> 3, py, 91) - 0.5) * 26 + (hash2d(px >> 1, py, 12) - 0.5) * 10;
          const base = 152 + streak;
          writeRgba(albedo, idx, base * 0.96, base, base * 1.05);
          writeGray(roughness, idx, 82 + streak * 0.6);
          writeGray(bump, idx, 128 + streak * 1.4);
          writeGray(alpha, idx, 255);
          break;
        }


        case 'copperHeatpipe': {
          const draw = (hash2d(px >> 3, py, 131) - 0.5) * 20;
          writeRgba(albedo, idx, 206 + draw, 126 + draw * 0.7, 78 + draw * 0.5);
          writeGray(roughness, idx, 64 + draw * 0.5);
          writeGray(bump, idx, 128 + draw * 1.2);
          writeGray(alpha, idx, 255);
          break;
        }


        case 'braidedHose':
        case 'braidedCable': {
          // 45° herringbone nylon paracord weave
          const freq = kind === 'braidedHose' ? 24 : 18;
          const s1 = Math.sin((u + v) * Math.PI * freq);
          const s2 = Math.sin((u - v) * Math.PI * freq);
          const weave = (Math.abs(s1) * 0.6 + Math.abs(s2) * 0.4);
          const base = (kind === 'braidedHose' ? 42 : 48) + weave * 32 + grain * 0.2;
          writeRgba(albedo, idx, base * 0.95, base, base * 1.06);
          writeGray(roughness, idx, 188 - weave * 38);
          writeGray(bump, idx, 70 + weave * 165);
          writeGray(alpha, idx, 255);
          break;
        }

        case 'ioCableJacket': {
          // Matte dark slate-blue/charcoal rubberized PVC jacket with subtle longitudinal extrusion sheen
          const sheen = Math.sin(u * Math.PI * 2) * 8 + Math.sin(v * Math.PI * 10) * 3;
          const base = 36 + sheen + grain * 0.25 + fine * 0.2;
          writeRgba(albedo, idx, base * 0.88, base * 0.94, base * 1.12);
          writeGray(roughness, idx, 158 - sheen * 1.4);
          writeGray(bump, idx, 128 + grain * 0.5 + sheen * 1.8);
          writeGray(alpha, idx, 255);
          break;
        }


        case 'fanHub': {
          // Concentric spun metallic ring + dark center cap + geometric center rotor cross
          const dx = u - 0.5;
          const dy = v - 0.5;
          const dist = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const spinGrain = Math.sin(ang * 24 + dist * 60) * 5;
          if (dist > 0.36 && dist < 0.44) {
            const ring = 172 + spinGrain;
            writeRgba(albedo, idx, ring * 0.95, ring, ring * 1.05);
            writeGray(roughness, idx, 76);
            writeGray(bump, idx, 190);
          } else if (dist > 0.14 && dist < 0.19) {
            const inner = 132 + spinGrain;
            writeRgba(albedo, idx, inner * 0.95, inner, inner * 1.05);
            writeGray(roughness, idx, 88);
            writeGray(bump, idx, 175);
          } else if (dist <= 0.14 && (Math.abs(dx) < 0.025 || Math.abs(dy) < 0.025)) {
            writeRgba(albedo, idx, 184, 194, 206);
            writeGray(roughness, idx, 80);
            writeGray(bump, idx, 185);
          } else {
            const cap = 48 + (dist < 0.36 ? 10 : 0) + spinGrain * 0.6 + grain * 0.3;
            writeRgba(albedo, idx, cap * 0.96, cap, cap * 1.06);
            writeGray(roughness, idx, 114);
            writeGray(bump, idx, 128 + spinGrain);
          }
          writeGray(alpha, idx, 255);
          break;
        }


        case 'fanBlade': {
          const streak = (hash2d(px >> 2, py, 211) - 0.5) * 14 + Math.sin(u * Math.PI * 10) * 4;
          const base = 54 + streak + grain * 0.35;
          writeRgba(albedo, idx, base * 0.95, base, base * 1.08);
          writeGray(roughness, idx, 118 + grain * 0.4);
          writeGray(bump, idx, 128 + streak * 1.4);
          writeGray(alpha, idx, 255);
          break;
        }


        case 'psuLabel': {
          // Crisp brushed aluminum Lian Li SP850 spec badge plate
          const border = u < 0.04 || u > 0.96 || v < 0.06 || v > 0.94;
          const accentBar = u > 0.08 && u < 0.92 && v > 0.72 && v < 0.82;
          const specRows = u > 0.1 && u < 0.76 && ((v > 0.22 && v < 0.27) || (v > 0.35 && v < 0.4) || (v > 0.48 && v < 0.53));
          const wattBlock = u > 0.68 && u < 0.9 && v > 0.18 && v < 0.56;
          if (border) {
            writeRgba(albedo, idx, 54, 62, 72);
            writeGray(roughness, idx, 108);
            writeGray(bump, idx, 170);
          } else if (accentBar || specRows) {
            writeRgba(albedo, idx, 36, 42, 50);
            writeGray(roughness, idx, 132);
            writeGray(bump, idx, 118);
          } else if (wattBlock) {
            writeRgba(albedo, idx, 226, 174, 84);
            writeGray(roughness, idx, 88);
            writeGray(bump, idx, 160);
          } else {
            const brushed = 205 + (hash2d(px >> 2, py, 307) - 0.5) * 14;
            writeRgba(albedo, idx, brushed, brushed + 3, brushed + 7);
            writeGray(roughness, idx, 86);
            writeGray(bump, idx, 132);
          }
          writeGray(alpha, idx, 255);
          break;
        }


        case 'pumpCap': {
          const dx = u - 0.5;
          const dy = v - 0.5;
          const dist = Math.hypot(dx, dy);
          const ring = Math.abs(dist - 0.32) < 0.025 || Math.abs(dist - 0.16) < 0.015;
          const spoke = dist < 0.32 && dist > 0.16 && Math.abs(Math.sin(Math.atan2(dy, dx) * 3)) < 0.12;
          if (ring || spoke) {
            writeRgba(albedo, idx, 168, 198, 224);
            writeGray(roughness, idx, 42);
            writeGray(bump, idx, 175);
          } else {
            const cap = 24 + fine * 0.3;
            writeRgba(albedo, idx, cap, cap + 3, cap + 8);
            writeGray(roughness, idx, 44);
            writeGray(bump, idx, 128);
          }
          writeGray(alpha, idx, 255);
          break;
        }


        case 'deskWalnut': {
          // Matte architectural smoked-walnut veneer with fine straight wood fibers and subtle plank seam
          const fiber = (hash2d(px >> 4, py, 409) - 0.5) * 14 + (hash2d(px >> 2, py >> 1, 419) - 0.5) * 7;
          const plankBias = Math.floor(v * 3) * 3;
          const seam = Math.abs(((v * 3) % 1) - 0.5) > 0.488 ? -10 : 0;
          const r = 52 + plankBias + fiber + seam;
          const g = 40 + plankBias * 0.8 + fiber * 0.72 + seam * 0.8;
          const b = 33 + plankBias * 0.6 + fiber * 0.56 + seam * 0.7;
          writeRgba(albedo, idx, r, g, b);
          writeGray(roughness, idx, 162 + fiber * 0.9);
          writeGray(bump, idx, 128 + fiber * 1.6 + seam * 3);
          writeGray(alpha, idx, 255);
          break;
        }


        case 'walnutWood': {
          // Natural oiled black-walnut hardwood grain running lengthwise (v) across vertical slats
          const warp = Math.sin(v * Math.PI * 2 + hash2d(px >> 5, py >> 6, 601) * 0.6) * 0.08;
          const ringPhase = (u * 7.5 + warp + Math.sin(u * Math.PI * 5 + v * 2.5) * 0.25) * Math.PI;
          const rings = Math.sin(ringPhase) * 14 + Math.sin(ringPhase * 2.1) * 6;
          const longStreak = (hash2d(px >> 1, py >> 4, 613) - 0.5) * 18;
          const pore = hash2d(px, py >> 2, 619) > 0.94 ? -14 : 0;
          const tone = rings + longStreak + pore + fine * 0.25;
          writeRgba(albedo, idx, 134 + tone, 88 + tone * 0.68, 56 + tone * 0.44);
          writeGray(roughness, idx, 136 - rings * 0.6 + (pore < 0 ? 34 : 0));
          writeGray(bump, idx, 128 + rings * 1.1 + pore * 1.6);
          writeGray(alpha, idx, 255);
          break;
        }


        case 'roomSlate': {
          const tileEdge = u < 0.015 || v < 0.015;
          const speckle = fine * 0.65 + grain * 0.35;
          const base = (tileEdge ? 18 : 25) + speckle * 0.5;
          writeRgba(albedo, idx, base * 0.94, base, base * 1.06);
          writeGray(roughness, idx, tileEdge ? 220 : 196);
          writeGray(bump, idx, (tileEdge ? 90 : 128) + speckle);
          writeGray(alpha, idx, 255);
          break;
        }


        case 'temperedGlass': {
          writeRgba(albedo, idx, 88, 114, 134);
          writeGray(roughness, idx, 24);
          writeGray(bump, idx, 128);
          writeGray(alpha, idx, 88, 88);
          break;
        }

        case 'velcroStrap': {
          const rib = Math.sin(u * Math.PI * 28) * 14 + grain * 0.7;
          writeRgba(albedo, idx, 96 + rib, 86 + rib * 0.9, 72 + rib * 0.8);
          writeGray(roughness, idx, 224);
          writeGray(bump, idx, 128 + rib * 2.2);
          writeGray(alpha, idx, 255);
          break;
        }


        case 'dimmDiffuser': {
          const satin = 188 + fine * 0.4;
          writeRgba(albedo, idx, satin * 0.95, satin, satin * 1.06);
          writeGray(roughness, idx, 72);
          writeGray(bump, idx, 128);
          writeGray(alpha, idx, 255);
          break;
        }


        case 'gpuShroud':
        case 'fanShroud':
        case 'psuBody':
        case 'dimmBody':
        case 'ssdHeatsink':
        case 'chassisAccent':
        case 'chassisAnodized':
        default: {
          // Fine powder-coated anodized gunmetal/charcoal metal with subtle directional micro-finish
          const level =
            kind === 'chassisAccent' ? 90 :
            kind === 'gpuShroud' ? 60 :
            kind === 'psuBody' ? 52 :
            kind === 'dimmBody' ? 64 :
            kind === 'ssdHeatsink' ? 60 :
            kind === 'fanShroud' ? 54 :
            64;
          const finish = level + fine * 0.55 + grain * 0.45;
          writeRgba(albedo, idx, finish * 0.95, finish, finish * 1.06);
          writeGray(roughness, idx, kind === 'chassisAccent' ? 112 : 142 + fine * 0.6);
          writeGray(bump, idx, 128 + grain * 0.9 + fine * 0.5);
          writeGray(alpha, idx, 255);
          break;
        }

      }
    }
  }

  const out: ProceduralTextureBuffers = { albedo, roughness, bump, alpha, width, height };
  pixelCache.set(cacheKey, out);
  return out;
}

function pixelsToCanvas(rgba: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = new ImageData(new Uint8ClampedArray(rgba), width, height);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

interface SourceCanvasEntry {
  albedo: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
  bump: HTMLCanvasElement;
  alpha: HTMLCanvasElement | null;
}

const sourceCanvasCache = new Map<MaterialKey, SourceCanvasEntry>();

function getSourceCanvases(kind: MaterialKey): SourceCanvasEntry {
  const existing = sourceCanvasCache.get(kind);
  if (existing) return existing;
  const maps = buildProceduralTexturePixels(kind);
  const entry: SourceCanvasEntry = {
    albedo: pixelsToCanvas(maps.albedo, maps.width, maps.height),
    roughness: pixelsToCanvas(maps.roughness, maps.width, maps.height),
    bump: pixelsToCanvas(maps.bump, maps.width, maps.height),
    alpha: kind === 'steelMesh' || kind === 'dustFilter' || kind === 'temperedGlass'
      ? pixelsToCanvas(maps.alpha, maps.width, maps.height)
      : null,
  };
  sourceCanvasCache.set(kind, entry);
  return entry;
}

let studioEnvCanvas: HTMLCanvasElement | null = null;
function getStudioEnvCanvas(): HTMLCanvasElement {
  if (studioEnvCanvas) return studioEnvCanvas;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#5e7088');
  bg.addColorStop(0.45, '#333d4b');
  bg.addColorStop(0.55, '#1a1f26');
  bg.addColorStop(1, '#0d1014');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Overhead softbox lightbars + cool/warm studio bounce panels
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(48, 18, 180, 28);
  ctx.fillRect(280, 18, 180, 28);
  ctx.fillStyle = '#c8dff8';
  ctx.fillRect(24, 72, 92, 68);
  ctx.fillStyle = '#f8ead8';
  ctx.fillRect(382, 68, 98, 68);

  studioEnvCanvas = c;
  return c;
}

interface MaterialParams {
  metalness: number;
  roughness: number;
  bumpScale: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  alphaTest?: number;
  depthWrite?: boolean;
  envMapIntensity?: number;
}

const MATERIAL_PARAMS: Record<MaterialKey, MaterialParams> = {
  chassisAnodized: { metalness: 0.62, roughness: 0.46, bumpScale: 0.45, envMapIntensity: 0.9 },
  chassisAccent: { metalness: 0.72, roughness: 0.36, bumpScale: 0.38, envMapIntensity: 1.05 },
  steelMesh: { metalness: 0.76, roughness: 0.38, bumpScale: 0.9, side: THREE.DoubleSide, alphaTest: 0.45, envMapIntensity: 1.1 },
  dustFilter: { metalness: 0.1, roughness: 0.78, bumpScale: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.78, depthWrite: false },
  temperedGlass: { metalness: 0.15, roughness: 0.08, bumpScale: 0.05, side: THREE.DoubleSide, transparent: true, opacity: 0.32, depthWrite: false, envMapIntensity: 1.4 },
  pcbDark: { metalness: 0.2, roughness: 0.66, bumpScale: 0.65, envMapIntensity: 0.75 },
  heatsinkBrushed: { metalness: 0.86, roughness: 0.3, bumpScale: 0.42, envMapIntensity: 1.15 },
  copperHeatpipe: { metalness: 0.92, roughness: 0.22, bumpScale: 0.3, envMapIntensity: 1.25 },
  radiatorCore: { metalness: 0.74, roughness: 0.4, bumpScale: 1.1, envMapIntensity: 0.95 },
  gpuShroud: { metalness: 0.45, roughness: 0.46, bumpScale: 0.42, envMapIntensity: 0.9 },
  pumpCap: { metalness: 0.24, roughness: 0.16, bumpScale: 0.2, envMapIntensity: 1.3 },
  braidedHose: { metalness: 0.08, roughness: 0.78, bumpScale: 1.2, envMapIntensity: 0.65 },
  braidedCable: { metalness: 0.1, roughness: 0.74, bumpScale: 0.95, envMapIntensity: 0.7 },
  ioCableJacket: { metalness: 0.06, roughness: 0.62, bumpScale: 0.55, envMapIntensity: 0.65 },
  velcroStrap: { metalness: 0.04, roughness: 0.9, bumpScale: 0.85, envMapIntensity: 0.5 },
  fanShroud: { metalness: 0.2, roughness: 0.56, bumpScale: 0.35, side: THREE.DoubleSide, envMapIntensity: 0.75 },
  fanBlade: { metalness: 0.22, roughness: 0.44, bumpScale: 0.32, side: THREE.DoubleSide, envMapIntensity: 0.9 },
  fanHub: { metalness: 0.64, roughness: 0.32, bumpScale: 0.45, envMapIntensity: 1.1 },
  psuBody: { metalness: 0.48, roughness: 0.52, bumpScale: 0.45, envMapIntensity: 0.85 },
  psuLabel: { metalness: 0.55, roughness: 0.34, bumpScale: 0.25, envMapIntensity: 1.0 },
  dimmBody: { metalness: 0.68, roughness: 0.34, bumpScale: 0.35, envMapIntensity: 1.05 },
  dimmDiffuser: { metalness: 0.15, roughness: 0.28, bumpScale: 0.12, envMapIntensity: 1.1 },
  ssdHeatsink: { metalness: 0.65, roughness: 0.38, bumpScale: 0.4, envMapIntensity: 1.0 },
  deskWalnut: { metalness: 0.06, roughness: 0.62, bumpScale: 0.55, envMapIntensity: 0.65 },
  walnutWood: { metalness: 0.04, roughness: 0.56, bumpScale: 0.68, envMapIntensity: 0.78 },
  roomSlate: { metalness: 0.08, roughness: 0.84, bumpScale: 0.5, envMapIntensity: 0.5 },
};

export function getMaterialParams(key: MaterialKey): MaterialParams {
  return MATERIAL_PARAMS[key];
}

export function createTrackedMaterialEntry(
  partId: string,
  material: THREE.MeshStandardMaterial,
): TrackedMaterialEntry {
  return {
    partId,
    material,
    baseTransparent: material.transparent,
    baseOpacity: material.opacity,
    baseDepthWrite: material.depthWrite,
    baseEmissiveHex: material.emissive.getHex(),
    baseEmissiveIntensity: material.emissiveIntensity,
  };
}

export function applyXrayToMaterialEntries(
  entries: readonly TrackedMaterialEntry[],
  xray: boolean,
  selectedPart: string | null,
): void {
  for (const entry of entries) {
    const mat = entry.material;
    if (xray) {
      const isSelected = entry.partId === selectedPart;
      mat.transparent = true;
      mat.opacity = isSelected ? 0.62 : 0.28;
      mat.depthWrite = false;
      mat.emissive.setHex(isSelected ? 0x6f87a3 : 0x425266);
      mat.emissiveIntensity = isSelected ? 0.55 : 0.32;
    } else {
      mat.transparent = entry.baseTransparent;
      mat.opacity = entry.baseOpacity;
      mat.depthWrite = entry.baseDepthWrite;
      mat.emissive.setHex(entry.baseEmissiveHex);
      mat.emissiveIntensity = entry.baseEmissiveIntensity;
    }
    mat.needsUpdate = true;
  }
}

export function createViewportMaterialSet(renderer: THREE.WebGLRenderer): ViewportMaterialSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rawEnv = new THREE.CanvasTexture(getStudioEnvCanvas());
  rawEnv.colorSpace = THREE.SRGBColorSpace;
  rawEnv.mapping = THREE.EquirectangularReflectionMapping;
  const envRt = pmrem.fromEquirectangular(rawEnv);
  rawEnv.dispose();
  pmrem.dispose();
  const envMap = envRt.texture;

  const texturesToDispose: THREE.Texture[] = [];
  const baseTemplates = new Map<MaterialKey, MaterialPair>();

  function makeCanvasTex(canvas: HTMLCanvasElement, isColor: boolean, clampWrap = false): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = clampWrap ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = clampWrap ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    texturesToDispose.push(tex);
    return tex;
  }

  for (const key of Object.keys(MATERIAL_PARAMS) as MaterialKey[]) {
    const src = getSourceCanvases(key);
    const p = MATERIAL_PARAMS[key];
    const clampWrap = key === 'psuLabel' || key === 'pumpCap' || key === 'fanHub';
    const map = makeCanvasTex(src.albedo, true, clampWrap);
    const roughnessMap = makeCanvasTex(src.roughness, false, clampWrap);
    const bumpMap = makeCanvasTex(src.bump, false, clampWrap);
    const alphaMap = src.alpha ? makeCanvasTex(src.alpha, false, false) : null;

    const normal = new THREE.MeshStandardMaterial({
      map,
      roughnessMap,
      bumpMap,
      bumpScale: p.bumpScale,
      alphaMap,
      metalness: p.metalness,
      roughness: p.roughness,
      side: p.side ?? THREE.FrontSide,
      transparent: p.transparent ?? false,
      opacity: p.opacity ?? 1,
      alphaTest: p.alphaTest ?? 0,
      depthWrite: p.depthWrite ?? true,
      envMapIntensity: p.envMapIntensity ?? 1,
    });

    const thermal = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughnessMap,
      bumpMap,
      bumpScale: p.bumpScale * 0.7,
      alphaMap,
      metalness: 0.16,
      roughness: 0.52,
      side: p.side ?? THREE.FrontSide,
      transparent: p.transparent ?? false,
      opacity: p.opacity ?? 1,
      alphaTest: p.alphaTest ?? 0,
      depthWrite: p.depthWrite ?? true,
      envMapIntensity: 0.45,
    });

    if (key === 'roomSlate') {
      const applyRoomFloorFade = (mat: THREE.MeshStandardMaterial) => {
        mat.onBeforeCompile = (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vRoomXZ;')
            .replace(
              '#include <worldpos_vertex>',
              '#include <worldpos_vertex>\nvRoomXZ = (modelMatrix * vec4(transformed, 1.0)).xz;',
            );
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vRoomXZ;')
            .replace(
              '#include <dithering_fragment>',
              '#include <dithering_fragment>\nfloat roomFade = 1.0 - smoothstep(460.0, 980.0, length(vRoomXZ - vec2(200.0, 95.0)));\ngl_FragColor.rgb = mix(vec3(0.0196, 0.0196, 0.0196), gl_FragColor.rgb, roomFade);',
            );
        };
        mat.customProgramCacheKey = () => 'roomSlate-fade-v1';
      };
      applyRoomFloorFade(normal);
      applyRoomFloorFade(thermal);
    }

    baseTemplates.set(key, { normal, thermal });
  }

  const trackedEntries: TrackedMaterialEntry[] = [];
  const clonedMaterials: THREE.MeshStandardMaterial[] = [];

  function cloneForPart(partId: string, tpl: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const cloned = tpl.clone();
    clonedMaterials.push(cloned);
    if (partId !== 'desk' && partId !== 'roomFloor') {
      trackedEntries.push(createTrackedMaterialEntry(partId, cloned));
    }
    return cloned;
  }

  return {
    envMap,
    getPartMaterials(partId, keys) {
      const normal: THREE.MeshStandardMaterial[] = [];
      const thermal: THREE.MeshStandardMaterial[] = [];
      for (const key of keys) {
        const pair = baseTemplates.get(key)!;
        normal.push(cloneForPart(partId, pair.normal));
        thermal.push(cloneForPart(partId, pair.thermal));
      }
      return { normal, thermal };
    },
    createRotorMaterials(_rotorId, partId, hubKey, bladeKey) {
      const hubTpl = baseTemplates.get(hubKey)!;
      const bladeTpl = baseTemplates.get(bladeKey)!;
      const hubNormal = cloneForPart(partId, hubTpl.normal);
      const hubThermal = cloneForPart(partId, hubTpl.thermal);
      const bladeNormal = cloneForPart(partId, bladeTpl.normal);
      const bladeThermal = cloneForPart(partId, bladeTpl.thermal);
      // Rotors tint uniformly per fan via material.color rather than per-vertex color
      hubThermal.vertexColors = false;
      bladeThermal.vertexColors = false;
      return {
        hub: { normal: hubNormal, thermal: hubThermal },
        blade: { normal: bladeNormal, thermal: bladeThermal },
      };
    },
    applyXray(xray, selectedPart) {
      applyXrayToMaterialEntries(trackedEntries, xray, selectedPart);
    },
    disposeGeometryMaterials() {
      for (const mat of clonedMaterials) mat.dispose();
      clonedMaterials.length = 0;
      trackedEntries.length = 0;
    },
    dispose() {
      for (const mat of clonedMaterials) mat.dispose();
      clonedMaterials.length = 0;
      trackedEntries.length = 0;
      for (const pair of baseTemplates.values()) {
        pair.normal.dispose();
        pair.thermal.dispose();
      }
      baseTemplates.clear();
      for (const tex of texturesToDispose) tex.dispose();
      texturesToDispose.length = 0;
      envRt.dispose();
    },
  };
}
