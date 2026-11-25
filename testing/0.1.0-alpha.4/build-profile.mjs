import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);
export const baseline = JSON.parse(readFileSync(new URL('main.json', root), 'utf8'));
export const alpha3 = JSON.parse(readFileSync(new URL('alpha/0.1.0-alpha.3/fancontrol-b4-matx.json', root), 'utf8'));

const controls = baseline.FanControl.Controls.filter(control => control.Enable);
export const groupIds = Object.fromEntries(
  ['radiator', 'top', 'bottom', 'pump'].map((group, index) => [group, controls[index].Identifier]),
);
export const sensorIds = Object.fromEntries(
  ['cpu', 'edge', 'hotspot', 'vram', 'ssd', 'dimm1', 'dimm3'].map((key, index) => [
    key, baseline.FanControl.CustomSensors[index].SelectedTempSource.Identifier,
  ]),
);

export const profilePath = new URL('alpha/0.1.0-alpha.4/fancontrol-b4-matx.json', root);
const curveName = {
  radiator: 'RS120 radiator intake',
  top: 'B4 top exhaust',
  bottom: 'P12 Pro Reverse bottom intake',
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

  const radiFloor = 24;
  const topFloor = 24;
  const bottomFloor = 18;
  const pumpFloor = 75;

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
      [[25,24],[59,24],[64,28],[69,35],[74,46],[79,59],[83,73],[87,88],[90,100]], 6, 28, 1.2),
    request('radiator', 'GPU edge assist', 'edge',
      [[25,24],[54,24],[62,29],[69,37],[76,46],[83,56]], 6, 24, 1.5),
    request('radiator', 'GPU hotspot assist', 'hotspot',
      [[25,24],[65,24],[75,30],[82,38],[89,47],[97,56]], 6, 24, 1.5),
    request('radiator', 'GPU VRAM assist', 'vram',
      [[25,24],[61,24],[71,30],[80,38],[87,47],[92,56]], 6, 26, 1.5),
    request('radiator', 'SSD assist', 'ssd',
      [[25,24],[54,24],[58,32],[62,44],[65,58]], 3, 30, 1),
    ...['dimm1','dimm3'].map((sensor, index) => request('radiator', `DIMM ${index === 0 ? 1 : 3} assist`, sensor,
      [[25,24],[51,24],[56,28],[61,36],[66,47],[71,60]], 5, 30, 1)),
    cpuHold, cap('Radiator · CPU telemetry fallback', cpuMissing, 70),
  ];

  const topDemand = [
    request('top', 'CPU', 'cpu',
      [[25,24],[60,24],[66,27],[73,33],[79,44],[83,60],[87,82],[90,100]], 6, 28, 1.2),
    request('top', 'GPU edge', 'edge',
      [[25,24],[50,24],[57,27],[63,34],[68,43],[74,58],[79,78],[83,100]], 4, 24, 1),
    request('top', 'GPU hotspot', 'hotspot',
      [[25,24],[61,24],[68,28],[75,36],[81,47],[87,61],[92,78],[97,100]], 3, 25, 1),
    request('top', 'GPU VRAM', 'vram',
      [[25,24],[58,24],[65,28],[72,35],[79,46],[85,60],[89,78],[92,100]], 4, 26, 1),
    request('top', 'SSD', 'ssd',
      [[25,24],[53,24],[56,32],[59,47],[62,67],[64,85],[65,100]], 3, 30, .8),
    ...['dimm1','dimm3'].map((sensor, index) => request('top', `DIMM ${index === 0 ? 1 : 3}`, sensor,
      [[25,24],[50,24],[54,29],[58,39],[62,54],[66,73],[69,90],[71,100]], 4, 30, 1)),
    cpuHold, ...gpuHold, ssdHold, ...dimmHold,
    cap('Exhaust · CPU telemetry fallback', cpuMissing, 65),
    gpuMissing, ssdMissing, dimm1Missing, dimm3Missing,
  ];

  const bottomDemand = [
    request('bottom', 'GPU edge', 'edge',
      [[25,18],[50,18],[57,22],[63,28],[69,36],[75,48],[80,70],[83,100]], 3, 24, 1),
    request('bottom', 'GPU hotspot', 'hotspot',
      [[25,18],[61,18],[68,23],[75,30],[81,39],[87,51],[92,72],[97,100]], 3, 25, 1),
    request('bottom', 'GPU VRAM', 'vram',
      [[25,18],[58,18],[65,22],[72,29],[78,39],[84,51],[89,70],[92,100]], 4, 26, 1),
    request('bottom', 'CPU assist', 'cpu',
      [[25,18],[66,18],[74,21],[81,25],[86,32],[90,40]], 6, 26, 1),
    request('bottom', 'SSD assist', 'ssd',
      [[25,18],[54,18],[58,25],[62,36],[65,50]], 3, 30, 1),
    ...gpuHold, gpuMissing, cap('Bottom intake · SSD telemetry fallback', ssdMissing, 28),
  ];

  const pumpDemand = [
    flat('Nautilus pump · constant floor', pumpFloor),
    request('pump', 'CPU boost', 'cpu',
      [[25,75],[76,75],[81,82],[85,91],[88,100]], 7, 36, 1),
    pumpHold, cpuHold, cpuMissing,
  ];

  const configure = (group, MinimumPercent, SelectedCommandStepUp, SelectedCommandStepDown, names) => {
    const control = profile.FanControl.Controls.find(item => item.Identifier === groupIds[group]);
    Object.assign(control, {
      MinimumPercent, SelectedStart: 0, SelectedStop: 0, SelectedCommandStepUp, SelectedCommandStepDown,
      SelectedFanCurve: { Name: mix(curveName[group], names, 0, false) },
    });
  };
  configure('radiator', radiFloor, 100, 2, radiatorDemand);
  configure('top', topFloor, 100, 2, topDemand);
  configure('bottom', bottomFloor, 100, 2, bottomDemand);
  configure('pump', pumpFloor, 100, 1, pumpDemand);
  profile.FanControl.Controls[2].NickName = 'Bottom Intake - ARCTIC P12 Pro Reverse';
  profile.FanControl.FanSensors[2].NickName = 'Bottom Intake - ARCTIC P12 Pro Reverse RPM';
  profile.FanControl.FanCurves = curves;
  profile.Sensors.DisabledPlugins = [...new Set([...profile.Sensors.DisabledPlugins, 'HWInfo'])];
  profile.Sensors.LibreHardwareMonitorSettings.StorageUpdateInterval = '00:00:05';
  return profile;
}

if (process.argv[1] && fileURLToPath(new URL(import.meta.url)) === process.argv[1]) {
  writeFileSync(profilePath, JSON.stringify(buildProfile(), null, 2) + '\n');
}
