import type { ProfileDefinition, ProfileId } from '@/lib/fanProfiles';
import type { AirflowSnapshot } from './airflowField';
import { B4CFDSolver, CFDMetrics, SimulationInputs } from './cfdSolver';

export const TICK_SECONDS = 0.25;
export const FAST_FORWARD_TICKS = 60 / TICK_SECONDS;

export interface SimulationFrame {
  metrics: CFDMetrics;
  field: AirflowSnapshot;
}

export type SimulationRequest =
  | { kind: 'reset'; runId: number; inputs: SimulationInputs; profileB: ProfileId | null; customProfiles?: ProfileDefinition[] }
  | { kind: 'advance'; runId: number; inputs: SimulationInputs; ticks: number; fast: boolean; customProfiles?: ProfileDefinition[] };

export type SimulationResponse =
  | { kind: 'frame'; runId: number; inputs: SimulationInputs; a: SimulationFrame; b: SimulationFrame | null; fastTicks: number }
  | { kind: 'error'; runId: number; message: string };

export class SimulationRun {
  private readonly a: B4CFDSolver;
  private readonly b: B4CFDSolver | null;

  constructor(inputs: SimulationInputs, private readonly profileB: ProfileId | null) {
    this.a = new B4CFDSolver(inputs);
    this.b = profileB ? new B4CFDSolver({ ...inputs, profileId: profileB }) : null;
  }

  advance(inputs: SimulationInputs, ticks: number) {
    const inputsB = this.profileB ? { ...inputs, profileId: this.profileB } : inputs;
    for (let tick = 0; tick < ticks; tick++) {
      this.a.step(inputs, TICK_SECONDS);
      this.b?.step(inputsB, TICK_SECONDS);
    }
  }

  snapshot() {
    const capture = (solver: B4CFDSolver): SimulationFrame => ({
      metrics: solver.getMetrics(),
      field: solver.getFieldSnapshot(),
    });
    return { a: capture(this.a), b: this.b ? capture(this.b) : null };
  }
}
