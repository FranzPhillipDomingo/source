import { DEFAULT_FAULTS, type PhysicsUncertainties, type SimulationFaults, type SimulationInputs } from '@/lib/physics/cfdSolver';
import {
  AIRFLOW_CONTROLS,
  BENCHMARK_ROOM_TEMPERATURE_PRESETS,
  DUST_PERCENT_RANGE,
  HARDWARE_FAULT_CONTROLS,
  ROOM_AMBIENT_RANGE,
  SENSOR_FAULT_CONTROLS,
} from './simulationControls';

export interface BenchmarkConditionHandlers {
  onAmbientChange: (temperature: number) => void;
  onGpuZeroRpmChange: (enabled: boolean) => void;
  onUncertaintiesChange: (changes: Partial<PhysicsUncertainties>) => void;
  onFaultsChange: (changes: Partial<SimulationFaults>) => void;
}

export function BenchmarkConditions({
  inputs, disabled, onAmbientChange, onGpuZeroRpmChange, onUncertaintiesChange, onFaultsChange,
}: BenchmarkConditionHandlers & { inputs: SimulationInputs; disabled: boolean }) {
  const dustPct = Math.round((inputs.uncertainties.dustBuildup ?? 0) * 100);
  const roomPreset = BENCHMARK_ROOM_TEMPERATURE_PRESETS.find(({ ambientC }) => ambientC === inputs.ambientC);
  const activeFaultCount = Object.values(inputs.faults).filter(Boolean).length;
  const faultGroups = [
    ['Sensor loss', SENSOR_FAULT_CONTROLS],
    ['Hardware stalls and CPU burst', HARDWARE_FAULT_CONTROLS],
  ] as const;

  return (
    <details className="wb-setup-block wb-disclosure">
      <summary>
        <span>Simulation conditions &amp; fault injection</span>
        <span>
          {inputs.ambientC} °C · {dustPct}% dust · GPU Zero RPM {inputs.gpuZeroRpm ? 'on' : 'off'}
          {activeFaultCount > 0 ? ` · ${activeFaultCount} fault${activeFaultCount === 1 ? '' : 's'}` : ''}
        </span>
      </summary>
      <fieldset className="wb-benchmark-conditions" style={{ border: 0, padding: 0 }} disabled={disabled}>
        <div className="wb-benchmark-condition-grid">
          <div className="wb-slider-row">
            <label htmlFor="wb-bench-dust">Base dust</label>
            <span>{dustPct}%</span>
            <input id="wb-bench-dust" type="range" {...DUST_PERCENT_RANGE} value={dustPct}
              aria-label="Base dust buildup percentage" aria-valuetext={`${dustPct}%`}
              onChange={(event) => onUncertaintiesChange({ dustBuildup: event.target.valueAsNumber / 100 })} />
          </div>
          <div className="wb-slider-row">
            <label htmlFor="wb-bench-ambient">Room ambient</label>
            <span>{inputs.ambientC} °C</span>
            <input id="wb-bench-ambient" type="range" {...ROOM_AMBIENT_RANGE} value={inputs.ambientC}
              aria-valuetext={`${inputs.ambientC} degrees Celsius`}
              onChange={(event) => onAmbientChange(event.target.valueAsNumber)} />
          </div>
          <div className="wb-slider-row wb-benchmark-room-preset">
            <label htmlFor="wb-bench-room-preset">Room temperature preset</label>
            <select id="wb-bench-room-preset" className="wb-select" value={roomPreset?.ambientC ?? ''}
              onChange={(event) => onAmbientChange(Number(event.target.value))}>
              <option value="" disabled>Manual temperature</option>
              {BENCHMARK_ROOM_TEMPERATURE_PRESETS.map(({ label, ambientC }) => (
                <option key={ambientC} value={ambientC}>{label}</option>
              ))}
            </select>
          </div>
          <label className="wb-check-label">
            <input type="checkbox" checked={inputs.gpuZeroRpm} onChange={(event) => onGpuZeroRpmChange(event.target.checked)} />
            GPU Zero RPM
          </label>
        </div>

        <section className="wb-benchmark-stage">
          <h3 className="wb-benchmark-stage-heading">Airflow resistance &amp; simulated faults</h3>
          <div className="wb-benchmark-condition-grid">
            {AIRFLOW_CONTROLS.map(({ key, id, label, ...range }) => (
              <div className="wb-slider-row" key={key}>
                <label htmlFor={`wb-bench-${id}`}>{label}</label>
                <span>{inputs.uncertainties[key].toFixed(2)}×</span>
                <input id={`wb-bench-${id}`} type="range" {...range} value={inputs.uncertainties[key]}
                  onChange={(event) => onUncertaintiesChange({ [key]: event.target.valueAsNumber })} />
              </div>
            ))}
          </div>
          {faultGroups.map(([label, controls]) => (
            <div className="wb-benchmark-fault-group" role="group" aria-label={label} key={label}>
              <div className="wb-fault-section-label" aria-hidden="true">{label}</div>
              <div className="wb-fault-grid">
                {controls.map(([key, text]) => (
                  <button type="button" key={key} className={`wb-btn danger ${inputs.faults[key] ? 'active' : ''}`}
                    aria-pressed={Boolean(inputs.faults[key])}
                    onClick={() => onFaultsChange({ [key]: !inputs.faults[key] })}>
                    {text}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {activeFaultCount > 0 && (
            <button type="button" className="wb-btn" onClick={() => onFaultsChange(DEFAULT_FAULTS)}>Clear simulated faults</button>
          )}
        </section>
      </fieldset>
    </details>
  );
}
