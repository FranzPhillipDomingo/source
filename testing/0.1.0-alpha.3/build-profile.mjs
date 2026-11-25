import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);
export const baseline = JSON.parse(readFileSync(new URL('main.json', root), 'utf8'));

const controls = baseline.FanControl.Controls.filter(control => control.Enable);
export const groupIds = Object.fromEntries(
  ['radiator', 'top', 'bottom', 'pump'].map((group, index) => [group, controls[index].Identifier]),
);
export const sensorIds = Object.fromEntries(
  ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'].map((key, index) => [
    key, baseline.FanControl.CustomSensors[index].SelectedTempSource.Identifier,
  ]),
);

export const profilePath = new URL('alpha/0.1.0-alpha.3/fancontrol-b4-matx.json', root);
const curveName = {
  radiator: 'RS120 radiator intake',
  top: 'B4 top exhaust',
  bottom: 'P12 Pro bottom intake',
  pump: 'Nautilus pump',
};

export function buildProfile() {
  const profile = structuredClone(baseline);
  const curves = [];
  const definitions = new Set();
  const add = (Name, fields, IsHidden = true) => {
    if (definitions.has(Name)) throw new Error(`Duplicate curve ${Name}`);
    definitions.add(Name);
    curves.push({ Name, IsHidden, CommandMode: 0, ...fields });
    return Name;
  };
  const flat = (name, Percent) => add(name, { Percent });
  const graph = (name, sensor, points, up, down, hysteresis) => add(name, {
    SelectedTempSource: { Identifier: sensorIds[sensor] },
    Points: points.map(point => point.join(',')),
    MaximumTemperature: 120,
    MinimumTemperature: 0,
    MaximumCommand: 100,
    HysteresisConfig: {
      ResponseTimeUp: up,
      ResponseTimeDown: down,
      HysteresisValueUp: hysteresis,
      HysteresisValueDown: hysteresis,
      IgnoreHysteresisAtLimits: false,
    },
  });
  const mix = (name, names, SelectedMixFunction = 0, hidden = true) => add(name, {
    SelectedFanCurves: names.map(Name => ({ Name })),
    SelectedMixFunction,
  }, hidden);
  const hold = (name, sensor, LoadTemperature, IdleTemperature, ResponseTimeDown) => add(name, {
    SelectedTempSource: { Identifier: sensorIds[sensor] },
    LoadFanSpeed: 100, LoadTemperature, IdleFanSpeed: 0, IdleTemperature,
    ResponseTimeConfig: { ResponseTimeUp: 0, ResponseTimeDown },
  });
  const request = (group, label, ...args) => graph(`${curveName[group]} · ${label}`, ...args);

  const radi = 24;
  const top = 24;
  const bottom = 18;
  const pump = 75;
  const cpuHold = hold('CPU · high-temperature hold', 'cpu', 90, 85, 22);
  const gpuHold = [
    hold('GPU edge · high-temperature hold', 'edge', 83, 77, 16),
    hold('GPU hotspot · high-temperature hold', 'hotspot', 97, 90, 18),
    hold('GPU VRAM · high-temperature hold', 'vram', 92, 87, 20),
  ];
  const ssdHold = hold('SSD · high-temperature hold', 'ssd', 65, 59, 20);
  const dimmHold = [
    hold('DIMM 1 · high-temperature hold', 'dimm1', 71, 65, 18),
    hold('DIMM 3 · high-temperature hold', 'dimm3', 71, 65, 18),
  ];
  const pumpHold = hold('Nautilus pump · high-temperature boost hold', 'cpu', 88, 83, 24);

  const missing = (label, sensor, duty) => mix(`${label} · telemetry fallback`, [
    flat(`${label} · fallback duty`, duty),
    graph(`${label} · reading present`, sensor, [[0, 0], [4, 0], [12, duty], [120, duty]], 0, 0, 0),
  ], 4);
  const cpuMissing = missing('CPU', 'cpu', 100);
  const gpuMissing = mix('GPU · telemetry fallback', [
    missing('GPU edge', 'edge', 50),
    missing('GPU hotspot', 'hotspot', 50),
    missing('GPU VRAM', 'vram', 50),
  ]);
  const ssdMissing = missing('SSD', 'ssd', 47);
  const dimm1Missing = missing('DIMM 1', 'dimm1', 34);
  const dimm3Missing = missing('DIMM 3', 'dimm3', 34);
  const cap = (name, demand, duty) => mix(name, [demand, flat(`${name} duty`, duty)], 3);

  const radiatorDemand = [
    request('radiator', 'CPU', 'cpu',
      [[25,24],[56,24],[62,26],[68,31],[74,40],[79,52],[83,65],[87,83],[90,100]], 5, 27, 1),
    request('radiator', 'GPU edge assist', 'edge',
      [[25,24],[55,24],[66,28],[73,35],[79,44],[83,52]], 6, 24, 1.5),
    request('radiator', 'GPU hotspot assist', 'hotspot',
      [[25,24],[67,24],[80,29],[87,36],[92,45],[97,53]], 6, 24, 1.5),
    request('radiator', 'GPU VRAM assist', 'vram',
      [[25,24],[61,24],[72,29],[82,36],[88,45],[92,54]], 6, 26, 1.5),
    request('radiator', 'SSD assist', 'ssd',
      [[25,24],[53,24],[57,31],[61,42],[65,56]], 2, 32, 1),
    ...['dimm1','dimm3'].map((sensor, index) => request('radiator', `DIMM ${index === 0 ? 1 : 3} assist`, sensor,
      [[25,24],[51,24],[56,27],[61,35],[66,45],[71,57]], 5, 30, 1)),
    cpuHold, cap('Radiator · CPU telemetry fallback', cpuMissing, 70),
  ];
  const topDemand = [
    request('top', 'CPU', 'cpu',
      [[25,24],[57,24],[65,28],[72,35],[78,43],[83,57],[87,78],[90,100]], 5, 27, 1),
    request('top', 'GPU edge', 'edge',
      [[25,24],[49,24],[56,27],[63,35],[68,42],[74,56],[79,77],[83,100]], 4, 24, 1),
    request('top', 'GPU hotspot', 'hotspot',
      [[25,24],[59,24],[67,28],[75,36],[82,46],[88,58],[92,74],[97,100]], 3, 25, 1),
    request('top', 'GPU VRAM', 'vram',
      [[25,24],[57,24],[65,28],[72,35],[79,45],[85,58],[89,76],[92,100]], 4, 26, 1),
    request('top', 'SSD', 'ssd',
      [[25,24],[51,24],[54,32],[57,44],[60,60],[63,80],[65,100]], 2, 32, .5),
    ...['dimm1','dimm3'].map((sensor, index) => request('top', `DIMM ${index === 0 ? 1 : 3}`, sensor,
      [[25,24],[48,24],[52,28],[56,36],[60,50],[64,67],[68,88],[71,100]], 4, 30, 1)),
    cpuHold, ...gpuHold, ssdHold, ...dimmHold,
    cap('Exhaust · CPU telemetry fallback', cpuMissing, 65),
    gpuMissing, ssdMissing, dimm1Missing, dimm3Missing,
  ];
  const bottomDemand = [
    request('bottom', 'GPU edge', 'edge',
      [[25,18],[49,18],[56,22],[62,29],[68,39],[74,53],[79,73],[83,100]], 3, 23, 1),
    request('bottom', 'GPU hotspot', 'hotspot',
      [[25,18],[58,18],[66,23],[74,32],[81,42],[87,55],[92,73],[97,100]], 3, 24, 1),
    request('bottom', 'GPU VRAM', 'vram',
      [[25,18],[57,18],[64,22],[71,29],[78,41],[84,55],[89,70],[92,100]], 4, 26, 1),
    request('bottom', 'CPU assist', 'cpu',
      [[25,18],[65,18],[74,21],[81,25],[87,33],[90,39]], 6, 25, 1),
    request('bottom', 'SSD assist', 'ssd',
      [[25,18],[53,18],[57,25],[61,35],[65,50]], 2, 30, 1),
    ...gpuHold, gpuMissing, cap('Bottom intake · SSD telemetry fallback', ssdMissing, 28),
  ];
  const pumpDemand = [
    flat('Nautilus pump · constant floor', pump),
    request('pump', 'CPU boost', 'cpu',
      [[25,75],[74,75],[80,79],[85,90],[88,100]], 7, 36, 1),
    pumpHold, cpuHold, cpuMissing,
  ];

  const configure = (group, MinimumPercent, SelectedCommandStepUp, SelectedCommandStepDown, names) => {
    const control = profile.FanControl.Controls.find(item => item.Identifier === groupIds[group]);
    Object.assign(control, {
      MinimumPercent, SelectedStart: 0, SelectedStop: 0, SelectedCommandStepUp, SelectedCommandStepDown,
      SelectedFanCurve: { Name: mix(curveName[group], names, 0, false) },
    });
  };
  configure('radiator', radi, 100, 2, radiatorDemand);
  configure('top', top, 100, 2, topDemand);
  configure('bottom', bottom, 100, 2, bottomDemand);
  configure('pump', pump, 100, 1, pumpDemand);
  profile.FanControl.Controls[2].NickName = 'Bottom Intake - ARCTIC P12 Pro';
  profile.FanControl.FanSensors[2].NickName = 'Bottom Intake - ARCTIC P12 Pro RPM';
  profile.FanControl.FanCurves = curves;
  profile.Sensors.DisabledPlugins = [...new Set([...profile.Sensors.DisabledPlugins, 'HWInfo'])];
  profile.Sensors.LibreHardwareMonitorSettings.StorageUpdateInterval = '00:00:05';
  return profile;
}

if (process.argv[1] && fileURLToPath(new URL(import.meta.url)) === process.argv[1]) {
  writeFileSync(profilePath, JSON.stringify(buildProfile(), null, 2) + '\n');
}
