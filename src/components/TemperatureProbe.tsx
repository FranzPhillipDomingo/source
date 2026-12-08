import {
  AERODECK_FAN_CENTERS, BOTTOM_FAN_CENTERS, CASE_FRONT_MM, RADIATOR_X_SHIFT_MM, type CaseLayoutId, type FanDirection, type Vec3, toVerticalCoords,
} from '@/lib/caseGeometry';
import { AirflowSnapshot, probeAir } from '@/lib/physics/airflowField';
import { COMPONENT_TEMP_SCALE, FIELD_SCALES, sampleFieldColor, scaleCss } from '@/lib/physics/fieldColors';

const TEMPERATURE_SCALE = FIELD_SCALES.temp;
const TEMPERATURE_GRADIENT = scaleCss(TEMPERATURE_SCALE);
const COMPONENT_GRADIENT = scaleCss(COMPONENT_TEMP_SCALE);

export const PROBE_LOCATIONS: { id: string; label: string; point: Vec3 }[] = [
  { id: 'gpu', label: 'GPU outlet', point: [255, 105, 85] },
  { id: 'rad', label: 'Radiator outlet', point: [215 + RADIATOR_X_SHIFT_MM, 187, 125] },
  { id: 'top', label: 'Top exhaust', point: [222, 285, 94] },
  { id: 'bottom', label: 'Bottom intake', point: [BOTTOM_FAN_CENTERS[1], 5, 95] },
];

export const VERTICAL_PROBE_LOCATIONS: { id: string; label: string; point: Vec3 }[] = [
  { id: 'gpu', label: 'GPU outlet', point: toVerticalCoords([255, 105, 85]) },
  { id: 'rad', label: 'Radiator outlet', point: toVerticalCoords([215 + RADIATOR_X_SHIFT_MM, 187, 125]) },
  { id: 'top', label: 'Back exhaust', point: toVerticalCoords([222, 285, 94]) },
  { id: 'bottom', label: 'Inner front intake', point: [285, BOTTOM_FAN_CENTERS[1], 95] },
  { id: 'aerodeck', label: 'AeroDeck gap plenum', point: [295, AERODECK_FAN_CENTERS[1], 95] },
];

export function getProbeLocations(layout: CaseLayoutId = 'horizontal', topDirection: FanDirection = 'exhaust') {
  const base = layout === 'verticalAerodeck' ? VERTICAL_PROBE_LOCATIONS : PROBE_LOCATIONS;
  if (topDirection !== 'intake') return base;
  return base.map((loc) => (loc.id === 'top'
    ? { ...loc, label: layout === 'verticalAerodeck' ? 'Back intake' : 'Top intake' }
    : loc));
}

const HORIZONTAL_PROBE_AXES = [
  { label: 'X', min: -15, max: CASE_FRONT_MM - 5 },
  { label: 'Y', min: 5, max: 285 },
  { label: 'Z', min: 5, max: 185 },
];

const VERTICAL_PROBE_AXES = [
  { label: 'X', min: -15, max: 335 },
  { label: 'Y', min: -15, max: CASE_FRONT_MM - 5 },
  { label: 'Z', min: 5, max: 185 },
];

function ScaleLegend({ title, ariaLabel, gradient, first, last, ticks }: {
  title: string;
  ariaLabel: string;
  gradient: string;
  first: number;
  last: number;
  ticks: readonly number[];
}) {
  return (
    <div className="wb-temperature-legend" aria-label={ariaLabel}>
      <strong>{title}</strong>
      <div className="wb-scale-bar" style={{ background: gradient }} />
      <div className="wb-temperature-ticks">
        {ticks.map((t) => (
          <span key={t} style={{ left: `${100 * (t - first) / (last - first)}%` }}>
            {t === first ? '≤' : t === last ? '≥' : ''}{t}
          </span>
        ))}
      </div>
    </div>
  );
}

export function TemperatureLegend() {
  const first = TEMPERATURE_SCALE[0][0];
  const last = TEMPERATURE_SCALE[TEMPERATURE_SCALE.length - 1][0];
  return (
    <ScaleLegend
      title="Smoke · air temperature (°C)"
      ariaLabel="Smoke color scale in degrees Celsius"
      gradient={TEMPERATURE_GRADIENT}
      first={first}
      last={last}
      ticks={[first, 25, 35, 45, last]}
    />
  );
}

export function ComponentHeatLegend() {
  const first = COMPONENT_TEMP_SCALE[0][0];
  const last = COMPONENT_TEMP_SCALE[COMPONENT_TEMP_SCALE.length - 1][0];
  return (
    <ScaleLegend
      title="Case & component heat (°C)"
      ariaLabel="Case and component thermal color scale in degrees Celsius"
      gradient={COMPONENT_GRADIENT}
      first={first}
      last={last}
      ticks={[first, 36, 55, 74, last]}
    />
  );
}

function ProbeReading({ field, point, label }: { field: AirflowSnapshot | null; point: Vec3; label: string }) {
  if (!field) return <div className="wb-probe-reading"><span>{label}</span><span>Waiting for field</span></div>;
  const reading = probeAir(field, ...point);
  if (reading.kind === 'solid') return <div className="wb-probe-reading"><span>{label}</span><span>Solid at this point</span></div>;
  const color = new Float32Array(3);
  sampleFieldColor(TEMPERATURE_SCALE, reading.tempC, color);
  return (
    <div className="wb-probe-reading">
      <span>{label}</span>
      <span className="wb-probe-value">
        <span className="wb-probe-swatch" aria-hidden="true" style={{ background: `rgb(${color.join(', ')})` }} />
        <strong>{reading.tempC.toFixed(1)} °C</strong>
      </span>
      <span>{reading.kind === 'room' ? 'Room boundary' : `${reading.speedMs.toFixed(2)} m/s`}</span>
    </div>
  );
}

export function TemperatureProbe({ point, onPointChange, a, b, compare, caseLayout = 'horizontal', topDirection = 'exhaust' }: {
  point: Vec3;
  onPointChange: (point: Vec3) => void;
  a: AirflowSnapshot | null;
  b: AirflowSnapshot | null;
  compare: boolean;
  caseLayout?: CaseLayoutId;
  topDirection?: FanDirection;
}) {
  const locations = getProbeLocations(caseLayout, topDirection);
  const axes = caseLayout === 'verticalAerodeck' ? VERTICAL_PROBE_AXES : HORIZONTAL_PROBE_AXES;
  const matched = locations.find(({ point: p }) => p.every((value, axis) => value === point[axis]));
  return (
    <section className="wb-card" id="wb-probe-panel" aria-labelledby="wb-probe-heading">
      <h2 className="wb-card-title" id="wb-probe-heading">Air temperature probe</h2>
      <label className="wb-probe-location">
        <span>Location</span>
        <select className="wb-select" value={matched?.id ?? 'custom'} onChange={(event) => {
          const location = locations.find(({ id }) => id === event.target.value);
          if (location) onPointChange(location.point);
        }}>
          <option value="custom" disabled>Custom coordinates</option>
          {locations.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {axes.map(({ label, min, max }, axis) => (
        <label key={label} className="wb-slider-row">
          <span>{label}</span><span>{point[axis]} mm</span>
          <input type="range" min={min} max={max} step={1} value={point[axis]} aria-label={`Probe ${label} position (mm)`}
            onChange={(event) => {
              const next: Vec3 = [...point];
              next[axis] = Number(event.target.value);
              onPointChange(next);
            }} />
        </label>
      ))}
      <div className="wb-probe-readings">
        <ProbeReading field={a} point={point} label={compare ? 'Profile A' : 'Local air'} />
        {compare && <ProbeReading field={b} point={point} label="Profile B" />}
      </div>
    </section>
  );
}
