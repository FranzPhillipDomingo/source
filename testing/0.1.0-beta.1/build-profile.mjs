import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildProfile as buildAlpha4 } from '../0.1.0-alpha.4/build-profile.mjs';

export const profilePath = new URL('../../beta/0.1.0-beta.1/fancontrol-b4-matx.json', import.meta.url);
export const rootProfilePath = new URL('../../profile alpha.json', import.meta.url);

export function buildProfile() {
  // Build cleanly from alpha.4 (which starts from main.json and preserves all hardware IDs,
  // calibrations, disabled HWInfo plugin, and 5 s storage polling).
  const profile = buildAlpha4();
  const { Controls, FanCurves } = profile.FanControl;
  const radiator = 'RS120 radiator intake';
  const top = 'B4 top exhaust';
  const bottom = 'P12 Pro Reverse bottom intake';
  const pump = 'Nautilus pump';

  const findCurve = (name) => {
    const curve = FanCurves.find(({ Name }) => Name === name);
    if (!curve) throw new Error(`Missing inherited curve ${name}`);
    return curve;
  };
  const findControl = (name) => {
    const control = Controls.find((item) => item.SelectedFanCurve?.Name === name);
    if (!control) throw new Error(`Missing control for ${name}`);
    return control;
  };
  const setGraph = (group, label, points, upDelay, downDelay, hystUp, hystDown) => {
    const curve = findCurve(`${group} · ${label}`);
    curve.Points = points.map((point) => point.join(','));
    if (upDelay !== undefined) curve.HysteresisConfig.ResponseTimeUp = upDelay;
    if (downDelay !== undefined) curve.HysteresisConfig.ResponseTimeDown = downDelay;
    if (hystUp !== undefined) curve.HysteresisConfig.HysteresisValueUp = hystUp;
    if (hystDown !== undefined) curve.HysteresisConfig.HysteresisValueDown = hystDown;
  };

  // Continuous calibrated restart floors (507 / 689 / 812 / 2744 RPM) with smooth ramp-down
  const downCpu = 11;
  const downGpu = 5;
  Object.assign(findControl(radiator), { MinimumPercent: 24, SelectedCommandStepUp: 100, SelectedCommandStepDown: 4 });
  Object.assign(findControl(top), { MinimumPercent: 24, SelectedCommandStepUp: 100, SelectedCommandStepDown: 4 });
  Object.assign(findControl(bottom), { MinimumPercent: 18, SelectedCommandStepUp: 100, SelectedCommandStepDown: 5 });
  Object.assign(findControl(pump), { MinimumPercent: 75, SelectedCommandStepUp: 100, SelectedCommandStepDown: 3 });

  // Side radiator intake (3x RS120 behind external 360x120 filter + stamped mesh + 20-FPI radiator):
  // - 24% silent cold-idle floor up to 43C CPU;
  // - 28-29% across 49-56C so static pressure clears external filter drag on light work and warm idle;
  // - 4 s rise filter ignores <=3 s desktop bursts, paired with 1 s harsh-filter guard above 86.4C.
  setGraph(radiator, 'CPU',
    [[25, 24], [43, 24], [49, 28], [56, 29], [62, 35], [66, 44], [72, 56], [78, 68], [83, 76], [86, 81], [87.5, 100]],
    4, downCpu, 1.0, 1.5);
  setGraph(radiator, 'GPU edge assist',
    [[25, 24], [57, 24], [64, 28], [71, 35], [77, 43], [83, 52]],
    4, downGpu, 1.2, 1.5);
  setGraph(radiator, 'GPU hotspot assist',
    [[25, 24], [67, 24], [75, 30], [81, 38], [89, 48], [97, 56]],
    4, downGpu, 1.2, 1.5);
  setGraph(radiator, 'GPU VRAM assist',
    [[25, 24], [63, 24], [72, 29], [80, 37], [87, 46], [92, 55]],
    4, downGpu, 1.2, 1.5);
  setGraph(radiator, 'SSD assist',
    [[25, 24], [43, 24], [49, 28], [54, 34], [59, 45], [63, 56], [65, 65]],
    3, downCpu + 2, 1.0, 1.2);
  for (const dimm of [1, 3]) {
    setGraph(radiator, `DIMM ${dimm} assist`,
      [[25, 24], [43, 24], [50, 28], [56, 34], [61, 43], [66, 54], [71, 65]],
      4, downCpu + 2, 1.0, 1.2);
  }

  // Top slim exhaust (2x 15mm, rear fan partially shadowed by left-exiting S-fold AIO hoses):
  // - 24% silent cold-idle floor up to 42C;
  // - 28-30.5% across 48-55C for active light-work & warm-idle exhaust when GPU/PSU are Zero-RPM;
  // - Modest pure-CPU ramp so simultaneous GPU+CPU Mix(Min) takes over under combined loads.
  setGraph(top, 'CPU',
    [[25, 24], [42, 24], [48, 28], [55, 30.5], [63, 35], [71, 41], [78, 48], [83, 56], [86.2, 64], [87.5, 96], [89, 100]],
    4, downCpu - 1, 1.0, 1.5);
  setGraph(top, 'GPU edge',
    [[25, 24], [42, 24], [49, 28], [56, 35], [62, 43], [68, 53], [74, 66], [79, 83], [83, 100]],
    3, downGpu, 1.0, 1.5);
  setGraph(top, 'GPU hotspot',
    [[25, 24], [52, 24], [62, 30], [70, 38], [76, 46], [82, 57], [87, 69], [92, 85], [97, 100]],
    3, downGpu, 1.0, 1.5);
  setGraph(top, 'GPU VRAM',
    [[25, 24], [50, 24], [59, 30], [67, 38], [74, 48], [81, 60], [87, 76], [92, 100]],
    4, downGpu, 1.0, 1.5);
  setGraph(top, 'SSD',
    [[25, 24], [42, 24], [47, 28.5], [52, 34], [56, 47], [60, 67], [63, 85], [65, 100]],
    3, downCpu + 2, 0.8, 1.2);
  for (const dimm of [1, 3]) {
    setGraph(top, `DIMM ${dimm}`,
      [[25, 24], [42, 24], [48, 28], [53, 33], [58, 45], [63, 63], [67, 83], [71, 100]],
      4, downCpu + 2, 1.0, 1.2);
  }

  // Bottom intake (3x P12 Pro Reverse 27mm over 8mm desk gap + magnetic floor filter):
  // - 18% quiet floor across idle, light desktop, and CPU-only loads (avoids floor-choked waste & plenum backpressure);
  // - Firm static pressure under GPU loads (46-64% across 71-79C hotspot) to overcome floor restriction and cool GPU fins.
  setGraph(bottom, 'CPU assist',
    [[25, 18], [86, 18], [88.5, 26], [90, 36]],
    4, downCpu, 1.2, 1.5);
  setGraph(bottom, 'GPU edge',
    [[25, 18], [47, 18], [54, 29], [59.5, 46], [61.2, 50], [63.5, 59], [69, 71], [76, 85], [83, 100]],
    3, downGpu, 1.0, 1.5);
  setGraph(bottom, 'GPU hotspot',
    [[25, 18], [58, 18], [65, 33], [71, 46], [74.5, 50], [76.5, 52], [79, 64], [83, 74], [88, 84], [93, 94], [97, 100]],
    3, downGpu, 1.0, 1.5);
  setGraph(bottom, 'GPU VRAM',
    [[25, 18], [53, 18], [61, 31], [67, 44], [74, 56], [81, 69], [87, 84], [92, 100]],
    4, downGpu, 1.0, 1.5);
  setGraph(bottom, 'SSD assist',
    [[25, 18], [54, 18], [58, 24], [62, 33], [65, 42]],
    3, downCpu + 2, 1.0, 1.2);

  // Pump: quiet 75% up to 72C CPU, then ramps smoothly to 100% by 81C to cut block-to-coolant thermal resistance.
  setGraph(pump, 'CPU boost',
    [[25, 75], [72, 75], [75.5, 88], [78.5, 97], [81, 100]],
    2, downCpu + 2, 1.0, 1.5);

  // Tighten CPU emergency hold trigger to 88C (release 83.5C) so clogged filters / warm rooms clamp before 90C.
  const cpuHold = findCurve('CPU · high-temperature hold');
  cpuHold.LoadTemperature = 88;
  cpuHold.IdleTemperature = 83.5;
  cpuHold.ResponseTimeConfig.ResponseTimeDown = 12;

  // Fast-response (1 s) protection above 86.4C CPU (inert to desktop bursts <=86C) to beat filter/warm-room soak.
  const radMix = findCurve(radiator);
  const cpuTemplate = findCurve(`${radiator} · CPU`);
  FanCurves.splice(FanCurves.indexOf(radMix), 0, {
    ...cpuTemplate,
    Name: `${radiator} · harsh-filter thermal protection`,
    Points: [[25, 24], [86.4, 24], [87.2, 92], [87.6, 100]].map((p) => p.join(',')),
    HysteresisConfig: {
      ResponseTimeUp: 1,
      ResponseTimeDown: downCpu,
      HysteresisValueUp: 0.5,
      HysteresisValueDown: 1.5,
      IgnoreHysteresisAtLimits: false,
    },
  });
  radMix.SelectedFanCurves.push({ Name: `${radiator} · harsh-filter thermal protection` });

  const topMix = findCurve(top);
  const topCpuTemplate = findCurve(`${top} · CPU`);
  const topHsTemplate = findCurve(`${top} · GPU hotspot`);
  const mix = (Name, names, SelectedMixFunction) => ({
    Name, IsHidden: true, CommandMode: 0, SelectedMixFunction,
    SelectedFanCurves: names.map((Name) => ({ Name })),
  });
  const contribution = (template, Name, points, upDelay, downDelay) => ({
    ...template,
    Name,
    Points: points.map((point) => point.join(',')),
    HysteresisConfig: {
      ResponseTimeUp: upDelay,
      ResponseTimeDown: downDelay,
      HysteresisValueUp: 1.2,
      HysteresisValueDown: 1.5,
      IgnoreHysteresisAtLimits: false,
    },
  });
  const noDemand = 'Top exhaust · no simultaneous-load demand';
  const cpuCombo = 'Top exhaust · CPU contribution to simultaneous load';
  const gpuCombo = 'Top exhaust · GPU contribution to simultaneous load';
  const combined = 'Top exhaust · simultaneous CPU and GPU load';
  FanCurves.splice(FanCurves.indexOf(topMix), 0,
    {
      ...topCpuTemplate,
      Name: `${top} · harsh-filter thermal protection`,
      Points: [[25, 24], [86.4, 24], [87.2, 88], [87.6, 100]].map((p) => p.join(',')),
      HysteresisConfig: {
        ResponseTimeUp: 1,
        ResponseTimeDown: downCpu - 1,
        HysteresisValueUp: 0.5,
        HysteresisValueDown: 1.5,
        IgnoreHysteresisAtLimits: false,
      },
    },
    { Name: noDemand, IsHidden: true, CommandMode: 0, Percent: 0 },
    contribution(topCpuTemplate, cpuCombo, [[25, 0], [69, 0], [74, 52], [80, 60], [85, 67], [88, 95]], 3, downCpu - 1),
    contribution(topHsTemplate, gpuCombo, [[25, 0], [67, 0], [72, 52], [78, 60], [84, 67], [92, 95]], 3, downGpu),
    mix(`${cpuCombo} or zero`, [cpuCombo, noDemand], 0),
    mix(`${gpuCombo} or zero`, [gpuCombo, noDemand], 0),
    mix(combined, [`${cpuCombo} or zero`, `${gpuCombo} or zero`], 3),
  );
  topMix.SelectedFanCurves.push({ Name: `${top} · harsh-filter thermal protection` }, { Name: combined });

  return profile;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const payload = JSON.stringify(buildProfile(), null, 2) + '\n';
  for (const target of [profilePath, rootProfilePath]) {
    mkdirSync(dirname(fileURLToPath(target)), { recursive: true });
    writeFileSync(target, payload);
  }
}
