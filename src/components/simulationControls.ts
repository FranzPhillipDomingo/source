import type { PhysicsUncertainties, SimulationFaults } from '@/lib/physics/cfdSolver';

export const ROOM_AMBIENT_RANGE = { min: 18, max: 35, step: 0.5 } as const;
export const DUST_PERCENT_RANGE = { min: 0, max: 100, step: 5 } as const;

export const AIRFLOW_CONTROLS = [
  { key: 'hoseObstruction', id: 'hose', label: 'S-Fold Hose Obstruction', min: 0.3, max: 2, step: 0.05 },
  { key: 'filterDrag', id: 'filter', label: 'External Filter Drag', min: 0.3, max: 2.2, step: 0.05 },
  { key: 'gpuRecirculation', id: 'gpu-res', label: 'GPU Fin Outlet Resistance', min: 0.2, max: 2, step: 0.05 },
  { key: 'meshPorosity', id: 'mesh', label: 'Passive Mesh Porosity', min: 0.3, max: 1.8, step: 0.05 },
] as const satisfies readonly { key: keyof PhysicsUncertainties; id: string; label: string; min: number; max: number; step: number }[];

export const SENSOR_FAULT_CONTROLS = [
  ['loseCpuSensor', 'CPU Lost'],
  ['loseGpuSensor', 'GPU All Lost'],
  ['loseGpuHotspotOnly', 'GPU Hotspot Lost'],
  ['loseSsdSensor', 'SSD Lost'],
  ['loseDimmSensor', 'DIMM Lost'],
] as const satisfies readonly (readonly [keyof SimulationFaults, string])[];

export const HARDWARE_FAULT_CONTROLS = [
  ['stallTopFans', 'Stall Top Slims'],
  ['stallBottomFans', 'Stall Bottoms'],
  ['stallRadiatorFans', 'Stall Radiator'],
  ['stallPump', 'Stall Pump'],
  ['burstActive', 'CPU Burst (+42 W)'],
] as const satisfies readonly (readonly [keyof SimulationFaults, string])[];
