import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { alpha3, baseline, buildProfile, groupIds, profilePath, sensorIds } from './build-profile.mjs';

const candidate = JSON.parse(readFileSync(profilePath, 'utf8'));
const groups = Object.keys(groupIds);
const sensors = Object.keys(sensorIds);
const idle = { cpu: 55, edge: 46, hotspot: 49, vram: 50, ssd: 49, dimm1: 44.5, dimm3: 44.3 };
const protectedFallbacks = {
  cpu: { radiator: 70, top: 65, pump: 100 },
  edge: { top: 50, bottom: 50 },
  hotspot: { top: 50, bottom: 50 },
  vram: { top: 50, bottom: 50 },
  ssd: { top: 47, bottom: 28 },
  dimm1: { top: 34 },
  dimm3: { top: 34 },
};

// Measured RPM lookup from testing/0.1.0-alpha.3/calibration.csv
const rpmCalibration = {
  radiator: [[0,0],[20,425],[24,507],[28,581],[30,627],[40,841],[60,1255],[80,1671],[100,2096]],
  top:      [[0,0],[20,584],[24,689],[27,771],[28,791],[40,1077],[60,1452],[80,1758],[100,2015]],
  bottom:   [[0,0],[15,712],[18,812],[21,891],[35,1316],[50,1709],[70,2250],[100,2860]],
  pump:     [[0,1554],[75,2744],[80,2824],[85,2922],[90,3027],[95,3125],[100,3169]],
};

const workloads = [
  ['Cool idle', { cpu: 42, edge: 36, hotspot: 41, vram: 42, ssd: 35, dimm1: 38, dimm3: 38 }],
  ['Measured warm idle', {}],
  ['Warm-room idle (+3 C)', { cpu: 58, edge: 49, hotspot: 52, vram: 53, ssd: 52, dimm1: 47.5, dimm3: 47.3 }],
  ['Desktop & video', { cpu: 60, edge: 51, hotspot: 58, vram: 56, ssd: 51 }],
  ['CPU-heavy gaming', { cpu: 75, edge: 59, hotspot: 71, vram: 65, ssd: 52 }],
  ['GPU-heavy gaming', { cpu: 68, edge: 65, hotspot: 82, vram: 76, ssd: 53, dimm1: 53, dimm3: 52 }],
  ['Hot GPU & VRAM', { cpu: 72, edge: 75, hotspot: 93, vram: 89, ssd: 55, dimm1: 57, dimm3: 56 }],
  ['Sustained CPU render', { cpu: 84, dimm1: 49, dimm3: 50 }],
  ['Combined near guard bands', { cpu: 88, edge: 78, hotspot: 94, vram: 90, ssd: 60, dimm1: 59, dimm3: 61 }],
  ['SSD transfer', { cpu: 61, ssd: 62 }],
  ['DIMM 1 hot', { dimm1: 68, dimm3: 48 }],
  ['DIMM 3 hot', { dimm1: 48, dimm3: 68 }],
];

function interpolate(points, x) {
  const high = points.findIndex(([temperature]) => temperature >= x);
  if (high === -1) return points.at(-1)[1];
  if (high === 0) return points[0][1];
  const [x0, y0] = points[high - 1];
  const [x1, y1] = points[high];
  return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}

function combine(operation, inputs) {
  const available = inputs.filter(Number.isFinite);
  if (operation === 4) {
    if (!Number.isFinite(inputs[0])) return null;
    return Math.max(0, inputs[0] - inputs.slice(1).filter(Number.isFinite).reduce((a, b) => a + b, 0));
  }
  if (available.length === 0) return null;
  if (operation === 0) return Math.max(...available);
  if (operation === 3) return Math.min(...available);
  throw new Error(`Unknown mix operation ${operation}`);
}

function makeSimulator(profile) {
  const { FanCurves, Controls } = profile.FanControl;
  const curves = FanCurves.map(config => ({
    config,
    points: config.Points?.map(point => point.split(',').map(Number)),
    sensor: sensors.find(key => config.SelectedTempSource?.Identifier === sensorIds[key]),
  }));
  const controls = groups.map(group => [group, Controls.find(control => control.Identifier === groupIds[group])]);
  const previous = new Map();
  const state = new Map();
  let now = 0;

  function delayElapsed(memory, direction, seconds) {
    if (memory.direction !== direction) {
      memory.direction = direction;
      memory.since = now;
    }
    return now - memory.since >= seconds;
  }

  return (changes = {}, options = {}) => {
    const { steady = false } = options;
    const temperatures = { ...idle, ...changes };
    const commands = new Map();
    for (const { config, points, sensor } of curves) {
      const { Name, SelectedFanCurves, SelectedMixFunction, Percent } = config;
      if (SelectedFanCurves) {
        const inputs = SelectedFanCurves.map(({ Name: child }) => {
          assert.ok(commands.has(child), `Unordered or missing mix item ${child} in ${Name}`);
          return commands.get(child);
        });
        commands.set(Name, combine(SelectedMixFunction, inputs));
        continue;
      }
      if (!config.SelectedTempSource) {
        commands.set(Name, Percent);
        continue;
      }
      assert.ok(sensor, `Unknown sensor in ${Name}`);
      const temperature = temperatures[sensor];
      if (!Number.isFinite(temperature)) {
        state.delete(Name);
        commands.set(Name, null);
        continue;
      }
      const memory = state.get(Name) ?? { temperature, command: config.IdleFanSpeed, direction: 0 };
      state.set(Name, memory);
      if (points) {
        const settings = config.HysteresisConfig;
        const atLimit = settings.IgnoreHysteresisAtLimits &&
          (temperature <= points[0][0] || temperature >= points.at(-1)[0]);
        const diff = temperature - memory.temperature;
        const side = diff > 0 ? 'Up' : 'Down';
        if (steady || atLimit) {
          memory.temperature = temperature;
          memory.direction = 0;
        } else if (diff && Math.abs(diff) >= settings[`HysteresisValue${side}`]) {
          if (delayElapsed(memory, Math.sign(diff), settings[`ResponseTime${side}`])) {
            memory.temperature = temperature;
            memory.direction = 0;
          }
        } else {
          memory.direction = 0;
        }
        commands.set(Name, interpolate(points, memory.temperature));
      } else {
        const stage = temperature >= config.LoadTemperature ? 'Load' :
          temperature <= config.IdleTemperature ? 'Idle' : null;
        if (stage && config[`${stage}FanSpeed`] !== memory.command) {
          const rise = stage === 'Load';
          const seconds = config.ResponseTimeConfig[rise ? 'ResponseTimeUp' : 'ResponseTimeDown'];
          if (steady || delayElapsed(memory, rise ? 1 : -1, seconds)) {
            memory.command = config[`${stage}FanSpeed`];
            memory.direction = 0;
          }
        } else {
          memory.direction = 0;
        }
        commands.set(Name, memory.command);
      }
    }
    now++;
    return Object.fromEntries(controls.map(([name, control]) => {
      const raw = commands.get(control.SelectedFanCurve.Name);
      assert.ok(Number.isFinite(raw), `No usable duty for ${name}`);
      const target = Math.max(control.MinimumPercent, Math.min(control.MaximumPercent, raw + control.SelectedOffset));
      const prior = previous.get(name) ?? 0;
      const legacyStop = control.SelectedStop === 0 && target < control.SelectedStart;
      const duty = legacyStop ? 0 : steady ? target :
        Math.max(prior - control.SelectedCommandStepDown, Math.min(prior + control.SelectedCommandStepUp, target));
      previous.set(name, duty);
      return [name, duty];
    }));
  };
}

function orderDependencies(profile) {
  const copy = structuredClone(profile);
  const curves = new Map(copy.FanControl.FanCurves.map(curve => [curve.Name, curve]));
  const sorted = new Map();
  const visiting = new Set();
  function visit(name) {
    if (sorted.has(name)) return;
    const curve = curves.get(name);
    assert.ok(curve, `Missing mix child ${name}`);
    assert.ok(!visiting.has(name), `Cyclic mix at ${name}`);
    visiting.add(name);
    curve.SelectedFanCurves?.forEach(child => visit(child.Name));
    visiting.delete(name);
    sorted.set(name, curve);
  }
  for (const name of curves.keys()) visit(name);
  copy.FanControl.FanCurves = [...sorted.values()];
  return copy;
}

const orderedBaseline = orderDependencies(baseline);
const orderedAlpha3 = orderDependencies(alpha3);
const steady = (profile, readings) => makeSimulator(profile)(readings, { steady: true });
const warmDuty = { radiator: 24, top: 24, bottom: 18, pump: 75 };
const ceil = (duty, expected) => {
  for (const [group, minimum] of Object.entries(expected)) assert.ok(duty[group] >= minimum, `${group}: ${duty[group]} < ${minimum}`);
};
const useLast = (read, readings, seconds) => Array.from({ length: seconds }, () => read(readings)).at(-1);

// Coupled schematic thermal-airflow model for testing balance hypotheses and sensitivity
// to hose obstruction, external filter impedance, passive mesh leakage, and GPU recirculation.
function solveThermalBalance(profile, { cpuWatts, gpuWatts, ambient = 24, radImpedance = 1.0, hoseObs = 0.30, meshLeak = 0.22, gpuRecirc = 0.18 }) {
  let state = { cpu: 55, edge: 46, hotspot: 52, vram: 52, ssd: 49, dimm1: 45, dimm3: 45 };
  let duty = warmDuty;
  for (let step = 0; step < 30; step++) {
    duty = steady(profile, state);
    const rpm = Object.fromEntries(groups.map(g => [g, interpolate(rpmCalibration[g], duty[g])]));
    // Effective volumetric flow factors scaled from installed fan geometry & resistances:
    // 3x RS120 (external 360x120 filter + mesh + 20-FPI rad), 2x 15mm slim top (with hose obstruction),
    // 3x P12 Pro Reverse (27mm, floor filter, 15mm overhang + front tip bypass).
    const qRad = 3 * Math.pow(rpm.radiator / 2096, 0.92) / radImpedance;
    const qTop = 2 * Math.pow(rpm.top / 2015, 0.95) * (1 - 0.38 * hoseObs);
    const qBot = 3 * Math.pow(rpm.bottom / 2860, 0.90) * 0.88;
    const pumpFlow = 0.85 + 0.15 * (rpm.pump - 2744) / (3169 - 2744);
    const intake = qRad + qBot;
    const pressureRatio = intake / Math.max(0.15, qTop + meshLeak * 0.8);
    const recirculation = gpuRecirc * Math.max(0, pressureRatio - 1.05) + 0.08 * Math.max(0, 1.0 - qTop / Math.max(0.2, qBot * 0.6 + 0.15));
    const caseRise = (cpuWatts * 0.35 + gpuWatts * (0.72 + recirculation)) / Math.max(0.35, qTop * 26 + qRad * 11 + meshLeak * 12);
    const tCoolant = ambient + cpuWatts / Math.max(0.5, 4.2 + 9.5 * qRad) + caseRise * 0.18;
    const tCpu = tCoolant + (cpuWatts / (4.1 * pumpFlow)) + (cpuWatts > 20 ? 11.5 : 4.5);
    const gpuCooling = Math.max(0.45, 0.72 * qBot + 0.55 * qTop + 0.22 * qRad - recirculation * 0.5);
    const tEdge = ambient + 16 + gpuWatts / (10.5 * gpuCooling + 2.8);
    const tHotspot = tEdge + 4 + gpuWatts / (10.2 + 3.2 * gpuCooling);
    const tVram = ambient + 20 + gpuWatts / (9.4 * gpuCooling + 3.2);
    const tSsd = ambient + 22 + caseRise * 0.85 + (gpuWatts * 0.015) - qTop * 1.4;
    const tDimm = ambient + 18 + caseRise * 0.75 - qRad * 1.2;
    state = { cpu: tCpu, edge: tEdge, hotspot: tHotspot, vram: tVram, ssd: tSsd, dimm1: tDimm, dimm3: tDimm };
  }
  const rpm = Object.fromEntries(groups.map(g => [g, Math.round(interpolate(rpmCalibration[g], duty[g]))]));
  return { state, duty, rpm };
}

test('generated JSON and saved sensor/control bindings match main.json', () => {
  assert.deepEqual(candidate, buildProfile());
  assert.equal(candidate.__VERSION__, '286');
  assert.deepEqual(candidate.FanControl.CustomSensors, baseline.FanControl.CustomSensors);
  assert.deepEqual(candidate.MainWindow, baseline.MainWindow);
  candidate.FanControl.Controls.forEach((control, index) => {
    const original = baseline.FanControl.Controls[index];
    assert.equal(control.Identifier, original.Identifier);
    assert.equal(control.Enable, original.Enable);
    assert.equal(control.ManualControl, false);
    assert.deepEqual(control.PairedFanSensor, original.PairedFanSensor);
    assert.deepEqual(control.Calibration, original.Calibration);
    if (!control.Enable) assert.deepEqual(control, original);
    else {
      assert.equal(control.MaximumPercent, 100);
      assert.equal(control.SelectedStart, 0);
      assert.equal(control.SelectedStop, 0);
    }
  });
});

test('every graph, trigger and mix is valid and reachable', () => {
  const { FanCurves, Controls } = candidate.FanControl;
  const names = new Set();
  for (const curve of FanCurves) {
    assert.ok(!names.has(curve.Name), `Repeated name ${curve.Name}`);
    curve.SelectedFanCurves?.forEach(({ Name }) => assert.ok(names.has(Name), `Unresolved mix item ${Name}`));
    names.add(curve.Name);
    if (curve.SelectedTempSource) assert.ok(Object.values(sensorIds).includes(curve.SelectedTempSource.Identifier));
    if (curve.Points) {
      const points = curve.Points.map(point => point.split(',').map(Number));
      points.forEach(([x, y], index) => {
        assert.ok(x >= curve.MinimumTemperature && x <= curve.MaximumTemperature);
        assert.ok(y >= 0 && y <= curve.MaximumCommand);
        if (index) assert.ok(x > points[index - 1][0] && y >= points[index - 1][1], curve.Name);
      });
    }
    if (curve.ResponseTimeConfig) {
      assert.ok(curve.LoadTemperature > curve.IdleTemperature);
      assert.ok(curve.ResponseTimeConfig.ResponseTimeDown >= 10);
    }
  }
  const used = new Set();
  function visit(name) {
    if (used.has(name)) return;
    used.add(name);
    FanCurves.find(curve => curve.Name === name).SelectedFanCurves?.forEach(curve => visit(curve.Name));
  }
  Controls.filter(control => control.Enable).forEach(control => visit(control.SelectedFanCurve.Name));
  assert.deepEqual(names, used);
});

test('all seven healthy inputs are monotonic across 15–115 C', () => {
  for (const sensor of sensors) {
    let lower = steady(candidate, { [sensor]: 15 });
    for (let degrees = 15.25; degrees <= 115; degrees += 0.25) {
      const upper = steady(candidate, { [sensor]: degrees });
      ceil(upper, lower);
      assert.ok(Object.values(upper).every(value => value <= 100));
      lower = upper;
    }
  }
});

test('all 128 sensor availability masks protect idle and combined heat', () => {
  const hot = { cpu: 90, edge: 83, hotspot: 97, vram: 92, ssd: 65, dimm1: 71, dimm3: 71 };
  for (let mask = 0; mask < 2 ** sensors.length; mask++) {
    const readings = { ...hot };
    const idleInvalid = {};
    for (const [index, sensor] of sensors.entries()) {
      if ((1 << index) & mask) {
        readings[sensor] = null;
        idleInvalid[sensor] = index % 2 ? 0 : null;
      }
    }
    const dutyIdle = steady(candidate, idleInvalid);
    const dutyHeat = steady(candidate, readings);
    ceil(dutyIdle, warmDuty);
    ceil(dutyHeat, dutyIdle);
    for (const sensor of Object.keys(idleInvalid)) ceil(dutyIdle, protectedFallbacks[sensor]);
    if (readings.cpu) ceil(dutyHeat, { radiator: 100, top: 100, pump: 100 });
    if (readings.edge || readings.hotspot || readings.vram) ceil(dutyHeat, { top: 100, bottom: 100 });
    if (readings.ssd || readings.dimm1 || readings.dimm3) ceil(dutyHeat, { top: 100 });
  }
});

test('continuous startup, warm-room light-load stability, burst chatter, and sustained CPU ramp', () => {
  const read = makeSimulator(candidate);
  assert.deepEqual(read(), warmDuty);
  assert.deepEqual(useLast(read, { cpu: 58, ssd: 52, edge: 49 }, 15), warmDuty);
  // Burst CPU spikes (77 C for 2 s, back to idle) do not trigger noisy ramp-ups
  for (let tick = 0; tick < 30; tick++) {
    const sample = read(tick % 4 < 2 ? { cpu: 77, hotspot: 72 } : {});
    assert.deepEqual(sample, warmDuty);
  }
  const render = useLast(read, { cpu: 84 }, 12);
  ceil(render, { radiator: 75, top: 64, bottom: 29, pump: 88 });
});

test('detect legacy Start % cutoff regression', () => {
  const gated = structuredClone(candidate);
  for (const control of gated.FanControl.Controls.filter(item => item.Enable && item.Identifier !== groupIds.pump)) {
    control.SelectedStart = control.MinimumPercent + 5;
  }
  assert.deepEqual(makeSimulator(gated)(), { radiator: 0, top: 0, bottom: 0, pump: 75 });
});

test('critical thresholds bypass filtering and hold through rebound then cool down', () => {
  const scenarios = [
    ['cpu', 90, 87, { radiator: 100, top: 100, pump: 100 }],
    ['cpu', 88, 86, { pump: 100 }],
    ['edge', 83, 80, { top: 100, bottom: 100 }],
    ['hotspot', 97, 94, { top: 100, bottom: 100 }],
    ['vram', 92, 90, { top: 100, bottom: 100 }],
    ['ssd', 65, 62, { top: 100 }],
    ['dimm1', 71, 70, { top: 100 }],
    ['dimm3', 71, 70, { top: 100 }],
  ];
  for (const [sensor, critical, rebound, expected] of scenarios) {
    const read = makeSimulator(candidate);
    read();
    ceil(read({ [sensor]: critical }), expected);
    ceil(useLast(read, { [sensor]: rebound }, 8), expected);
    assert.deepEqual(useLast(read, {}, 135), warmDuty, `${sensor} cooldown`);
  }
});

test('coupled airflow sensitivity sweep across hose obstruction, filter impedance, leakage, and GPU recirculation', () => {
  const profiles = [['main.json', orderedBaseline], ['alpha.3', orderedAlpha3], ['alpha.4', candidate]];
  const cases = [
    ['Sustained CPU (130W)', { cpuWatts: 130, gpuWatts: 12 }],
    ['Sustained GPU (220W)', { cpuWatts: 35, gpuWatts: 220 }],
    ['Combined (110W + 220W)', { cpuWatts: 110, gpuWatts: 220 }],
    ['High hose obstruction + filter drag', { cpuWatts: 120, gpuWatts: 200, hoseObs: 0.48, radImpedance: 1.25 }],
    ['High GPU recirc + low mesh leak', { cpuWatts: 40, gpuWatts: 230, gpuRecirc: 0.34, meshLeak: 0.10 }],
  ];
  console.log('\nCoupled schematic thermal-airflow sensitivity sweep (simulated):');
  console.log('| Scenario | Profile | CPU °C | Hotspot °C | VRAM °C | Settled RPM (rad / top / bot / pump) |');
  console.log('| --- | --- | ---: | ---: | ---: | --- |');
  for (const [label, params] of cases) {
    for (const [name, prof] of profiles) {
      const { state, rpm } = solveThermalBalance(prof, params);
      console.log(`| ${label} | ${name} | ${state.cpu.toFixed(1)} | ${state.hotspot.toFixed(1)} | ${state.vram.toFixed(1)} | ${rpm.radiator} / ${rpm.top} / ${rpm.bottom} / ${rpm.pump} |`);
      assert.ok(state.cpu < 92 && state.hotspot < 95, `${label} ${name} stayed within safe model bounds`);
    }
  }
});

test('steady controller comparison across main.json, alpha.3, and alpha.4', () => {
  const format = duty => groups.map(group => duty[group].toFixed(1)).join(' / ');
  console.log('\n| Inputs | main.json PWM | alpha.3 PWM | alpha.4 PWM |');
  console.log('| --- | ---: | ---: | ---: |');
  for (const [label, readings] of workloads) {
    const b = steady(orderedBaseline, readings);
    const a3 = steady(orderedAlpha3, readings);
    const a4 = steady(candidate, readings);
    console.log(`| ${label} | ${format(b)} | ${format(a3)} | ${format(a4)} |`);
    ceil(a4, warmDuty);
  }
  assert.deepEqual(steady(candidate, {}), warmDuty);
});
