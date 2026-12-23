import { describe, expect, it } from 'vitest';
import {
  BENCHMARK_SUITES,
  benchmarkWork,
  runBenchmark,
  solveBenchmarkTick,
  type BenchmarkSolverState,
} from './benchmark';
import { DEFAULT_FAULTS, DEFAULT_UNCERTAINTIES, WORKLOAD_PRESETS } from './cfdSolver';
import { GpuComputeHub, MAX_DISPATCH_SLOTS, RemoteGpuThermalClient } from './gpuThermalHub';
import {
  CELL_WORDS,
  MAX_AIR_LENGTH,
  NODE_WORDS,
  type BatchedGpuSolverLike,
  type BatchedSlotInput,
  type BatchedSlotOutput,
  type BatchedSlotTickOutput,
  type GpuAirSummary,
} from './gpuThermalSolver';
import { THERMAL_NODE_COUNT } from './thermalModel';

function createReferenceSolver(slotCapacity = 16): BatchedGpuSolverLike & {
  batchSizes: number[];
  tickCounts: number[];
  uploadAirFlags: boolean[];
  readbackAirFlags: boolean[];
  setSlowMode: (slow: boolean) => void;
} {
  const coeffStore = new Map<number, NonNullable<BatchedSlotInput['coeffs']>>();
  const slotAir = Array.from({ length: slotCapacity }, () => new Float32Array(MAX_AIR_LENGTH));
  const batchSizes: number[] = [];
  const tickCounts: number[] = [];
  const uploadAirFlags: boolean[] = [];
  const readbackAirFlags: boolean[] = [];
  let slowMode = false;

  return {
    available: true,
    slotCapacity,
    ringCount: 2,
    batchSizes,
    tickCounts,
    uploadAirFlags,
    readbackAirFlags,
    setSlowMode(slow: boolean) {
      slowMode = slow;
    },
    resetSlot(slotId: number) {
      if (slotId >= 0 && slotId < slotCapacity) slotAir[slotId].fill(0);
    },
    async syncSlotAir(slotId: number, airLength: number) {
      const out = new Float32Array(airLength);
      out.set(slotAir[slotId].subarray(0, airLength));
      return out;
    },
    async advanceBatch(batch: readonly BatchedSlotInput[]): Promise<BatchedSlotOutput[]> {
      batchSizes.push(batch.length);
      if (slowMode) {
        await new Promise((r) => setTimeout(r, 15));
      }
      return batch.map((slot) => {
        tickCounts.push(slot.tickCount);
        uploadAirFlags.push(slot.uploadAir);
        readbackAirFlags.push(slot.readbackAir);
        if (slot.coeffs) coeffStore.set(slot.slotId, slot.coeffs);
        const coeffs = coeffStore.get(slot.slotId)!;
        const cellWords = new Uint32Array(coeffs.cells.buffer);
        const nodeWords = new Uint32Array(slot.nodeSettings.buffer);
        const linkWords = new Uint32Array(coeffs.airLinks.buffer);

        let priorAir = slotAir[slot.slotId];
        if (slot.uploadAir && slot.air) {
          priorAir.fill(0);
          priorAir.set(slot.air);
        }
        let nextAir = new Float32Array(MAX_AIR_LENGTH);

        let priorNodes = new Float32Array(THERMAL_NODE_COUNT);
        let nextNodes = new Float32Array(THERMAL_NODE_COUNT);
        priorNodes.set(slot.nodeInitial);

        let priorCorr = new Float32Array(THERMAL_NODE_COUNT);
        let nextCorr = new Float32Array(THERMAL_NODE_COUNT);
        const ticks: BatchedSlotTickOutput[] = [];

        for (let t = 0; t < slot.tickCount; t++) {
          const roomLoss = new Float32Array(THERMAL_NODE_COUNT);
          let exhaust = 0;
          for (let step = 0; step < slot.count; step++) {
            for (let idx = 0; idx < slot.fluidCount; idx++) {
              const co = idx * CELL_WORDS;
              const s = cellWords[co + 8];
              const temp = priorAir[s];
              const delta =
                Math.fround(coeffs.cells[co + 1] * priorAir[s - 1]) +
                Math.fround(coeffs.cells[co + 2] * priorAir[s + 1]) +
                Math.fround(coeffs.cells[co + 3] * priorAir[s - slot.nx]) +
                Math.fround(coeffs.cells[co + 4] * priorAir[s + slot.nx]) +
                Math.fround(coeffs.cells[co + 5] * priorAir[s - slot.slab]) +
                Math.fround(coeffs.cells[co + 6] * priorAir[s + slot.slab]) -
                Math.fround(coeffs.cells[co] * temp) +
                slot.hBoard +
                Math.fround(coeffs.cells[co + 10] * priorNodes[cellWords[co + 9]]) +
                Math.fround(coeffs.cells[co + 7] * priorNodes[slot.chassisNode]);
              nextAir[s] = Math.fround(temp + delta);
            }

            for (let n = 0; n < THERMAL_NODE_COUNT; n++) {
              const no = n * NODE_WORDS;
              const airStart = nodeWords[no + 4];
              const airEnd = nodeWords[no + 5];
              let condSum = 0;
              let exhSum = 0;
              for (let li = airStart; li < airEnd; li++) {
                const lo = li * 3;
                const a = priorAir[linkWords[lo]];
                condSum = Math.fround(condSum + Math.fround(coeffs.airLinks[lo + 1] * a));
                exhSum = Math.fround(exhSum + Math.fround(coeffs.airLinks[lo + 2] * a));
              }
              const temp = priorNodes[n];
              const rLoss = Math.fround(temp * slot.nodeSettings[no + 1]);
              let netRate = Math.fround(
                slot.nodeSettings[no] + condSum - rLoss - Math.fround(temp * slot.nodeSettings[no + 2]),
              );
              for (let l = 0; l < 3; l++) {
                const target = nodeWords[no + 6 + l];
                const cond = slot.nodeSettings[no + 9 + l];
                netRate = Math.fround(netRate + Math.fround(Math.fround(priorNodes[target] - temp) * cond));
              }
              const prevC = t === 0 && step === 0 ? 0 : priorCorr[n];
              const inc = Math.fround(Math.fround(netRate * slot.nodeSettings[no + 3]) - prevC);
              const nextT = Math.fround(temp + inc);
              nextNodes[n] = nextT;
              nextCorr[n] = Math.fround(Math.fround(nextT - temp) - inc);
              roomLoss[n] = Math.fround(roomLoss[n] + rLoss);
              if (n === slot.chassisNode) exhaust = Math.fround(exhaust + exhSum);
            }

            [priorAir, nextAir] = [nextAir, priorAir];
            [priorNodes, nextNodes] = [nextNodes, priorNodes];
            [priorCorr, nextCorr] = [nextCorr, priorCorr];
          }

          let airSum = 0;
          let airMax = 0;
          let gpuPlenumSum = 0;
          let hosePocketSum = 0;
          let stagnantHotCount = 0;
          const warmRise: [number, number, number, number, number] = [0, 0, 0, 0, 0];
          for (let idx = 0; idx < slot.fluidCount; idx++) {
            const co = idx * CELL_WORDS;
            const s = cellWords[co + 8];
            const flags = cellWords[co + 11];
            const tempOffset = priorAir[s];
            airSum += tempOffset;
            if (tempOffset > airMax) airMax = tempOffset;
            if ((flags & 1) !== 0 && tempOffset >= 10) stagnantHotCount++;
            if ((flags & 2) !== 0) gpuPlenumSum += tempOffset;
            if ((flags & 4) !== 0) hosePocketSum += tempOffset;
            const bucket = (flags >> 3) & 7;
            if (bucket >= 1 && bucket <= 5) {
              warmRise[bucket - 1] += coeffs.cells[co + 10] * tempOffset;
            }
          }

          let totalRoomLoss = 0;
          for (let i = 0; i < THERMAL_NODE_COUNT; i++) totalRoomLoss += roomLoss[i];
          const nodesOut = new Float32Array(THERMAL_NODE_COUNT);
          nodesOut.set(priorNodes);
          const airSummary: GpuAirSummary = {
            airSum,
            airMax,
            gpuPlenumSum,
            hosePocketSum,
            stagnantHotCount,
            warmRise,
          };
          ticks.push({
            nodes: nodesOut,
            exhaustW: exhaust / slot.count,
            surfaceLossW: totalRoomLoss / slot.count,
            airSummary,
          });
        }

        slotAir[slot.slotId] = priorAir;
        let airOut: Float32Array<ArrayBuffer> | undefined;
        if (slot.readbackAir) {
          airOut = new Float32Array(slot.airLength);
          airOut.set(priorAir.subarray(0, slot.airLength));
        }
        return { ticks, ...(airOut ? { air: airOut } : {}) };
      });
    },
    dispose() {},
  };
}

describe('WebGPU benchmark assist and shared compute hub', () => {
  it('executes multi-tick resident GPU thermal steps with full CPU parity', async () => {
    const inputs = {
      profileId: 'stable',
      ambientC: 25,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const stages = [
      { workload: 'idle' as const, seconds: 4 },
      { ...BENCHMARK_SUITES.gamingMarathon.stages[1], seconds: 60, simulatedSampleSeconds: 10 },
    ];

    const cpuResults = runBenchmark({ inputs, profiles: ['stable'] }, () => {}, stages);

    const refSolver = createReferenceSolver();
    const hub = new GpuComputeHub({
      createSolver: async () => refSolver,
      onBackend: () => {},
    });
    hub.handleControl({ kind: 'init', maxSlots: 1 });
    const ch = new MessageChannel();
    hub.handleControl({ kind: 'attach', slotId: 0, port: ch.port1 });
    const client = new RemoteGpuThermalClient(ch.port2);
    await new Promise((r) => setTimeout(r, 10));

    const workerState: BenchmarkSolverState = { gpu: client };
    const steps = benchmarkWork({ inputs, profiles: ['stable'] }, stages, workerState);
    let sample: Awaited<ReturnType<typeof solveBenchmarkTick>> | undefined;
    let step = steps.next(sample);
    while (!step.done) {
      sample = undefined;
      if (step.value && 'kind' in step.value) {
        sample = await solveBenchmarkTick(step.value, true);
      }
      step = steps.next(sample);
    }

    client.dispose();
    hub.dispose();

    // Multi-tick chunks (tickCount > 1) and resident air (uploadAir: false, readbackAir: false) must both be used.
    expect(refSolver.tickCounts.some((c) => c > 1)).toBe(true);
    expect(refSolver.uploadAirFlags.some((f) => f === false)).toBe(true);
    expect(refSolver.readbackAirFlags.every((f) => f === false)).toBe(true);

    expect(step.value[0].averageScore).toBeCloseTo(cpuResults[0].averageScore, 1);
    expect(step.value[0].peakTemps.cpu).toBeCloseTo(cpuResults[0].peakTemps.cpu, 1);
    expect(step.value[0].peakTemps.hotspot).toBeCloseTo(cpuResults[0].peakTemps.hotspot, 1);
  });

  it('spills to CPU during init and when GPU is slower than CPU, then recovers cleanly', async () => {
    let releaseInit!: () => void;
    const refSolver = createReferenceSolver();
    const hub = new GpuComputeHub({
      createSolver: () =>
        new Promise((resolve) => {
          releaseInit = () => resolve(refSolver);
        }),
      onBackend: () => {},
    });
    hub.handleControl({ kind: 'init', maxSlots: 1 });
    const ch = new MessageChannel();
    hub.handleControl({ kind: 'attach', slotId: 0, port: ch.port1 });
    const client = new RemoteGpuThermalClient(ch.port2);

    const inputs = {
      profileId: 'stable',
      ambientC: 25,
      ...WORKLOAD_PRESETS.idle,
      gpuZeroRpm: true,
      uncertainties: DEFAULT_UNCERTAINTIES,
      faults: DEFAULT_FAULTS,
    };
    const stages = [{ workload: 'idle' as const, seconds: 3 }];
    const workerState: BenchmarkSolverState = { gpu: client };
    const steps = benchmarkWork({ inputs, profiles: ['stable'] }, stages, workerState);

    let sample: Awaited<ReturnType<typeof solveBenchmarkTick>> | undefined;
    let step = steps.next(sample);
    let ticks = 0;
    while (!step.done) {
      sample = undefined;
      if (step.value && 'kind' in step.value) {
        ticks++;
        if (ticks === 2) {
          releaseInit();
          await new Promise((r) => setTimeout(r, 10));
        }
        if (ticks === 4) {
          refSolver.setSlowMode(true);
        }
        sample = await solveBenchmarkTick(step.value, true);
      }
      step = steps.next(sample);
    }

    client.dispose();
    hub.dispose();
    expect(step.value[0].averageScore).toBeGreaterThan(50);
  });

  it('caps advanceBatch to MAX_DISPATCH_SLOTS and spills out-of-range slots cleanly', async () => {
    const refSolver = createReferenceSolver(4);
    const hub = new GpuComputeHub({
      createSolver: async () => refSolver,
      onBackend: () => {},
    });
    hub.handleControl({ kind: 'init', maxSlots: 4 });
    await new Promise((r) => setTimeout(r, 10));

    const ports: MessagePort[] = [];
    const replies: Array<{ slot: number; data: unknown }> = [];
    for (let s = 0; s < 6; s++) {
      const ch = new MessageChannel();
      ports.push(ch.port2);
      ch.port2.onmessage = ({ data }) => replies.push({ slot: s, data });
      hub.handleControl({ kind: 'attach', slotId: s, port: ch.port1 });
    }

    // Slot 5 is >= slotCapacity (4) and should spill immediately with retryCpu: true.
    ports[5].postMessage({
      kind: 'advance',
      reqId: 99,
      count: 1,
      tickCount: 1,
      fluidCount: 1,
      chassisNode: 10,
      nx: 44,
      slab: 44 * 29,
      airLength: MAX_AIR_LENGTH,
      hBoard: 0,
      uploadAir: true,
      readbackAir: false,
      cpuEstimateMs: 1,
      nodeInitial: new Float32Array(THERMAL_NODE_COUNT).buffer,
      nodeSettings: new Float32Array(THERMAL_NODE_COUNT * NODE_WORDS).buffer,
    });
    await new Promise((r) => setTimeout(r, 15));
    expect(replies.some((r) => r.slot === 5 && (r.data as { retryCpu?: boolean }).retryCpu === true)).toBe(true);
    expect(MAX_DISPATCH_SLOTS).toBe(4);

    for (const p of ports) p.close();
    hub.dispose();
  });

  it('aborts GPU cleanly if a batch exceeds the TDR safety threshold', async () => {
    const backends: string[] = [];
    const slowSolver: BatchedGpuSolverLike = {
      available: true,
      slotCapacity: 4,
      ringCount: 1,
      async advanceBatch(batch) {
        await new Promise((r) => setTimeout(r, 1250));
        return batch.map(() => ({
          ticks: [{
            nodes: new Float32Array(THERMAL_NODE_COUNT),
            exhaustW: 0,
            surfaceLossW: 0,
            airSummary: { airSum: 0, airMax: 0, gpuPlenumSum: 0, hosePocketSum: 0, stagnantHotCount: 0, warmRise: [0, 0, 0, 0, 0] },
          }],
        }));
      },
      dispose() {},
    };
    const hub = new GpuComputeHub({
      createSolver: async () => slowSolver,
      onBackend: (b) => backends.push(b),
    });
    hub.handleControl({ kind: 'init', maxSlots: 4 });
    const ch = new MessageChannel();
    hub.handleControl({ kind: 'attach', slotId: 0, port: ch.port1 });
    await new Promise((r) => setTimeout(r, 10));

    ch.port2.postMessage({
      kind: 'advance',
      reqId: 1,
      count: 1,
      tickCount: 1,
      fluidCount: 1,
      chassisNode: 10,
      nx: 44,
      slab: 44 * 29,
      airLength: MAX_AIR_LENGTH,
      hBoard: 0,
      uploadAir: false,
      readbackAir: false,
      cpuEstimateMs: 1,
      nodeInitial: new Float32Array(THERMAL_NODE_COUNT).buffer,
      nodeSettings: new Float32Array(THERMAL_NODE_COUNT * NODE_WORDS).buffer,
    });
    await new Promise((r) => setTimeout(r, 1320));
    expect(backends).toEqual(['gpu', 'cpu']);
    ch.port2.close();
    hub.dispose();
  });
});
