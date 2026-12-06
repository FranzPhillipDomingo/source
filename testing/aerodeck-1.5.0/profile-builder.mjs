import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProfileConfig } from '../1.0.0.1/build-profile.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const SOURCE_ROOT = join(HERE, '..', '..');

const fmtPoint = ([t, d]) => `${t},${d}`;

function setPoints(byName, name, points) {
  const curve = byName.get(name);
  if (!curve) return false;
  curve.Points = points.map(fmtPoint);
  return true;
}

function makeGraphCurve(name, sensorIdentifier, points, hysteresis) {
  return {
    Name: name,
    IsHidden: true,
    CommandMode: 0,
    SelectedTempSource: { Identifier: sensorIdentifier },
    Points: points.map(fmtPoint),
    MaximumTemperature: 120,
    MinimumTemperature: 0,
    MaximumCommand: 100,
    HysteresisConfig: { ...hysteresis },
  };
}

function makeFlatCurve(name, percent) {
  return {
    Name: name,
    IsHidden: true,
    CommandMode: 0,
    Percent: percent,
  };
}

function makeMixCurve(name, childNames, mixFunction = 0, isHidden = true) {
  return {
    Name: name,
    IsHidden: isHidden,
    CommandMode: 0,
    SelectedFanCurves: childNames.map((n) => ({ Name: n })),
    SelectedMixFunction: mixFunction,
  };
}

/**
 * Build a swapped-radiator AeroDeck Fan Control JSON configuration from a 1.1.0
 * base template (`P12 Pro PST CO` on `control/0`, `P12 Slim` on `control/1`,
 * `P12 Pro Reverse` on `control/2`, `Corsair RS120` on `control/3`).
 */
export function buildSwappedAeroDeckConfig(sourcePath, curves, isLite = false) {
  const config = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const fc = config.FanControl;
  const byName = new Map(fc.FanCurves.map((c) => [c.Name, c]));

  // 0. Side 360mm radiator (3x ARCTIC P12 Pro PST CO on control/0) + Nautilus pump (control/4)
  const radControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/0');
  radControl.NickName = 'Side Intake - ARCTIC P12 Pro PST CO';
  radControl.MinimumPercent = curves.radMinPercent;
  radControl.Calibration = [];
  if (curves.radStepDown !== undefined) radControl.SelectedCommandStepDown = curves.radStepDown;

  const radSensor = fc.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/0');
  if (radSensor) radSensor.NickName = 'Side Radiator 3x P12 Pro PST CO RPM';

  setPoints(byName, 'RS120 radiator intake · CPU', curves.radCpu);
  setPoints(byName, 'RS120 radiator intake · harsh-filter thermal protection', curves.radHarshFilter);
  if (curves.radGpuEdge) setPoints(byName, 'RS120 radiator intake · GPU edge assist', curves.radGpuEdge);
  if (curves.radGpuHotspot) setPoints(byName, 'RS120 radiator intake · GPU hotspot assist', curves.radGpuHotspot);
  if (curves.radGpuVram) setPoints(byName, 'RS120 radiator intake · GPU VRAM assist', curves.radGpuVram);
  if (curves.radSsd) setPoints(byName, 'RS120 radiator intake · SSD assist', curves.radSsd);
  if (curves.radDimm) {
    setPoints(byName, 'RS120 radiator intake · DIMM 1 assist', curves.radDimm);
    setPoints(byName, 'RS120 radiator intake · DIMM 3 assist', curves.radDimm);
  }
  const radFallback = byName.get('Radiator · CPU telemetry fallback duty');
  if (radFallback && curves.radCpuFallbackDuty !== undefined) {
    radFallback.Percent = curves.radCpuFallbackDuty;
  }
  const radRecovery = fc.FanCurves.find((c) => c.Name.includes('post-load recovery'));
  if (radRecovery && curves.radPostLoadRecovery) {
    radRecovery.IdleTemperature = curves.radPostLoadRecovery.idleTemp;
    radRecovery.IdleFanSpeed = curves.radPostLoadRecovery.idleSpeed;
    radRecovery.LoadTemperature = curves.radPostLoadRecovery.loadTemp;
    radRecovery.LoadFanSpeed = curves.radPostLoadRecovery.loadSpeed;
    if (curves.radPostLoadRecovery.downDelay !== undefined && radRecovery.ResponseTimeConfig) {
      radRecovery.ResponseTimeConfig.ResponseTimeDown = curves.radPostLoadRecovery.downDelay;
    }
  }
  setPoints(byName, 'Nautilus pump · CPU boost', curves.pumpCpuBoost);
  if (curves.pumpFloor !== undefined) {
    const pumpControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/4');
    if (pumpControl) pumpControl.MinimumPercent = curves.pumpFloor;
    const pumpFlat = byName.get('Nautilus pump · constant floor');
    if (pumpFlat) pumpFlat.Percent = curves.pumpFloor;
  }

  // 1. Back exhaust 2x ARCTIC P12 Slim PWM PST on control/1
  const topControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/1');
  topControl.NickName = 'Back Exhaust - ARCTIC P12 Slim PWM PST';
  topControl.MinimumPercent = curves.topMinPercent;
  topControl.Calibration = [];

  setPoints(byName, 'B4 top exhaust · CPU', curves.topCpu);
  setPoints(byName, 'B4 top exhaust · GPU edge', curves.topGpuEdge);
  setPoints(byName, 'B4 top exhaust · GPU hotspot', curves.topGpuHotspot);
  setPoints(byName, 'B4 top exhaust · GPU VRAM', curves.topGpuVram);
  setPoints(byName, 'B4 top exhaust · SSD', curves.topSsd);
  setPoints(byName, 'B4 top exhaust · DIMM 1', curves.topDimm);
  setPoints(byName, 'B4 top exhaust · DIMM 3', curves.topDimm);
  setPoints(byName, 'B4 top exhaust · harsh-filter thermal protection', curves.topHarshFilter);
  setPoints(byName, 'Top exhaust · CPU contribution to simultaneous load', curves.topSimCpu);
  setPoints(byName, 'Top exhaust · GPU contribution to simultaneous load', curves.topSimGpu);
  const topFallback = byName.get('Exhaust · CPU telemetry fallback duty');
  if (topFallback && curves.topCpuFallbackDuty !== undefined) {
    topFallback.Percent = curves.topCpuFallbackDuty;
  }

  // 2. Inner front 3x ARCTIC P12 Pro Reverse on control/2
  const bottomControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/2');
  const bottomStepUp = bottomControl.SelectedCommandStepUp;
  const bottomStepDown = curves.aerodeckStepDown ?? bottomControl.SelectedCommandStepDown;
  const refEdgeCurve = byName.get('P12 Pro Reverse bottom intake · GPU edge');
  const hystGpu = { ...refEdgeCurve.HysteresisConfig };
  const hystSsdSlow = { ...hystGpu, ResponseTimeDown: 6, HysteresisValueUp: 0.5, HysteresisValueDown: 2.0 };
  const topSsdCurve = byName.get('B4 top exhaust · SSD');
  if (topSsdCurve) topSsdCurve.HysteresisConfig = { ...hystSsdSlow };

  bottomControl.NickName = 'Inner Front Intake - ARCTIC P12 Pro Reverse';
  bottomControl.MinimumPercent = curves.bottomMinPercent;

  setPoints(byName, 'P12 Pro Reverse bottom intake · GPU edge', curves.bottomGpuEdge);
  setPoints(byName, 'P12 Pro Reverse bottom intake · GPU hotspot', curves.bottomGpuHotspot);
  setPoints(byName, 'P12 Pro Reverse bottom intake · GPU VRAM', curves.bottomGpuVram);
  setPoints(byName, 'P12 Pro Reverse bottom intake · CPU assist', curves.bottomCpuAssist);
  setPoints(byName, 'P12 Pro Reverse bottom intake · SSD assist', curves.bottomSsdAssist);
  const botSsdCurve = byName.get('P12 Pro Reverse bottom intake · SSD assist');
  if (botSsdCurve) botSsdCurve.HysteresisConfig = { ...hystSsdSlow };
  const refSsdFallback = byName.get('Bottom intake · SSD telemetry fallback duty');
  if (refSsdFallback) refSsdFallback.Percent = curves.bottomSsdFallbackDuty;

  // 3. Outer Vertical AeroDeck 3x Corsair RS120 on control/3 + fan/3
  const newCurves = [];
  const adMixChildren = [];

  const adEdge = makeGraphCurve('Vertical AeroDeck intake · GPU edge', 'ADLX/AMD Radeon RX 9070 GRE/768/temp/GPU', curves.aerodeckGpuEdge, hystGpu);
  const adHot = makeGraphCurve('Vertical AeroDeck intake · GPU hotspot', 'ADLX/AMD Radeon RX 9070 GRE/768/temp/Hotspot', curves.aerodeckGpuHotspot, hystGpu);
  newCurves.push(adEdge, adHot);
  adMixChildren.push(adEdge.Name, adHot.Name);

  if (!isLite) {
    const adVram = makeGraphCurve('Vertical AeroDeck intake · GPU VRAM', 'ADLX/AMD Radeon RX 9070 GRE/768/temp/Memory', curves.aerodeckGpuVram, hystGpu);
    const adCpu = makeGraphCurve('Vertical AeroDeck intake · CPU assist', '/amdcpu/0/temperature/2', curves.aerodeckCpuAssist, hystGpu);
    const adSsd = makeGraphCurve('Vertical AeroDeck intake · SSD assist', '/nvme/0/temperature/0', curves.aerodeckSsdAssist, hystSsdSlow);
    newCurves.push(adVram, adCpu, adSsd);
    adMixChildren.push(adVram.Name, adCpu.Name, adSsd.Name);
  } else {
    const adCpu = makeGraphCurve('Vertical AeroDeck intake · CPU assist', '/amdcpu/0/temperature/2', curves.aerodeckCpuAssist, hystGpu);
    newCurves.push(adCpu);
    adMixChildren.push(adCpu.Name);
  }

  if (byName.has('GPU edge · high-temperature hold')) adMixChildren.push('GPU edge · high-temperature hold');
  if (byName.has('GPU hotspot · high-temperature hold')) adMixChildren.push('GPU hotspot · high-temperature hold');
  if (!isLite && byName.has('GPU VRAM · high-temperature hold')) adMixChildren.push('GPU VRAM · high-temperature hold');

  const adSsdDuty = makeFlatCurve('AeroDeck intake · SSD telemetry fallback duty', curves.aerodeckSsdFallbackDuty);
  const adSsdFallback = makeMixCurve('AeroDeck intake · SSD telemetry fallback', ['SSD · telemetry fallback', adSsdDuty.Name], 3, true);
  newCurves.push(adSsdDuty, adSsdFallback);
  adMixChildren.push('GPU · telemetry fallback', adSsdFallback.Name);

  const adMainMix = makeMixCurve('Vertical AeroDeck intake', adMixChildren, 0, false);
  newCurves.push(adMainMix);

  const rootMixIdx = fc.FanCurves.findIndex((c) => c.Name === 'RS120 radiator intake');
  const leafCurves = newCurves.slice(0, -1);
  if (rootMixIdx >= 0) {
    fc.FanCurves.splice(rootMixIdx, 0, ...leafCurves);
    fc.FanCurves.push(adMainMix);
  } else {
    fc.FanCurves.push(...newCurves);
  }

  const adControl = fc.Controls.find((c) => c.Identifier === '/lpc/it8696e/control/3');
  adControl.NickName = 'Vertical AeroDeck Intake - Corsair RS120';
  adControl.IsHidden = false;
  adControl.Enable = true;
  adControl.SelectedFanCurve = { Name: adMainMix.Name };
  adControl.SelectedOffset = 0;
  adControl.PairedFanSensor = { Identifier: '/lpc/it8696e/fan/3' };
  adControl.SelectedStart = 0;
  adControl.SelectedStop = 0;
  adControl.MinimumPercent = curves.aerodeckMinPercent;
  adControl.MaximumPercent = 100;
  adControl.SelectedCommandStepUp = bottomStepUp;
  adControl.SelectedCommandStepDown = bottomStepDown;
  adControl.Calibration = [];

  const adFanSensor = fc.FanSensors.find((f) => f.Identifier === '/lpc/it8696e/fan/3');
  if (adFanSensor) {
    adFanSensor.IsHidden = false;
    adFanSensor.NickName = 'Vertical AeroDeck 3x Corsair RS120 RPM';
  }

  return config;
}

/** Write full + lite release bundles along with their `.hardware.json` sidecars. */
export function writeReleasePair(variants) {
  const written = [];
  for (const variant of variants) {
    const config = buildSwappedAeroDeckConfig(variant.sourcePath, variant.curves, variant.isLite);
    validateProfileConfig(config);
    mkdirSync(variant.outDir, { recursive: true });
    const outPath = join(variant.outDir, 'fancontrol-b4-matx.json');
    writeFileSync(outPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
    writeFileSync(
      join(variant.outDir, 'fancontrol-b4-matx.hardware.json'),
      JSON.stringify({
        label: variant.label,
        baseProfileId: variant.baseProfileId,
        layout: 'verticalAerodeck',
        fans: {
          radiator: 'arcticP12ProPstCo',
          top: 'arcticP12SlimPwmPst',
          bottom: 'arcticP12ProReverse',
          aerodeck: 'corsairRs120',
        },
      }, null, 2) + '\n',
      'utf8',
    );
    written.push({ ...variant, outPath, curves: config.FanControl.FanCurves.length });
  }
  return written;
}
