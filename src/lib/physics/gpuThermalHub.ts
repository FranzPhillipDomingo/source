import {
  MAX_GPU_SUBSTEPS,
  MAX_MULTI_TICKS,
  packThermalCoefficients,
  packThermalNodes,
  type BatchedGpuSolverLike,
  type BatchedSlotInput,
  type GpuAirSummary,
  type GpuThermalBackend,
  type GpuThermalCoefficients,
  type GpuThermalResult,
  type GpuThermalTickResult,
  type ThermalRequest,
} from './gpuThermalSolver';
import { THERMAL_NODE_COUNT } from './thermalModel';

export type GpuHubControlMessage =
  | { kind: 'init'; maxSlots: number }
  | { kind: 'attach'; slotId: number; port: MessagePort }
  | { kind: 'detach'; slotId: number }
  | { kind: 'dispose' };

export type GpuWorkerTickMessage =
  | {
      kind: 'advance';
      reqId: number;
      count: number;
      tickCount: number;
      fluidCount: number;
      chassisNode: number;
      nx: number;
      slab: number;
      airLength: number;
      hBoard: number;
      uploadAir: boolean;
      readbackAir: boolean;
      cpuEstimateMs: number;
      air?: ArrayBuffer;
      nodeInitial: ArrayBuffer;
      nodeSettings: ArrayBuffer;
      coeffs?: {
        cells: ArrayBuffer;
        airLinks: ArrayBuffer;
      };
    }
  | {
      kind: 'syncAir';
      reqId: number;
      airLength: number;
    };

export interface GpuWorkerTickReply {
  nodes: ArrayBuffer;
  exhaustW: number;
  surfaceLossW: number;
  airSummary: GpuAirSummary;
}

export type GpuWorkerReplyMessage =
  | {
      kind: 'result';
      reqId: number;
      ok: true;
      ticks: GpuWorkerTickReply[];
      air?: ArrayBuffer;
      releaseToCpu?: boolean;
    }
  | { kind: 'result'; reqId: number; ok: false; retryCpu?: boolean }
  | { kind: 'air'; reqId: number; ok: true; air: ArrayBuffer }
  | { kind: 'air'; reqId: number; ok: false };

const CLIENT_TIMEOUT_MS = 4000;
export const MAX_DISPATCH_SLOTS = 4;
const MAX_SAFE_GPU_BATCH_MS = 250;
const GPU_TDR_ABORT_MS = 1200;
const BREATHER_MIN_ELAPSED_MS = 20;
const MAX_BREATHER_MS = 20;

export class RemoteGpuThermalClient implements GpuThermalBackend {
  private active = true;
  private nextReqId = 1;
  private lastCoefficients?: GpuThermalCoefficients;
  private linkOffsets?: Uint32Array<ArrayBuffer>;
  private totalWaitMs = 0;
  private airResident = false;
  private cpuCooldownTicks = 0;
  private pending?: {
    kind: 'advance' | 'syncAir';
    reqId: number;
    request?: ThermalRequest;
    airTarget?: Float32Array<ArrayBuffer>;
    startedAt: number;
    timer: ReturnType<typeof setTimeout>;
    resolve: (result: unknown) => void;
  };

  constructor(private readonly port: MessagePort, private readonly nodeCount = THERMAL_NODE_COUNT) {
    port.onmessage = ({ data }: MessageEvent<GpuWorkerReplyMessage>) => this.handleReply(data);
    port.onmessageerror = () => this.dispose();
    port.start?.();
  }

  get available() {
    return this.active;
  }

  get waitMs() {
    return this.totalWaitMs;
  }

  private handleReply(data: GpuWorkerReplyMessage) {
    const pending = this.pending;
    if (!pending || data.reqId !== pending.reqId) return;
    this.pending = undefined;
    clearTimeout(pending.timer);
    this.totalWaitMs += performance.now() - pending.startedAt;

    if (pending.kind === 'syncAir') {
      if (data.kind === 'air' && data.ok && this.active && pending.airTarget) {
        pending.airTarget.set(new Float32Array(data.air));
        this.airResident = false;
        pending.resolve(true);
      } else {
        this.airResident = false;
        pending.resolve(false);
      }
      return;
    }

    if (data.kind !== 'result') {
      pending.resolve(undefined);
      return;
    }

    if (!data.ok) {
      if (data.retryCpu && this.active) {
        this.airResident = false;
        this.cpuCooldownTicks = 4;
        pending.resolve(undefined);
        return;
      }
      this.dispose();
      pending.resolve(undefined);
      return;
    }
    if (!this.active) {
      this.dispose();
      pending.resolve(undefined);
      return;
    }

    const request = pending.request!;
    if (data.air) {
      request.air.set(new Float32Array(data.air));
      this.airResident = !data.releaseToCpu;
    } else {
      this.airResident = true;
    }

    const lastTick = data.ticks[data.ticks.length - 1];
    const lastNodes = new Float32Array(lastTick.nodes);
    for (let i = 0; i < this.nodeCount; i++) {
      request.nodes[i] = request.ambientC + lastNodes[i];
    }

    const mapped: GpuThermalTickResult[] = data.ticks.map((t) => ({
      exhaustW: t.exhaustW,
      surfaceLossW: t.surfaceLossW,
      airSummary: t.airSummary,
      nodes: t === lastTick ? lastNodes : new Float32Array(t.nodes),
    }));

    if (data.releaseToCpu) {
      this.cpuCooldownTicks = 4;
    }

    pending.resolve(mapped);
  }

  dispose() {
    if (!this.active) return;
    this.active = false;
    this.airResident = false;
    if (this.pending) {
      const { kind, timer, resolve } = this.pending;
      this.pending = undefined;
      clearTimeout(timer);
      resolve(kind === 'syncAir' ? false : undefined);
    }
    this.port.onmessage = null;
    this.port.onmessageerror = null;
    try {
      this.port.close();
    } catch {
      // Ignore already-closed ports.
    }
  }

  syncAir(air: Float32Array<ArrayBuffer>, airLength: number): Promise<boolean> {
    if (!this.active || this.pending || !this.airResident) {
      return Promise.resolve(false);
    }
    const reqId = this.nextReqId++;
    const message: GpuWorkerTickMessage = { kind: 'syncAir', reqId, airLength };
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => this.dispose(), CLIENT_TIMEOUT_MS);
      this.pending = {
        kind: 'syncAir',
        reqId,
        airTarget: air,
        startedAt: performance.now(),
        timer,
        resolve: resolve as (r: unknown) => void,
      };
      try {
        this.port.postMessage(message);
      } catch {
        this.dispose();
      }
    });
  }

  async advance(request: ThermalRequest): Promise<GpuThermalResult | undefined> {
    const ticks = await this.advanceMulti({ ...request, tickCount: 1 });
    if (!ticks || ticks.length !== 1) return undefined;
    return {
      exhaustW: ticks[0].exhaustW,
      surfaceLossW: ticks[0].surfaceLossW,
      airSummary: ticks[0].airSummary,
      airSynced: request.readbackAir !== false,
    };
  }

  advanceMulti(request: ThermalRequest): Promise<GpuThermalTickResult[] | undefined> {
    const tickCount = request.tickCount ?? 1;
    if (
      !this.active ||
      this.pending ||
      request.count < 1 ||
      request.count > MAX_GPU_SUBSTEPS ||
      tickCount < 1 ||
      tickCount > MAX_MULTI_TICKS
    ) {
      return Promise.resolve(undefined);
    }
    if (this.cpuCooldownTicks > 0 && !this.airResident) {
      this.cpuCooldownTicks--;
      return Promise.resolve(undefined);
    }

    let coeffs: Extract<GpuWorkerTickMessage, { kind: 'advance' }>['coeffs'];
    const transfer: Transferable[] = [];
    if (this.lastCoefficients !== request.coefficients || !this.linkOffsets) {
      const packed = packThermalCoefficients(request.coefficients, request.chassisNode, this.nodeCount);
      this.linkOffsets = packed.linkOffsets;
      this.lastCoefficients = request.coefficients;
      coeffs = {
        cells: packed.cells.buffer,
        airLinks: packed.airLinks.buffer,
      };
      transfer.push(coeffs.cells, coeffs.airLinks);
    }

    const uploadAir = request.uploadAir !== undefined ? request.uploadAir : !this.airResident;
    const readbackAir = request.readbackAir !== false;

    const { nodeInitial, nodeSettings } = packThermalNodes(request, this.linkOffsets, this.nodeCount);
    transfer.push(nodeInitial.buffer, nodeSettings.buffer);

    let airBuffer: ArrayBuffer | undefined;
    if (uploadAir) {
      const airCopy = request.air.slice(0, request.coefficients.airLength);
      airBuffer = airCopy.buffer;
      transfer.push(airBuffer);
    }

    const reqId = this.nextReqId++;
    const message: GpuWorkerTickMessage = {
      kind: 'advance',
      reqId,
      count: request.count,
      tickCount,
      fluidCount: request.coefficients.fluidCount,
      chassisNode: request.chassisNode,
      nx: request.coefficients.nx,
      slab: request.coefficients.slab,
      airLength: request.coefficients.airLength,
      hBoard: request.hBoard,
      uploadAir,
      readbackAir,
      cpuEstimateMs: request.cpuEstimateMs ?? 0,
      ...(airBuffer ? { air: airBuffer } : {}),
      nodeInitial: nodeInitial.buffer,
      nodeSettings: nodeSettings.buffer,
      ...(coeffs ? { coeffs } : {}),
    };

    return new Promise<GpuThermalTickResult[] | undefined>((resolve) => {
      const timer = setTimeout(() => this.dispose(), CLIENT_TIMEOUT_MS);
      this.pending = {
        kind: 'advance',
        reqId,
        request,
        startedAt: performance.now(),
        timer,
        resolve: resolve as (r: unknown) => void,
      };
      try {
        this.port.postMessage(message, transfer);
      } catch {
        this.dispose();
      }
    });
  }
}

interface QueuedRequest {
  slotId: number;
  reqId: number;
  releaseToCpu: boolean;
  input: BatchedSlotInput;
}

export class GpuComputeHub {
  private solver?: BatchedGpuSolverLike;
  private initStarted = false;
  private initialized = false;
  private disposed = false;
  private failed = false;
  private readonly ports = new Map<number, MessagePort>();
  private readonly queued = new Map<number, QueuedRequest>();
  private readonly pendingSyncAir: Array<{ slotId: number; reqId: number; airLength: number }> = [];
  private readonly inFlightSlots = new Set<number>();
  private inFlightRings = 0;
  private flushScheduled = false;
  private breatherTimer: ReturnType<typeof setTimeout> | undefined;
  private emaPerSlotMs = 0;
  private emaBatchMs = 0;
  private completedBatches = 0;

  constructor(private readonly options: {
    createSolver: (maxSlots: number, onLost: () => void) => Promise<BatchedGpuSolverLike | undefined>;
    onBackend: (backend: 'gpu' | 'cpu') => void;
  }) {}

  handleControl(msg: GpuHubControlMessage) {
    if (this.disposed) return;
    if (msg.kind === 'init') {
      if (this.initStarted) return;
      this.initStarted = true;
      void this.options.createSolver(msg.maxSlots, () => this.failAll()).then(
        (solver) => {
          if (this.disposed) {
            solver?.dispose();
            return;
          }
          if (!solver || !solver.available) {
            this.failAll();
            return;
          }
          this.solver = solver;
          this.initialized = true;
          this.options.onBackend('gpu');
          this.scheduleFlush();
        },
        () => this.failAll(),
      );
      return;
    }

    if (msg.kind === 'attach') {
      if (this.failed) {
        try {
          msg.port.close();
        } catch {
          // Ignore close errors.
        }
        return;
      }
      const prev = this.ports.get(msg.slotId);
      if (prev) {
        prev.onmessage = null;
        prev.onmessageerror = null;
        try {
          prev.close();
        } catch {
          // Ignore close errors.
        }
      }
      this.ports.set(msg.slotId, msg.port);
      msg.port.onmessage = ({ data }: MessageEvent<GpuWorkerTickMessage>) => this.handleWorkerMessage(msg.slotId, data);
      msg.port.onmessageerror = () => this.detachSlot(msg.slotId);
      msg.port.start?.();
      return;
    }

    if (msg.kind === 'detach') {
      this.detachSlot(msg.slotId);
      return;
    }

    if (msg.kind === 'dispose') {
      this.dispose();
    }
  }

  private detachSlot(slotId: number) {
    const port = this.ports.get(slotId);
    if (port) {
      this.ports.delete(slotId);
      port.onmessage = null;
      port.onmessageerror = null;
      try {
        port.close();
      } catch {
        // Ignore close errors.
      }
    }
    this.queued.delete(slotId);
    for (let i = this.pendingSyncAir.length - 1; i >= 0; i--) {
      if (this.pendingSyncAir[i].slotId === slotId) this.pendingSyncAir.splice(i, 1);
    }
    this.solver?.resetSlot?.(slotId);
    this.scheduleFlush();
  }

  private handleWorkerMessage(slotId: number, data: GpuWorkerTickMessage) {
    if (this.disposed || this.failed) return;
    if (data.kind === 'syncAir') {
      this.pendingSyncAir.push({ slotId, reqId: data.reqId, airLength: data.airLength });
      this.scheduleFlush();
      return;
    }
    if (data.kind !== 'advance') return;

    if (this.initialized && this.solver && slotId >= this.solver.slotCapacity) {
      this.replyRetryCpu(slotId, data.reqId);
      return;
    }

    // Before WebGPU finishes compiling shaders, spill uploadAir ticks to CPU immediately.
    if (!this.initialized || !this.solver) {
      if (data.uploadAir) {
        this.replyRetryCpu(slotId, data.reqId);
        return;
      }
    } else {
      const connected = Math.max(1, this.ports.size);
      const targetBatch = Math.min(MAX_DISPATCH_SLOTS, connected <= 1 ? 1 : Math.ceil(connected / this.solver.ringCount));
      const gpuSaturated = this.inFlightRings >= this.solver.ringCount && this.countReady() >= targetBatch;
      const gpuSlower =
        (this.completedBatches >= 2 && this.emaBatchMs > MAX_SAFE_GPU_BATCH_MS) ||
        (this.completedBatches >= 4 && data.cpuEstimateMs > 0 && this.emaPerSlotMs > data.cpuEstimateMs * 1.15);
      if ((gpuSaturated || gpuSlower) && data.uploadAir) {
        this.replyRetryCpu(slotId, data.reqId);
        return;
      }
    }

    const input: BatchedSlotInput = {
      slotId,
      count: data.count,
      tickCount: data.tickCount,
      fluidCount: data.fluidCount,
      chassisNode: data.chassisNode,
      nx: data.nx,
      slab: data.slab,
      airLength: data.airLength,
      hBoard: data.hBoard,
      uploadAir: data.uploadAir,
      readbackAir: data.readbackAir,
      ...(data.air ? { air: new Float32Array(data.air) } : {}),
      nodeInitial: new Float32Array(data.nodeInitial),
      nodeSettings: new Float32Array(data.nodeSettings),
      ...(data.coeffs
        ? {
            coeffs: {
              cells: new Float32Array(data.coeffs.cells),
              airLinks: new Float32Array(data.coeffs.airLinks),
            },
          }
        : {}),
    };

    const shouldRelease =
      this.initialized &&
      this.solver !== undefined &&
      ((this.completedBatches >= 2 && this.emaBatchMs > MAX_SAFE_GPU_BATCH_MS) ||
        (this.completedBatches >= 4 && data.cpuEstimateMs > 0 && this.emaPerSlotMs > data.cpuEstimateMs * 1.15)) &&
      !data.uploadAir;
    if (shouldRelease) {
      input.readbackAir = true;
    }

    this.queued.set(slotId, { slotId, reqId: data.reqId, releaseToCpu: shouldRelease, input });
    this.scheduleFlush();
  }

  private async dispatchSyncAir(item: { slotId: number; reqId: number; airLength: number }) {
    try {
      await this.handleSyncAir(item.slotId, item.reqId, item.airLength);
    } finally {
      this.inFlightSlots.delete(item.slotId);
      this.inFlightRings = Math.max(0, this.inFlightRings - 1);
      this.scheduleFlush();
    }
  }

  private async handleSyncAir(slotId: number, reqId: number, airLength: number) {
    const port = this.ports.get(slotId);
    if (!port) return;
    if (!this.solver?.syncSlotAir) {
      try {
        port.postMessage({ kind: 'air', reqId, ok: false } satisfies GpuWorkerReplyMessage);
      } catch {
        // Ignore closed port.
      }
      return;
    }
    const air = await this.solver.syncSlotAir(slotId, airLength);
    if (!air) {
      try {
        port.postMessage({ kind: 'air', reqId, ok: false } satisfies GpuWorkerReplyMessage);
      } catch {
        // Ignore closed port.
      }
      return;
    }
    try {
      port.postMessage({ kind: 'air', reqId, ok: true, air: air.buffer } satisfies GpuWorkerReplyMessage, [air.buffer]);
    } catch {
      this.detachSlot(slotId);
    }
  }

  private countReady(): number {
    let ready = 0;
    for (const slotId of this.queued.keys()) {
      if (!this.inFlightSlots.has(slotId)) ready++;
    }
    return ready;
  }

  private scheduleFlush() {
    if (this.disposed || this.failed || !this.initialized || !this.solver) return;
    if (this.breatherTimer !== undefined) return;
    if (this.inFlightRings >= this.solver.ringCount) return;
    if (this.pendingSyncAir.some((item) => !this.inFlightSlots.has(item.slotId))) {
      this.flushNow();
      return;
    }
    const ready = this.countReady();
    if (ready === 0) return;

    const connected = Math.max(1, this.ports.size);
    const targetBatch = Math.min(MAX_DISPATCH_SLOTS, connected <= 1 ? 1 : Math.ceil(connected / this.solver.ringCount));
    if (ready >= targetBatch || this.inFlightRings > 0) {
      this.flushNow();
      return;
    }

    if (!this.flushScheduled) {
      this.flushScheduled = true;
      queueMicrotask(() => {
        this.flushScheduled = false;
        this.flushNow();
      });
    }
  }

  private flushNow() {
    if (this.disposed || this.failed || !this.initialized || !this.solver?.available) return;
    if (this.inFlightRings >= this.solver.ringCount) return;

    const syncIdx = this.pendingSyncAir.findIndex((item) => !this.inFlightSlots.has(item.slotId));
    if (syncIdx >= 0) {
      const [syncItem] = this.pendingSyncAir.splice(syncIdx, 1);
      this.inFlightSlots.add(syncItem.slotId);
      this.inFlightRings++;
      void this.dispatchSyncAir(syncItem);
      return;
    }

    const maxBatch = Math.min(this.solver.slotCapacity, MAX_DISPATCH_SLOTS);
    const batch: QueuedRequest[] = [];
    for (const [slotId, item] of this.queued) {
      if (this.inFlightSlots.has(slotId)) continue;
      batch.push(item);
      if (batch.length >= maxBatch) break;
    }
    if (batch.length === 0) return;

    for (const item of batch) {
      this.queued.delete(item.slotId);
      this.inFlightSlots.add(item.slotId);
    }
    this.inFlightRings++;
    void this.dispatchBatch(batch);
  }

  private async dispatchBatch(batch: QueuedRequest[]) {
    const solver = this.solver;
    if (!solver || this.disposed || this.failed) {
      for (const item of batch) this.inFlightSlots.delete(item.slotId);
      this.inFlightRings = Math.max(0, this.inFlightRings - 1);
      return;
    }

    const t0 = performance.now();
    const outputs = await solver.advanceBatch(batch.map((item) => item.input));
    const elapsed = performance.now() - t0;
    for (const item of batch) this.inFlightSlots.delete(item.slotId);
    this.inFlightRings = Math.max(0, this.inFlightRings - 1);

    if (!outputs || outputs.length !== batch.length) {
      for (const item of batch) {
        this.replyFailure(item.slotId, item.reqId);
      }
      this.failAll();
      return;
    }

    this.completedBatches++;
    const perSlotMs = elapsed / Math.max(1, batch.length);
    this.emaPerSlotMs = this.completedBatches === 1 ? perSlotMs : this.emaPerSlotMs * 0.75 + perSlotMs * 0.25;
    this.emaBatchMs = this.completedBatches === 1 ? elapsed : this.emaBatchMs * 0.75 + elapsed * 0.25;

    for (let i = 0; i < batch.length; i++) {
      const { slotId, reqId, releaseToCpu } = batch[i];
      const out = outputs[i];
      const port = this.ports.get(slotId);
      if (!port) continue;
      const transfer: Transferable[] = [];
      const ticks: GpuWorkerTickReply[] = out.ticks.map((t) => {
        transfer.push(t.nodes.buffer);
        return {
          nodes: t.nodes.buffer,
          exhaustW: t.exhaustW,
          surfaceLossW: t.surfaceLossW,
          airSummary: t.airSummary,
        };
      });
      if (out.air) transfer.push(out.air.buffer);
      const msg: GpuWorkerReplyMessage = {
        kind: 'result',
        reqId,
        ok: true,
        ticks,
        ...(out.air ? { air: out.air.buffer } : {}),
        ...(releaseToCpu ? { releaseToCpu: true } : {}),
      };
      try {
        port.postMessage(msg, transfer);
      } catch {
        this.detachSlot(slotId);
      }
    }

    if (elapsed > GPU_TDR_ABORT_MS) {
      this.failAll();
      return;
    }
    if (elapsed >= BREATHER_MIN_ELAPSED_MS && !this.disposed && !this.failed) {
      const delay = Math.min(MAX_BREATHER_MS, Math.max(4, Math.ceil(elapsed * 0.25)));
      this.breatherTimer = setTimeout(() => {
        this.breatherTimer = undefined;
        this.scheduleFlush();
      }, delay);
      return;
    }

    this.scheduleFlush();
  }

  private replyRetryCpu(slotId: number, reqId: number) {
    const port = this.ports.get(slotId);
    if (!port) return;
    try {
      port.postMessage({ kind: 'result', reqId, ok: false, retryCpu: true } satisfies GpuWorkerReplyMessage);
    } catch {
      // Ignore closed port.
    }
  }

  private replyFailure(slotId: number, reqId: number) {
    const port = this.ports.get(slotId);
    if (!port) return;
    try {
      port.postMessage({ kind: 'result', reqId, ok: false } satisfies GpuWorkerReplyMessage);
    } catch {
      // Ignore closed port.
    }
  }

  private failAll() {
    if (this.failed || this.disposed) return;
    this.failed = true;
    this.flushScheduled = false;
    clearTimeout(this.breatherTimer);
    this.breatherTimer = undefined;
    for (const item of this.queued.values()) {
      this.replyFailure(item.slotId, item.reqId);
    }
    this.queued.clear();
    for (const item of this.pendingSyncAir) {
      const port = this.ports.get(item.slotId);
      if (port) {
        try {
          port.postMessage({ kind: 'air', reqId: item.reqId, ok: false } satisfies GpuWorkerReplyMessage);
        } catch {
          // Ignore closed port.
        }
      }
    }
    this.pendingSyncAir.length = 0;
    for (const port of this.ports.values()) {
      port.onmessage = null;
      port.onmessageerror = null;
      try {
        port.close();
      } catch {
        // Ignore close errors.
      }
    }
    this.ports.clear();
    this.solver?.dispose();
    this.solver = undefined;
    this.options.onBackend('cpu');
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.flushScheduled = false;
    clearTimeout(this.breatherTimer);
    this.breatherTimer = undefined;
    this.queued.clear();
    this.pendingSyncAir.length = 0;
    for (const port of this.ports.values()) {
      port.onmessage = null;
      port.onmessageerror = null;
      try {
        port.close();
      } catch {
        // Ignore close errors.
      }
    }
    this.ports.clear();
    this.solver?.dispose();
    this.solver = undefined;
  }
}
