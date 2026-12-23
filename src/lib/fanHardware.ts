export const FAN_BANK_COUNTS = { radiator: 3, top: 2, bottom: 3, aerodeck: 3 } as const;
export type ChassisFanBank = keyof typeof FAN_BANK_COUNTS;
export type CaseLayoutId = 'horizontal' | 'verticalAerodeck';
export type FanDirection = 'intake' | 'exhaust';
export type RadiatorDirection = FanDirection;
export type BottomFanMod = 'upperGpuLouver';
export type FanPoint = [number, number];

export function isCaseLayoutId(value: unknown): value is CaseLayoutId {
  return value === 'horizontal' || value === 'verticalAerodeck';
}

export function isFanDirection(value: unknown): value is FanDirection {
  return value === 'intake' || value === 'exhaust';
}

export function isBottomFanMod(value: unknown): value is BottomFanMod {
  return value === 'upperGpuLouver';
}

export const isRadiatorDirection = isFanDirection;

export interface FanNoiseModel {
  refRpm: number;
  refDba: number;
  slope: number;
}

export interface FanHardware {
  name: string;
  ratedCurrentA: number;
  // The first point is the minimum spinning duty. Lower duty commands stop the fan.
  rpmByPwm: FanPoint[];
  // CFM and mmH₂O per fan at its rated speed.
  pressureByCfm: FanPoint[];
  noise?: FanNoiseModel;
}

export type FanHardwareOverrides = Partial<Record<ChassisFanBank, FanHardware>>;
export const CHASSIS_FAN_BANKS = Object.keys(FAN_BANK_COUNTS) as ChassisFanBank[];

export const FAN_MODELS = {
  lianLiB4StockSlim: {
    name: 'Lian Li B4 stock 120×15 mm slim',
    // Estimated from the included pair's 12 V draw behind the shared ITE header (Lian Li does not publish an amps rating).
    ratedCurrentA: 0.18,
    // Live Fan Control PWM/RPM calibration exported from the installed stock pair on control/1
    // (stops below 10%; 277 RPM at 10%, 2,009 RPM at 100%) with fixed-duty sweep confirmation.
    rpmByPwm: [[10, 277], [20, 577], [30, 840], [40, 1070], [50, 1256], [60, 1438],
      [70, 1600], [80, 1745], [90, 1872], [100, 2009]],
    // Lian Li's published B4-mATX slim endpoints: 64.2 CFM free flow, 2.4 mmH₂O shutoff.
    pressureByCfm: [[0, 2.4], [64.2, 0]],
    noise: { refRpm: 2015, refDba: 39.5, slope: 40 },
  },
  arcticP12SlimPwmPst: {
    name: 'ARCTIC P12 Slim PWM PST',
    ratedCurrentA: 0.12,
    // Sampled from Arctic's 12 V PWM and P–Q charts, with the published rated endpoints.
    rpmByPwm: [[9, 200], [20, 540], [30, 810], [40, 1060], [50, 1270], [60, 1490],
      [70, 1650], [80, 1820], [90, 1950], [100, 2100]],
    pressureByCfm: [[0, 1.33], [5, 1.27], [10, 1.10], [15, 0.86], [20, 0.65],
      [25, 0.46], [30, 0.21], [34.51, 0]],
  },
  arcticP12ProPst: {
    name: 'ARCTIC P12 Pro PST',
    ratedCurrentA: 0.33,
    // Sampled from Arctic's P12 Pro PST 12 V PWM and P–Q charts (FDB bearing, 600–3,000 RPM, 77 CFM, 6.9 mmH₂O).
    rpmByPwm: [[5, 600], [10, 650], [20, 925], [30, 1170], [40, 1450], [50, 1720],
      [60, 1980], [70, 2250], [80, 2520], [90, 2775], [100, 3000]],
    pressureByCfm: [[0, 6.9], [10, 5.95], [20, 5], [30, 4.12], [40, 3.65], [45, 3.55],
      [50, 3.26], [55, 2.88], [60, 2.3], [70, 1.08], [77, 0]],
    noise: { refRpm: 3000, refDba: 44.5, slope: 42 },
  },
  arcticP12ProPstCo: {
    name: 'ARCTIC P12 Pro PST CO',
    ratedCurrentA: 0.33,
    // Sampled from the CO spec sheet's 12 V PWM and P–Q charts.
    rpmByPwm: [[5, 600], [10, 650], [20, 925], [30, 1170], [40, 1450], [50, 1720],
      [60, 1980], [70, 2250], [80, 2520], [90, 2775], [100, 3000]],
    pressureByCfm: [[0, 6.9], [10, 5.95], [20, 5], [30, 4.12], [40, 3.65], [45, 3.55],
      [50, 3.26], [55, 2.88], [60, 2.3], [70, 1.08], [77, 0]],
    noise: { refRpm: 3000, refDba: 44.5, slope: 42 },
  },
  arcticP12ProReverse: {
    name: 'ARCTIC P12 Pro Reverse',
    ratedCurrentA: 0.40,
    // Measured Fan Control tach calibration on control/2 + Arctic spec endpoints (500-3,000 RPM, 4.5 mmH2O, 73 CFM).
    rpmByPwm: [[5, 500], [10, 594], [20, 864], [30, 1135], [40, 1407], [50, 1668],
      [60, 1938], [70, 2195], [80, 2466], [90, 2736], [100, 3000]],
    pressureByCfm: [[0, 4.5], [20, 3.63], [32, 2.72], [43, 2.6], [55, 1.7], [65, 0.72], [73, 0]],
    noise: { refRpm: 3000, refDba: 44.5, slope: 42 },
  },
  corsairRs120: {
    name: 'Corsair RS120',
    ratedCurrentA: 0.40,
    // Installed RS120 tach calibration (main.json reports 0 RPM at 10% PWM, spinning from 20%) + Corsair P–Q endpoints.
    rpmByPwm: [[20, 425], [24, 507], [28, 581], [30, 627], [40, 841], [60, 1255], [80, 1671], [100, 2096]],
    pressureByCfm: [[0, 4.15], [72.8, 0]],
    noise: { refRpm: 2100, refDba: 38.5, slope: 42 },
  },
} satisfies Record<string, FanHardware>;

export type FanModelKey = keyof typeof FAN_MODELS;
export const FAN_MODEL_OPTIONS: ReadonlyArray<{ key: FanModelKey; label: string; hardware: FanHardware }> =
  (Object.keys(FAN_MODELS) as FanModelKey[]).map((key) => ({
    key,
    label: FAN_MODELS[key].name,
    hardware: FAN_MODELS[key],
  }));

export function findFanModelKey(hardware: FanHardware | undefined): FanModelKey | undefined {
  if (!hardware) return undefined;
  return (Object.keys(FAN_MODELS) as FanModelKey[]).find(
    (key) => FAN_MODELS[key].name === hardware.name && FAN_MODELS[key].ratedCurrentA === hardware.ratedCurrentA,
  );
}

export const DEFAULT_BANK_HARDWARE: Record<ChassisFanBank, FanHardware> = {
  radiator: FAN_MODELS.corsairRs120,
  top: FAN_MODELS.lianLiB4StockSlim,
  bottom: FAN_MODELS.arcticP12ProReverse,
  aerodeck: FAN_MODELS.arcticP12ProPstCo,
};

export function ratedFanRpm(model: FanHardware): number {
  return model.rpmByPwm.at(-1)![1];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFanPoints(value: unknown): value is FanPoint[] {
  return Array.isArray(value) && value.length >= 2 && value.every((point, index) =>
    Array.isArray(point) && point.length === 2 &&
    point.every((coordinate) => Number.isFinite(coordinate) && coordinate >= 0) &&
    (index === 0 || value[index - 1][0] < point[0]));
}

function readFanModel(value: unknown): FanHardware {
  if (typeof value === 'string' && Object.hasOwn(FAN_MODELS, value)) {
    return FAN_MODELS[value as keyof typeof FAN_MODELS];
  }
  if (!isObject(value)) throw new Error('Expected a fan model name or fan specifications.');
  const { name, ratedCurrentA, rpmByPwm, pressureByCfm, noise } = value;
  if (typeof name !== 'string' || !name.trim() ||
    typeof ratedCurrentA !== 'number' || !Number.isFinite(ratedCurrentA) || ratedCurrentA <= 0 ||
    !isFanPoints(rpmByPwm) || rpmByPwm.at(-1)?.[0] !== 100 ||
    !rpmByPwm.every(([, rpm], index) => index === 0 || rpm >= rpmByPwm[index - 1][1]) ||
    rpmByPwm.at(-1)![1] <= 0 ||
    !isFanPoints(pressureByCfm) || pressureByCfm[0][0] !== 0 || pressureByCfm[0][1] <= 0 ||
    pressureByCfm.at(-1)?.[1] !== 0) {
    throw new Error('Invalid fan model. Check the rated current, PWM/RPM table, and pressure/airflow table.');
  }
  let validatedNoise: FanNoiseModel | undefined;
  if (noise !== undefined) {
    if (!isObject(noise) ||
      typeof noise.refRpm !== 'number' || !Number.isFinite(noise.refRpm) || noise.refRpm <= 0 ||
      typeof noise.refDba !== 'number' || !Number.isFinite(noise.refDba) || noise.refDba <= 0 ||
      typeof noise.slope !== 'number' || !Number.isFinite(noise.slope) || noise.slope <= 0) {
      throw new Error('Invalid fan noise model.');
    }
    validatedNoise = { refRpm: noise.refRpm, refDba: noise.refDba, slope: noise.slope };
  }
  return { name: name.trim(), ratedCurrentA, rpmByPwm, pressureByCfm, ...(validatedNoise ? { noise: validatedNoise } : {}) };
}

// Sidecar metadata stays separate from the native Fan Control import.
export function readFanHardware(value: unknown): FanHardwareOverrides {
  if (!isObject(value) || !Object.keys(value).length) throw new Error('Expected fan hardware keyed by chassis bank.');
  const fans: FanHardwareOverrides = {};
  for (const [bank, model] of Object.entries(value)) {
    if (!Object.hasOwn(FAN_BANK_COUNTS, bank)) throw new Error('Unknown chassis fan bank ' + bank);
    fans[bank as ChassisFanBank] = readFanModel(model);
  }
  return fans;
}
