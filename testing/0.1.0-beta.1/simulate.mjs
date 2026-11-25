import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { alpha3, baseline, groupIds, sensorIds } from '../0.1.0-alpha.4/build-profile.mjs';
import { buildProfile, profilePath, rootProfilePath } from './build-profile.mjs';

const betaProfile = JSON.parse(readFileSync(profilePath, 'utf8'));
const rootProfile = JSON.parse(readFileSync(rootProfilePath, 'utf8'));
const alpha4 = JSON.parse(readFileSync(new URL('../../alpha/0.1.0-alpha.4/fancontrol-b4-matx.json', import.meta.url), 'utf8'));
const groups = Object.keys(groupIds);
const sensors = Object.keys(sensorIds);
const warmIdle = { cpu: 55, edge: 46, hotspot: 49, vram: 50, ssd: 49, dimm1: 44, dimm3: 44 };
const coldIdle = { cpu: 42, edge: 42, hotspot: 45, vram: 45, ssd: 42, dimm1: 40, dimm3: 40 };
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
  ['Cold idle (42 C CPU)', coldIdle],
  ['Warm idle (55 C CPU)', warmIdle],
  ['Light desktop (62 C CPU / 52 C SSD)', { cpu: 62, edge: 51, hotspot: 58, vram: 56, ssd: 52, dimm1: 47, dimm3: 47 }],
  ['CPU-heavy gaming (75 C CPU / 71 C hs)', { cpu: 75, edge: 59, hotspot: 71, vram: 65, ssd: 52, dimm1: 48, dimm3: 48 }],
  ['GPU compute / 1440p (58 C CPU / 79 C hs)', { cpu: 58, edge: 63, hotspot: 79, vram: 69, ssd: 52, dimm1: 48, dimm3: 48 }],
  ['Hot GPU & VRAM (72 C CPU / 93 C hs)', { cpu: 72, edge: 75, hotspot: 93, vram: 89, ssd: 55, dimm1: 57, dimm3: 56 }],
  ['Sustained CPU render (84 C CPU)', { cpu: 84, edge: 46, hotspot: 49, vram: 50, ssd: 49, dimm1: 44, dimm3: 44 }],
  ['Combined (75 C CPU / 79 C hs)', { cpu: 75, edge: 63, hotspot: 79, vram: 69, ssd: 52, dimm1: 48, dimm3: 48 }],
  ['SSD transfer (62 C SSD)', { ...warmIdle, ssd: 62 }],
  ['DIMM hot (66 C DIMM)', { ...warmIdle, dimm1: 66, dimm3: 66 }],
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
    return now - memory.since + 1e-9 >= seconds;
  }

  return (changes = {}, options = {}) => {
    const { steady = false } = options;
    const temperatures = { ...warmIdle, ...changes };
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

const orderedBaseline = orderDependencies(baseline);
const orderedAlpha3 = orderDependencies(alpha3);
const orderedAlpha4 = orderDependencies(alpha4);
const steady = (profile, readings) => makeSimulator(profile)(readings, { steady: true });
const minFloor = { radiator: 24, top: 24, bottom: 18, pump: 75 };
const ceil = (duty, expected) => {
  for (const [group, minimum] of Object.entries(expected)) assert.ok(duty[group] >= minimum, `${group}: ${duty[group]} < ${minimum}`);
};
const useLast = (read, readings, seconds) => Array.from({ length: seconds }, () => read(readings)).at(-1);

test('beta JSON and root profile alpha.json match builder and main.json hardware bindings', () => {
  const built = buildProfile();
  assert.deepEqual(betaProfile, built);
  assert.deepEqual(rootProfile, built);
  assert.equal(betaProfile.__VERSION__, '286');
  assert.deepEqual(betaProfile.FanControl.CustomSensors, baseline.FanControl.CustomSensors);
  assert.deepEqual(betaProfile.MainWindow, baseline.MainWindow);
  betaProfile.FanControl.Controls.forEach((control, index) => {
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

test('every graph, trigger, and mix is valid and reachable', () => {
  const { FanCurves, Controls } = betaProfile.FanControl;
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
    let lower = steady(betaProfile, { [sensor]: 15 });
    for (let degrees = 15.25; degrees <= 115; degrees += 0.25) {
      const upper = steady(betaProfile, { [sensor]: degrees });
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
    const dutyIdle = steady(betaProfile, idleInvalid);
    const dutyHeat = steady(betaProfile, readings);
    ceil(dutyIdle, minFloor);
    ceil(dutyHeat, dutyIdle);
    for (const sensor of Object.keys(idleInvalid)) ceil(dutyIdle, protectedFallbacks[sensor]);
    if (readings.cpu) ceil(dutyHeat, { radiator: 100, top: 100, pump: 100 });
    if (readings.edge || readings.hotspot || readings.vram) ceil(dutyHeat, { top: 100, bottom: 100 });
    if (readings.ssd || readings.dimm1 || readings.dimm3) ceil(dutyHeat, { top: 100 });
  }
});

test('ignores 3 s CPU bursts up to 86 C while catching 87.2 C soak in 1 s', () => {
  const read = makeSimulator(betaProfile);
  const settledWarm = { radiator: 28.857142857142858, top: 30.7, bottom: 18, pump: 75 };
  assert.deepEqual(read(coldIdle, { steady: true }), minFloor);

  const burstRead = makeSimulator(betaProfile);
  for (let i = 0; i < 5; i++) assert.deepEqual(burstRead(warmIdle), settledWarm);
  for (let s = 0; s < 4; s++) {
    const out = burstRead({ cpu: 78 });
    assert.equal(out.radiator, settledWarm.radiator);
    assert.equal(out.top, settledWarm.top);
    assert.equal(out.bottom, 18);
  }
  const sustained = burstRead({ cpu: 78 });
  assert.equal(sustained.radiator, 68);
  assert.equal(sustained.top, 48);

  const soakRead = makeSimulator(betaProfile);
  for (let i = 0; i < 5; i++) soakRead(warmIdle);
  soakRead({ cpu: 87.2 });
  const soakTrip = soakRead({ cpu: 87.2 });
  assert.equal(soakTrip.radiator, 92);
  assert.equal(soakTrip.top, 88);
});

test('detect legacy Start % cutoff regression', () => {
  const gated = structuredClone(betaProfile);
  for (const control of gated.FanControl.Controls.filter(item => item.Enable && item.Identifier !== groupIds.pump)) {
    control.SelectedStart = control.MinimumPercent + 5;
  }
  assert.deepEqual(makeSimulator(gated)(coldIdle), { radiator: 0, top: 0, bottom: 0, pump: 75 });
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
    const read = makeSimulator(betaProfile);
    read();
    ceil(read({ [sensor]: critical }), expected);
    ceil(useLast(read, { [sensor]: rebound }, 8), expected);
    const settledWarm = { radiator: 28.857142857142858, top: 30.7, bottom: 18, pump: 75 };
    assert.deepEqual(useLast(read, {}, 135), settledWarm, `${sensor} cooldown`);
  }
});

test('steady controller comparison across main.json, alpha.3, alpha.4, and 0.1.0-beta.1', () => {
  const format = duty => groups.map(group => duty[group].toFixed(1)).join(' / ');
  console.log('\n| Inputs | main.json PWM | alpha.3 PWM | alpha.4 PWM | 0.1.0-beta.1 PWM |');
  console.log('| --- | ---: | ---: | ---: | ---: |');
  for (const [label, readings] of workloads) {
    const b = steady(orderedBaseline, readings);
    const a3 = steady(orderedAlpha3, readings);
    const a4 = steady(orderedAlpha4, readings);
    const b1 = steady(betaProfile, readings);
    console.log(`| ${label} | ${format(b)} | ${format(a3)} | ${format(a4)} | ${format(b1)} |`);
    ceil(b1, minFloor);
  }
  assert.deepEqual(steady(betaProfile, coldIdle), minFloor);
});
