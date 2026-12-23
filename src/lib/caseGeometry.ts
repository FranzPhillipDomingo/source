import type { BottomFanMod, CaseLayoutId, FanDirection, FanHardwareOverrides, RadiatorDirection } from './fanHardware';
export type { BottomFanMod, CaseLayoutId, FanDirection, RadiatorDirection };

export type Vec3 = [number, number, number];

export interface ComponentSpec {
  id: string;
  name: string;
  color: string;
  detail: string;
}

export interface FlowSpec {
  id: string;
  name: string;
  color: string;
}

export interface ReasoningItem {
  id: string;
  color: string;
  title: string;
  focus: string;
  preset: string;
  flows: string[];
  flow: string;
  fix: string;
}

export type MaterialKey =
  | 'chassisAnodized'
  | 'chassisAccent'
  | 'steelMesh'
  | 'dustFilter'
  | 'temperedGlass'
  | 'pcbDark'
  | 'heatsinkBrushed'
  | 'copperHeatpipe'
  | 'radiatorCore'
  | 'gpuShroud'
  | 'pumpCap'
  | 'braidedHose'
  | 'braidedCable'
  | 'ioCableJacket'
  | 'velcroStrap'
  | 'fanShroud'
  | 'fanBlade'
  | 'fanHub'
  | 'psuBody'
  | 'psuLabel'
  | 'dimmBody'
  | 'dimmDiffuser'
  | 'ssdHeatsink'
  | 'deskWalnut'
  | 'walnutWood'
  | 'roomSlate';

export interface MaterialSpan {
  material: MaterialKey;
  startVert: number;
  count: number;
}

export interface FanRotorSpec {
  id: string;
  partId: 'side' | 'top' | 'bottom' | 'aerodeck' | 'gpu' | 'psu';
  bank: 'radiator' | 'top' | 'bottom' | 'aerodeck' | 'gpu' | 'psu';
  center: Vec3;
  axis: Vec3;
  spinSign: 1 | -1;
  radiusMm: number;
  hubVertices: number[];
  hubUvs: number[];
  bladeVertices: number[];
  bladeUvs: number[];
  hubMaterial: MaterialKey;
  bladeMaterial: MaterialKey;
}

export interface MeshGroup extends ComponentSpec {
  index: number;
  vertices: number[];
  uvs: number[];
  materialSpans: MaterialSpan[];
  min: Vec3;
  max: Vec3;
}

export interface FlowSegment {
  start: Vec3;
  end: Vec3;
  length: number;
  offset: number;
}

export interface FlowRoute {
  p: Vec3[];
  segments: FlowSegment[];
  total: number;
}

export interface FlowGroup extends FlowSpec {
  paths: FlowRoute[];
}

export const BOTTOM_FAN_WIDTH_MM = 120;
export const BOTTOM_FAN_START_MM = -15;
export const BOTTOM_FAN_END_MM = BOTTOM_FAN_START_MM + 3 * BOTTOM_FAN_WIDTH_MM;
export const CASE_FRONT_MM = 400;
export const CASE_X_SCALE = CASE_FRONT_MM / 420;
export const RADIATOR_X_SHIFT_MM = -10;
export const PSU_X_SHIFT_MM = CASE_FRONT_MM - 420;
export const CASE_CENTER: Vec3 = [CASE_FRONT_MM / 2, 144, 95.5];
export const BOTTOM_FAN_CENTERS = [0.5, 1.5, 2.5].map((slot) => BOTTOM_FAN_START_MM + slot * BOTTOM_FAN_WIDTH_MM);
export const DESK_GAP_MM = 8; // Existing modeled foot height. The installed gap has not been measured.
export const TABLE_Y_MM = -DESK_GAP_MM;
export const TABLE_HEIGHT_MM = 750; // Illustrative table height for the room view.
export const ROOM_FLOOR_Y_MM = TABLE_Y_MM - TABLE_HEIGHT_MM;

// Vertical mode rotates the horizontal B4-mATX 90° onto its rear feet (52 mm I/O clearance)
// and bolts the 407 × 191 × 41.2 mm Vertical AeroDeck onto the front (+X) intake face.
export const VERTICAL_CASE_DEPTH_MM = 288;
export const VERTICAL_CASE_HEIGHT_MM = CASE_FRONT_MM;
export const AERODECK_DEPTH_MM = 41.2;
export const AERODECK_HEIGHT_MM = 407;
export const AERODECK_MODELED_HEIGHT_MM = AERODECK_HEIGHT_MM * CASE_X_SCALE;
export const AERODECK_Y1 = VERTICAL_CASE_HEIGHT_MM;
export const AERODECK_Y0 = AERODECK_Y1 - AERODECK_MODELED_HEIGHT_MM;
export const AERODECK_BOTTOM_RAIL_MM = 5;
export const AERODECK_FAN_START_MM = AERODECK_Y0 + AERODECK_BOTTOM_RAIL_MM;
export const AERODECK_ROOF_IO_Y = AERODECK_FAN_START_MM + 3 * BOTTOM_FAN_WIDTH_MM;
export const AERODECK_FAN_CENTERS = [0.5, 1.5, 2.5].map((slot) => AERODECK_FAN_START_MM + slot * BOTTOM_FAN_WIDTH_MM);
export const VERTICAL_DESK_GAP_MM = 52;
export const VERTICAL_STAND_HEIGHT_MM = 22;
export const VERTICAL_TABLE_Y_MM = -VERTICAL_STAND_HEIGHT_MM;
export const VERTICAL_ROOM_FLOOR_Y_MM = VERTICAL_TABLE_Y_MM - TABLE_HEIGHT_MM;
export const VERTICAL_CASE_CENTER: Vec3 = [(VERTICAL_CASE_DEPTH_MM + AERODECK_DEPTH_MM) / 2, VERTICAL_CASE_HEIGHT_MM / 2, 95.5];

export function toVerticalCoords([x, y, z]: Vec3): Vec3 {
  return [VERTICAL_CASE_DEPTH_MM - y, x, z];
}

export function toHorizontalCoords([x, y, z]: Vec3): Vec3 {
  return [y, VERTICAL_CASE_DEPTH_MM - x, z];
}

export function layoutTableYMm(layout: CaseLayoutId = 'horizontal'): number {
  return layout === 'verticalAerodeck' ? VERTICAL_TABLE_Y_MM : TABLE_Y_MM;
}

export function layoutRoomFloorYMm(layout: CaseLayoutId = 'horizontal'): number {
  return layout === 'verticalAerodeck' ? VERTICAL_ROOM_FLOOR_Y_MM : ROOM_FLOOR_Y_MM;
}

export function nearestFloorEdge(x: number, z: number, maxX = CASE_FRONT_MM) {
  const rear = Math.max(0, x);
  const front = Math.max(0, maxX - x);
  const farSide = Math.max(0, z);
  const nearSide = Math.max(0, 191 - z);
  const distanceMm = Math.min(rear, front, farSide, nearSide);
  if (distanceMm === rear || distanceMm === front) return { axis: 0, sign: distanceMm === rear ? -1 : 1, distanceMm };
  return { axis: 2, sign: distanceMm === farSide ? -1 : 1, distanceMm };
}

export const HOSE_PATH: Vec3[] = [
  [101, 208, 49],
  [81, 208, 58],
  [53, 203, 72],
  [48, 195, 86],
  [106, 193, 93],
  [158, 189, 101],
  [148, 179, 109],
  [84, 177, 115],
  [38, 174, 121],
  [21, 172, 126],
  [19, 172, 128],
];

export const GPU_POWER_X = [179, 200] as const;

export const GPU_TOP_CABLE_SOLID_BOUNDS = {
  screenCoreMin: [248, 98, 58] as Vec3,
  screenCoreMax: [288, 118, 112] as Vec3,
  midGpuCoreMin: [208, 98, 78] as Vec3,
  midGpuCoreMax: [248, 116, 122] as Vec3,
} as const;

export const GPU_TOP_CABLE_WAKE_BOUNDS = {
  cutoutMin: [236, 90, 38] as Vec3,
  cutoutMax: [292, 126, 124] as Vec3,
  pileMin: [176, 96, 36] as Vec3,
  pileMax: [306, 134, 144] as Vec3,
} as const;

export const PSU_SIDE_CABLE_BOUNDS = {
  solidMin: [308, 116, 72] as Vec3,
  solidMax: [324, 240, 118] as Vec3,
  sideWakeMin: [294, 106, 44] as Vec3,
  sideWakeMax: [324, 274, 128] as Vec3,
  underPsuWakeMin: [300, 102, 54] as Vec3,
  underPsuWakeMax: [368, 164, 126] as Vec3,
} as const;

export const COMPONENT_SPECS: ComponentSpec[] = [
  {
    id: 'case',
    name: 'Case rails',
    color: '#a7b6c1',
    detail:
      'Rectangular case model with a 55 mm gap between the rightmost bottom fan and the front wall.',
  },
  {
    id: 'frame',
    name: 'Inner frame and top fan tray',
    color: '#a4a9be',
    detail:
      'Perforated inner steel deck (y = 280..283) surrounds the dropped two-fan top tray (y = 260..281) beneath the roof mesh. Includes slotted floor rails, side radiator bracket, empty front/rear fan carriers, 4 expansion slots, SFX PSU cage, GPU support arm, and motherboard tray cutouts.',
  },
  {
    id: 'shell',
    name: 'Front, top, far-side and rear vents',
    color: '#8b9bab',
    detail:
      'Perforated steel Mesh panels on front, top, motherboard side, and rear. Front top bezel carries the I/O strip (x = 389..416). Rear 120 mm fan grille is open with no chassis fan installed.',
  },
  {
    id: 'sideMesh',
    name: 'Radiator-side mesh',
    color: '#829aaf',
    detail:
      'Stamped outer side mesh behind the aftermarket 360 × 120 mm filter and Corsair RS120 intake bank.',
  },
  {
    id: 'sideFilter',
    name: 'External 360×120 side filter',
    color: '#5e859c',
    detail:
      'User-installed 360 × 120 mm external dust filter over the radiator side intake (x = 30..390, y = 127..247). Fix in alpha.4: shifted sustained CPU load onto RS120 static pressure (46–88% across 74–87°C) so air overcomes filter + mesh + 20-FPI core without prematurely revving slim top fans.',
  },
  {
    id: 'floor',
    name: 'Floor vent and magnetic filter',
    color: '#a2afbc',
    detail:
      'The floor filter sits below the bottom intake. The left fan extends 15 mm past the rear chassis wall at x = 0.',
  },
  {
    id: 'side',
    name: '360 mm radiator + 3 RS120s',
    color: '#62d9f7',
    detail:
      'Corsair Nautilus 360 RS (396 × 120 × 27 mm, 20 FPI) + three 25 mm RS120s pushing outside air inward through filter → mesh → fans → radiator (52 mm stack, ITE 0). Fix: silent 24% (~507 RPM) up to 59°C CPU; leads sustained CPU cooling and gives quiet 30–47% cool upper-chamber air during gaming.',
  },
  {
    id: 'top',
    name: '2 stock top exhaust fans',
    color: '#ffb16c',
    detail:
      'Two stock Lian Li 120 × 120 × 15 mm slim exhaust fans in the dropped top tray beneath the steel deck and roof mesh (ITE 1). Fix: restrained below 79°C CPU (24–44%) to cut deck/mesh noise, then leads ahead of bottom intake during hot GPU/combined heat (47% vs 39% at 81°C hotspot) to clear Screen Cooling + radiator plumes.',
  },
  {
    id: 'bottom',
    name: '3 ARCTIC P12 Pro Reverse',
    color: '#8aeac3',
    detail:
      'Three touching 120 × 120 × 27 mm bottom intakes. The left fan overhangs 15 mm and the right fan has 55 mm clearance.',
  },
  {
    id: 'gpu',
    name: 'Gigabyte RX 9070 GRE GAMING OC',
    color: '#a8b9df',
    detail:
      'GV-R907GREGAMING OC-12GD (288 × 132 × 50 mm, dual 8-pin). Documented Screen Cooling cutout at tip (x = 237..286) is heavily (~60–75%) obstructed by the cable pile resting on top of the GPU backplate, deflecting upward flow around the bundle; exposed transverse fins discharge laterally (±Z); 4 slanted rear I/O vents exchange passively. Separate Adrenalin curve steps slightly earlier (77→33%, 86→56%, 95→100%, Zero RPM on).',
  },
  {
    id: 'pump',
    name: '9800X3D + Nautilus block & hoses',
    color: '#c5abf7',
    detail:
      'Corsair Nautilus 360 RS block (~68.5 mm above IHS, ITE 4) with left-facing (-X) rotary swivel fittings. Vertically stacked S-fold tubes shadow the rear top fan, forcing warm CPU/VRM/M2A_CPU air forward toward center top. Fix: hold quiet 75% (~2,744 RPM) to 76°C CPU before climbing to 100% at 88°C.',
  },
  {
    id: 'board',
    name: 'X870M AORUS ELITE WIFI7',
    color: '#80b8a4',
    detail:
      '244 × 244 mm mATX motherboard against the far side. PCIEX16 sits below M2A_CPU in the 2nd chassis slot alignment; 6 hybrid 2A fan headers.',
  },
  {
    id: 'ram',
    name: 'DDR5 · A2 and B2',
    color: '#91c4f5',
    detail:
      'Two Micron DDR5-6000 modules in A2/B2 directly in the center RS120 stream toward the center top exhaust. Fix: 50°C idle cushion prevents nuisance ramp while keeping 71°C full-duty protection.',
  },
  {
    id: 'ssd',
    name: '9100 PRO · M2A_CPU',
    color: '#c3d59b',
    detail:
      'Samsung 9100 PRO 1 TB NVMe SSD between CPU block and GPU backplate. Fix: extended idle cushion from 51°C to 53°C so passive GPU heat does not spin up top exhaust at light load; preserves 65°C hold (5°C below 70°C SMART ceiling).',
  },
  {
    id: 'psu',
    name: 'LIAN LI SP850 V2 (SFX)',
    color: '#efcf88',
    detail:
      '125 × 100 × 63.5 mm SFX PSU oriented 63.5 (X) × 100 (Y) × 125 (Z) in the front cage (x = 344.5..408, y = 166..266, z = 5..130): 92 mm FDB fan draws from front mesh (+X, Zero RPM <40% load), exhausts upward (+Y) through perforated steel deck, cables exit down (-Y).',
  },
  {
    id: 'cables',
    name: 'ATX, EPS, PCIe, USB & Audio cables',
    color: '#98a6b6',
    detail:
      'Dense front/middle GPU-top cable pile (dual 8-pin PCIe leads, folded pigtail slack loops, sagging 24-pin ATX, PWM leads, and front-I/O cables) blocks ~60–75% of the GPU Screen Cooling cutout. Case USB 3.0, USB-C, HD Audio, and F_PANEL cables route beside the SP850 V2 PSU alongside the Velcro-strapped ATX/EPS trunk.',
  },
];

export const FLOW_SPECS: FlowSpec[] = [
  { id: 'side', name: 'Side intake through filter & radiator', color: '#62d9f7' },
  { id: 'bottom', name: 'Bottom intake toward GPU & front bypass', color: '#8aeac3' },
  { id: 'gpu', name: 'GPU Screen Cooling tip outlet', color: '#ff8879' },
  { id: 'gpuSide', name: 'GPU fin-edge discharge (inferred)', color: '#f7ad91' },
  { id: 'gpuRear', name: 'GPU rear I/O slot exchange (passive)', color: '#e0a7e7' },
  { id: 'top', name: 'Top chassis exhaust', color: '#ffb16c' },
  { id: 'warm', name: 'Hose-deflected & upward warm paths', color: '#f2a1ab' },
  { id: 'vents', name: 'Passive empty-mount vent exchange', color: '#c5a7fa' },
  { id: 'psu', name: 'Independent SP850 V2 airflow', color: '#efcf88' },
];

export const REASONING_ITEMS: ReasoningItem[] = [
  {
    id: 'r-side',
    color: '#62d9f7',
    title: 'Side intake vs. triple resistance & PSU',
    focus: 'sideFilter',
    preset: 'sideIntake',
    flows: ['side', 'warm'],
    flow: 'External 360×120 filter + side mesh + 20-FPI radiator restrict low-RPM flow; front RS120 also hits SP850 V2 and deflects down/inward.',
    fix: 'Fix (alpha.4): Hold silent 24% (~507 RPM) up to 59°C CPU; ramp RS120 strongly (46–88% across 74–87°C) so static pressure beats filter drag while keeping 30–47% cool gaming assist.',
  },
  {
    id: 'r-hoses',
    color: '#c5abf7',
    title: 'Left-exit S-fold hoses shadow rear top fan',
    focus: 'pump',
    preset: 'interior',
    flows: ['top', 'warm'],
    flow: 'Vertically stacked -X hoses sit directly under the rear 15 mm top fan, forcing warm CPU/VRM/M2A_CPU plumes forward toward center top.',
    fix: 'Fix (alpha.4): Keep 15 mm top slim fans quiet (<44% to 79°C CPU), hold pump at 75% to 76°C, then climb top exhaust cleanly (60–100% at 83–90°C) as hose pocket warms.',
  },
  {
    id: 'r-bottom',
    color: '#8aeac3',
    title: 'Bottom fan placement',
    focus: 'bottom',
    preset: 'bottomEdge',
    flows: ['bottom', 'gpuSide'],
    flow: 'The left fan overhangs 15 mm and the right fan sits about two inches from the front wall. The tabletop limits airflow into the bottom filter.',
    fix: 'Fix (alpha.4): Restrain 3,000-RPM floor fans (18% idle, 30–39% across 75–81°C hotspot) so flow matches WINDFORCE demand; use gentle 21–40% CPU front-bypass assist above 66°C.',
  },
  {
    id: 'r-gpu',
    color: '#ff8879',
    title: 'GPU Screen Cooling tip, side fins & rear slots',
    focus: 'gpu',
    preset: 'screen',
    flows: ['gpu', 'gpuSide', 'gpuRear', 'top'],
    flow: 'Front GPU fan exhausts upward through the backplate cutout toward center top, but the front/middle GPU-top cable pile deflects and restricts the jet; transverse fins discharge laterally (±Z) inside case; rear I/O vents exchange passively.',
    fix: 'Fix (alpha.4): Top exhaust leads bottom intake (47% vs 39% at 81°C hs; 61% vs 51% at 87°C hs) to pull the deflected Screen Cooling jet out before warm side-fin air recirculates; GPU curve nudges 77→33%, 86→56%.',
  },
  {
    id: 'r-cables',
    color: '#98a6b6',
    title: 'GPU-top cable pile & PSU-side USB/Audio trunk',
    focus: 'cables',
    preset: 'screen',
    flows: ['gpu', 'gpuSide', 'warm'],
    flow: 'Dual 8-pin PCIe leads, pigtail slack, sagging 24-pin ATX, and case USB 3.0 / USB-C / HD Audio cables pile over the front/middle GPU backplate (~60–75% Screen Cooling blockage) and pack beside the SP850 V2 PSU.',
    fix: 'CFD & 3D model voxelize the cable core and porous wake across all profiles so Screen Cooling restriction, lateral fin spill, and PSU-side drag match the real interior.',
  },
  {
    id: 'r-ssd',
    color: '#c3d59b',
    title: 'M2A_CPU SSD & A2/B2 RAM passive warming',
    focus: 'ssd',
    preset: 'assembled',
    flows: ['side', 'top'],
    flow: 'M2A_CPU sits right above the GPU backplate, warming passively from 49°C idle during gaming; A2/B2 DIMMs sit in the center RS120 stream.',
    fix: 'Fix (alpha.4): Raised idle knees to 53°C SSD and 50°C DIMM so passive GPU warmth does not trigger nuisance fan ramp while retaining 65°C SSD / 71°C DIMM full-duty triggers.',
  },
  {
    id: 'r-psu',
    color: '#efcf88',
    title: 'SP850 V2 front-to-top & empty passive vents',
    focus: 'psu',
    preset: 'wiring',
    flows: ['psu', 'vents'],
    flow: 'PSU draws front mesh air and exhausts up through the top perforated deck above Zero-RPM threshold; empty rear/front grilles leak excess positive pressure or admit make-up air.',
    fix: 'Fix (alpha.4): Balancing top exhaust slightly above bottom + radiator excess keeps positive bleed gentle and stops hot GPU air from escaping toward CPU/VRM.',
  },
];

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: Vec3): Vec3 => mul(a, 1 / (Math.hypot(...a) || 1));
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, mul(sub(b, a), t));
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(v, b));

function rgb(hex: string): Vec3 {
  const m = hex.slice(1).match(/../g) ?? ['ff', 'ff', 'ff'];
  return [parseInt(m[0], 16) / 255, parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255];
}

function smooth(points: Vec3[]): Vec3[] {
  const result: Vec3[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[i];
    const c = points[i + 1];
    const d = points[Math.min(i + 2, points.length - 1)];
    for (let j = 0; j < 6; j++) {
      const t = j / 6;
      result.push([
        (2 * b[0] + (-a[0] + c[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t * t + (-a[0] + 3 * b[0] - 3 * c[0] + d[0]) * t * t * t) / 2,
        (2 * b[1] + (-a[1] + c[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t * t + (-a[1] + 3 * b[1] - 3 * c[1] + d[1]) * t * t * t) / 2,
        (2 * b[2] + (-a[2] + c[2]) * t + (2 * a[2] - 5 * b[2] + 4 * c[2] - d[2]) * t * t + (-a[2] + 3 * b[2] - 3 * c[2] + d[2]) * t * t * t) / 2,
      ]);
    }
  }
  return [...result, points[points.length - 1]];
}

export const VERTICAL_COMPONENT_SPECS: ComponentSpec[] = [
  {
    id: 'case',
    name: 'Case rails & 52 mm rear feet',
    color: '#a7b6c1',
    detail:
      'B4-mATX rotated 90° into Lian Li Vertical Mode (288 × 400 × 191 mm body) standing on integrated rear feet with 52 mm under-chassis I/O cable clearance and swiveling cable bracket.',
  },
  {
    id: 'frame',
    name: 'Inner frame and back fan tray',
    color: '#a4a9be',
    detail:
      'Perforated steel deck (x = 5..8) behind the dropped two-fan back exhaust tray (x = 5..28). Rear I/O and PCIe brackets face downward into the 52 mm foot clearance; SFX PSU cage moves to the top.',
  },
  {
    id: 'shell',
    name: 'Top, back, far-side & bottom vents',
    color: '#8b9bab',
    detail:
      'Perforated steel mesh on top roof, back exhaust, motherboard side, and bottom cable bay. Original I/O bezel becomes a dummy blank as the I/O module relocates into the Vertical AeroDeck roof.',
  },
  {
    id: 'sideMesh',
    name: 'Radiator-side mesh',
    color: '#829aaf',
    detail:
      'Stamped outer side mesh behind the vertical 360 × 120 mm filter and Corsair RS120 intake bank.',
  },
  {
    id: 'sideFilter',
    name: 'External 360×120 side filter',
    color: '#5e859c',
    detail:
      'Vertical 360 × 120 mm external dust filter over the radiator side intake (y = 30..390, x = 41..161).',
  },
  {
    id: 'floor',
    name: 'Inner front mesh & filter',
    color: '#a2afbc',
    detail:
      'Original case bottom vent and magnetic filter rotated to the vertical front wall (x = 284..288) behind the Vertical AeroDeck.',
  },
  {
    id: 'aerodeck',
    name: 'Vertical AeroDeck · 3× P12 Pro PST CO',
    color: '#5eead4',
    detail:
      'Lian Li B4-mATX Vertical AeroDeck (407 × 191 × 41.2 mm, B4-1X/B4-1W) bolted onto the front face flush with the top bezel, with PVC magnetic filter, tempered glass side strips, relocated roof I/O, and 3 × ARCTIC P12 Pro PST CO (ITE 3, 600–3,000 RPM, 6.9 mmH₂O) staggered above the inner front bank.',
  },
  {
    id: 'side',
    name: '360 mm radiator + 3 RS120s',
    color: '#62d9f7',
    detail:
      'Corsair Nautilus 360 RS vertical on +Z (ITE 0) with three 25 mm RS120 fans pulling outside air inward through external filter → side mesh → 20-FPI radiator.',
  },
  {
    id: 'top',
    name: '2× ARCTIC P12 Slim PWM PST (back)',
    color: '#ffb16c',
    detail:
      'Two swapped ARCTIC P12 Slim PWM PST (120 × 120 × 15 mm, 200–2,100 RPM, 1.33 mmH₂O, 0.12 A each) in the back exhaust tray (ITE 1), evacuating Screen Cooling and hose-pocket heat horizontally (-X).',
  },
  {
    id: 'bottom',
    name: '3× ARCTIC P12 Pro Reverse (inner front)',
    color: '#8aeac3',
    detail:
      'Existing three touching 120 × 120 × 27 mm ARCTIC P12 Pro Reverse fans inside the vertical front wall (ITE 2, x = 257..284), operating in series behind the Vertical AeroDeck gap (~15 mm spacing) to pressurize the GPU plenum.',
  },
  {
    id: 'gpu',
    name: 'Gigabyte RX 9070 GRE GAMING OC',
    color: '#a8b9df',
    detail:
      'Vertical GPU (x = 192..243, y = 12..300) fed straight from the AeroDeck + P12 Pro Reverse dual intake; Screen Cooling cutout (y = 237..286) is heavily (~60–75%) obstructed by the cable pile resting on top of the GPU backplate, deflecting -X flow toward the upper P12 Slim exhaust.',
  },
  {
    id: 'pump',
    name: '9800X3D + Nautilus block & hoses',
    color: '#c5abf7',
    detail:
      'Nautilus 360 RS pump block (ITE 4) with S-fold tubes routing downward toward the vertical radiator fittings, shadowing the lower back P12 Slim fan.',
  },
  {
    id: 'board',
    name: 'X870M AORUS ELITE WIFI7',
    color: '#80b8a4',
    detail:
      '244 × 244 mm mATX motherboard rotated vertically with rear I/O facing downward into the 52 mm foot clearance; 6 hybrid 2 A fan headers (ITE 0–4 populated).',
  },
  {
    id: 'ram',
    name: 'DDR5 · A2 and B2',
    color: '#91c4f5',
    detail:
      'Two DDR5-6000 modules stacked horizontally above the CPU socket in the mid-tower RS120 and upper-intake crossflow.',
  },
  {
    id: 'ssd',
    name: '9100 PRO · M2A_CPU',
    color: '#c3d59b',
    detail:
      'Samsung 9100 PRO NVMe SSD sitting between the vertical GPU backplate and CPU block.',
  },
  {
    id: 'psu',
    name: 'LIAN LI SP850 V2 (SFX, top)',
    color: '#efcf88',
    detail:
      '125 × 100 × 63.5 mm SFX PSU sitting at the top of the vertical tower (y = 324..389): 92 mm fan draws cool ambient air downward from the roof mesh (+Y) and exhausts out the upper-back mesh (-X).',
  },
  {
    id: 'cables',
    name: 'ATX, EPS, PCIe, USB & Audio cables',
    color: '#98a6b6',
    detail:
      'Dense front/middle GPU-top cable pile (dual 8-pin PCIe leads, pigtail slack loops, sagging 24-pin ATX, PWM leads, and front-I/O cables) blocks ~60–75% of the GPU Screen Cooling cutout. Case USB 3.0, USB-C, HD Audio, and F_PANEL cables route beside the top-mounted SP850 V2 PSU alongside the ATX/EPS trunk.',
  },
];

export const VERTICAL_FLOW_SPECS: FlowSpec[] = [
  { id: 'aerodeck', name: 'Vertical AeroDeck intake (3× P12 Pro PST CO)', color: '#5eead4' },
  { id: 'bottom', name: 'Inner front intake (3× P12 Pro Reverse) & bypass', color: '#8aeac3' },
  { id: 'side', name: 'Side intake through filter & vertical radiator', color: '#62d9f7' },
  { id: 'gpu', name: 'GPU Screen Cooling jet toward back exhaust', color: '#ff8879' },
  { id: 'gpuSide', name: 'GPU lateral fin-edge discharge', color: '#f7ad91' },
  { id: 'gpuRear', name: 'Bottom GPU I/O slot exchange (52 mm clearance)', color: '#e0a7e7' },
  { id: 'top', name: 'Back exhaust (2× ARCTIC P12 Slim PWM PST)', color: '#ffb16c' },
  { id: 'warm', name: 'Rising buoyancy & hose-deflected warm paths', color: '#f2a1ab' },
  { id: 'vents', name: 'Passive top/bottom/side vent exchange', color: '#c5a7fa' },
  { id: 'psu', name: 'Top SP850 V2 downward intake & back exhaust', color: '#efcf88' },
];

export const VERTICAL_REASONING_ITEMS: ReasoningItem[] = [
  {
    id: 'r-aerodeck',
    color: '#5eead4',
    title: 'Dual series intake: AeroDeck (P12 Pro PST CO) + P12 Pro Reverse',
    focus: 'aerodeck',
    preset: 'bottomEdge',
    flows: ['aerodeck', 'bottom'],
    flow: 'Rotating the case vertically frees the front intake from the 8 mm tabletop squeeze. The 41.2 mm Vertical AeroDeck feeds filtered room air via 3× P12 Pro PST CO across a ~15 mm gap into the 3× P12 Pro Reverse.',
    fix: 'Matched series curves let both 3-fan banks share static-pressure load at quiet low-to-mid RPMs, avoiding inter-fan mismatch, excess noise, and power draw.',
  },
  {
    id: 'r-back-slim',
    color: '#ffb16c',
    title: 'Swapped 2× ARCTIC P12 Slim PWM PST back exhaust',
    focus: 'top',
    preset: 'screen',
    flows: ['top', 'gpu', 'warm'],
    flow: 'ARCTIC P12 Slim PWM PST (1.33 mmH₂O, 34.51 CFM) replaces the stock 15 mm slim fans behind the perforated deck + mesh, clearing horizontal GPU Screen Cooling and buoyant warm air.',
    fix: 'Recalibrated exhaust curves compensate for the P12 Slim lower free-flow curve above 70 °C GPU / CPU load while holding a quiet 24% (~648 RPM) idle floor.',
  },
  {
    id: 'r-side',
    color: '#62d9f7',
    title: 'Vertical 360 mm radiator + 3× RS120 intake',
    focus: 'sideFilter',
    preset: 'sideIntake',
    flows: ['side', 'warm'],
    flow: 'Stock 3× Corsair RS120 remain on the external filter + side mesh + 20-FPI radiator, supplying cool crossflow to RAM A2/B2 and M2A_CPU SSD.',
    fix: 'Retains 1.1.0 / 1.1.0-lite 75 °C post-load recovery cooldown and harsh-filter protection while balancing positive pressure against the expanded front intake.',
  },
  {
    id: 'r-feet',
    color: '#e0a7e7',
    title: '52 mm bottom rear-I/O clearance & top SP850 V2',
    focus: 'case',
    preset: 'wiring',
    flows: ['gpuRear', 'psu', 'vents'],
    flow: 'Standing on 52 mm rear feet gives DisplayPort/HDMI cables and GPU slot vents clear desk breathing room while the top-mounted SP850 V2 draws cool top air and exhausts backward.',
    fix: 'Keep positive chassis pressure gentle so bottom GPU slots and top vents do not ingest unfiltered dust.',
  },
  {
    id: 'r-cables',
    color: '#98a6b6',
    title: 'GPU-top cable pile & PSU-side USB/Audio trunk',
    focus: 'cables',
    preset: 'screen',
    flows: ['gpu', 'gpuSide', 'warm'],
    flow: 'Dual 8-pin PCIe leads, pigtail slack, sagging 24-pin ATX, and case USB 3.0 / USB-C / HD Audio cables pile over the front/middle GPU backplate (~60–75% Screen Cooling blockage) and pack beside the top SP850 V2 PSU.',
    fix: 'CFD & 3D model voxelize the cable core and porous wake across all profiles so Screen Cooling restriction, lateral fin spill, and PSU-side drag match the real interior.',
  },
];

export function getCaseSpecs(
  layout: CaseLayoutId = 'horizontal',
  hasBottomFans = true,
  fanHardware?: FanHardwareOverrides,
  radiatorDirection: RadiatorDirection = 'intake',
  topDirection: FanDirection = 'exhaust',
  bottomMod?: BottomFanMod,
  bottomSpacers = false,
) {
  const isRadExhaust = radiatorDirection === 'exhaust';
  const isTopIntake = topDirection === 'intake';
  const hasUpperGpuLouver = layout === 'verticalAerodeck' && hasBottomFans && bottomMod === 'upperGpuLouver';
  const hasBottomSpacers = layout === 'verticalAerodeck' && hasBottomFans && bottomSpacers;
  if (layout === 'verticalAerodeck') {
    const deckName = fanHardware?.aerodeck?.name ?? 'ARCTIC P12 Pro PST CO';
    const radName = fanHardware?.radiator?.name ?? 'Corsair RS120';
    const topName = fanHardware?.top?.name ?? 'ARCTIC P12 Slim PWM PST';
    const hasCustomDeck = Boolean(fanHardware?.aerodeck && fanHardware.aerodeck.name !== 'ARCTIC P12 Pro PST CO');
    const hasCustomRad = Boolean(fanHardware?.radiator && fanHardware.radiator.name !== 'Corsair RS120');
    const hasCustomTop = Boolean(fanHardware?.top && fanHardware.top.name !== 'ARCTIC P12 Slim PWM PST');

    const components = VERTICAL_COMPONENT_SPECS.filter((c) =>
      (hasBottomFans || c.id !== 'bottom') && (!isRadExhaust || c.id !== 'sideFilter'),
    ).map((c) => {
      if (c.id === 'aerodeck' && hasCustomDeck) {
        return {
          ...c,
          name: `Vertical AeroDeck · 3× ${deckName}`,
          detail: `Lian Li B4-mATX Vertical AeroDeck (407 × 191 × 41.2 mm, B4-1X/B4-1W) bolted onto the front face with PVC magnetic filter, side tempered glass strips, relocated roof I/O, and 3 × ${deckName} (ITE 3) feeding unobstructed room air into the inner front bank.`,
        };
      }
      if (c.id === 'top' && (hasCustomTop || isTopIntake)) {
        return {
          ...c,
          name: `2× ${topName} (back${isTopIntake ? ' intake' : ''})`,
          detail: isTopIntake
            ? `Two ${topName} fans in the back tray (ITE 1) flipped to pull outside air horizontally (+X) through the stamped back steel mesh over the CPU/VRM/GPU backplate.`
            : `Two ${topName} fans in the back exhaust tray (ITE 1), evacuating Screen Cooling and hose-pocket heat horizontally (-X).`,
        };
      }
      if (c.id === 'side' && (hasCustomRad || isRadExhaust)) {
        return {
          ...c,
          name: `360 mm radiator + 3× ${radName}`,
          detail: isRadExhaust
            ? `Corsair Nautilus 360 RS vertical on +Z (ITE 0) with three 25 mm ${radName} fans pushing warm internal case air outward through the 20-FPI radiator → side mesh.`
            : `Corsair Nautilus 360 RS vertical on +Z (ITE 0) with three 25 mm ${radName} fans pulling outside air inward through external filter → side mesh → 20-FPI radiator.`,
        };
      }
      if (c.id === 'sideMesh' && (hasCustomRad || isRadExhaust)) {
        return {
          ...c,
          detail: isRadExhaust
            ? `Stamped outer side mesh behind the vertical ${radName} radiator exhaust bank (external side filter removed).`
            : `Stamped outer side mesh behind the vertical 360 × 120 mm filter and ${radName} intake bank.`,
        };
      }
      if (c.id === 'ram' && hasCustomRad) {
        return {
          ...c,
          detail: `Two DDR5-6000 modules stacked horizontally above the CPU socket in the mid-tower ${radName} and upper-intake crossflow.`,
        };
      }
      if (c.id === 'bottom' && (hasUpperGpuLouver || hasBottomSpacers)) {
        const modParts = [
          ...(hasBottomSpacers ? ['12 mm GPU-side Spacers'] : []),
          ...(hasUpperGpuLouver ? ['GPU Louver'] : []),
        ].join(' + ');
        const modDetail = hasUpperGpuLouver && hasBottomSpacers
          ? 'fitted with two 12 mm GPU-side spacers (x = 245..257) above the lower and middle fans and a 120 mm louvered GPU deflector (x = 246..257) on the upper fan (y = 225..345) so intake air ducts tightly to the GPU.'
          : hasUpperGpuLouver
            ? 'fitted with a 120 mm louvered GPU deflector (x = 246..257) on the upper fan (y = 225..345) facing the GPU so upper bypass airflow bends down onto the GPU.'
            : 'fitted with 12 mm GPU-side spacers (x = 245..257) above the lower and middle fans facing the GPU.';
        return {
          ...c,
          name: `3× ARCTIC P12 Pro Reverse + ${modParts}`,
          detail: `Three touching 120 × 120 × 27 mm ARCTIC P12 Pro Reverse fans inside the vertical front wall (ITE 2, x = 257..284), ${modDetail}`,
        };
      }
      return c;
    });
    const flows = VERTICAL_FLOW_SPECS.filter((f) => hasBottomFans || f.id !== 'bottom').map((f) => {
      if (f.id === 'bottom' && (hasUpperGpuLouver || hasBottomSpacers)) {
        const label = hasUpperGpuLouver && hasBottomSpacers
          ? 'GPU spacers & louver'
          : hasUpperGpuLouver
            ? 'GPU louver'
            : 'GPU spacers';
        return { ...f, name: `Inner front intake (3× P12 Pro Reverse · ${label})` };
      }
      if (f.id === 'aerodeck' && hasCustomDeck) {
        return { ...f, name: `Vertical AeroDeck intake (3× ${deckName})` };
      }
      if (f.id === 'top' && (hasCustomTop || isTopIntake)) {
        return { ...f, name: `Back ${isTopIntake ? 'intake' : 'exhaust'} (2× ${topName})` };
      }
      if (f.id === 'side' && (hasCustomRad || isRadExhaust)) {
        return {
          ...f,
          name: isRadExhaust
            ? `Side exhaust through vertical radiator (3× ${radName})`
            : `Side intake through filter & vertical radiator (3× ${radName})`,
        };
      }
      return f;
    });
    const reasoning = VERTICAL_REASONING_ITEMS.map((item) => {
      if (item.id === 'r-aerodeck') {
        if (!hasBottomFans) {
          return {
            ...item,
            title: `Single Vertical AeroDeck intake (3× ${deckName})`,
            flows: ['aerodeck'],
            flow: `With the 3 inner-front/bottom fans removed, the 41.2 mm Vertical AeroDeck draws room air via 3× ${deckName} straight through the open front frame into the vertical GPU.`,
            fix: 'Single-bank high-static-pressure curves feed the GPU and M2A_CPU SSD directly without series fan drag, saving power and cutting idle/gaming noise.',
          };
        }
        if (hasUpperGpuLouver || hasBottomSpacers) {
          const titleMod = hasUpperGpuLouver && hasBottomSpacers
            ? 'GPU Louver + 12 mm Spacers'
            : hasUpperGpuLouver
              ? 'Upper P12 Pro Reverse GPU Louver'
              : 'P12 Pro Reverse GPU Spacers';
          return {
            ...item,
            title: hasCustomDeck
              ? `Dual series intake: AeroDeck (${deckName}) + P12 Pro Reverse (${titleMod})`
              : `Dual series intake + ${titleMod}`,
            flow: hasUpperGpuLouver && hasBottomSpacers
              ? 'Two 12 mm GPU-side spacers above the lower and middle P12 Pro Reverse fans (x = 245–257 mm, 2 mm from GPU) seal lower/middle intake onto the GPU fans, while the 120 mm downward louver on the upper fan bends > 300 mm bypass flow down onto the GPU.'
              : hasUpperGpuLouver
                ? 'A 120 mm downward-angled louvered deflector on the GPU-facing side of the upper P12 Pro Reverse fan (y = 225–345 mm) bends the > 300 mm upper bypass stream down onto the GPU tip and Screen Cooling zone.'
                : 'Two 12 mm GPU-side spacers above the lower and middle P12 Pro Reverse fans (x = 245–257 mm, 2 mm from GPU) duct intake air straight into the GPU shroud.',
            fix: 'Concentrates front-to-GPU delivery without changing 2.0.0 fan curves, curbing plenum gap spill and upper GPU bypass.',
          };
        }
        if (hasCustomDeck) {
          return {
            ...item,
            title: `Dual series intake: AeroDeck (${deckName}) + P12 Pro Reverse`,
            flow: `Rotating the case vertically frees the front intake from the 8 mm tabletop squeeze. The 41.2 mm Vertical AeroDeck feeds filtered room air via 3× ${deckName} across a ~15 mm gap into the 3× P12 Pro Reverse.`,
          };
        }
      }
      if (item.id === 'r-side' && isRadExhaust) {
        return {
          ...item,
          title: `Vertical 360 mm radiator + 3× ${radName} exhaust`,
          focus: 'side',
          flow: `3× ${radName} exhaust warm internal air outward through the 20-FPI radiator and stamped side mesh (external side filter removed).`,
          fix: isTopIntake
            ? 'Front AeroDeck + inner bottom intakes plus the back slim intake feed cool room air in for positive pressure while the side radiator rejects CPU/loop heat outward.'
            : 'Front AeroDeck + inner bottom intakes carry all filtered room-air supply for positive pressure while the side radiator and back slim fans share exhaust load.',
        };
      }
      if (item.id === 'r-side' && hasCustomRad) {
        return {
          ...item,
          title: `Vertical 360 mm radiator + 3× ${radName} intake`,
          flow: `Swapped 3× ${radName} push outside air through the external filter + side mesh + 20-FPI radiator, supplying cool crossflow to RAM A2/B2 and M2A_CPU SSD.`,
        };
      }
      if (item.id === 'r-back-slim' && (isTopIntake || hasCustomTop)) {
        const topMaxH2o = fanHardware?.top?.pressureByCfm[0]?.[1];
        const topMaxCfm = fanHardware?.top?.pressureByCfm.at(-1)?.[0];
        const pqNote = topMaxH2o !== undefined && topMaxCfm !== undefined
          ? ` (${topMaxH2o.toFixed(2)} mmH₂O shutoff, ${topMaxCfm.toFixed(1)} CFM free flow)`
          : '';
        return {
          ...item,
          title: `Back ${isTopIntake ? 'intake' : 'exhaust'} · 2× ${topName}`,
          flow: isTopIntake
            ? (isRadExhaust
              ? `2 × ${topName} in the dropped back tray pull room air inward (+X) through the stamped steel deck and mesh${pqNote}, feeding fresh air over the hose pocket, VRM, and GPU backplate toward the side radiator exhaust.`
              : `2 × ${topName} in the dropped back tray pull room air inward (+X) through the stamped steel deck and mesh${pqNote}, feeding fresh air over the hose pocket, VRM, and GPU backplate while exhausting passively through open vents.`)
            : `2 × ${topName} in the dropped top tray behind the steel deck and roof mesh${pqNote}, clearing horizontal GPU Screen Cooling and buoyant warm air.`,
          fix: isTopIntake
            ? (isRadExhaust
              ? 'Filtered AeroDeck/bottom and unfiltered back intake feed cool room air toward the side radiator exhaust; restrain back intake duty so unfiltered mesh ingress and Screen Cooling counter-flow stay balanced.'
              : 'All-intake positive pressure relies on passive top/bottom/front mesh bleed; restrain back intake duty so unfiltered mesh intake and Screen Cooling counter-flow stay balanced.')
            : 'Exhaust curves are calibrated to the installed fan’s live PWM→RPM map and published pressure–airflow curve.',
        };
      }
      return item;
    });
    return {
      components,
      flows,
      reasoning,
      tableYMm: VERTICAL_TABLE_Y_MM,
      deskGapMm: VERTICAL_DESK_GAP_MM,
      center: VERTICAL_CASE_CENTER,
    };
  }
  const radName = fanHardware?.radiator?.name ?? 'Corsair RS120';
  const hasCustomRad = Boolean(fanHardware?.radiator && fanHardware.radiator.name !== 'Corsair RS120');
  if (isRadExhaust || isTopIntake || hasCustomRad) {
    return {
      components: COMPONENT_SPECS.filter((c) => !isRadExhaust || c.id !== 'sideFilter').map((c) => {
        if (c.id === 'side' && (isRadExhaust || hasCustomRad)) {
          return {
            ...c,
            name: `360 mm radiator + 3× ${radName}`,
            detail: isRadExhaust
              ? `Corsair Nautilus 360 RS (396 × 120 × 27 mm, 20 FPI) + three 25 mm ${radName} fans exhausting warm case air outward through radiator → side mesh (52 mm stack, ITE 0).`
              : `Corsair Nautilus 360 RS (396 × 120 × 27 mm, 20 FPI) + three 25 mm ${radName} fans pushing outside air inward through filter → mesh → fans → radiator (52 mm stack, ITE 0).`,
          };
        }
        if (c.id === 'sideMesh' && (isRadExhaust || hasCustomRad)) {
          return {
            ...c,
            detail: isRadExhaust
              ? `Stamped outer side mesh behind the ${radName} radiator exhaust bank (external side filter removed).`
              : `Stamped outer side mesh behind the aftermarket 360 × 120 mm filter and ${radName} intake bank.`,
          };
        }
        if (c.id === 'ram' && hasCustomRad) {
          return {
            ...c,
            detail: `Two Micron DDR5-6000 modules in A2/B2 directly in the center ${radName} stream toward the center top exhaust. Fix: 50°C idle cushion prevents nuisance ramp while keeping 71°C full-duty protection.`,
          };
        }
        if (c.id === 'top' && isTopIntake) {
          return {
            ...c,
            name: '2 stock top intake fans',
            detail: 'Two stock Lian Li 120 × 120 × 15 mm slim fans flipped to intake downward (-Y) through the roof mesh and dropped top tray (ITE 1).',
          };
        }
        return c;
      }),
      flows: FLOW_SPECS.map((f) => {
        if (f.id === 'side' && (isRadExhaust || hasCustomRad)) {
          return { ...f, name: isRadExhaust ? `Side exhaust through radiator (3× ${radName})` : `Side intake through filter & radiator (3× ${radName})` };
        }
        if (f.id === 'top' && isTopIntake) return { ...f, name: 'Top chassis intake' };
        return f;
      }),
      reasoning: REASONING_ITEMS.map((item) => {
        if (item.id === 'r-side' && isRadExhaust) {
          return {
            ...item,
            title: `Side radiator exhaust (3× ${radName}) through 20-FPI core & mesh`,
            focus: 'side',
            flow: `3× ${radName} push internal case air outward through the 20-FPI radiator and stamped side mesh (external side filter removed).`,
            fix: 'Bottom intake supplies filtered cool air for positive pressure while the side radiator and top fans share exhaust heat rejection.',
          };
        }
        if (item.id === 'r-side' && hasCustomRad) {
          return {
            ...item,
            title: `Side intake (3× ${radName}) vs. triple resistance & PSU`,
            flow: `External 360×120 filter + side mesh + 20-FPI radiator restrict low-RPM flow; front ${radName} also hits SP850 V2 and deflects down/inward.`,
          };
        }
        if (item.id === 'r-hoses' && isTopIntake) {
          return {
            ...item,
            title: 'Top intake over left-exit S-fold hoses',
            flow: 'Two 15 mm slim fans push cool room air downward (-Y) onto the CPU block, VRM, and left-exit hoses; warm air vents passively out perimeter grilles.',
          };
        }
        return item;
      }),
      tableYMm: TABLE_Y_MM,
      deskGapMm: DESK_GAP_MM,
      center: CASE_CENTER,
    };
  }
  return {
    components: COMPONENT_SPECS,
    flows: FLOW_SPECS,
    reasoning: REASONING_ITEMS,
    tableYMm: TABLE_Y_MM,
    deskGapMm: DESK_GAP_MM,
    center: CASE_CENTER,
  };
}

export function buildCaseGeometry(
  layout: CaseLayoutId = 'horizontal',
  hasBottomFans = true,
  radiatorDirection: RadiatorDirection = 'intake',
  topDirection: FanDirection = 'exhaust',
  bottomMod?: BottomFanMod,
  bottomSpacers = false,
): {
  groups: MeshGroup[];
  obj: Record<string, MeshGroup>;
  flows: FlowGroup[];
  air: Record<string, FlowGroup>;
  rotors: FanRotorSpec[];
} {
  const isVertical = layout === 'verticalAerodeck';
  const isRadExhaust = radiatorDirection === 'exhaust';
  const isTopIntake = topDirection === 'intake';
  const hasUpperGpuLouver = isVertical && hasBottomFans && bottomMod === 'upperGpuLouver';
  const hasBottomSpacers = isVertical && hasBottomFans && bottomSpacers;
  const specs = getCaseSpecs(layout, hasBottomFans, undefined, radiatorDirection, topDirection, bottomMod, bottomSpacers);
  const tableY = specs.tableYMm;
  const roomFloorY = layoutRoomFloorYMm(layout);
  const groups: MeshGroup[] = specs.components.map((spec, i) => ({
    ...spec,
    index: i + 1,
    vertices: [],
    uvs: [],
    materialSpans: [],
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  }));
  groups.push({
    id: 'desk',
    name: 'Tabletop',
    detail: '',
    color: '#2d241e',
    index: 0,
    vertices: [],
    uvs: [],
    materialSpans: [],
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  });
  groups.push({
    id: 'roomFloor',
    name: 'Room floor',
    detail: '',
    color: '#161a1f',
    index: 0,
    vertices: [],
    uvs: [],
    materialSpans: [],
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  });
  const obj = Object.fromEntries(groups.map((g) => [g.id, g]));
  const flows: FlowGroup[] = specs.flows.map((spec) => ({ ...spec, paths: [] }));
  const air = Object.fromEntries(flows.map((f) => [f.id, f]));
  const rotors: FanRotorSpec[] = [];

  const light = unit([0.4, 1, 0.75]);
  const chassisGroups = new Set(['case', 'frame', 'shell', 'sideMesh', 'floor']);
  const worldGroups = new Set(['desk', 'roomFloor', 'aerodeck']);

  function appendTri(
    verts: number[],
    uvsOut: number[],
    p0: Vec3,
    p1: Vec3,
    p2: Vec3,
    uv0: readonly [number, number],
    uv1: readonly [number, number],
    uv2: readonly [number, number],
    color: Vec3,
  ) {
    verts.push(p0[0], p0[1], p0[2], color[0], color[1], color[2]);
    verts.push(p1[0], p1[1], p1[2], color[0], color[1], color[2]);
    verts.push(p2[0], p2[1], p2[2], color[0], color[1], color[2]);
    uvsOut.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
  }

  function planarUv(p: Vec3, normal: Vec3, scaleMm: number): [number, number] {
    const uAxis = unit(Math.abs(normal[1]) > 0.9 ? [1, 0, 0] : cross([0, 1, 0], normal));
    const vAxis = cross(normal, uAxis);
    return [dot(p, uAxis) / scaleMm, dot(p, vAxis) / scaleMm];
  }

  function emitPoly(
    id: string,
    points: Vec3[],
    hex: string,
    material: MaterialKey = 'chassisAnodized',
    explicitUvs?: readonly [number, number][],
    uvScaleMm = 96,
  ) {
    const g = obj[id];
    const normal = unit(cross(sub(points[1], points[0]), sub(points[2], points[0])));
    const shade = 0.63 + Math.max(0, dot(normal, light)) * 0.34;
    const color = mul(rgb(hex), shade);
    for (const p of points) {
      for (let i = 0; i < 3; i++) {
        g.min[i] = Math.min(g.min[i], p[i]);
        g.max[i] = Math.max(g.max[i], p[i]);
      }
    }
    const ptsUvs = explicitUvs ?? points.map((p) => planarUv(p, normal, uvScaleMm));
    const startVert = g.vertices.length / 6;
    for (let i = 1; i < points.length - 1; i++) {
      appendTri(g.vertices, g.uvs, points[0], points[i], points[i + 1], ptsUvs[0], ptsUvs[i], ptsUvs[i + 1], color);
    }
    const count = g.vertices.length / 6 - startVert;
    if (count > 0) {
      const last = g.materialSpans[g.materialSpans.length - 1];
      if (last && last.material === material) {
        last.count += count;
      } else {
        g.materialSpans.push({ material, startVert, count });
      }
    }
  }

  function transformPoint(id: string, [x, y, z]: Vec3, worldSpace = false): Vec3 {
    if (!worldSpace) {
      if (id === 'side' || id === 'sideFilter') x += RADIATOR_X_SHIFT_MM;
      else if (id === 'psu') x += PSU_X_SHIFT_MM;
      else if (id === 'cables') x += PSU_X_SHIFT_MM * clamp((x - 285) / 55, 0, 1);
      else if (chassisGroups.has(id)) x *= CASE_X_SCALE;
    }
    const pt: Vec3 = [x, y, z];
    return isVertical && !worldSpace && !worldGroups.has(id) ? toVerticalCoords(pt) : pt;
  }

  function poly(
    id: string,
    referencePoints: Vec3[],
    hex: string,
    material: MaterialKey = 'chassisAnodized',
    explicitUvs?: readonly [number, number][],
    uvScaleMm = 96,
  ) {
    const points = referencePoints.map((pt) => transformPoint(id, pt));
    emitPoly(id, points, hex, material, explicitUvs, uvScaleMm);
  }

  function worldBox(
    id: string,
    [x, y, z]: Vec3,
    [a, b, c]: Vec3,
    hex: string,
    material: MaterialKey = 'chassisAnodized',
    uvScaleMm = 96,
  ) {
    const p: Vec3[] = [
      [x, y, z], [x + a, y, z], [x + a, y + b, z], [x, y + b, z],
      [x, y, z + c], [x + a, y, z + c], [x + a, y + b, z + c], [x, y + b, z + c],
    ];
    for (const face of [
      [3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [7, 6, 2, 3], [4, 7, 3, 0], [1, 2, 6, 5],
    ]) {
      emitPoly(id, face.map((idx) => p[idx]), hex, material, undefined, uvScaleMm);
    }
  }

  function box(
    id: string,
    [x, y, z]: Vec3,
    [a, b, c]: Vec3,
    hex: string,
    material: MaterialKey = 'chassisAnodized',
    uvScaleMm = 96,
  ) {
    const p: Vec3[] = [
      [x, y, z],
      [x + a, y, z],
      [x + a, y + b, z],
      [x, y + b, z],
      [x, y, z + c],
      [x + a, y, z + c],
      [x + a, y + b, z + c],
      [x, y + b, z + c],
    ];
    for (const face of [
      [3, 2, 1, 0],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [7, 6, 2, 3],
      [4, 7, 3, 0],
      [1, 2, 6, 5],
    ]) {
      poly(id, face.map((idx) => p[idx]), hex, material, undefined, uvScaleMm);
    }
  }

  function meshPanel(
    id: string,
    origin: Vec3,
    u: Vec3,
    v: Vec3,
    width: number,
    height: number,
    _pitch: number,
    _bar: number,
    rimColor = '#252a32',
    panelColor = '#3a424d',
    rim = 4,
    panelMaterial?: MaterialKey,
  ) {
    const at = (x: number, y: number): Vec3 => add(origin, add(mul(u, x), mul(v, y)));
    const strip = (x: number, y: number, a: number, b: number, color: string) => {
      const p0 = at(x, y);
      const p1 = at(x + a, y);
      const p2 = at(x + a, y + b);
      const p3 = at(x, y + b);
      poly(id, [p0, p1, p2, p3], color, 'chassisAnodized', undefined, 96);
      poly(id, [p0, p3, p2, p1], color, 'chassisAnodized', undefined, 96);
    };
    for (const y of [0, height - rim]) strip(0, y, width, rim, rimColor);
    for (const x of [0, width - rim]) strip(x, rim, rim, height - rim * 2, rimColor);

    const innerW = Math.max(1, width - rim * 2);
    const innerH = Math.max(1, height - rim * 2);
    const mat: MaterialKey = panelMaterial ?? (id === 'sideFilter' || id === 'floor' ? 'dustFilter' : 'steelMesh');
    const tileMm = mat === 'dustFilter' ? 48 : 64;
    const uRep = innerW / tileMm;
    const vRep = innerH / tileMm;
    poly(
      id,
      [at(rim, rim), at(width - rim, rim), at(width - rim, height - rim), at(rim, height - rim)],
      panelColor,
      mat,
      [[0, 0], [uRep, 0], [uRep, vRep], [0, vRep]],
    );
  }

  function pushLocalPoly(
    verts: number[],
    uvsOut: number[],
    points: Vec3[],
    hex: string,
    explicitUvs?: readonly [number, number][],
  ) {
    const n = unit(cross(sub(points[1], points[0]), sub(points[2], points[0])));
    const shade = 0.68 + Math.max(0, dot(n, light)) * 0.28;
    const col = mul(rgb(hex), shade);
    const ptsUvs = explicitUvs ?? points.map((p) => planarUv(p, n, 48));
    for (let i = 1; i < points.length - 1; i++) {
      appendTri(verts, uvsOut, points[0], points[i], points[i + 1], ptsUvs[0], ptsUvs[i], ptsUvs[i + 1], col);
    }
  }

  function squareFanShroud(opts: {
    id: string;
    c: Vec3;
    size: number;
    axis: 'x' | 'y' | 'z';
    depth: number;
    square?: boolean;
    worldSpace?: boolean;
    faceColor?: string;
    outerColor?: string;
    boreColor?: string;
    boreRatio?: number;
  }) {
    const {
      id, c, size, axis, depth, square = true, worldSpace = false,
      faceColor = '#242931', outerColor = '#1b2027', boreColor = '#1e242c', boreRatio = 0.9,
    } = opts;
    const r = size / 2;
    const n = 32;
    const place = (x: number, y: number, d: number): Vec3 => add(c, axis === 'z' ? [x, y, d] : axis === 'x' ? [d, y, x] : [x, d, y]);
    const emitFanPoly = (pts: Vec3[], hex: string, mat: MaterialKey) => {
      if (worldSpace) emitPoly(id, pts, hex, mat, undefined, 64);
      else poly(id, pts, hex, mat, undefined, 64);
    };
    const ring = (a: number, s: number, d: number): Vec3 => place(Math.cos(a) * r * s, Math.sin(a) * r * s, d);
    const border = (a: number, d: number): Vec3 => ring(a, square ? 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : 1, d);
    const d = depth / 2;

    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n;
      const b = ((i + 1) * 2 * Math.PI) / n;
      for (const q of [d, -d]) emitFanPoly([border(a, q), border(b, q), ring(b, boreRatio, q), ring(a, boreRatio, q)], faceColor, 'fanShroud');
      emitFanPoly([border(a, d), border(a, -d), border(b, -d), border(b, d)], outerColor, 'fanShroud');
      emitFanPoly([ring(a, boreRatio, d), ring(b, boreRatio, d), ring(b, boreRatio, -d), ring(a, boreRatio, -d)], boreColor, 'fanShroud');
    }
    return { r, d, ring, emitFanPoly };
  }

  function fanAssembly(opts: {
    id: 'side' | 'top' | 'bottom' | 'aerodeck' | 'gpu' | 'psu';
    bank: 'radiator' | 'top' | 'bottom' | 'aerodeck' | 'gpu' | 'psu';
    rotorIndex: number;
    c: Vec3;
    size: number;
    axis: 'x' | 'y' | 'z';
    depth: number;
    hubColor: string;
    bladeColor?: string;
    square?: boolean;
    bladeCount?: number;
    reverseBlades?: boolean;
    spinSign?: 1 | -1;
    worldSpace?: boolean;
  }) {
    const {
      id,
      bank,
      rotorIndex,
      c,
      size,
      axis,
      depth,
      hubColor,
      bladeColor = '#272d36',
      square = true,
      bladeCount = 9,
      reverseBlades = false,
      spinSign = 1,
      worldSpace = false,
    } = opts;
    const { r, d, ring, emitFanPoly } = squareFanShroud({ id, c, size, axis, depth, square, worldSpace });
    // 4 thin rear stator struts connecting shroud to motor frame
    for (let s = 0; s < 4; s++) {
      const sa = (s * Math.PI) / 2 + 0.35;
      const w = 0.04;
      const sd = -d * 0.72;
      emitFanPoly(
        [ring(sa - w, 0.24, sd), ring(sa + w, 0.24, sd), ring(sa + w, 0.9, sd), ring(sa - w, 0.9, sd)],
        '#1a1f26',
        'fanShroud',
      );
    }

    // Build local [0, 0, 0]-centered 3D rotor spinning around local +Y
    const hubVertices: number[] = [];
    const hubUvs: number[] = [];
    const bladeVertices: number[] = [];
    const bladeUvs: number[] = [];
    const hubR = r * (bladeCount <= 5 ? 0.245 : 0.225);
    const hubHalfH = Math.min(d * 0.78, 5.2);
    const hubSegs = 24;

    for (let i = 0; i < hubSegs; i++) {
      const a0 = (i * 2 * Math.PI) / hubSegs;
      const a1 = ((i + 1) * 2 * Math.PI) / hubSegs;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);
      const pTop0: Vec3 = [c0 * hubR, hubHalfH, s0 * hubR];
      const pTop1: Vec3 = [c1 * hubR, hubHalfH, s1 * hubR];
      const pBot0: Vec3 = [c0 * hubR, -hubHalfH, s0 * hubR];
      const pBot1: Vec3 = [c1 * hubR, -hubHalfH, s1 * hubR];
      pushLocalPoly(
        hubVertices,
        hubUvs,
        [[0, hubHalfH, 0], pTop1, pTop0],
        hubColor,
        [[0.5, 0.5], [0.5 + c1 * 0.48, 0.5 + s1 * 0.48], [0.5 + c0 * 0.48, 0.5 + s0 * 0.48]],
      );
      pushLocalPoly(
        hubVertices,
        hubUvs,
        [[0, -hubHalfH, 0], pBot0, pBot1],
        hubColor,
        [[0.5, 0.5], [0.5 + c0 * 0.48, 0.5 + s0 * 0.48], [0.5 + c1 * 0.48, 0.5 + s1 * 0.48]],
      );
      pushLocalPoly(
        hubVertices,
        hubUvs,
        [pTop0, pTop1, pBot1, pBot0],
        '#252b34',
        [[i / hubSegs, 1], [(i + 1) / hubSegs, 1], [(i + 1) / hubSegs, 0], [i / hubSegs, 0]],
      );
    }

    // Multi-segment cambered & swept 3D fan blades
    const rStart = hubR * 0.94;
    const rEnd = r * 0.89;
    const maxBladeHalfY = Math.min(d * 0.72, 6.2);
    const bladeSlices = 4;
    const thick = Math.min(1.3, Math.max(0.75, depth * 0.08));
    const dirPitch = reverseBlades ? -1 : 1;

    for (let bIdx = 0; bIdx < bladeCount; bIdx++) {
      const baseAngle = (bIdx * 2 * Math.PI) / bladeCount;
      const sections: Array<{ leTop: Vec3; teTop: Vec3; leBot: Vec3; teBot: Vec3; t: number }> = [];
      for (let k = 0; k <= bladeSlices; k++) {
        const t = k / bladeSlices;
        const rad = rStart + (rEnd - rStart) * t;
        const sweep = dirPitch * (0.22 * t + 0.36 * t * t);
        const angle = baseAngle + sweep;
        const radial: Vec3 = [Math.cos(angle), 0, Math.sin(angle)];
        const tang: Vec3 = [-Math.sin(angle), 0, Math.cos(angle)];
        const chordHalf = r * (bladeCount <= 5 ? 0.21 - 0.03 * t : 0.145 - 0.025 * t);
        const pitchRad = dirPitch * (0.68 - 0.28 * t);
        const dy = Math.min(maxBladeHalfY, Math.sin(pitchRad) * chordHalf);
        const dx = Math.cos(pitchRad) * chordHalf;
        const centerPt = mul(radial, rad);
        const leCenter = add(centerPt, add(mul(tang, dx), [0, dy, 0]));
        const teCenter = add(centerPt, add(mul(tang, -dx), [0, -dy, 0]));
        const camberOffset: Vec3 = [0, thick * 0.5, 0];
        sections.push({
          leTop: add(leCenter, camberOffset),
          teTop: add(teCenter, camberOffset),
          leBot: sub(leCenter, camberOffset),
          teBot: sub(teCenter, camberOffset),
          t,
        });
      }
      for (let k = 0; k < bladeSlices; k++) {
        const sA = sections[k];
        const sB = sections[k + 1];
        pushLocalPoly(bladeVertices, bladeUvs, [sA.leTop, sB.leTop, sB.teTop, sA.teTop], bladeColor, [
          [sA.t, 0], [sB.t, 0], [sB.t, 1], [sA.t, 1],
        ]);
        pushLocalPoly(bladeVertices, bladeUvs, [sA.teBot, sB.teBot, sB.leBot, sA.leBot], bladeColor, [
          [sA.t, 1], [sB.t, 1], [sB.t, 0], [sA.t, 0],
        ]);
        pushLocalPoly(bladeVertices, bladeUvs, [sA.leBot, sB.leBot, sB.leTop, sA.leTop], bladeColor, [
          [sA.t, 0], [sB.t, 0], [sB.t, 0.2], [sA.t, 0.2],
        ]);
        pushLocalPoly(bladeVertices, bladeUvs, [sA.teTop, sB.teTop, sB.teBot, sA.teBot], bladeColor, [
          [sA.t, 0.8], [sB.t, 0.8], [sB.t, 1], [sA.t, 1],
        ]);
      }
      const tip = sections[bladeSlices];
      pushLocalPoly(bladeVertices, bladeUvs, [tip.leTop, tip.leBot, tip.teBot, tip.teTop], bladeColor);
    }

    const finalCenter = transformPoint(id, c, worldSpace);
    const rawAxis: Vec3 = axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 1, 0] : [0, 0, 1];
    const finalAxis: Vec3 =
      isVertical && !worldSpace && !worldGroups.has(id)
        ? [-rawAxis[1], rawAxis[0], rawAxis[2]]
        : rawAxis;

    // Expand parent MeshGroup bounds around rotor disc plane without exceeding casing boundaries
    const g = obj[id];
    const discR = r * 0.9;
    const halfTh = Math.min(d * 0.8, 6.5);
    for (let i = 0; i < 3; i++) {
      const ext = discR * Math.sqrt(Math.max(0, 1 - finalAxis[i] * finalAxis[i])) + halfTh * Math.abs(finalAxis[i]);
      g.min[i] = Math.min(g.min[i], finalCenter[i] - ext);
      g.max[i] = Math.max(g.max[i], finalCenter[i] + ext);
    }

    rotors.push({
      id: `${id}-${rotorIndex}`,
      partId: id,
      bank,
      center: finalCenter,
      axis: finalAxis,
      spinSign,
      radiusMm: r,
      hubVertices,
      hubUvs,
      bladeVertices,
      bladeUvs,
      hubMaterial: 'fanHub',
      bladeMaterial: 'fanBlade',
    });
  }

  function tube(
    id: string,
    points: Vec3[],
    r: number,
    color: string,
    material: MaterialKey = 'braidedHose',
    radialSegs = 14,
    worldSpace = false,
  ) {
    const p = smooth(points);
    let cumLen = 0;
    const lengths: number[] = [0];
    for (let i = 1; i < p.length; i++) {
      cumLen += Math.hypot(...sub(p[i], p[i - 1]));
      lengths.push(cumLen);
    }
    const rings = p.map((point, i) => {
      const normal = unit(sub(p[Math.min(i + 1, p.length - 1)], p[Math.max(0, i - 1)]));
      const a = unit(cross(normal, Math.abs(normal[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
      const b = cross(normal, a);
      return Array.from({ length: radialSegs }, (_, j) => {
        const ang = (j * 2 * Math.PI) / radialSegs;
        return add(point, add(mul(a, r * Math.cos(ang)), mul(b, r * Math.sin(ang))));
      });
    });
    const ringCircum = Math.max(12, 2 * Math.PI * r);
    const emitTubePoly = (pts: Vec3[], uvs: readonly [number, number][]) => {
      if (worldSpace) emitPoly(id, pts, color, material, uvs);
      else poly(id, pts, color, material, uvs);
    };
    for (let i = 1; i < rings.length; i++) {
      const u0 = lengths[i - 1] / ringCircum;
      const u1 = lengths[i] / ringCircum;
      for (let j = 0; j < radialSegs; j++) {
        const k = (j + 1) % radialSegs;
        const v0 = j / radialSegs;
        const v1 = (j + 1) / radialSegs;
        emitTubePoly([rings[i - 1][j], rings[i - 1][k], rings[i][k], rings[i][j]], [
          [u0, v0], [u0, v1], [u1, v1], [u1, v0],
        ]);
      }
    }
  }

  function airflow(id: string, points: Vec3[], worldSpace = false) {
    const shift = id === 'side' ? RADIATOR_X_SHIFT_MM : id === 'psu' ? PSU_X_SHIFT_MM : 0;
    const world = points.map(([x, y, z]): Vec3 => {
      const shifted: Vec3 = [x + shift, y, z];
      return isVertical && !worldSpace ? toVerticalCoords(shifted) : shifted;
    });
    const p = world.length > 2 ? smooth(world) : world;
    let total = 0;
    const segments: FlowSegment[] = p.slice(1).map((end, i) => {
      const start = p[i];
      const length = Math.hypot(...sub(end, start));
      const offset = total;
      total += length;
      return { start, end, length, offset };
    });
    air[id].paths.push({ p, segments, total });
  }

  function cableRibbon(pathPts: Vec3[], strands: number, spacing: number, direction: Vec3, color: string) {
    for (let wire = 0; wire < strands; wire++) {
      const offset = mul(direction, (wire - (strands - 1) / 2) * spacing);
      tube('cables', pathPts.map((pt) => add(pt, offset)), 1.15, color, 'braidedCable', 8);
    }
  }

  // Case rails & feet
  for (const y of [0, 284]) for (const z of [0, 187]) box('case', [0, y, z], [420, 4, 4], '#292e36', 'chassisAnodized');
  for (const x of [0, 416]) for (const y of [0, 284]) box('case', [x, y, 0], [4, 4, 191], '#292e36', 'chassisAnodized');
  for (const x of [0, 416]) for (const z of [0, 187]) box('case', [x, 0, z], [4, 288, 4], '#242931', 'chassisAnodized');
  if (!isVertical) {
    for (const x of [28, 369]) for (const z of [16, 153]) box('case', [x, TABLE_Y_MM, z], [23, DESK_GAP_MM, 20], '#1b1f25', 'chassisAccent');
  } else {
    for (const x of [16, 248]) for (const z of [16, 155]) {
      worldBox('case', [x - 1, -7, z - 1], [26, 7, 22], '#2c333d', 'chassisAccent');
      worldBox('case', [x + 1, tableY, z + 1], [22, VERTICAL_STAND_HEIGHT_MM - 7, 18], '#15181e', 'chassisAnodized');
    }
    worldBox('case', [182, tableY, 34], [62, VERTICAL_STAND_HEIGHT_MM, 5], '#363d47', 'chassisAccent');
    worldBox('case', [182, tableY, 134], [62, VERTICAL_STAND_HEIGHT_MM, 5], '#363d47', 'chassisAccent');
    worldBox('case', [182, tableY, 39], [5, 5, 95], '#47505c', 'chassisAccent');
  }

  // Walnut desk & slate room floor
  box('desk', [-365, tableY - 12, -350], [1150, 12, 890], '#342922', 'deskWalnut', 280);
  for (const x of [-305, 679]) for (const z of [-290, 434]) {
    box('desk', [x, roomFloorY, z], [46, TABLE_HEIGHT_MM - 12, 46], '#1a1e24', 'chassisAnodized', 180);
  }
  box('roomFloor', [-690, roomFloorY - 24, -655], [1800, 24, 1500], '#161a1f', 'roomSlate', 360);
  for (let x = -540; x < 1110; x += 150) {
    box('roomFloor', [x, roomFloorY, -655], [1, 0.08, 1500], '#222830', 'roomSlate', 360);
  }
  for (let z = -505; z < 845; z += 150) {
    box('roomFloor', [-690, roomFloorY, z], [1800, 0.08, 1], '#222830', 'roomSlate', 360);
  }
  if (!isVertical) {
    for (const x of [28, 369]) for (const z of [16, 153]) {
      poly('desk', [[(x - 2) * CASE_X_SCALE, tableY + 0.05, z - 2], [(x - 2) * CASE_X_SCALE, tableY + 0.05, z + 22],
        [(x + 25) * CASE_X_SCALE, tableY + 0.05, z + 22], [(x + 25) * CASE_X_SCALE, tableY + 0.05, z - 2]], '#0c0f14', 'chassisAnodized');
    }
  } else {
    for (const x of [16, 248]) for (const z of [16, 155]) {
      emitPoly('desk', [[x - 2, tableY + 0.05, z - 2], [x - 2, tableY + 0.05, z + 22],
        [x + 26, tableY + 0.05, z + 22], [x + 26, tableY + 0.05, z - 2]], '#0c0f14', 'chassisAnodized');
    }
  }
  box('case', [2, 30, 13], [5, 68, 12], '#3c444f', 'chassisAccent');
  for (const y of [34, 51, 92]) box('case', [2, y, 25], [3, 4, 125], '#3c444f', 'chassisAccent');

  // Inner steel deck & dropped removable top tray
  for (const z of [5, 179]) box('frame', [8, 280, z], [382, 3, 8], '#2b313a', 'chassisAnodized');
  box('frame', [8, 280, 13], [16, 3, 166], '#262c34', 'chassisAnodized');
  box('frame', [387, 280, 13], [8, 3, 166], '#262c34', 'chassisAnodized');
  meshPanel('frame', [24, 281, 13], [1, 0, 0], [0, 0, 1], 266, 18, 7, 2.4);
  meshPanel('frame', [24, 281, 156], [1, 0, 0], [0, 0, 1], 363, 23, 7, 2.4);
  meshPanel('frame', [24, 281, 31], [1, 0, 0], [0, 0, 1], 14, 125, 7, 2.4);
  meshPanel('frame', [290, 281, 13], [1, 0, 0], [0, 0, 1], 97, 143, 7, 2.4);
  for (const z of [27, 157]) {
    box('frame', [32, 260, z], [256, 21, 4], '#232830', 'chassisAnodized');
    box('frame', [32, 280, z], [256, 3, 8], '#3b434e', 'chassisAccent');
    for (const x of [38, 151, 171, 282]) box('frame', [x, 283, z + 3], [4, 1, 4], '#85909d', 'heatsinkBrushed');
  }
  box('frame', [32, 280, 32], [8, 3, 125], '#262c34', 'chassisAnodized');
  box('frame', [281, 280, 32], [8, 3, 125], '#343b45', 'chassisAccent');
  box('frame', [158, 281, 35], [5, 2.4, 120], '#343b45', 'chassisAccent');

  // Side radiator bracket, floor rails, front/rear mounts, PSU cage, GPU anti-sag, mobo tray
  for (const y of [110, 249]) {
    for (const edge of [y, y + 7, y + 14]) box('frame', [16, edge, 182], [388, 2.4, 2], '#333b46', 'chassisAccent');
    for (const x of [17, 48, 112, 205, 298, 381, 400]) box('frame', [x, y, 182], [4, 16, 2], '#3d4652', 'chassisAccent');
  }
  for (const x of [12, 398]) {
    box('frame', [x, 110, 182], [8, 155, 2], '#323943', 'chassisAnodized');
    for (const y of [124, 248]) box('frame', [x, y, 182], [12, 4, 2], '#323943', 'chassisAnodized');
  }
  for (const z of [19, 166]) box('frame', [8, 4, z], [404, 4, 4], '#2a3038', 'chassisAnodized');
  for (const z of [25, 145]) {
    for (const edge of [z, z + 18]) box('frame', [8, 3, edge], [402, 2, 3], '#39414c', 'chassisAccent');
    for (let x = 9; x < 405; x += 25) box('frame', [x, 3, z + 3], [5, 2, 15], '#39414c', 'chassisAccent');
  }
  for (const x of [11, 105, 225, 345, 397]) box('frame', [x, 3, 42], [4, 1, 102], '#242a32', 'chassisAnodized');
  for (const z of [32, 152]) box('frame', [411, 16, z], [3, 128, 6], '#333b46', 'chassisAccent');
  for (const y of [16, 138]) box('frame', [411, y, 32], [3, 6, 126], '#333b46', 'chassisAccent');
  for (const y of [22, 133]) for (const z of [38, 146]) box('frame', [413, y, z], [1, 4, 4], '#808b98', 'heatsinkBrushed');
  meshPanel('frame', [414, 149, 27], [0, 0, 1], [0, 1, 0], 132, 114, 8, 2.2);
  for (const z of [22, 167]) box('frame', [406, 13, z], [5, 249, 6], '#29313b', 'chassisAnodized');
  for (const y of [120, 251]) box('frame', [3, y, 47], [6, 5, 135], '#343b45', 'chassisAccent');
  for (const y of [93, 114]) box('frame', [3, y, 28], [6, 4, 148], '#262b33', 'chassisAnodized');
  meshPanel('frame', [2.8, 96, 31], [0, 0, 1], [0, 1, 0], 140, 18, 7, 2);
  for (const y of [29, 48, 87, 96]) box('frame', [4, y, 27], [6, 2, 145], '#3b434e', 'chassisAccent');
  box('frame', [6, 27, 170], [6, 93, 6], '#3d4652', 'chassisAccent');
  box('frame', [259, 25, 9], [10, 232, 4], '#283039', 'chassisAnodized');
  for (const z of [4, 126]) {
    for (const y of [162, 266]) box('frame', [341, y, z], [70, 4, 4], '#39424d', 'chassisAccent');
    box('frame', [341, 166, z], [3.5, 100, 4], '#2e353f', 'chassisAnodized');
  }
  for (const y of [162, 266]) box('frame', [408, y, 4], [3.5, 4, 126], '#343b46', 'chassisAccent');
  for (const y of [175, 208, 240]) {
    box('frame', [333, y, 95], [7, 3, 13], '#3d4652', 'chassisAccent');
    box('frame', [333, y + 3, 95], [3, 6, 3], '#3d4652', 'chassisAccent');
  }
  box('frame', [272, 34, 12], [8, 68, 5], '#3a424d', 'chassisAccent');
  box('frame', [273, 41, 17], [12, 6, 36], '#3b4450', 'chassisAccent');
  box('frame', [274, 47, 45], [10, 2, 8], '#171b21', 'chassisAnodized');
  box('frame', [12, 29, 5], [313, 25, 2], '#252b33', 'chassisAnodized');
  box('frame', [12, 54, 5], [313, 92, 2], '#252b33', 'chassisAnodized');
  box('frame', [12, 240, 5], [313, 30, 2], '#252b33', 'chassisAnodized');
  for (const [x, width] of [
    [12, 45],
    [186, 81],
    [300, 25],
  ])
    box('frame', [x, 146, 5], [width, 94, 2], '#252b33', 'chassisAnodized');
  box('frame', [267, 146, 5], [33, 51, 2], '#252b33', 'chassisAnodized');
  for (const x of [57, 186, 267, 300]) box('frame', [x - 1, 146, 7], [2, 94, 1], '#323943', 'chassisAccent');
  for (const x of [44, 97, 219, 274]) {
    box('frame', [x, 42, 7], [13, 3, 3], '#3d4652', 'chassisAccent');
    box('frame', [x, 42, 7], [3, 9, 3], '#3d4652', 'chassisAccent');
  }
  for (const y of [48, 90, 128, 251]) for (const x of [25, 148, 241]) box('frame', [x, y, 7], [4, 4, 2], '#7f8997', 'heatsinkBrushed');
  for (const z of [46, 177]) box('frame', [2, 124, z], [3, 133, 4], '#363e48', 'chassisAccent');

  // Mesh shell, side filter, floor filter
  meshPanel('shell', [419, 8, 5], [0, 0, 1], [0, 1, 0], 181, 271, 4.8, 0.8);
  meshPanel('shell', [8, 287, 5], [1, 0, 0], [0, 0, 1], 381, 181, 4.8, 0.8);
  meshPanel('shell', [6, 7, 1], [1, 0, 0], [0, 1, 0], 408, 274, 4.8, 0.8);
  meshPanel('sideMesh', [6, 7, 190], [1, 0, 0], [0, 1, 0], 408, 274, 4.8, 0.8);
  if (!isRadExhaust) meshPanel('sideFilter', [30, 127, 192], [1, 0, 0], [0, 1, 0], 360, 120, 4.2, 1.15, '#20262e', '#1e242c', 3.2, 'dustFilter');
  meshPanel('shell', [1, 124, 50], [0, 0, 1], [0, 1, 0], 130, 133, 8.5, 1.6);
  meshPanel('floor', [8, 1, 24], [1, 0, 0], [0, 0, 1], 404, 142, 4.5, 0.65, '#20262e', '#1e242c', 4, 'dustFilter');
  box('shell', [389, 284, 5], [27, 4, 181], '#2a3039', 'chassisAnodized');
  for (const [z, width] of [
    [78, 9],
    [96, 5],
    [122, 13],
    [141, 13],
  ])
    box('shell', [399, 287.6, z], [5, 0.6, width], '#0b0e12', 'chassisAnodized');
  box('shell', [398, 287.7, 108], [7, 0.5, 7], '#9da8b5', 'heatsinkBrushed');
  box('shell', [1, 145, 9], [4, 119, 34], '#3e4652', 'chassisAccent');
  for (const y of [153, 169, 193, 208, 234, 250]) box('shell', [0.7, y, 16], [1, 7, 18], '#0e1217', 'chassisAnodized');
  box('shell', [1, 263, 125], [5, 17, 36], '#3a424d', 'chassisAccent');
  box('shell', [0.7, 266, 131], [1, 11, 25], '#0c1015', 'chassisAnodized');

  // Motherboard (X870M AORUS ELITE WIFI7), RAM (DDR5), SSD (9100 PRO)
  // Front PCB face with explicit [0..1] UVs so the procedural PCB trace layout spans the 244x244 board cleanly
  box('board', [14, 27, 7], [244, 244, 3.6], '#171f21', 'pcbDark');
  poly('board', [[14, 27, 11], [258, 27, 11], [258, 271, 11], [14, 271, 11]], '#182224', 'pcbDark', [
    [0, 0], [1, 0], [1, 1], [0, 1],
  ]);
  // VRM heatsinks + fin grooves + I/O armor
  box('board', [17, 160, 11], [29, 101, 20], '#373f4a', 'heatsinkBrushed');
  for (let y = 166; y < 254; y += 8) box('board', [19, y, 31], [24, 3, 1.5], '#586270', 'heatsinkBrushed');
  box('board', [58, 235, 11], [76, 17, 17], '#373f4a', 'heatsinkBrushed');
  for (let x = 64; x < 128; x += 8) box('board', [x, 237, 28], [3, 13, 1.5], '#586270', 'heatsinkBrushed');
  // Chipset heatsink & AM5 socket retention plate
  box('board', [219, 102, 11], [26, 25, 13], '#303742', 'heatsinkBrushed');
  box('board', [100, 182, 11], [56, 54, 2], '#85909d', 'heatsinkBrushed');
  // Reinforced steel PCIe x16 slot
  box('board', [29, 90, 11], [169, 5, 13], '#8f9aa6', 'heatsinkBrushed');
  // 4 DDR5 DIMM slots
  for (let i = 0; i < 4; i++) box('board', [165 + i * 11, 143, 11], [4, 98, 6], '#1b2028', 'chassisAnodized');
  // VRM power chokes
  for (let y = 170; y < 232; y += 10) box('board', [62, y, 11], [7, 7, 5], '#2a303a', 'chassisAccent');
  for (const x of [176, 198]) {
    box('ram', [x, 146, 15], [5, 93, 25], '#282f39', 'dimmBody');
    box('ram', [x - 0.2, 154, 35], [5.4, 78, 5.5], '#9eb0c4', 'dimmDiffuser');
  }
  box('ssd', [121, 111, 13], [70, 20, 8], '#262d36', 'ssdHeatsink');
  for (let x = 127; x < 187; x += 8) box('ssd', [x, 114, 21], [3, 14, 1.5], '#7f8b99', 'heatsinkBrushed');

  // Nautilus 360 RS block, left-exit (-X) braided hoses, 20-FPI radiator + 3x RS120
  box('pump', [102, 184, 12], [52, 50, 58], '#1f242c', 'chassisAnodized');
  box('pump', [104, 188, 70], [48, 42, 8.2], '#181c24', 'pumpCap');
  poly('pump', [[104, 188, 79], [152, 188, 79], [152, 230, 79], [104, 230, 79]], '#1d222b', 'pumpCap', [
    [0, 0], [1, 0], [1, 1], [0, 1],
  ]);
  box('pump', [117, 199, 79.2], [22, 5, 1], '#95a1b0', 'heatsinkBrushed');
  for (const [height, color] of [
    [9.5, '#252b34'],
    [-9.5, '#1e232b'],
  ] as [number, string][]) {
    box('pump', [96, 204 + height, 44], [7, 9, 10], '#7f8a96', 'heatsinkBrushed');
    const route: Vec3[] = HOSE_PATH.map(([x, y, z]) => [x, y + height, z]);
    tube('pump', route, 7.2, color, 'braidedHose', 14);
    box('pump', [14, 167 + height, 125], [11, 10, 6], '#7f8a96', 'heatsinkBrushed');
  }
  // Radiator end tanks + louvered 20-FPI core
  box('side', [12, 127, 130], [14, 120, 27], '#1e232a', 'chassisAnodized');
  box('side', [394, 127, 130], [14, 120, 27], '#1e232a', 'chassisAnodized');
  box('side', [26, 127, 130], [368, 4, 27], '#1e232a', 'chassisAnodized');
  box('side', [26, 243, 130], [368, 4, 27], '#1e232a', 'chassisAnodized');
  box('side', [26, 131, 130.5], [368, 112, 26], '#29303a', 'radiatorCore', 36);
  for (let x = 20; x < 401; x += 8) box('side', [x, 133, 129], [2, 108, 1.4], '#353d47', 'heatsinkBrushed');
  [90, 210, 330].forEach((x, idx) => {
    fanAssembly({
      id: 'side',
      bank: 'radiator',
      rotorIndex: idx,
      c: [x, 187, 169.5],
      size: 118,
      axis: 'z',
      depth: 25,
      hubColor: '#2c333d',
      bladeColor: '#252b34',
      bladeCount: 9,
      spinSign: isRadExhaust ? -1 : 1,
    });
    airflow('side', isRadExhaust ? [
      [x, 187, 122],
      [x, 187, 228],
    ] : [
      [x, 187, 228],
      [x, 187, 122],
    ]);
  });
  airflow('warm', [
    [158, 176, 118],
    [174, 191, 106],
    [174, 218, 97],
    [148, 243, 95],
    [104, 250, 94],
  ]);

  // Gigabyte RX 9070 GRE GAMING OC (charcoal shroud, brushed gunmetal backplate, copper heatpipes, Screen Cooling)
  for (const z of [12, 131]) box('gpu', [12, 47, z], [288, 7, 13], '#222730', 'gpuShroud');
  for (const x of [12, 106, 197, 292]) box('gpu', [x, 47, 25], [8, 7, 106], '#222730', 'gpuShroud');
  box('gpu', [13, 88, 16], [213, 4, 125], '#1b2028', 'pcbDark');
  for (let x = 20; x < 287; x += 4.6) box('gpu', [x, 54, 14], [1.65, 33, 129], '#828e9c', 'heatsinkBrushed');
  // 4 longitudinal copper heatpipes visible along fin edge and Screen Cooling cutout
  for (const [py, pz] of [[60, 42], [60, 112], [75, 58], [75, 96]]) {
    box('gpu', [36, py, pz], [248, 5, 5], '#c2784a', 'copperHeatpipe');
  }
  for (const x of [13, 106, 236, 291]) for (const z of [12, 139]) box('gpu', [x, 51, z], [7, 38, 5], '#222730', 'gpuShroud');
  box('gpu', [290, 51, 25], [10, 41, 106], '#2b323d', 'gpuShroud');
  for (const z of [12, 141]) box('gpu', [15, 86, z], [277, 3, 3], '#4c5664', 'chassisAccent');
  const plate = '#3a424d';
  box('gpu', [13, 92, 13], [224, 4, 102], plate, 'heatsinkBrushed');
  box('gpu', [13, 92, 115], [155, 4, 28], plate, 'heatsinkBrushed');
  box('gpu', [208, 92, 115], [29, 4, 28], plate, 'heatsinkBrushed');
  box('gpu', [237, 92, 13], [49, 4, 25], plate, 'heatsinkBrushed');
  box('gpu', [237, 92, 121], [49, 4, 22], plate, 'heatsinkBrushed');
  box('gpu', [286, 92, 13], [14, 4, 130], plate, 'heatsinkBrushed');
  for (const [x, z, sx, sz] of [
    [237, 38, 1, 1],
    [286, 38, -1, 1],
    [237, 121, 1, -1],
    [286, 121, -1, -1],
  ]) {
    const pts: Vec3[] = sx * sz > 0
      ? [[x, 96, z], [x, 96, z + sz * 7], [x + sx * 7, 96, z]]
      : [[x, 96, z], [x + sx * 7, 96, z], [x, 96, z + sz * 7]];
    poly('gpu', pts, plate, 'heatsinkBrushed');
  }
  const bracket = '#98a4b0';
  box('gpu', [0, 51, 24], [2, 4, 119], bracket, 'heatsinkBrushed');
  box('gpu', [0, 73, 24], [2, 15, 119], bracket, 'heatsinkBrushed');
  for (const z of [24, 53, 82, 111, 140]) box('gpu', [0, 55, z], [2, 18, 3], bracket, 'heatsinkBrushed');
  for (const z of [27, 56, 85, 114]) {
    for (const offset of [2, 10]) {
      const at = z + offset;
      poly('gpu', [[0, 55, at], [0, 73, at + 12], [0, 73, at + 15], [0, 55, at + 3]], bracket, 'heatsinkBrushed');
    }
  }
  for (const z of [34, 62, 91, 119]) box('gpu', [-0.35, 77, z], [0.65, 6, 13], '#0d1116', 'chassisAnodized');
  ([
    [60, 90],
    [153, 85],
    [246, 90],
  ] as Array<[number, number]>).forEach(([x, d], idx) =>
    fanAssembly({
      id: 'gpu',
      bank: 'gpu',
      rotorIndex: idx,
      c: [x, 46, 78],
      size: d,
      axis: 'y',
      depth: 3,
      hubColor: '#3a424d',
      bladeColor: '#21262e',
      square: false,
      bladeCount: 9,
      spinSign: idx === 1 ? -1 : 1,
    }),
  );
  for (const x of GPU_POWER_X) box('gpu', [x - 7.5, 91, 128], [15, 8, 13], '#161a20', 'chassisAnodized');
  airflow('gpu', [
    [253, 44, 80],
    [253, 86, 80],
    [244, 104, 52],
    [236, 144, 56],
  ]);
  airflow('gpu', [
    [266, 44, 92],
    [266, 86, 94],
    [282, 104, 118],
    [276, 136, 118],
  ]);
  for (const x of [70, 161]) {
    airflow('gpuSide', [
      [x, 72, 126],
      [x, 72, 148],
      [x, 85, 170],
      [x + 4, 110, 175],
    ]);
  }
  for (const x of [69, 157]) {
    airflow('gpuSide', [
      [x, 71, 28],
      [x, 71, 13],
      [x + 9, 76, 13],
      [x + 15, 82, 13],
    ]);
  }
  airflow('gpuRear', [
    [9, 65, 91],
    [-32, 65, 91],
  ]);
  airflow('warm', [
    [236, 146, 56],
    [232, 178, 66],
    [226, 212, 82],
    [222, 248, 94],
  ]);

  // Lian Li SP850 V2 & Braided Cables
  box('psu', [344.5, 166, 5], [63.5, 100, 125], '#1e2228', 'psuBody');
  // Brushed side spec badge plate (normal pointing -X toward interior)
  poly('psu', [[344.2, 186, 112], [344.2, 246, 112], [344.2, 246, 22], [344.2, 186, 22]], '#cbd3dc', 'psuLabel', [
    [1, 0], [1, 1], [0, 1], [0, 0],
  ]);
  fanAssembly({
    id: 'psu',
    bank: 'psu',
    rotorIndex: 0,
    c: [408.8, 216, 67.5],
    size: 86,
    axis: 'x',
    depth: 1.5,
    hubColor: '#48525e',
    bladeColor: '#232932',
    square: false,
    bladeCount: 9,
  });
  for (let i = 0; i < 8; i++) box('psu', [350 + i * 6, 266, 34], [2, 1.3, 88], '#6e7885', 'heatsinkBrushed');
  for (const [x, z, w, d] of [
    [349, 88, 15, 28],
    [368, 94, 11, 19],
    [362, 56, 8, 12],
    [379, 78, 10, 12],
    [391, 100, 10, 12],
  ]) {
    box('psu', [x, 162, z], [w, 4, d], '#13161b', 'chassisAnodized');
  }
  box('board', [240, 173, 12], [16, 40, 8], '#161a20', 'chassisAnodized');
  box('cables', [241, 175, 20], [14, 36, 8], '#232932', 'braidedCable');
  // Front-edge USB 3.2 19-pin, USB-C Type-E, and lower-edge F_PANEL / F_AUDIO motherboard headers
  box('board', [240, 114, 12], [14, 24, 7], '#161a20', 'chassisAnodized');
  box('cables', [241, 116, 19], [12, 20, 9], '#1c2430', 'ioCableJacket');
  box('board', [242, 146, 12], [11, 14, 7], '#161a20', 'chassisAnodized');
  box('cables', [243, 147, 19], [9, 12, 8], '#1e2632', 'ioCableJacket');
  box('board', [228, 30, 12], [18, 8, 6], '#1b2028', 'chassisAnodized');
  box('board', [42, 30, 12], [16, 8, 6], '#1b2028', 'chassisAnodized');

  // 24-pin ATX harness: sags lower over the front of the GPU Screen Cooling zone before climbing beside the PSU
  cableRibbon(
    [
      [357, 162, 102],
      [344, 132, 104],
      [322, 122, 98],
      [296, 126, 94],
      [314, 164, 96],
      [304, 192, 84],
      [286, 200, 63],
      [262, 194, 41],
      [247, 193, 27],
    ],
    10,
    2.05,
    [0, 1, 0],
    '#2a303a',
  );
  cableRibbon(
    [
      [374, 162, 103],
      [358, 136, 106],
      [334, 138, 104],
      [324, 158, 100],
    ],
    4,
    1.9,
    [0, 0, 1],
    '#232831',
  );
  box('board', [53, 255, 12], [19, 10, 8], '#161a20', 'chassisAnodized');
  box('cables', [55, 255, 20], [15, 10, 7], '#232932', 'braidedCable');
  cableRibbon(
    [
      [366, 162, 62],
      [348, 138, 76],
      [328, 152, 86],
      [324, 182, 84],
      [302, 208, 76],
      [272, 243, 43],
      [238, 259, 19],
      [131, 261, 18],
      [73, 261, 19],
      [62, 260, 26],
    ],
    5,
    1.65,
    [0, 0, 1],
    '#2f3641',
  );
  // Wide PSU-side Velcro collar binding ATX, EPS, USB, and Audio trunk beside the SP850 V2
  for (const x of [309, 338]) box('cables', [x, 166, 68], [2, 12, 48], '#5c5347', 'velcroStrap');
  for (const z of [68, 114]) box('cables', [309, 166, z], [31, 12, 2], '#5c5347', 'velcroStrap');
  box('cables', [309, 167, 116], [16, 10, 1.5], '#7a7062', 'velcroStrap');
  // Compact Velcro wrap pinning the GPU-top cable pile over the Screen Cooling cutout
  box('cables', [258, 100, 82], [10, 14, 24], '#524a3f', 'velcroStrap');

  // Dual 8-pin GPU PCIe leads + folded pigtail slack loops piled across the front/middle GPU backplate
  GPU_POWER_X.forEach((x, i) => {
    box('cables', [x - 6, 99, 132], [12, 7, 11], '#171b22', 'chassisAnodized');
    const socketX = 384 + i * 12;
    const socketZ = 84 + i * 22;
    cableRibbon(
      [
        [x, 104, 135],
        [x + 16, 110, 122],
        [232 + i * 10, 108 - i * 2, 104 - i * 10],
        [268 + i * 8, 106 - i * 2, 92 - i * 6],
        [296 + i * 6, 112, 100 + i * 6],
        [338 + i * 6, 134, 100 + i * 6],
        [socketX, 152, socketZ],
        [socketX, 162, socketZ],
      ],
      5,
      1.7,
      [0, 0, 1],
      i ? '#343c47' : '#252b34',
    );
    // Folded PCIe pigtail / slack loop resting directly on top of the Screen Cooling cutout
    cableRibbon(
      [
        [x + 28, 106 + i * 2, 116 - i * 8],
        [244 + i * 6, 103 + i * 3, 98 - i * 10],
        [278 + i * 4, 102 + i * 4, 78 - i * 6],
        [286 + i * 2, 112 + i * 2, 92 - i * 4],
        [254 + i * 4, 115 + i * 2, 104 - i * 6],
        [218 + i * 6, 108 + i * 2, 110 - i * 6],
      ],
      4,
      1.5,
      [0, 1, 0],
      i ? '#2e3540' : '#212730',
    );
  });

  // Slim PWM fan/splitter leads crossing the front GPU backplate toward the PSU-side corridor
  for (const [zOff, yPeak] of [[70, 110], [108, 116]] as const) {
    cableRibbon(
      [
        [248, 104, zOff],
        [274, yPeak, zOff - 6],
        [298, yPeak - 4, zOff + 8],
        [320, 128, zOff + 10],
      ],
      3,
      1.2,
      [0, 1, 0],
      '#222831',
    );
  }

  // Case front-I/O cables (USB 3.0 19-pin, USB-C Type-E, HD Audio, F_PANEL) beside PSU and across GPU
  const routeIoCable = (
    trunkPts: Vec3[],
    radius: number,
    color: string,
    material: MaterialKey,
    roofZ: number,
  ) => {
    if (isVertical) {
      tube('cables', trunkPts, radius, color, material, 10);
      const entryWorld = transformPoint('cables', trunkPts[0]);
      const innerZ = Math.min(roofZ, 120);
      tube(
        'cables',
        [
          [296, 382, roofZ],
          [248, 366, innerZ],
          [184, 344, innerZ],
          [136, 320, innerZ],
          entryWorld,
        ],
        radius,
        color,
        material,
        10,
        true,
      );
    } else {
      tube('cables', [[400, 282, roofZ], [372, 272, roofZ], ...trunkPts], radius, color, material, 10);
    }
  };

  // Thick USB 3.0 19-pin cable beside PSU and sweeping across the GPU Screen Cooling cutout
  routeIoCable(
    [
      [336, 252, 106],
      [326, 198, 100],
      [324, 138, 100],
      [302, 106, 94],
      [276, 103, 76],
      [252, 104, 60],
      [236, 112, 42],
      [246, 124, 24],
    ],
    3.6,
    '#1b2330',
    'ioCableJacket',
    122,
  );
  // USB-C Type-E cable beside PSU and across Screen Cooling to motherboard Type-E header
  routeIoCable(
    [
      [332, 250, 90],
      [322, 194, 84],
      [320, 136, 84],
      [290, 109, 72],
      [262, 108, 56],
      [240, 122, 38],
      [247, 152, 24],
    ],
    2.7,
    '#1e2634',
    'ioCableJacket',
    141,
  );
  // HD Audio (F_AUDIO) cable beside PSU, draped across GPU backplate (y = 101 below SSD) to lower-left header
  routeIoCable(
    [
      [338, 248, 74],
      [326, 192, 68],
      [322, 132, 66],
      [286, 102, 62],
      [254, 101, 52],
      [220, 102, 52],
      [192, 102, 46],
      [162, 101, 36],
      [110, 101, 20],
      [54, 101, 16],
      [10, 99, 15],
      [10, 42, 15],
      [48, 35, 16],
    ],
    2.3,
    '#19202b',
    'ioCableJacket',
    82,
  );
  // F_PANEL harness beside PSU, crossing front GPU corner and dropping past GPU front tip (x > 300)
  if (isVertical) {
    tube(
      'cables',
      [
        [296, 382, 96],
        [244, 364, 90],
        [180, 340, 76],
        [132, 316, 66],
        transformPoint('cables', [329, 246, 60]),
      ],
      1.8,
      '#242a33',
      'braidedCable',
      8,
      true,
    );
  }
  cableRibbon(
    [
      ...(isVertical ? [] : [[398, 282, 96] as Vec3, [352, 274, 80] as Vec3, [336, 256, 66] as Vec3]),
      [329, 246, 60],
      [318, 188, 54],
      [316, 132, 52],
      [282, 103, 50],
      [318, 98, 44],
      [318, 62, 26],
      [296, 38, 20],
      [236, 36, 18],
    ],
    4,
    1.35,
    [0, 0, 1],
    '#242a33',
  );
  box('cables', [4, 266, 128], [10, 12, 24], '#1a1f26', 'chassisAnodized');
  tube(
    'cables',
    [
      [13, 272, 138],
      [29, 272, 129],
      [31, 266, 70],
      [46, 266, 30],
      [130, 267, 21],
      [263, 266, 21],
      [326, 270, 22],
      [346, 274, 23],
      [356, 273, 25],
    ],
    3.2,
    '#252b34',
    'braidedCable',
    10,
  );
  box('cables', [350, 266, 18], [13, 8, 14], '#232932', 'braidedCable');
  box('psu', [348, 264.5, 16], [17, 2, 18], '#14181e', 'chassisAnodized');
  airflow('psu', [
    [451, 216, 67.5],
    [409, 216, 67.5],
  ]);
  airflow('psu', [
    [376, 267, 67.5],
    [376, 325, 67.5],
  ]);

  // Top exhaust/intake & touching bottom intake fans + passive vents
  [99, 222].forEach((x, idx) => {
    fanAssembly({
      id: 'top',
      bank: 'top',
      rotorIndex: idx,
      c: [x, 275.5, 94],
      size: 118,
      axis: 'y',
      depth: 15,
      hubColor: '#3a414c',
      bladeColor: '#252b34',
      bladeCount: 9,
      spinSign: isTopIntake ? -1 : 1,
    });
    airflow('top', isTopIntake ? [
      [x, 337, 94],
      [x, 248, 94],
    ] : [
      [x, 248, 94],
      [x, 337, 94],
    ]);
  });
  if (hasBottomFans) {
    const bottomHeight = 27;
    BOTTOM_FAN_CENTERS.forEach((x, idx) => {
      fanAssembly({
        id: 'bottom',
        bank: 'bottom',
        rotorIndex: idx,
        c: [x, 4 + bottomHeight / 2, 95],
        size: BOTTOM_FAN_WIDTH_MM,
        axis: 'y',
        depth: bottomHeight,
        hubColor: '#363d47',
        bladeColor: '#222730',
        bladeCount: 5,
        reverseBlades: true,
      });
      if (!isVertical) {
        airflow('bottom', [
          [x, TABLE_Y_MM + 3, -32],
          [x, TABLE_Y_MM + 3, 95],
          [x, 42, 95],
        ]);
      } else if (hasUpperGpuLouver && idx === 2) {
        airflow('bottom', [
          [x, -8, 95],
          [x, 31, 95],
          [x - 14, 42, 92],
          [x - 36, 62, 86],
        ]);
      } else {
        airflow('bottom', [
          [x, -8, 95],
          [x, 42, 95],
        ]);
      }
    });
    if (hasBottomSpacers) {
      // Two 12 mm hollow 120 mm spacers mounted above the lower & middle P12 Pro Reverse fans (yh = 31..43 -> X = 245..257, 2 mm from GPU)
      for (const cx of [BOTTOM_FAN_CENTERS[0], BOTTOM_FAN_CENTERS[1]]) {
        squareFanShroud({
          id: 'bottom',
          c: [cx, 37, 95],
          size: BOTTOM_FAN_WIDTH_MM,
          axis: 'y',
          depth: 12,
          faceColor: '#2a313b',
          outerColor: '#232932',
          boreColor: '#20262f',
          boreRatio: 0.92,
        });
      }
    }
    if (hasUpperGpuLouver) {
      // 120 mm louvered air-vent grill on GPU-facing outlet (yh = 31..42 -> X = 246..257) of upper P12 Pro Reverse (slot 2)
      const lx0 = BOTTOM_FAN_CENTERS[2] - BOTTOM_FAN_WIDTH_MM / 2;
      const lx1 = BOTTOM_FAN_CENTERS[2] + BOTTOM_FAN_WIDTH_MM / 2;
      const lz0 = 35;
      const lz1 = 155;
      const lyBase = 31;
      const lDepth = 11;
      // Perimeter mounting flange, upper bypass-blocking hood, and side guide skirts
      box('bottom', [lx0, lyBase, lz0], [7, 3.5, 120], '#1c2128', 'fanShroud');
      box('bottom', [lx1 - 7, lyBase, lz0], [7, lDepth, 120], '#1c2128', 'fanShroud');
      box('bottom', [lx0 + 7, lyBase, lz0], [106, lDepth, 5], '#1f252d', 'fanShroud');
      box('bottom', [lx0 + 7, lyBase, lz1 - 5], [106, lDepth, 5], '#1f252d', 'fanShroud');
      for (const sx of [lx0 + 7.5, lx1 - 7.5]) {
        for (const sz of [lz0 + 7.5, lz1 - 7.5]) {
          box('bottom', [sx - 4.5, lyBase + 3.5, sz - 4.5], [9, 1.0, 9], '#242b34', 'fanShroud');
          box('bottom', [sx - 1.5, lyBase + 4.5, sz - 1.5], [3, 0.8, 3], '#8f9aa6', 'heatsinkBrushed');
        }
      }
      // Six angled louver slats sloping downward (-xh -> -Y) across the GPU-facing exit (yh = 31.5..41.5)
      const slatThick = 2.0;
      const slatSlopeDx = -10;
      const slatZb = lz0 + 5;
      const slatZf = lz1 - 5;
      const slatYb = lyBase + 0.5;
      const slatYf = lyBase + lDepth - 0.5;
      for (const xBack of [242, 259, 276, 293, 310, 327]) {
        const xFront = xBack + slatSlopeDx;
        const p: Vec3[] = [
          [xBack, slatYb, slatZb],
          [xBack + slatThick, slatYb, slatZb],
          [xFront + slatThick, slatYf, slatZb],
          [xFront, slatYf, slatZb],
          [xBack, slatYb, slatZf],
          [xBack + slatThick, slatYb, slatZf],
          [xFront + slatThick, slatYf, slatZf],
          [xFront, slatYf, slatZf],
        ];
        for (const face of [
          [3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [7, 6, 2, 3], [4, 7, 3, 0], [1, 2, 6, 5],
        ]) {
          poly('bottom', face.map((idx) => p[idx]), '#2a313c', 'fanShroud', undefined, 64);
        }
      }
      airflow('bottom', [
        [BOTTOM_FAN_CENTERS[2] - 18, 36, 90],
        [BOTTOM_FAN_CENTERS[2] - 48, 92, 84],
      ]);
    } else {
      airflow('bottom', [
        [BOTTOM_FAN_CENTERS[2], 33, 95],
        [BOTTOM_FAN_CENTERS[2], 122, 95],
      ]);
    }
  }
  if (isVertical) {
    // Lian Li B4-mATX Vertical AeroDeck (407 × 191 × 41.2 mm real -> scaled to match 400/420 chassis top-flush)
    const adX0 = VERTICAL_CASE_DEPTH_MM;
    const adX1 = adX0 + AERODECK_DEPTH_MM;
    const adY0 = AERODECK_Y0;
    const adY1 = AERODECK_Y1;
    const bottomRailH = AERODECK_BOTTOM_RAIL_MM;
    const roofBezelH = adY1 - AERODECK_ROOF_IO_Y;
    const fanSpanH = AERODECK_ROOF_IO_Y - AERODECK_FAN_START_MM;
    for (const z of [0, 187]) {
      worldBox('aerodeck', [adX0, adY0, z], [AERODECK_DEPTH_MM, bottomRailH, 4], '#272d35', 'chassisAnodized');
      worldBox('aerodeck', [adX0, AERODECK_ROOF_IO_Y, z], [AERODECK_DEPTH_MM, roofBezelH, 4], '#272d35', 'chassisAnodized');
      worldBox('aerodeck', [adX0, AERODECK_FAN_START_MM, z], [8, fanSpanH, 4], '#222830', 'chassisAnodized');
      worldBox('aerodeck', [adX1 - 5, AERODECK_FAN_START_MM, z], [5, fanSpanH, 4], '#313944', 'chassisAccent');
      worldBox('aerodeck', [adX0 + 8, AERODECK_FAN_START_MM, z + 1.5], [AERODECK_DEPTH_MM - 13, 3, 1], '#4c6070', 'temperedGlass');
      worldBox('aerodeck', [adX0 + 8, AERODECK_FAN_START_MM + 3, z + 1.5], [AERODECK_DEPTH_MM - 13, fanSpanH - 6, 1], '#4c6070', 'temperedGlass');
      worldBox('aerodeck', [adX0 + 8, AERODECK_ROOF_IO_Y - 3, z + 1.5], [AERODECK_DEPTH_MM - 13, 3, 1], '#4c6070', 'temperedGlass');
    }
    worldBox('aerodeck', [adX0, adY0, 4], [AERODECK_DEPTH_MM, bottomRailH, 183], '#222830', 'chassisAnodized');
    worldBox('aerodeck', [adX0, AERODECK_ROOF_IO_Y, 4], [AERODECK_DEPTH_MM, roofBezelH, 183], '#2a3039', 'chassisAnodized');
    for (const [zOff, w] of [[78, 9], [96, 5], [122, 13], [141, 13]]) {
      worldBox('aerodeck', [adX0 + 16, adY1 - 0.5, zOff], [6, 0.7, w], '#0b0e12', 'chassisAnodized');
    }
    worldBox('aerodeck', [adX0 + 15, adY1 - 0.4, 108], [8, 0.6, 7], '#9da8b5', 'heatsinkBrushed');
    meshPanel('aerodeck', [adX1 - 4.0, AERODECK_FAN_START_MM, 5], [0, 0, 1], [0, 1, 0], 181, fanSpanH, 5.2, 1.0, '#1c222a', '#161b22', 3.5, 'dustFilter');
    meshPanel('aerodeck', [adX1 - 1.8, AERODECK_FAN_START_MM, 5], [0, 0, 1], [0, 1, 0], 181, fanSpanH, 5.2, 1.0, '#2a313b', '#38404c', 3.5, 'steelMesh');
    const woodSlatCount = 13;
    const woodSlatW = 5.4;
    const woodSlatPitch = 14.0;
    const woodFirstCenterZ = 11.5;
    for (let i = 0; i < woodSlatCount; i++) {
      const z0 = woodFirstCenterZ + i * woodSlatPitch - woodSlatW / 2;
      worldBox('aerodeck', [adX1 - 1.4, AERODECK_FAN_START_MM, z0], [4.4, fanSpanH, woodSlatW], '#a26d47', 'walnutWood', 90);
    }
    AERODECK_FAN_CENTERS.forEach((y, idx) => {
      fanAssembly({
        id: 'aerodeck',
        bank: 'aerodeck',
        rotorIndex: idx,
        c: [adX0 + 21.5, y, 95],
        size: BOTTOM_FAN_WIDTH_MM,
        axis: 'x',
        depth: 25,
        hubColor: '#363d47',
        bladeColor: '#222730',
        bladeCount: 5,
        worldSpace: true,
      });
      airflow('aerodeck', [
        [adX1 + 52, y, 95],
        [adX0 + 2, y, 95],
        ...(!hasBottomFans ? [[adX0 - 48, y, 95] as Vec3] : []),
      ], true);
    });
  }
  airflow('vents', [
    [211, 99, 167],
    [211, 99, 221],
  ]);
  airflow('vents', [
    [23, 181, 123],
    [isVertical ? -28 : -33, 181, 123],
  ]);
  airflow('vents', [
    [391, 93, 82],
    [451, 93, 82],
  ]);
  airflow('vents', [
    [333, 68, 26],
    [333, 68, -28],
  ]);

  return { groups, obj, flows, air, rotors };
}
