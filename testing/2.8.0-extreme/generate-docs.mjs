import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTREME_280_ENV_SHIFTS, P12_PRO_PST_CALIBRATION } from './build-profile.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE_ROOT = join(HERE, '..', '..');
const STABLE_DIR = join(SOURCE_ROOT, 'stable', '2.8.0-extreme');
const FANS_DIR = join(STABLE_DIR, 'fans');
const CURVES_DIR = join(STABLE_DIR, 'curves');

const config = JSON.parse(readFileSync(join(STABLE_DIR, 'fancontrol-b4-matx.json'), 'utf8'));
const fc = config.FanControl;

const SENSOR_META = {
  '/amdcpu/0/temperature/2': { key: 'cpu', label: 'CPU (Ryzen 7 9800X3D)', limit: 95 },
  'ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot': { key: 'hotspot', label: 'GPU Hotspot (RX 9070 GRE)', limit: 110 },
  'ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU': { key: 'edge', label: 'GPU Edge (RX 9070 GRE)', limit: 83 },
  'ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory': { key: 'vram', label: 'GPU VRAM (12 GB GDDR6)', limit: 92 },
  '/nvme/0/temperature/0': { key: 'ssd', label: 'SSD (Samsung 9100 PRO)', limit: 70 },
  '/memory/dimm/1/temperature/0': { key: 'dimm1', label: 'DIMM A2 (DDR5-6000)', limit: 85 },
  '/memory/dimm/3/temperature/0': { key: 'dimm3', label: 'DIMM B2 (DDR5-6000)', limit: 85 },
};

const MIX_OP_NAMES = {
  0: 'Max (highest child duty wins)',
  3: 'Min (lowest child duty wins)',
  4: 'Subtract (first child minus sum of remaining children, clamped >= 0)',
};

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/·/g, '-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const curveSlugs = new Map();
for (const c of fc.FanCurves) {
  const base = slugify(c.Name);
  let slug = `${base}.md`;
  let n = 2;
  while ([...curveSlugs.values()].includes(slug)) {
    slug = `${base}-${n++}.md`;
  }
  curveSlugs.set(c.Name, slug);
}

const FAN_DOCS = [
  {
    file: 'side-radiator-p12-pro-pst.md',
    title: 'Side Radiator Intake — 3× ARCTIC P12 Pro PST 120mm PWM',
    controlId: '/lpc/it8696e/control/0',
    sensorId: '/lpc/it8696e/fan/0',
    qty: 3,
    model: 'ARCTIC P12 Pro PST (ACFAN00306A)',
    rpmRange: '600 – 3,000 RPM (0 RPM < 5% PWM)',
    airflow: '77.0 CFM (131 m³/h) per fan',
    pressure: '6.90 mmH₂O',
    current: '0.33 A per fan (11.88 W bank max at 12 V)',
    rotors: ['Top Radiator Rotor (`side-0`)', 'Middle Radiator Rotor (`side-1`)', 'Bottom Radiator Rotor (`side-2`)'],
    notes: 'Filtered side intake pushing through the 360 mm Corsair Nautilus 360 RS radiator. Populated with full 12-point hardware tach calibration and modular 60% CPU-loss fallback.',
  },
  {
    file: 'back-exhaust-b4-slim.md',
    title: 'Back / Top Exhaust — 2× Lian Li B4 Stock 120×15 mm Slim',
    controlId: '/lpc/it8696e/control/1',
    sensorId: '/lpc/it8696e/fan/1',
    qty: 2,
    model: 'Lian Li B4 Stock 120×15 mm Slim PWM',
    rpmRange: '277 – 2,009 RPM (stops < 10% PWM)',
    airflow: '64.2 CFM per fan',
    pressure: '2.40 mmH₂O',
    current: '0.18 A per fan (4.32 W bank max at 12 V)',
    rotors: ['Upper-Rear Exhaust (`top-0`)', 'Lower-Rear Exhaust (`top-1`)'],
    notes: 'Held at 10% (277 RPM) during clean/warm workloads to preserve positive case pressure (0.000 Pa negative pressure) and minimize unfiltered dust ingress, ramping to 100% (2,009 RPM) at any hardware thermal limit.',
  },
  {
    file: 'inner-front-p12-pro-reverse.md',
    title: 'Inner Front Intake — 3× ARCTIC P12 Pro Reverse 120mm PWM',
    controlId: '/lpc/it8696e/control/2',
    sensorId: '/lpc/it8696e/fan/2',
    qty: 3,
    model: 'ARCTIC P12 Pro Reverse',
    rpmRange: '500 – 3,000 RPM',
    airflow: '73.0 CFM per fan',
    pressure: '4.50 mmH₂O',
    current: '0.40 A per fan (14.40 W bank max at 12 V)',
    rotors: ['Upper Inner Front (`bottom-0`)', 'Middle Inner Front (`bottom-1`)', 'Lower Inner Front (`bottom-2`)'],
    notes: 'Secondary stage of the Vertical AeroDeck series intake. Strictly trails Vertical AeroDeck RPM across all workloads and telemetry-loss states to prevent series fan interference.',
  },
  {
    file: 'vertical-aerodeck-p12-pro-pst-co.md',
    title: 'Vertical AeroDeck Intake — 3× ARCTIC P12 Pro PST CO 120mm PWM',
    controlId: '/lpc/it8696e/control/3',
    sensorId: '/lpc/it8696e/fan/3',
    qty: 3,
    model: 'ARCTIC P12 Pro PST CO',
    rpmRange: '600 – 3,000 RPM',
    airflow: '77.0 CFM per fan',
    pressure: '6.90 mmH₂O',
    current: '0.33 A per fan (11.88 W bank max at 12 V)',
    rotors: ['Upper AeroDeck (`aerodeck-0`)', 'Middle AeroDeck (`aerodeck-1`)', 'Lower AeroDeck (`aerodeck-2`)'],
    notes: 'Primary filtered GPU/chassis intake stage. Leads Inner Front P12 Pro Reverse RPM at all temperatures and sensor-loss states (including 46% vs 45% GPU fallback).',
  },
  {
    file: 'aio-pump-nautilus-360-rs.md',
    title: 'AIO Pump — Corsair Nautilus 360 RS',
    controlId: '/lpc/it8696e/control/4',
    sensorId: '/lpc/it8696e/fan/4',
    qty: 1,
    model: 'Corsair Nautilus 360 RS Integrated Pump',
    rpmRange: '1,554 – 3,184 RPM',
    airflow: 'N/A (liquid loop)',
    pressure: 'N/A (liquid loop)',
    current: '5.0 W max at 12 V',
    rotors: ['Pump Impeller (`pump`)'],
    notes: 'Idles silently at 0% (1,554 RPM) through desktop and gaming loads, ramps through 46.9–90% under sustained CPU loads, and reaches full 100% (3,184 RPM) by 94 °C raw CPU (upgraded from 2.7.0’s 89.8% cap).',
  },
  {
    file: 'gpu-rx-9070-gre-windforce.md',
    title: 'GPU Fans — 3× Gigabyte Radeon RX 9070 GRE GAMING OC 12G',
    controlId: 'ADLX/AMD Radeon RX 9070 GRE/768/control',
    sensorId: 'ADLX/AMD Radeon RX 9070 GRE/768/fan',
    qty: 3,
    model: 'Gigabyte Windforce Triple-Fan (Zero RPM)',
    rpmRange: '0 – 3,843 RPM (Zero RPM < 50 °C hotspot)',
    airflow: 'GPU-integrated',
    pressure: 'GPU-integrated',
    current: '9.0 W max',
    rotors: ['GPU Left (`gpu-0`)', 'GPU Center (`gpu-1`)', 'GPU Right (`gpu-2`)'],
    notes: 'Managed by AMD Adrenalin software with Zero RPM enabled. See [adrenalin-gpu-rx-9070-gre.md](../curves/adrenalin-gpu-rx-9070-gre.md) for the paired Adrenalin curve.',
  },
  {
    file: 'psu-sp850-v2.md',
    title: 'PSU Fan — Lian Li SP850 V2 92 mm',
    controlId: null,
    sensorId: null,
    qty: 1,
    model: 'Lian Li SP850 V2 92 mm Internal Fan',
    rpmRange: '0 – 3,000 RPM (hardware-managed)',
    airflow: 'Isolated PSU chamber',
    pressure: 'Hardware-managed',
    current: '3.0 W max',
    rotors: ['PSU Internal (`psu`)'],
    notes: 'Hardware-controlled internal PSU fan; not exposed to FanControl.',
  },
];

mkdirSync(FANS_DIR, { recursive: true });
mkdirSync(CURVES_DIR, { recursive: true });

// 1. Write fans/*.md
for (const fan of FAN_DOCS) {
  const ctrl = fan.controlId ? fc.Controls.find((c) => c.Identifier === fan.controlId) : null;
  const sens = fan.sensorId ? fc.FanSensors.find((s) => s.Identifier === fan.sensorId) : null;
  const rootCurve = ctrl?.SelectedFanCurve?.Name;
  const lines = [
    `# ${fan.title}`,
    '',
    `- **Model**: ${fan.model} (×${fan.qty})`,
    `- **Control Identifier**: ${fan.controlId ? `\`${fan.controlId}\`` : 'Hardware-managed'}`,
    `- **Fan Sensor Identifier**: ${fan.sensorId ? `\`${fan.sensorId}\`` : 'N/A'}`,
    `- **RPM Range**: ${fan.rpmRange}`,
    `- **Max Airflow**: ${fan.airflow}`,
    `- **Max Static Pressure**: ${fan.pressure}`,
    `- **Rated Power**: ${fan.current}`,
    `- **Individual Rotors**: ${fan.rotors.join(', ')}`,
    '',
    '## Control Settings',
    '',
  ];
  if (ctrl) {
    lines.push(
      `- **Nickname**: ${ctrl.NickName}`,
      `- **Selected Curve**: ${rootCurve ? `[${rootCurve}](../curves/${curveSlugs.get(rootCurve)})` : 'Managed by AMD Adrenalin ([adrenalin-gpu-rx-9070-gre.md](../curves/adrenalin-gpu-rx-9070-gre.md))'}`,
      `- **Min / Max %**: ${ctrl.MinimumPercent}% – ${ctrl.MaximumPercent}%`,
      `- **Step Up / Down**: ${ctrl.SelectedCommandStepUp}%/s / ${ctrl.SelectedCommandStepDown}%/s`,
      `- **Calibration Points**: ${ctrl.Calibration?.length ?? 0}`,
      '',
    );
    if (ctrl.Calibration?.length) {
      lines.push('## PWM → RPM Calibration Table', '', '| PWM % | RPM |', '| ---: | ---: |');
      for (const [pwm, rpm] of ctrl.Calibration) {
        lines.push(`| ${pwm}% | ${rpm.toLocaleString('en-US')} RPM |`);
      }
      lines.push('');
    }
  } else {
    lines.push('Managed internally by PSU hardware.', '');
  }
  lines.push('## Engineering Notes', '', fan.notes, '');
  writeFileSync(join(FANS_DIR, fan.file), lines.join('\n'), 'utf8');
}

// fans/README.md
writeFileSync(
  join(FANS_DIR, 'README.md'),
  [
    '# Fan Hardware Topology (`2.8.0 - extreme`)',
    '',
    '| Bank | Qty & Model | RPM Range | Control | Documentation |',
    '| --- | --- | --- | --- | --- |',
    ...FAN_DOCS.map((f) => `| ${f.title.split('—')[0].trim()} | ${f.qty}× ${f.model} | ${f.rpmRange} | ${f.controlId ?? 'Hardware'} | [${f.file}](./${f.file}) |`),
    '',
  ].join('\n'),
  'utf8',
);

// 2. Write curves/*.md for all 54 curves
const parentsOf = new Map();
for (const c of fc.FanCurves) {
  if (Array.isArray(c.SelectedFanCurves)) {
    for (const child of c.SelectedFanCurves) {
      if (!parentsOf.has(child.Name)) parentsOf.set(child.Name, []);
      parentsOf.get(child.Name).push(c.Name);
    }
  }
}

for (const c of fc.FanCurves) {
  const slug = curveSlugs.get(c.Name);
  const parents = parentsOf.get(c.Name) ?? [];
  const kind = Array.isArray(c.Points) ? 'Graph' : c.Percent !== undefined ? 'Flat' : 'Mix';
  const lines = [`# ${c.Name}`, '', `- **Type**: ${kind}`, `- **Hidden**: ${c.IsHidden ? 'Yes' : 'No'}`];

  if (kind === 'Graph') {
    const srcId = c.SelectedTempSource?.Identifier ?? '';
    const sMeta = SENSOR_META[srcId];
    const pts = c.Points.map((p) => p.split(',').map(Number));
    const maxT = pts.at(-1)[0];
    lines.push(
      `- **Sensor**: ${sMeta ? `${sMeta.label} (\`${srcId}\`)` : `\`${srcId}\``}`,
      `- **Website Thermal Limit**: ${sMeta ? `${sMeta.limit} °C` : 'N/A'}`,
      `- **Curve Ceiling**: ${maxT} °C → ${pts.at(-1)[1]}% PWM${sMeta ? ` (${(sMeta.limit - maxT).toFixed(1)} °C margin)` : ''}`,
    );
    const env = EXTREME_280_ENV_SHIFTS[c.Name];
    if (env) {
      lines.push(`- **Environment Shift (\`environment.mjs\`)**: \`room: ${env.room}\`, \`dust: ${env.dust}\``);
    }
    if (c.HysteresisConfig) {
      const h = c.HysteresisConfig;
      lines.push(
        `- **Hysteresis / Response**: Up ${h.ResponseTimeUp}s / ${h.HysteresisValueUp} °C, Down ${h.ResponseTimeDown}s / ${h.HysteresisValueDown} °C`,
      );
    }
    lines.push('', '## Curve Points', '', '| Temp (°C) | Duty (%) |', '| ---: | ---: |');
    for (const [t, d] of pts) lines.push(`| ${t} °C | ${d}% |`);
    lines.push('');
  } else if (kind === 'Flat') {
    lines.push(`- **Fixed Duty**: ${c.Percent}%`, '');
  } else {
    lines.push(`- **Mix Function**: ${MIX_OP_NAMES[c.SelectedMixFunction] ?? c.SelectedMixFunction}`, '', '## Child Curves', '');
    for (const child of c.SelectedFanCurves ?? []) {
      lines.push(`- [${child.Name}](./${curveSlugs.get(child.Name)})`);
    }
    lines.push('');
  }

  if (parents.length > 0) {
    lines.push('## Referenced By', '');
    for (const p of parents) lines.push(`- [${p}](./${curveSlugs.get(p)})`);
    lines.push('');
  }

  writeFileSync(join(CURVES_DIR, slug), lines.join('\n'), 'utf8');
}

// adrenalin-gpu-rx-9070-gre.md
writeFileSync(
  join(CURVES_DIR, 'adrenalin-gpu-rx-9070-gre.md'),
  [
    '# AMD Adrenalin GPU Curve — Gigabyte RX 9070 GRE GAMING OC 12G',
    '',
    '- **Control**: `ADLX/AMD Radeon RX 9070 GRE/768/control` (managed in AMD Adrenalin)',
    '- **Zero RPM**: Enabled (fans stop below ~50 °C hotspot)',
    '- **Paired Fan Doc**: [gpu-rx-9070-gre-windforce.md](../fans/gpu-rx-9070-gre-windforce.md)',
    '',
    'Coordinates with [Vertical AeroDeck intake](./vertical-aerodeck-intake.md) (`<= 83 °C` GPU edge, `<= 92 °C` VRAM, `<= 110 °C` hotspot) and [B4 top exhaust](./b4-top-exhaust.md).',
    '',
  ].join('\n'),
  'utf8',
);

// curves/README.md
writeFileSync(
  join(CURVES_DIR, 'README.md'),
  [
    `# Curve Index (\`2.8.0 - extreme\` — ${fc.FanCurves.length} FanControl Curves + Adrenalin GPU)`,
    '',
    '| # | Curve Name | Type | Documentation |',
    '| ---: | --- | --- | --- |',
    ...fc.FanCurves.map((c, i) => {
      const kind = Array.isArray(c.Points) ? 'Graph' : c.Percent !== undefined ? 'Flat' : 'Mix';
      return `| ${i + 1} | ${c.Name} | ${kind} | [${curveSlugs.get(c.Name)}](./${curveSlugs.get(c.Name)}) |`;
    }),
    `| ${fc.FanCurves.length + 1} | AMD Adrenalin GPU Curve (RX 9070 GRE) | Adrenalin | [adrenalin-gpu-rx-9070-gre.md](./adrenalin-gpu-rx-9070-gre.md) |`,
    '',
  ].join('\n'),
  'utf8',
);

// 3. Write stable/2.8.0-extreme/README.md
writeFileSync(
  join(STABLE_DIR, 'README.md'),
  [
    '# `2.8.0 - extreme`',
    '',
    'Stable release profile for the **Lian Li B4-mATX (Vertical AeroDeck)** rig with **full ARCTIC P12 Pro PST 120mm PWM** integration on the 360 mm side radiator (`control/0`), zero `RS120` naming, 100% full-RPM utilization across all 5 controllable banks, and strict adherence to all website `COOLING_TARGETS` thermal limits.',
    '',
    '## Website Hardware Thermal Limits',
    '',
    '| Sensor | Hardware | Website Limit |',
    '| --- | --- | ---: |',
    '| CPU | AMD Ryzen 7 9800X3D | 95 °C |',
    '| GPU Hotspot | Gigabyte RX 9070 GRE | 110 °C |',
    '| GPU Edge | Gigabyte RX 9070 GRE | 83 °C |',
    '| GPU VRAM | 12 GB GDDR6 | 92 °C |',
    '| SSD | Samsung 9100 PRO | 70 °C |',
    '| DIMM A2 / B2 | DDR5-6000 | 85 °C |',
    '| AIO Coolant | Corsair Nautilus 360 RS | 50 °C |',
    '',
    '## Documentation',
    '',
    '- **Fan Hardware (7 banks + index)**: [fans/README.md](./fans/README.md)',
    `- **Fan Curves (${fc.FanCurves.length} curves + Adrenalin + index)**: [curves/README.md](./curves/README.md)`,
    '',
    '## Verified 41-Stage Full CFD Benchmark (`30 °C / 5% dust`)',
    '',
    '| Profile | Score | Grade | Thermal | Acoustic | Dust | Stability | Over-Target |',
    '| --- | ---: | :---: | ---: | ---: | ---: | ---: | ---: |',
    '| `2.7.0 - extreme` | 80.15 | A | 72.3 | 63.1 | 97.7 | 99.4 | 0.0 s |',
    '| `2.7.0 - extreme (P12 Pro PST Rad)` | 78.56 | A | 72.6 | 61.0 | 97.7 | 99.4 | 0.0 s |',
    '| **`2.8.0 - extreme`** | **79.63** | **A** | **71.7** | **63.8** | **97.5** | **99.3** | **0.0 s** |',
    '',
  ].join('\n'),
  'utf8',
);

console.log(`Generated docs: ${FAN_DOCS.length + 1} fan files, ${fc.FanCurves.length + 2} curve files, and README.md`);
