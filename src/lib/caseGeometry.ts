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

export interface MeshGroup extends ComponentSpec {
  index: number;
  vertices: number[];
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

export function nearestFloorEdge(x: number, z: number) {
  const rear = Math.max(0, x);
  const front = Math.max(0, CASE_FRONT_MM - x);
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
      'GV-R907GREGAMING OC-12GD (288 × 132 × 50 mm, dual 8-pin). Documented Screen Cooling cutout at tip (x = 237..286) blasts straight toward center top exhaust; exposed transverse fins discharge laterally (±Z); 4 slanted rear I/O vents exchange passively. Separate Adrenalin curve steps slightly earlier (77→33%, 86→56%, 95→100%, Zero RPM on).',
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
    name: 'ATX, EPS, 2 PCIe leads & AC',
    color: '#98a6b6',
    detail:
      '24-pin ATX and 8-pin EPS harnesses route via a Velcro-strapped bundle on the PSU left (x ≈ 312..328) to the board. Two separate 8-pin PCIe leads loop below the PSU to the GPU. AC extension runs along the upper far rail.',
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
    flow: 'Front GPU fan exhausts upward through the backplate cutout toward center top; transverse fins discharge laterally (±Z) inside case; rear I/O vents exchange passively.',
    fix: 'Fix (alpha.4): Top exhaust leads bottom intake (47% vs 39% at 81°C hs; 61% vs 51% at 87°C hs) to pull the Screen Cooling jet out before warm side-fin air recirculates; GPU curve nudges 77→33%, 86→56%.',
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

export function buildCaseGeometry(): {
  groups: MeshGroup[];
  obj: Record<string, MeshGroup>;
  flows: FlowGroup[];
  air: Record<string, FlowGroup>;
} {
  const groups: MeshGroup[] = COMPONENT_SPECS.map((spec, i) => ({
    ...spec,
    index: i + 1,
    vertices: [],
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  }));
  groups.push({ id: 'desk', name: 'Tabletop', detail: '', color: '#263747', index: 0,
    vertices: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
  groups.push({ id: 'roomFloor', name: 'Room floor', detail: '', color: '#35414a', index: 0,
    vertices: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
  const obj = Object.fromEntries(groups.map((g) => [g.id, g]));
  const flows: FlowGroup[] = FLOW_SPECS.map((spec) => ({ ...spec, paths: [] }));
  const air = Object.fromEntries(flows.map((f) => [f.id, f]));

  const light = unit([0.4, 1, 0.75]);
  const chassisGroups = new Set(['case', 'frame', 'shell', 'sideMesh', 'floor']);
  function poly(id: string, referencePoints: Vec3[], hex: string) {
    const points = referencePoints.map(([x, y, z]): Vec3 => {
      if (id === 'side' || id === 'sideFilter') x += RADIATOR_X_SHIFT_MM;
      else if (id === 'psu') x += PSU_X_SHIFT_MM;
      else if (id === 'cables') x += PSU_X_SHIFT_MM * clamp((x - 285) / 55, 0, 1);
      else if (chassisGroups.has(id)) x *= CASE_X_SCALE;
      return [x, y, z];
    });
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
    for (let i = 1; i < points.length - 1; i++) {
      for (const p of [points[0], points[i], points[i + 1]]) {
        g.vertices.push(p[0], p[1], p[2], color[0], color[1], color[2]);
      }
    }
  }
  function box(id: string, [x, y, z]: Vec3, [a, b, c]: Vec3, hex: string) {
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
      poly(id, face.map((idx) => p[idx]), hex);
    }
  }
  function meshPanel(
    id: string,
    origin: Vec3,
    u: Vec3,
    v: Vec3,
    width: number,
    height: number,
    pitch: number,
    bar: number,
    rimColor = '#667782',
    barColor = '#576874',
    rim = 4,
  ) {
    const at = (x: number, y: number): Vec3 => add(origin, add(mul(u, x), mul(v, y)));
    const strip = (x: number, y: number, a: number, b: number, color: string) =>
      poly(id, [at(x, y), at(x + a, y), at(x + a, y + b), at(x, y + b)], color);
    for (const y of [0, height - rim]) strip(0, y, width, rim, rimColor);
    for (const x of [0, width - rim]) strip(x, rim, rim, height - rim * 2, rimColor);
    for (let x = rim; x < width - rim; x += pitch) strip(x, rim, Math.min(bar, width - rim - x), height - rim * 2, barColor);
    for (let y = rim + pitch; y < height - rim; y += pitch) strip(rim, y, width - rim * 2, Math.min(bar, height - rim - y), barColor);
  }
  function fan(id: string, c: Vec3, size: number, axis: 'x' | 'y' | 'z', depth: number, color: string, square = true) {
    const r = size / 2;
    const n = 32;
    const place = (x: number, y: number, d: number): Vec3 => add(c, axis === 'z' ? [x, y, d] : axis === 'x' ? [d, y, x] : [x, d, y]);
    const ring = (a: number, s: number, d: number): Vec3 => place(Math.cos(a) * r * s, Math.sin(a) * r * s, d);
    const border = (a: number, d: number): Vec3 => ring(a, square ? 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : 1, d);
    const d = depth / 2;
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n;
      const b = ((i + 1) * 2 * Math.PI) / n;
      for (const q of [d, -d]) poly(id, [border(a, q), border(b, q), ring(b, 0.89, q), ring(a, 0.89, q)], '#4d606e');
      poly(id, [border(a, d), border(a, -d), border(b, -d), border(b, d)], '#34444f');
      poly(id, [ring(a, 0.89, d), ring(b, 0.89, d), ring(b, 0.89, -d), ring(a, 0.89, -d)], '#394c58');
    }
    for (let i = 0; i < 7; i++) {
      const a = (i * 2 * Math.PI) / 7;
      poly(
        id,
        [
          [0.2, 0.12],
          [0.42, -0.04],
          [0.83, 0.11],
          [0.82, 0.34],
          [0.61, 0.58],
          [0.38, 0.49],
        ].map(([rad, ang]) => ring(a + ang, rad, 0)),
        '#829cac',
      );
    }
    for (const q of [Math.min(d, 2), -Math.min(d, 2)]) {
      poly(
        id,
        Array.from({ length: 20 }, (_, i) => ring((i * Math.PI) / 10, 0.22, q)),
        color,
      );
    }
  }
  function tube(id: string, points: Vec3[], r: number, color: string) {
    const p = smooth(points);
    const rings = p.map((point, i) => {
      const normal = unit(sub(p[Math.min(i + 1, p.length - 1)], p[Math.max(0, i - 1)]));
      const a = unit(cross(normal, Math.abs(normal[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
      const b = cross(normal, a);
      return Array.from({ length: 8 }, (_, j) =>
        add(point, add(mul(a, r * Math.cos((j * Math.PI) / 4)), mul(b, r * Math.sin((j * Math.PI) / 4)))),
      );
    });
    for (let i = 1; i < rings.length; i++) {
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8;
        poly(id, [rings[i - 1][j], rings[i - 1][k], rings[i][k], rings[i][j]], color);
      }
    }
  }
  function airflow(id: string, points: Vec3[]) {
    const shift = id === 'side' ? RADIATOR_X_SHIFT_MM : id === 'psu' ? PSU_X_SHIFT_MM : 0;
    const world = shift ? points.map(([x, y, z]): Vec3 => [x + shift, y, z]) : points;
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
      tube('cables', pathPts.map((pt) => add(pt, offset)), 1.15, color);
    }
  }

  // Case rails & feet
  for (const y of [0, 284]) for (const z of [0, 187]) box('case', [0, y, z], [420, 4, 4], '#8a9da9');
  for (const x of [0, 416]) for (const y of [0, 284]) box('case', [x, y, 0], [4, 4, 191], '#8a9da9');
  for (const x of [0, 416]) for (const z of [0, 187]) box('case', [x, 0, z], [4, 288, 4], '#718491');
  for (const x of [28, 369]) for (const z of [16, 153]) box('case', [x, TABLE_Y_MM, z], [23, DESK_GAP_MM, 20], '#3f4b52');
  box('desk', [-365, TABLE_Y_MM - 12, -350], [1150, 12, 890], '#253545');
  for (const x of [-305, 679]) for (const z of [-290, 434]) {
    box('desk', [x, ROOM_FLOOR_Y_MM, z], [46, TABLE_HEIGHT_MM - 12, 46], '#344857');
  }
  box('roomFloor', [-690, ROOM_FLOOR_Y_MM - 24, -655], [1800, 24, 1500], '#35414a');
  for (let x = -540; x < 1110; x += 150) {
    box('roomFloor', [x, ROOM_FLOOR_Y_MM, -655], [1, 0.08, 1500], '#46545d');
  }
  for (let z = -505; z < 845; z += 150) {
    box('roomFloor', [-690, ROOM_FLOOR_Y_MM, z], [1800, 0.08, 1], '#46545d');
  }
  for (const x of [28, 369]) for (const z of [16, 153]) {
    poly('desk', [[(x - 2) * CASE_X_SCALE, TABLE_Y_MM + 0.05, z - 2], [(x - 2) * CASE_X_SCALE, TABLE_Y_MM + 0.05, z + 22],
      [(x + 25) * CASE_X_SCALE, TABLE_Y_MM + 0.05, z + 22], [(x + 25) * CASE_X_SCALE, TABLE_Y_MM + 0.05, z - 2]], '#111c25');
  }
  box('case', [2, 30, 13], [5, 68, 12], '#647682');
  for (const y of [34, 51, 92]) box('case', [2, y, 25], [3, 4, 125], '#647682');

  // Inner steel deck & dropped removable top tray
  for (const z of [5, 179]) box('frame', [8, 280, z], [382, 3, 8], '#596773');
  box('frame', [8, 280, 13], [16, 3, 166], '#53616b');
  box('frame', [387, 280, 13], [8, 3, 166], '#53616b');
  meshPanel('frame', [24, 281, 13], [1, 0, 0], [0, 0, 1], 266, 18, 7, 2.4);
  meshPanel('frame', [24, 281, 156], [1, 0, 0], [0, 0, 1], 363, 23, 7, 2.4);
  meshPanel('frame', [24, 281, 31], [1, 0, 0], [0, 0, 1], 14, 125, 7, 2.4);
  meshPanel('frame', [290, 281, 13], [1, 0, 0], [0, 0, 1], 97, 143, 7, 2.4);
  for (const z of [27, 157]) {
    box('frame', [32, 260, z], [256, 21, 4], '#475461');
    box('frame', [32, 280, z], [256, 3, 8], '#71808b');
    for (const x of [38, 151, 171, 282]) box('frame', [x, 283, z + 3], [4, 1, 4], '#82929f');
  }
  box('frame', [32, 280, 32], [8, 3, 125], '#53616b');
  box('frame', [281, 280, 32], [8, 3, 125], '#667582');
  box('frame', [158, 281, 35], [5, 2.4, 120], '#697783');

  // Side radiator bracket, floor rails, front/rear mounts, PSU cage, GPU anti-sag, mobo tray
  for (const y of [110, 249]) {
    for (const edge of [y, y + 7, y + 14]) box('frame', [16, edge, 182], [388, 2.4, 2], '#627683');
    for (const x of [17, 48, 112, 205, 298, 381, 400]) box('frame', [x, y, 182], [4, 16, 2], '#728895');
  }
  for (const x of [12, 398]) {
    box('frame', [x, 110, 182], [8, 155, 2], '#657884');
    for (const y of [124, 248]) box('frame', [x, y, 182], [12, 4, 2], '#657884');
  }
  for (const z of [19, 166]) box('frame', [8, 4, z], [404, 4, 4], '#536773');
  for (const z of [25, 145]) {
    for (const edge of [z, z + 18]) box('frame', [8, 3, edge], [402, 2, 3], '#687987');
    for (let x = 9; x < 405; x += 25) box('frame', [x, 3, z + 3], [5, 2, 15], '#687987');
  }
  for (const x of [11, 105, 225, 345, 397]) box('frame', [x, 3, 42], [4, 1, 102], '#485762');
  for (const z of [32, 152]) box('frame', [411, 16, z], [3, 128, 6], '#607282');
  for (const y of [16, 138]) box('frame', [411, y, 32], [3, 6, 126], '#607282');
  for (const y of [22, 133]) for (const z of [38, 146]) box('frame', [413, y, z], [1, 4, 4], '#7e909b');
  meshPanel('frame', [414, 149, 27], [0, 0, 1], [0, 1, 0], 132, 114, 8, 2.2);
  for (const z of [22, 167]) box('frame', [406, 13, z], [5, 249, 6], '#4a6170');
  for (const y of [120, 251]) box('frame', [3, y, 47], [6, 5, 135], '#627482');
  for (const y of [93, 114]) box('frame', [3, y, 28], [6, 4, 148], '#475762');
  meshPanel('frame', [2.8, 96, 31], [0, 0, 1], [0, 1, 0], 140, 18, 7, 2);
  for (const y of [29, 48, 87, 96]) box('frame', [4, y, 27], [6, 2, 145], '#758694');
  box('frame', [6, 27, 170], [6, 93, 6], '#778a96');
  box('frame', [259, 25, 9], [10, 232, 4], '#425b62');
  for (const z of [4, 126]) {
    for (const y of [162, 266]) box('frame', [341, y, z], [70, 4, 4], '#6a7986');
    box('frame', [341, 166, z], [3.5, 100, 4], '#556c7d');
  }
  for (const y of [162, 266]) box('frame', [408, y, 4], [3.5, 4, 126], '#5c7182');
  for (const y of [175, 208, 240]) {
    box('frame', [333, y, 95], [7, 3, 13], '#758794');
    box('frame', [333, y + 3, 95], [3, 6, 3], '#758794');
  }
  box('frame', [272, 34, 12], [8, 68, 5], '#6a7e8d');
  box('frame', [273, 41, 17], [12, 6, 36], '#687e91');
  box('frame', [274, 47, 45], [10, 2, 8], '#263440');
  box('frame', [12, 29, 5], [313, 25, 2], '#455862');
  box('frame', [12, 54, 5], [313, 92, 2], '#455862');
  box('frame', [12, 240, 5], [313, 30, 2], '#455862');
  for (const [x, width] of [
    [12, 45],
    [186, 81],
    [300, 25],
  ])
    box('frame', [x, 146, 5], [width, 94, 2], '#455862');
  box('frame', [267, 146, 5], [33, 51, 2], '#455862');
  for (const x of [57, 186, 267, 300]) box('frame', [x - 1, 146, 7], [2, 94, 1], '#52646e');
  for (const x of [44, 97, 219, 274]) {
    box('frame', [x, 42, 7], [13, 3, 3], '#6e808b');
    box('frame', [x, 42, 7], [3, 9, 3], '#6e808b');
  }
  for (const y of [48, 90, 128, 251]) for (const x of [25, 148, 241]) box('frame', [x, y, 7], [4, 4, 2], '#81919b');
  for (const z of [46, 177]) box('frame', [2, 124, z], [3, 133, 4], '#647582');

  // Mesh shell, side filter, floor filter
  meshPanel('shell', [419, 8, 5], [0, 0, 1], [0, 1, 0], 181, 271, 4.8, 0.8);
  meshPanel('shell', [8, 287, 5], [1, 0, 0], [0, 0, 1], 381, 181, 4.8, 0.8);
  meshPanel('shell', [6, 7, 1], [1, 0, 0], [0, 1, 0], 408, 274, 4.8, 0.8);
  meshPanel('sideMesh', [6, 7, 190], [1, 0, 0], [0, 1, 0], 408, 274, 4.8, 0.8);
  meshPanel('sideFilter', [30, 127, 192], [1, 0, 0], [0, 1, 0], 360, 120, 4.2, 1.15, '#648ca4', '#476a7f', 3.2);
  meshPanel('shell', [1, 124, 50], [0, 0, 1], [0, 1, 0], 130, 133, 8.5, 1.6);
  meshPanel('floor', [8, 1, 24], [1, 0, 0], [0, 0, 1], 404, 142, 4.5, 0.65);
  box('shell', [389, 284, 5], [27, 4, 181], '#54636e');
  for (const [z, width] of [
    [78, 9],
    [96, 5],
    [122, 13],
    [141, 13],
  ])
    box('shell', [399, 287.6, z], [5, 0.6, width], '#111a24');
  box('shell', [398, 287.7, 108], [7, 0.5, 7], '#9cacb8');
  box('shell', [1, 145, 9], [4, 119, 34], '#8494a1');
  for (const y of [153, 169, 193, 208, 234, 250]) box('shell', [0.7, y, 16], [1, 7, 18], '#19242e');
  box('shell', [1, 263, 125], [5, 17, 36], '#697d8a');
  box('shell', [0.7, 266, 131], [1, 11, 25], '#17212b');

  // Motherboard, RAM, M2A_CPU SSD
  box('board', [14, 27, 7], [244, 244, 4], '#4d7666');
  box('board', [17, 160, 11], [29, 101, 20], '#819ca8');
  box('board', [58, 235, 11], [76, 17, 17], '#7f9aa8');
  box('board', [219, 102, 11], [26, 25, 13], '#627b89');
  box('board', [29, 90, 11], [169, 5, 13], '#9bacb8');
  for (let i = 0; i < 4; i++) box('board', [165 + i * 11, 143, 11], [4, 98, 6], '#354254');
  for (const x of [176, 198]) {
    box('ram', [x, 146, 15], [5, 93, 25], '#739aca');
    box('ram', [x - 0.2, 154, 35], [5.4, 78, 5.5], '#a5cfff');
  }
  box('ssd', [121, 111, 13], [70, 20, 8], '#869f83');
  for (let x = 127; x < 187; x += 8) box('ssd', [x, 114, 21], [3, 14, 1.5], '#bdd0a6');

  // Nautilus 360 RS block, left-exit (-X) hoses, radiator + 3x RS120
  box('pump', [102, 184, 12], [52, 50, 58], '#6c5789');
  box('pump', [104, 188, 70], [48, 42, 9], '#9a7bc0');
  box('pump', [117, 199, 79], [22, 5, 1], '#d5baf4');
  for (const [height, color] of [
    [9.5, '#899ba8'],
    [-9.5, '#617482'],
  ] as [number, string][]) {
    box('pump', [96, 204 + height, 44], [7, 9, 10], '#aab9c4');
    const route: Vec3[] = HOSE_PATH.map(([x, y, z]) => [x, y + height, z]);
    tube('pump', route, 7.2, color);
    box('pump', [14, 167 + height, 125], [11, 10, 6], '#a6b4be');
  }
  box('side', [12, 127, 130], [396, 120, 27], '#536874');
  for (let x = 20; x < 401; x += 8) box('side', [x, 133, 129], [2, 108, 1.4], '#8496a5');
  for (const x of [90, 210, 330]) {
    fan('side', [x, 187, 169.5], 118, 'z', 25, '#62d9f7');
    airflow('side', [
      [x, 187, 228],
      [x, 187, 122],
    ]);
  }
  airflow('warm', [
    [158, 176, 118],
    [174, 191, 106],
    [174, 218, 97],
    [148, 243, 95],
    [104, 250, 94],
  ]);

  // Gigabyte RX 9070 GRE GAMING OC
  for (const z of [12, 131]) box('gpu', [12, 47, z], [288, 7, 13], '#526581');
  for (const x of [12, 106, 197, 292]) box('gpu', [x, 47, 25], [8, 7, 106], '#526581');
  box('gpu', [13, 88, 16], [213, 4, 125], '#425463');
  for (let x = 20; x < 287; x += 4.6) box('gpu', [x, 54, 14], [1.65, 33, 129], '#9baebc');
  for (const x of [13, 106, 236, 291]) for (const z of [12, 139]) box('gpu', [x, 51, z], [7, 38, 5], '#526581');
  box('gpu', [290, 51, 25], [10, 41, 106], '#697e96');
  for (const z of [12, 141]) box('gpu', [15, 86, z], [277, 3, 3], '#6d8191');
  const plate = '#77879c';
  box('gpu', [13, 92, 13], [224, 4, 102], plate);
  box('gpu', [13, 92, 115], [155, 4, 28], plate);
  box('gpu', [208, 92, 115], [29, 4, 28], plate);
  box('gpu', [237, 92, 13], [49, 4, 25], plate);
  box('gpu', [237, 92, 121], [49, 4, 22], plate);
  box('gpu', [286, 92, 13], [14, 4, 130], plate);
  for (const [x, z, sx, sz] of [
    [237, 38, 1, 1],
    [286, 38, -1, 1],
    [237, 121, 1, -1],
    [286, 121, -1, -1],
  ]) {
    poly('gpu', [[x, 96, z], [x, 96, z + sz * 7], [x + sx * 7, 96, z]], plate);
  }
  const bracket = '#9badbc';
  box('gpu', [0, 51, 24], [2, 4, 119], bracket);
  box('gpu', [0, 73, 24], [2, 15, 119], bracket);
  for (const z of [24, 53, 82, 111, 140]) box('gpu', [0, 55, z], [2, 18, 3], bracket);
  for (const z of [27, 56, 85, 114]) {
    for (const offset of [2, 10]) {
      const at = z + offset;
      poly('gpu', [[0, 55, at], [0, 73, at + 12], [0, 73, at + 15], [0, 55, at + 3]], bracket);
    }
  }
  for (const z of [34, 62, 91, 119]) box('gpu', [-0.35, 77, z], [0.65, 6, 13], '#16232d');
  for (const [x, d] of [
    [60, 90],
    [153, 85],
    [246, 90],
  ])
    fan('gpu', [x, 46, 78], d, 'y', 3, '#b4c5e4', false);
  for (const x of GPU_POWER_X) box('gpu', [x - 7.5, 91, 128], [15, 8, 13], '#343f4e');
  airflow('gpu', [
    [253, 44, 80],
    [253, 85, 80],
    [253, 108, 80],
    [253, 145, 80],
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
    [253, 147, 80],
    [246, 176, 81],
    [233, 210, 87],
    [222, 248, 94],
  ]);

  // Lian Li SP850 V2 & Cables
  box('psu', [344.5, 166, 5], [63.5, 100, 125], '#687985');
  fan('psu', [408.8, 216, 67.5], 86, 'x', 1.5, '#efcf88', false);
  for (let i = 0; i < 8; i++) box('psu', [350 + i * 6, 266, 34], [2, 1.3, 88], '#a8aea5');
  for (const [x, z, w, d] of [
    [349, 88, 15, 28],
    [368, 94, 11, 19],
    [362, 56, 8, 12],
    [379, 78, 10, 12],
    [391, 100, 10, 12],
  ]) {
    box('psu', [x, 162, z], [w, 4, d], '#26343f');
  }
  box('board', [240, 173, 12], [16, 40, 8], '#263642');
  box('cables', [241, 175, 20], [14, 36, 8], '#455667');
  cableRibbon(
    [
      [357, 162, 102],
      [344, 146, 105],
      [331, 158, 103],
      [318, 176, 97],
      [306, 193, 85],
      [286, 200, 63],
      [262, 194, 41],
      [247, 193, 27],
    ],
    10,
    2.05,
    [0, 1, 0],
    '#5d6b7c',
  );
  cableRibbon(
    [
      [374, 162, 103],
      [362, 148, 107],
      [342, 149, 107],
      [331, 158, 103],
    ],
    4,
    1.9,
    [0, 0, 1],
    '#4c5c6e',
  );
  box('board', [53, 255, 12], [19, 10, 8], '#283942');
  box('cables', [55, 255, 20], [15, 10, 7], '#435566');
  cableRibbon(
    [
      [366, 162, 62],
      [350, 147, 76],
      [330, 162, 92],
      [315, 182, 91],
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
    '#7a8898',
  );
  for (const x of [309, 326]) box('cables', [x, 171, 84], [2, 10, 26], '#8e8472');
  for (const z of [84, 108]) box('cables', [309, 171, z], [19, 10, 2], '#8e8472');
  box('cables', [309, 172, 110], [13, 8, 1.5], '#bbb09c');
  GPU_POWER_X.forEach((x, i) => {
    box('cables', [x - 6, 99, 132], [12, 7, 11], '#344658');
    const socketX = 384 + i * 12;
    const socketZ = 84 + i * 22;
    const drop = i * 9;
    cableRibbon(
      [
        [x, 104, 135],
        [x + 14, 114, 147],
        [263 + i * 8, 109 - drop, 152],
        [309 + i * 9, 86 - drop, 137],
        [340 + i * 8, 72 - drop, 116],
        [365 + i * 8, 112, 102],
        [socketX, 150, socketZ],
        [socketX, 162, socketZ],
      ],
      5,
      1.7,
      [0, 0, 1],
      i ? '#8798aa' : '#566b83',
    );
  });
  box('cables', [4, 266, 128], [10, 12, 24], '#2e3c46');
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
    '#4e5c68',
  );
  box('cables', [350, 266, 18], [13, 8, 14], '#435566');
  box('psu', [348, 264.5, 16], [17, 2, 18], '#25333f');
  airflow('psu', [
    [451, 216, 67.5],
    [409, 216, 67.5],
  ]);
  airflow('psu', [
    [376, 267, 67.5],
    [376, 325, 67.5],
  ]);

  // Top exhaust & touching bottom intake fans + passive vents
  for (const x of [99, 222]) {
    fan('top', [x, 275.5, 94], 118, 'y', 15, '#ffb16c');
    airflow('top', [
      [x, 248, 94],
      [x, 337, 94],
    ]);
  }
  const bottomHeight = 27;
  for (const x of BOTTOM_FAN_CENTERS) {
    fan('bottom', [x, 4 + bottomHeight / 2, 95], BOTTOM_FAN_WIDTH_MM, 'y', bottomHeight, '#8aeac3');
    airflow('bottom', [
      [x, TABLE_Y_MM + 3, -32],
      [x, TABLE_Y_MM + 3, 95],
      [x, 42, 95],
    ]);
  }
  airflow('bottom', [
    [BOTTOM_FAN_CENTERS[2], 33, 95],
    [BOTTOM_FAN_CENTERS[2], 122, 95],
  ]);
  airflow('vents', [
    [211, 99, 167],
    [211, 99, 221],
  ]);
  airflow('vents', [
    [23, 181, 123],
    [-33, 181, 123],
  ]);
  airflow('vents', [
    [391, 93, 82],
    [451, 93, 82],
  ]);
  airflow('vents', [
    [333, 68, 26],
    [333, 68, -28],
  ]);

  return { groups, obj, flows, air };
}
