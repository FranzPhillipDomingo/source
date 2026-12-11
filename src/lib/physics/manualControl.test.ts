import { describe, expect, it } from 'vitest';
import { B4CFDSolver, DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES, type SimulationInputs } from './cfdSolver';
import { FanControlRuntime, PROFILES, registerProfiles } from '@/lib/fanProfiles';
import { cloneProfileAsDraft } from '@/lib/profileEditor';

function makeInputs(overrides?: Partial<SimulationInputs>): SimulationInputs {
  return {
    profileId: 'stable',
    ambientC: 25,
    cpuWatts: 22,
    gpuWatts: 18,
    gpuZeroRpm: true,
    uncertainties: { ...DEFAULT_UNCERTAINTIES },
    faults: { ...DEFAULT_FAULTS },
    ...overrides,
  };
}

describe('Per-channel & per-rotor manual fan control + hot profile tuning', () => {
  it('applies per-channel manual overrides across radiator, top, bottom, gpu, pump, and psu', () => {
    const inputs = makeInputs({
      manualFans: {
        channels: {
          radiator: 80,
          top: 40,
          bottom: 60,
          gpu: 50,
          pump: 90,
          psu: 55,
        },
      },
    });
    const solver = new B4CFDSolver(inputs);
    const metrics = solver.step(inputs, 0.25);
    expect(metrics.duties.radiator).toBeCloseTo(80, 3);
    expect(metrics.duties.top).toBeCloseTo(40, 3);
    expect(metrics.duties.bottom).toBeCloseTo(60, 3);
    expect(metrics.duties.gpu).toBeCloseTo(50, 3);
    expect(metrics.duties.pump).toBeCloseTo(90, 3);
    expect(metrics.duties.psu).toBeCloseTo(55, 3);
    expect(metrics.rpms.radiator).toBeGreaterThan(1500);
    expect(metrics.rpms.gpu).toBeGreaterThan(2000);
    expect(metrics.rpms.psu).toBeGreaterThan(1800);
  });

  it('controls individual physical rotors independently in 3D CFD, airflow, and acoustics', () => {
    const allMaxInputs = makeInputs({
      manualFans: {
        channels: { radiator: 100 },
      },
    });
    const allMaxSolver = new B4CFDSolver(allMaxInputs);
    const allMax = allMaxSolver.step(allMaxInputs, 0.25);

    const singleRotorInputs = makeInputs({
      manualFans: {
        rotors: {
          'side-0': 100,
          'side-1': 0,
          'side-2': 0,
        },
      },
    });
    const singleSolver = new B4CFDSolver(singleRotorInputs);
    const single = singleSolver.step(singleRotorInputs, 0.25);

    expect(single.rotorRpms?.['side-0']).toBeGreaterThan(1800);
    expect(single.rotorRpms?.['side-1']).toBe(0);
    expect(single.rotorRpms?.['side-2']).toBe(0);
    expect(single.flowsCfm.radiatorRear).toBeGreaterThan(single.flowsCfm.radiatorMid);
    expect(single.diagnostics.noiseDba).toBeLessThan(allMax.diagnostics.noiseDba);

    // Swapping two rotors keeps bank mean RPM identical but must re-solve CFD flow
    const swappedInputs = makeInputs({
      manualFans: {
        rotors: {
          'side-0': 0,
          'side-1': 0,
          'side-2': 100,
        },
      },
    });
    const swapped = singleSolver.step(swappedInputs, 0.25);
    expect(swapped.rotorRpms?.['side-0']).toBe(0);
    expect(swapped.rotorRpms?.['side-2']).toBeGreaterThan(1800);
    expect(swapped.flowsCfm.radiatorFront).toBeGreaterThan(single.flowsCfm.radiatorFront);
    expect(swapped.flowsCfm.radiatorRear).toBeLessThan(single.flowsCfm.radiatorRear);
  });

  it('honors ControlProfileSpec.manualControl in FanControlRuntime', () => {
    const draft = cloneProfileAsDraft(PROFILES.stable);
    draft.controls.radiator.manualControl = true;
    draft.controls.radiator.manualValue = 73;
    const rt = new FanControlRuntime();
    const out = rt.step(draft, { cpu: 40, edge: 35, hotspot: 40, vram: 40, ssd: 35, dimm1: 35, dimm3: 35 }, 1, true);
    expect(out.radiator).toBeCloseTo(73, 5);
  });

  it('hot-updates a draft profile without resetting simulation time or thermal soak', () => {
    const draft = cloneProfileAsDraft(PROFILES.stable);
    registerProfiles([draft]);
    const inputs = makeInputs({ profileId: draft.id, cpuWatts: 95 });
    const solver = new B4CFDSolver(inputs);
    const m1 = solver.step(inputs, 0.25);
    const t1 = m1.simTimeSec;

    const updatedDraft = cloneProfileAsDraft(PROFILES.stable);
    updatedDraft.controls.radiator.manualControl = true;
    updatedDraft.controls.radiator.manualValue = 92;
    registerProfiles([updatedDraft]);

    const m2 = solver.step(inputs, 0.25);
    expect(m2.simTimeSec).toBeCloseTo(t1 + 0.25, 5);
    expect(m2.duties.radiator).toBeGreaterThan(m1.duties.radiator);
  });
});
