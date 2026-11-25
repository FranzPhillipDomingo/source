import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { baseline, buildProfile, groupIds, profilePath, sensorIds } from './build-profile.mjs';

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

const workloads = [
  ['Cool idle', { cpu: 42, edge: 36, hotspot: 41, vram: 42, ssd: 35, dimm1: 38, dimm3: 38 }],
  ['Measured warm idle', {}],
  ['Desktop and video', { cpu: 60, edge: 51, hotspot: 58, vram: 56, ssd: 51 }],
  ['CPU-heavy gaming', { cpu: 75, edge: 59, hotspot: 71, vram: 65, ssd: 52 }],
  ['GPU-heavy gaming', { cpu: 68, edge: 65, hotspot: 82, vram: 76, ssd: 53, dimm1: 53, dimm3: 52 }],
  ['Hot GPU and VRAM', { cpu: 72, edge: 75, hotspot: 93, vram: 89, ssd: 55, dimm1: 57, dimm3: 56 }],
  ['Sustained CPU render', { cpu: 84, dimm1: 49, dimm3: 50 }],
  ['Combined near the guard bands', { cpu: 88, edge: 78, hotspot: 94, vram: 90, ssd: 60, dimm1: 59, dimm3: 61 }],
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

// Only topologically ordered dependencies are evaluated. main.json is sorted
// here because its independent curve definitions may appear after their users.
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
const steady = (profile, readings) => makeSimulator(profile)(readings, { steady: true });
const warmDuty = { radiator: 24, top: 24, bottom: 18, pump: 75 };
const ceil = (duty, expected) => {
  for (const [group, minimum] of Object.entries(expected)) assert.ok(duty[group] >= minimum, `${group}: ${duty[group]} < ${minimum}`);
};
const useLast = (read, readings, seconds) => Array.from({ length: seconds }, () => read(readings)).at(-1);

test('generated JSON and saved sensor/control bindings match the source', () => {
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

test('all seven healthy inputs are monotonic across their valid range', () => {
  for (const sensor of sensors) {
    let lower = steady(candidate, { [sensor]: 15 });
    for (let degrees = 15.25; degrees <= 115; degrees += .25) {
      const upper = steady(candidate, { [sensor]: degrees });
      ceil(upper, lower);
      assert.ok(Object.values(upper).every(value => value <= 100));
      lower = upper;
    }
  }
});

test('all 128 availability masks independently on idle and combined-heat inputs', () => {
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

test('continuous startup, light-load chatter, and sustained CPU demand', () => {
  const read = makeSimulator(candidate);
  assert.deepEqual(read(), warmDuty);
  assert.deepEqual(useLast(read, {}, 10), warmDuty);
  for (let tick = 0; tick < 30; tick++) {
    const sample = read(tick % 3 === 0 ? { cpu: 77, hotspot: 72 } : {});
    assert.deepEqual(sample, warmDuty);
  }
  const render = useLast(read, { cpu: 84 }, 10);
  ceil(render, { radiator: 69, top: 62, bottom: 28, pump: 87 });
});

test('detect the V286 legacy cutoff that stopped the first live candidate', () => {
  const gated = structuredClone(candidate);
  for (const control of gated.FanControl.Controls.filter(item => item.Enable && item.Identifier !== groupIds.pump)) {
    control.SelectedStart = control.MinimumPercent + 5;
  }
  assert.deepEqual(makeSimulator(gated)(), { radiator: 0, top: 0, bottom: 0, pump: 75 });
});

test('critical readings bypass startup and hold through rebound', () => {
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
    assert.deepEqual(useLast(read, {}, 130), warmDuty, `${sensor} cooldown`);
  }
});

test('missing data cannot erase overlapping healthy thermal protection', () => {
  const read = makeSimulator(candidate);
  read();
  const crisis = { cpu: 90, edge: null, hotspot: 97, ssd: null, dimm3: null };
  assert.deepEqual(Object.values(read(crisis)).slice(0, 2), [100, 100]);
  ceil(read(crisis), { top: 100, bottom: 100, pump: 100 });
  ceil(read(Object.fromEntries(sensors.map(key => [key, null]))), { radiator: 70, top: 65, bottom: 50, pump: 100 });
  assert.deepEqual(useLast(read, {}, 130), warmDuty);
});

test('one-reporting-DIMM cases retain the hotter DIMM and the SSD is independent', () => {
  const hot = steady(candidate, { dimm1: 51, dimm3: 70, ssd: 49 });
  const mirrored = steady(candidate, { dimm1: 70, dimm3: 51, ssd: 49 });
  assert.deepEqual(hot, mirrored);
  assert.ok(hot.top >= 95 && hot.radiator >= 50 && hot.bottom === 18);
  ceil(steady(candidate, { dimm1: null, dimm3: 70 }), hot);
  ceil(steady(candidate, { dimm1: null, dimm3: null, ssd: 65 }), { top: 100, radiator: 56, bottom: 50 });
});

test('steady workload comparison for the same temperatures', () => {
  const format = duty => groups.map(group => duty[group].toFixed(1)).join(' / ');
  console.log('| Inputs | main.json PWM | Candidate PWM |');
  console.log('| --- | ---: | ---: |');
  for (const [label, readings] of workloads) {
    const before = steady(orderedBaseline, readings);
    const after = steady(candidate, readings);
    console.log(`| ${label} | ${format(before)} | ${format(after)} |`);
    ceil(after, warmDuty);
  }
  assert.deepEqual(steady(candidate, {}), warmDuty);
});

test('replay measured 16-thread CPU temperatures through both profiles', () => {
  const captured = readFileSync(new URL('comparison-gpu.csv', import.meta.url), 'utf8');
  const samples = captured.split(/\r?\n/).filter(line => line.startsWith('"baseline-cpu",'));
  assert.ok(samples.length >= 50, 'Expected the completed baseline CPU trace');
  const totals = Object.fromEntries(groups.map(group => [group, { before: 0, after: 0 }]));
  let peakCpu = 0;
  for (const row of samples) {
    const readings = Object.fromEntries(row.split(',').slice(2, 9)
      .map((field, index) => [sensors[index], Number(field.replaceAll('"', ''))]));
    assert.ok(Object.values(readings).every(Number.isFinite));
    peakCpu = Math.max(peakCpu, readings.cpu);
    const before = steady(orderedBaseline, readings);
    const after = steady(candidate, readings);
    ceil(before, after);
    for (const group of groups) {
      totals[group].before += before[group];
      totals[group].after += after[group];
    }
  }
  const report = field => groups.map(group => (totals[group][field] / samples.length).toFixed(1)).join(' / ');
  console.log(`Measured CPU trace: ${samples.length} samples, peak ${peakCpu}°C. Settled mean PWM ${report('before')} → ${report('after')}.`);
});
