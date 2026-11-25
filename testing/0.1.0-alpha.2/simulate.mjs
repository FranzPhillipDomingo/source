import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function readProfile(relativePath) {
  return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), "utf8"));
}

const baseline = readProfile("../../main.json");
const candidate = readProfile("../../alpha/0.1.0-alpha.2/fancontrol-arctic.json");
const controls = {
  side: "/lpc/it8696e/control/0",
  top: "/lpc/it8696e/control/1",
  bottom: "/lpc/it8696e/control/2",
  pump: "/lpc/it8696e/control/4",
};
const sensorIds = {
  cpu: "/amdcpu/0/temperature/2",
  edge: "ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU",
  hotspot: "ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot",
  vram: "ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory",
  ssd: "/nvme/0/temperature/0",
  dimm1: "/memory/dimm/1/temperature/0",
  dimm3: "/memory/dimm/3/temperature/0",
};
const idle = { cpu: 45, edge: 37, hotspot: 46, vram: 44, ssd: 39, dimm1: 40, dimm3: 42 };
const allSensorsMissing = Object.fromEntries(Object.keys(idle).map(sensor => [sensor, null]));

// 12 V points from the P12 Pro Series PWM data linked by ARCTIC's CO manual.
const proRpm = [
  [4, 0], [5, 507], [10, 633], [16, 795], [20, 900], [24, 1008],
  [25, 1029], [30, 1170], [35, 1296], [40, 1437], [45, 1566], [50, 1707],
  [55, 1842], [59, 1950], [65, 2112], [70, 2244], [75, 2379],
  [80, 2511], [85, 2643], [90, 2772], [95, 2913], [100, 3036],
];
// Cybenetics' measured P12 Slim speeds across the pressure sweep at each duty.
const slimRpm = [
  [10, 193, 197], [20, 451, 495], [30, 657, 773], [40, 840, 1032],
  [50, 999, 1269], [60, 1137, 1483], [70, 1251, 1653], [80, 1365, 1830],
  [90, 1460, 1994], [100, 1544, 2134],
];
const slimLowRpm = slimRpm.map(([duty, low]) => [duty, low]);
const slimHighRpm = slimRpm.map(([duty, , high]) => [duty, high]);

function interpolate(points, value) {
  const index = points.findIndex(([x]) => x >= value);
  if (index < 0) return points.at(-1)[1];
  if (index === 0) return points[0][1];
  const [lowX, lowY] = points[index - 1];
  const [highX, highY] = points[index];
  return lowY + (highY - lowY) * (value - lowX) / (highX - lowX);
}

function elapsed(state, direction, seconds) {
  state.ticks = state.direction === direction ? state.ticks + 1 : 1;
  state.direction = direction;
  return state.ticks >= seconds;
}

function graphDuty(curve, temperature, state) {
  const { points, HysteresisConfig: settings } = curve;
  state.temperature ??= temperature;
  const delta = temperature - state.temperature;
  const rising = delta > 0;
  const hysteresis = rising ? settings.HysteresisValueUp : settings.HysteresisValueDown;
  const delay = rising ? settings.ResponseTimeUp : settings.ResponseTimeDown;
  const atLimit = temperature <= points[0][0] || temperature >= points.at(-1)[0];
  if (settings.IgnoreHysteresisAtLimits && atLimit) {
    state.temperature = temperature;
    state.direction = 0;
  } else if (delta && Math.abs(delta) >= hysteresis) {
    if (elapsed(state, Math.sign(delta), delay)) state.temperature = temperature;
  } else {
    state.direction = 0;
  }
  return interpolate(points, state.temperature);
}

function triggerDuty(curve, temperature, state) {
  state.duty ??= curve.IdleFanSpeed;
  let target = state.duty;
  if (temperature >= curve.LoadTemperature) target = curve.LoadFanSpeed;
  if (temperature <= curve.IdleTemperature) target = curve.IdleFanSpeed;
  const direction = Math.sign(target - state.duty);
  const delay = direction > 0 ? curve.ResponseTimeConfig.ResponseTimeUp : curve.ResponseTimeConfig.ResponseTimeDown;
  if (direction) {
    if (elapsed(state, direction, delay)) state.duty = target;
  } else {
    state.direction = 0;
  }
  return state.duty;
}

function mixDuty(operation, inputs) {
  const available = inputs.filter(value => value !== null);
  if (operation === 4) {
    if (inputs[0] === null) return null;
    return Math.max(0, inputs[0] - inputs.slice(1).reduce((sum, value) => sum + (value ?? 0), 0));
  }
  if (available.length === 0) return null;
  if (operation === 0) return Math.max(...available);
  if (operation === 3) return Math.min(...available);
  throw new Error("Unsupported mix operation " + operation);
}

// Each sample models one tick. The temperature inputs represent workload samples.
function simulate(profile, phases) {
  const config = profile.FanControl;
  const curves = new Map(config.FanCurves.map(curve => [
    curve.Name, { ...curve, points: curve.Points?.map(point => point.split(",").map(Number)) },
  ]));
  const fanControls = Object.entries(controls).map(([group, id]) => [
    group, config.Controls.find(control => control.Identifier === id),
  ]);
  const curveState = new Map();
  const dutyByGroup = new Map();
  const samples = [];

  for (const [seconds, changes] of phases) {
    const temperatures = new Map(Object.entries({ ...idle, ...changes }).map(([sensor, degrees]) => [
      sensorIds[sensor], degrees,
    ]));
    for (let tick = 0; tick < seconds; tick++) {
      const commands = new Map();
      const evaluating = new Set();
      function demand(name) {
        if (commands.has(name)) return commands.get(name);
        const curve = curves.get(name);
        assert.ok(curve, "Missing curve " + name);
        assert.ok(!evaluating.has(name), "Cyclic mix at " + name);
        evaluating.add(name);
        let duty = curve.Percent;
        if (curve.SelectedFanCurves) {
          duty = mixDuty(curve.SelectedMixFunction, curve.SelectedFanCurves.map(({ Name }) => demand(Name)));
        }
        if (curve.SelectedTempSource) {
          const id = curve.SelectedTempSource.Identifier;
          assert.ok(temperatures.has(id), "Unknown temperature source " + id);
          const temperature = temperatures.get(id);
          if (temperature === null) {
            curveState.delete(name);
            duty = null;
          } else {
            const state = curveState.get(name) ?? {};
            curveState.set(name, state);
            duty = curve.points ? graphDuty(curve, temperature, state) : triggerDuty(curve, temperature, state);
          }
        }
        assert.ok(duty === null || Number.isFinite(duty), "Unsupported curve " + name);
        evaluating.delete(name);
        commands.set(name, duty);
        return duty;
      }

      const sample = {};
      for (const [group, control] of fanControls) {
        assert.ok(control.Enable && !control.ManualControl, "Expected automatic mode for " + group);
        assert.equal(control.SelectedStop, 0);
        const rawDuty = demand(control.SelectedFanCurve.Name);
        assert.ok(Number.isFinite(rawDuty), "Missing control output for " + group);
        const requested = rawDuty + control.SelectedOffset;
        const target = Math.min(control.MaximumPercent, Math.max(control.MinimumPercent, requested));
        const previous = dutyByGroup.get(group) ?? 0;
        const lowerStep = previous - control.SelectedCommandStepDown;
        const upperStep = previous + control.SelectedCommandStepUp;
        let next = Math.min(upperStep, Math.max(lowerStep, target));
        if (previous === 0) next = Math.max(next, control.SelectedStart, control.MinimumPercent);
        dutyByGroup.set(group, next);
        sample[group] = next;
      }
      samples.push(sample);
    }
  }
  return samples;
}

const scenarios = [
  { name: "Idle", temperatures: {}, expected: { side: 16, top: 34 } },
  { name: "Desktop work", temperatures: { cpu: 56, ssd: 47 }, expected: { side: [18, 20], top: [39, 41] } },
  { name: "Gaming", temperatures: { cpu: 66, edge: 68, hotspot: 82, vram: 76, ssd: 48, dimm1: 49, dimm3: 50 }, expected: { side: [25, 28], top: [69, 73] } },
  { name: "GPU-heavy gaming", temperatures: { cpu: 64, edge: 76, hotspot: 91, vram: 86 }, expected: { side: 25, top: 87 } },
  { name: "CPU render", temperatures: { cpu: 84 }, expected: { side: 59, top: [87, 88] } },
  { name: "Combined sustained load", temperatures: { cpu: 88, edge: 76, hotspot: 93, vram: 88, ssd: 55, dimm1: 57, dimm3: 58 }, expected: { side: 75, top: 94 } },
  { name: "SSD heavy transfer", temperatures: { ssd: 60 }, expected: { side: [20, 21], top: [79, 80] } },
  { name: "Warm DIMM 3", temperatures: { dimm3: 66 }, expected: { side: 16, top: 85 } },
  { name: "CPU at 91 C", temperatures: { cpu: 91 }, expected: { side: 100, top: 100, pump: 100 } },
  { name: "GPU edge at 83 C", temperatures: { edge: 83 }, expected: { side: 25, top: 100, bottom: 100 } },
  { name: "GPU hotspot at 97 C", temperatures: { hotspot: 97 }, expected: { side: 26, top: 100, bottom: 100 } },
  { name: "GPU VRAM at 92 C", temperatures: { vram: 92 }, expected: { side: 26, top: 100, bottom: [94, 96] } },
  { name: "GPU VRAM at 94 C", temperatures: { vram: 94 }, expected: { side: 26, top: 100, bottom: 100 } },
  { name: "CPU sensor missing", temperatures: { cpu: null }, expected: { side: 65, top: 55, pump: 85 } },
  { name: "CPU sensor reading zero", temperatures: { cpu: 0 }, expected: { side: 65, top: 55, pump: 85 } },
  { name: "GPU edge missing", temperatures: { edge: null }, expected: { side: 16, top: 50, bottom: 50 } },
  { name: "GPU hotspot missing", temperatures: { hotspot: null }, expected: { side: 16, top: 50, bottom: 50 } },
  { name: "GPU VRAM missing", temperatures: { vram: null }, expected: { side: 16, top: 50, bottom: 50 } },
  { name: "GPU telemetry missing", temperatures: { edge: null, hotspot: null, vram: null }, expected: { side: 16, top: 50, bottom: 50 } },
  { name: "SSD sensor missing", temperatures: { ssd: null }, expected: { side: 16, top: 60 } },
  { name: "DIMM 1 sensor missing", temperatures: { dimm1: null }, expected: { side: 16, top: 55 } },
  { name: "DIMM 3 sensor missing", temperatures: { dimm3: null }, expected: { side: 16, top: 55 } },
  { name: "All seven readings missing", temperatures: allSensorsMissing, expected: { side: 65, top: 60, bottom: 50, pump: 85 } },
];

function controlById(profile, id) {
  return profile.FanControl.Controls.find(control => control.Identifier === id);
}

test("profile keeps header, sensor and curve bindings", () => {
  const { FanControl: before, ...baseSettings } = baseline;
  const { FanControl: after, ...newSettings } = candidate;
  assert.deepEqual(newSettings, baseSettings);
  assert.deepEqual(after.CustomSensors, before.CustomSensors);
  assert.deepEqual(after.TemperatureSensors, before.TemperatureSensors);
  assert.equal(after.Controls.length, before.Controls.length);
  const updatedSensorNames = new Map();
  for (const original of before.Controls) {
    const replacement = controlById(candidate, original.Identifier);
    if ([controls.top, controls.side].includes(original.Identifier)) {
      const { NickName, MinimumPercent, SelectedStart, Calibration } = replacement;
      assert.deepEqual(replacement, { ...original, NickName, MinimumPercent, SelectedStart, Calibration });
      assert.deepEqual(Calibration, []);
      assert.ok(replacement.MaximumPercent === 100 && SelectedStart > MinimumPercent);
      updatedSensorNames.set(original.PairedFanSensor.Identifier, NickName + " RPM");
    } else {
      assert.deepEqual(replacement, original);
    }
  }
  assert.deepEqual(after.FanSensors, before.FanSensors.map(sensor => ({
    ...sensor,
    NickName: updatedSensorNames.get(sensor.Identifier) ?? sensor.NickName,
  })));
  assert.ok(controlById(candidate, controls.side).NickName.endsWith("P12 Pro PST CO"));
  assert.ok(controlById(candidate, controls.top).NickName.endsWith("P12 Slim PWM PST"));
});

test("only normal radiator and exhaust graph points change", () => {
  const before = baseline.FanControl.FanCurves;
  const after = candidate.FanControl.FanCurves;
  assert.equal(new Set(after.map(curve => curve.Name)).size, before.length);
  assert.deepEqual(after.map(curve => curve.Name), before.map(curve => curve.Name));
  let adjusted = 0;
  for (const [index, original] of before.entries()) {
    const revised = after[index];
    if (original.Points && /^(Side Radiator|Top Exhaust) - /.test(original.Name)) {
      adjusted++;
      assert.notDeepEqual(revised.Points, original.Points);
      assert.deepEqual(revised, { ...original, Points: revised.Points });
      const points = revised.Points.map(point => point.split(",").map(Number));
      assert.ok(points.every(([temperature, duty], i) => (
        Number.isFinite(temperature) && duty >= 0 && duty <= 100 &&
        (!i || (temperature > points[i - 1][0] && duty >= points[i - 1][1]))
      )), revised.Name);
      const oldTemperatures = original.Points.map(point => Number(point.split(",")[0]));
      assert.deepEqual(points.slice(0, oldTemperatures.length).map(([temp]) => temp), oldTemperatures);
    } else {
      assert.deepEqual(revised, original);
    }
  }
  assert.equal(adjusted, 12);
});

const scenarioResults = scenarios.map(scenario => {
  const before = simulate(baseline, [[60, scenario.temperatures]]).at(-1);
  const after = simulate(candidate, [[60, scenario.temperatures]]).at(-1);
  test(scenario.name, () => {
    for (const [group, expected] of Object.entries(scenario.expected)) {
      const [low, high] = Array.isArray(expected) ? expected : [expected, expected];
      assert.ok(after[group] >= low && after[group] <= high, group + " PWM was " + after[group]);
    }
    assert.equal(after.bottom, before.bottom);
    assert.equal(after.pump, before.pump);
  });
  return { name: scenario.name, before, after };
});

test("start from zero, settle to idle, and ignore a one-tick boost", () => {
  const trace = simulate(candidate, [[20, {}], [1, { cpu: 76 }], [20, {}]]);
  assert.equal(trace[0].side, 24);
  assert.equal(trace[0].top, 42);
  assert.deepEqual(trace[20], trace[19]);
  assert.equal(trace.at(-1).side, 16);
  assert.equal(trace.at(-1).top, 34);
});

test("rise to full on CPU overheat, hold across a rebound and settle after cooldown", () => {
  const trace = simulate(candidate, [[20, {}], [5, { cpu: 91 }], [20, { cpu: 88 }], [60, {}]]);
  assert.ok(trace[20].side > trace[19].side && trace[20].top > trace[19].top);
  assert.equal(trace[22].side, 100);
  assert.equal(trace[22].top, 100);
  assert.equal(trace[44].side, 100);
  assert.equal(trace[44].top, 100);
  assert.equal(trace[45].side, 100);
  assert.equal(trace[45].top, 100);
  assert.deepEqual(trace.at(-1), trace[19]);
});

test("ramp to the CPU sensor-loss fallback and recover after telemetry returns", () => {
  const trace = simulate(candidate, [[20, {}], [8, { cpu: null }], [60, {}]]);
  assert.equal(trace[27].side, 65);
  assert.equal(trace[27].top, 55);
  assert.equal(trace[27].pump, 85);
  assert.deepEqual(trace.at(-1), trace[19]);
});

function roundRpm(value) {
  return Math.round(value / 10) * 10;
}

function baselineRpm(group, duty) {
  const points = controlById(baseline, controls[group]).Calibration.map(([duty, rpm]) => [duty, rpm]);
  return roundRpm(interpolate(points, duty));
}

console.log("| Scenario | Side PWM old → new | Side RPM old → estimated | Top PWM old → new | Top RPM old → bench range |");
console.log("| --- | ---: | ---: | ---: | ---: |");
for (const { name, before, after } of scenarioResults) {
  const side = roundRpm(interpolate(proRpm, after.side));
  const topLow = roundRpm(interpolate(slimLowRpm, after.top));
  const topHigh = roundRpm(interpolate(slimHighRpm, after.top));
  const row = [
    name,
    before.side.toFixed(1) + "% → " + after.side.toFixed(1) + "%",
    baselineRpm("side", before.side) + " → " + side,
    before.top.toFixed(1) + "% → " + after.top.toFixed(1) + "%",
    baselineRpm("top", before.top) + " → " + topLow + "–" + topHigh,
  ];
  console.log("| " + row.join(" | ") + " |");
}
