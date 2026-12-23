import { MAX_GRID_SLAB, MAX_GRID_TOTAL } from './airflowField';
import { THERMAL_NODE_COUNT } from './thermalModel';

export const MAX_AIR_LENGTH = MAX_GRID_TOTAL + 2 * MAX_GRID_SLAB;
export const WORKGROUP_SIZE = 256;
const MAX_SOLID_LINKS = 3;
export const CELL_WORDS = 12;
export const NODE_WORDS = 6 + 2 * MAX_SOLID_LINKS;
export const MAX_BATCH_SLOTS = 16;
export const MAX_GPU_SLOTS = 6;
export const MAX_GPU_SUBSTEPS = 2048;
export const MAX_MULTI_TICKS = 4;
export const SUMMARY_WORDS = 32;
const SUMMARY_BYTES = SUMMARY_WORDS * 4;

const INIT_TIMEOUT_MS = 5000;
const COMPUTE_TIMEOUT_MS = 2500;
const RING_COUNT = 1;
const MAX_SUBSTEPS_PER_SUBMIT = 64;
const SUBSTEP_SYNC_INTERVAL = 256;
// The TypeScript DOM library exposes the flag types but omits these enums.
const BUFFER_USAGE = { MAP_READ: 0x0001, COPY_SRC: 0x0004, COPY_DST: 0x0008, UNIFORM: 0x0040, STORAGE: 0x0080 };
const MAP_READ = 0x0001;
const SHADER_STAGE_COMPUTE = 0x0004;

export interface GpuThermalCoefficients {
  fluidCount: number;
  pureCount: number;
  coupledCount: number;
  boundaryCount: number;
  nx: number;
  slab: number;
  airLength: number;
  step: Uint32Array<ArrayBuffer>;
  coupledNodes: Uint8Array;
  exchangeH: Float32Array;
  exchangeCapacity: Float64Array;
  boundary: Uint32Array;
  cellFlags: Uint8Array;
  airCapacity: number;
}

export interface GpuAirSummary {
  airSum: number;
  airMax: number;
  gpuPlenumSum: number;
  hosePocketSum: number;
  stagnantHotCount: number;
  warmRise: readonly [number, number, number, number, number];
}

export interface ThermalRequest {
  coefficients: GpuThermalCoefficients;
  count: number;
  h: number;
  hBoard: number;
  air: Float32Array<ArrayBuffer>;
  nodes: Float64Array;
  ambientC: number;
  power: Float64Array;
  nodeCapacity: readonly number[];
  airConductance: Float64Array;
  solidLinks: readonly (readonly [nodeA: number, nodeB: number, conductance: number])[];
  roomLinks: readonly (readonly [node: number, conductance: number])[];
  chassisNode: number;
  tickCount?: number;
  uploadAir?: boolean;
  readbackAir?: boolean;
  cpuEstimateMs?: number;
}

export interface GpuThermalResult {
  exhaustW: number;
  surfaceLossW: number;
  airSummary?: GpuAirSummary;
  airSynced?: boolean;
}

export interface GpuThermalTickResult {
  exhaustW: number;
  surfaceLossW: number;
  airSummary?: GpuAirSummary;
  nodes?: Float32Array;
}

export interface GpuThermalBackend {
  readonly available: boolean;
  readonly waitMs?: number;
  advance(request: ThermalRequest): Promise<GpuThermalResult | undefined>;
  advanceMulti?(request: ThermalRequest): Promise<GpuThermalTickResult[] | undefined>;
  syncAir?(air: Float32Array<ArrayBuffer>, airLength: number): Promise<boolean>;
  dispose(): void;
}

export interface PackedThermalCoefficients {
  cells: Float32Array<ArrayBuffer>;
  airLinks: Float32Array<ArrayBuffer>;
  linkOffsets: Uint32Array<ArrayBuffer>;
}

export interface BatchedSlotInput {
  slotId: number;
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
  air?: Float32Array<ArrayBuffer>;
  nodeInitial: Float32Array<ArrayBuffer>;
  nodeSettings: Float32Array<ArrayBuffer>;
  coeffs?: {
    cells: Float32Array<ArrayBuffer>;
    airLinks: Float32Array<ArrayBuffer>;
  };
}

export interface BatchedSlotTickOutput {
  nodes: Float32Array<ArrayBuffer>;
  exhaustW: number;
  surfaceLossW: number;
  airSummary: GpuAirSummary;
}

export interface BatchedSlotOutput {
  ticks: BatchedSlotTickOutput[];
  air?: Float32Array<ArrayBuffer>;
}

export interface BatchedGpuSolverLike {
  readonly available: boolean;
  readonly slotCapacity: number;
  readonly ringCount: number;
  advanceBatch(batch: readonly BatchedSlotInput[]): Promise<BatchedSlotOutput[] | undefined>;
  syncSlotAir?(slotId: number, airLength: number): Promise<Float32Array<ArrayBuffer> | undefined>;
  resetSlot?(slotId: number): void;
  dispose(): void;
}

export function packThermalCoefficients(
  coefficients: GpuThermalCoefficients,
  chassis: number,
  nodeCount: number,
): PackedThermalCoefficients {
  const {
    fluidCount, pureCount, coupledCount, boundaryCount, step, coupledNodes,
    exchangeH, exchangeCapacity, boundary, cellFlags, airCapacity,
  } = coefficients;
  const stepF32 = new Float32Array(step.buffer, step.byteOffset, step.length);
  const boundaryFloats = new Float32Array(boundary.buffer, boundary.byteOffset, boundary.length);

  const wallByS = new Float32Array(MAX_AIR_LENGTH);
  const counts = new Uint32Array(nodeCount);
  counts[chassis] = boundaryCount;
  for (let i = 0; i < coupledCount; i++) {
    counts[coupledNodes[i]]++;
  }
  const linkOffsets = new Uint32Array(nodeCount + 1);
  for (let i = 0; i < counts.length; i++) linkOffsets[i + 1] = linkOffsets[i] + counts[i];
  const next = linkOffsets.slice(0, -1);
  const airLinks = new Float32Array(linkOffsets[nodeCount] * 3);
  const linkWords = new Uint32Array(airLinks.buffer);

  for (let i = 0; i < coupledCount; i++) {
    const offset = next[coupledNodes[i]]++ * 3;
    linkWords[offset] = step[(pureCount + i) * 8];
    airLinks[offset + 1] = exchangeCapacity[i];
  }
  for (let i = 0; i < boundaryCount; i++) {
    const offset = next[chassis]++ * 3;
    const base = i * 4;
    const cell = boundary[base];
    linkWords[offset] = cell;
    airLinks[offset + 1] = boundaryFloats[base + 1] * airCapacity;
    airLinks[offset + 2] = boundaryFloats[base + 2] * airCapacity;
    wallByS[cell] = boundaryFloats[base + 3];
  }

  const cells = new Float32Array(fluidCount * CELL_WORDS);
  const cellWords = new Uint32Array(cells.buffer);
  for (let i = 0; i < fluidCount; i++) {
    const so = i * 8;
    const co = i * CELL_WORDS;
    const s = step[so];
    cells[co] = stepF32[so + 1];
    cells[co + 1] = stepF32[so + 2];
    cells[co + 2] = stepF32[so + 3];
    cells[co + 3] = stepF32[so + 4];
    cells[co + 4] = stepF32[so + 5];
    cells[co + 5] = stepF32[so + 6];
    cells[co + 6] = stepF32[so + 7];
    cells[co + 7] = wallByS[s];
    cellWords[co + 8] = s;
    if (i >= pureCount) {
      const ci = i - pureCount;
      cellWords[co + 9] = coupledNodes[ci];
      cells[co + 10] = exchangeH[ci];
    } else {
      cellWords[co + 9] = 0;
      cells[co + 10] = 0;
    }
    cellWords[co + 11] = cellFlags[i] ?? 0;
  }

  return { cells, airLinks, linkOffsets };
}

export function packThermalNodes(
  request: ThermalRequest,
  linkOffsets: Uint32Array,
  nodeCount: number,
): { nodeInitial: Float32Array<ArrayBuffer>; nodeSettings: Float32Array<ArrayBuffer> } {
  const { h, nodes, power, ambientC } = request;
  const nodeInitial = new Float32Array(nodeCount);
  const nodeSettings = new Float32Array(nodeCount * NODE_WORDS);
  const nodeWords = new Uint32Array(nodeSettings.buffer);
  for (let i = 0; i < nodeCount; i++) {
    nodeInitial[i] = nodes[i] - ambientC;
    const offset = i * NODE_WORDS;
    nodeSettings[offset] = power[i];
    nodeSettings[offset + 2] = request.airConductance[i];
    nodeSettings[offset + 3] = h / request.nodeCapacity[i];
    nodeWords[offset + 4] = linkOffsets[i];
    nodeWords[offset + 5] = linkOffsets[i + 1];
  }
  for (const [node, conductance] of request.roomLinks) {
    nodeSettings[node * NODE_WORDS + 1] = conductance;
  }
  const solidCounts = new Uint8Array(nodeCount);
  const setSolidLink = (from: number, to: number, conductance: number) => {
    if (solidCounts[from] === MAX_SOLID_LINKS) throw new Error('Too many GPU thermal links for one node.');
    const index = from * NODE_WORDS + solidCounts[from]++;
    nodeWords[index + 6] = to;
    nodeSettings[index + 6 + MAX_SOLID_LINKS] = conductance;
  };
  for (const [a, b, conductance] of request.solidLinks) {
    setSolidLink(a, b, conductance);
    setSolidLink(b, a, conductance);
  }
  return { nodeInitial, nodeSettings };
}

function batchedThermalShader(nodeCount: number) {
  return /* wgsl */ `
struct StepParam {
  step: u32,
  tickIdx: u32,
  _pad0: u32,
  _pad1: u32,
}

struct SlotParam {
  @align(16) slotId: u32,
  fluidCount: u32,
  startParity: u32,
  countPerTick: u32,
  tickCount: u32,
  chassis: u32,
  nx: u32,
  slab: u32,
  hBoard: f32,
  _pad0: u32,
  _pad1: u32,
  _pad2: u32,
}

struct BatchParams {
  airGroups: u32,
  batchSize: u32,
  slotCapacity: u32,
  _pad0: u32,
  slots: array<SlotParam, ${MAX_BATCH_SLOTS}>,
}

struct Cell {
  v0: vec4<f32>,
  v1: vec4<f32>,
  s: u32,
  coupledNode: u32,
  coupledTransfer: f32,
  flags: u32,
}

struct AirLink {
  index: u32,
  conductance: f32,
  exhaust: f32,
}

struct Node {
  power: f32,
  roomConductance: f32,
  airConductance: f32,
  stepOverCapacity: f32,
  airStart: u32,
  airEnd: u32,
  solidNodes: array<u32, ${MAX_SOLID_LINKS}>,
  solidConductances: array<f32, ${MAX_SOLID_LINKS}>,
}

struct State {
  air: array<f32, ${MAX_AIR_LENGTH}>,
  nodes: array<f32, ${nodeCount}>,
  correction: array<f32, ${nodeCount}>,
  roomLoss: array<f32, ${nodeCount}>,
  exhaust: f32,
  substeps: u32,
  _pad: u32,
}

struct SlotSummary {
  nodes: array<f32, ${nodeCount}>,
  exhaustW: f32,
  surfaceLossW: f32,
  airSum: f32,
  airMax: f32,
  gpuPlenumSum: f32,
  hosePocketSum: f32,
  stagnantHotCount: u32,
  warmRise: array<f32, 5>,
  completedSubsteps: u32,
  finiteOk: u32,
  _pad0: u32,
  _pad1: u32,
  _pad2: u32,
  _pad3: u32,
  _pad4: u32,
  _pad5: u32,
  _pad6: u32,
}

@group(0) @binding(0) var<uniform> stepParam: StepParam;
@group(0) @binding(1) var<uniform> batch: BatchParams;
@group(0) @binding(2) var<storage, read> cells: array<Cell>;
@group(0) @binding(3) var<storage, read> airLinks: array<AirLink>;
@group(0) @binding(4) var<storage, read> nodes: array<Node>;
@group(0) @binding(5) var<storage, read_write> states: array<State>;
@group(0) @binding(6) var<storage, read_write> summaries: array<SlotSummary>;

var<workgroup> rates: array<vec2<f32>, ${WORKGROUP_SIZE}>;
var<workgroup> wgSumMax: array<vec4<f32>, ${WORKGROUP_SIZE}>;
var<workgroup> wgWarm0: array<vec4<f32>, ${WORKGROUP_SIZE}>;
var<workgroup> wgWarm1: array<vec2<u32>, ${WORKGROUP_SIZE}>;

fn isFiniteF32(v: f32) -> bool {
  return (bitcast<u32>(v) & 0x7f800000u) != 0x7f800000u;
}

@compute @workgroup_size(${WORKGROUP_SIZE})
fn advance(@builtin(workgroup_id) group: vec3<u32>, @builtin(local_invocation_index) lane: u32) {
  let batchIdx = group.y;
  let slot = batch.slots[batchIdx];
  if (stepParam.tickIdx >= slot.tickCount || stepParam.step >= slot.countPerTick) {
    return;
  }

  let tickBaseParity = (slot.startParity + stepParam.tickIdx * slot.countPerTick) & 1u;
  let priorIdx = ((tickBaseParity + stepParam.step) & 1u) * batch.slotCapacity + slot.slotId;
  let nextIdx = ((tickBaseParity + stepParam.step + 1u) & 1u) * batch.slotCapacity + slot.slotId;
  let slotCellBase = slot.slotId * ${MAX_GRID_TOTAL}u;
  let slotLinkBase = slot.slotId * ${2 * MAX_GRID_TOTAL}u;

  if (group.x < batch.airGroups) {
    let index = group.x * ${WORKGROUP_SIZE}u + lane;
    if (index < slot.fluidCount) {
      let cell = cells[slotCellBase + index];
      let s = cell.s;
      let temperature = states[priorIdx].air[s];
      let delta = cell.v0.y * states[priorIdx].air[s - 1u]
        + cell.v0.z * states[priorIdx].air[s + 1u]
        + cell.v0.w * states[priorIdx].air[s - slot.nx]
        + cell.v1.x * states[priorIdx].air[s + slot.nx]
        + cell.v1.y * states[priorIdx].air[s - slot.slab]
        + cell.v1.z * states[priorIdx].air[s + slot.slab]
        - cell.v0.x * temperature
        + slot.hBoard
        + cell.coupledTransfer * states[priorIdx].nodes[cell.coupledNode]
        + cell.v1.w * states[priorIdx].nodes[slot.chassis];
      states[nextIdx].air[s] = temperature + delta;
    }
  } else {
    let index = group.x - batch.airGroups;
    let node = nodes[batchIdx * ${nodeCount}u + index];
    var rate = vec2<f32>(0.0);
    for (var linkIndex = node.airStart + lane; linkIndex < node.airEnd; linkIndex += ${WORKGROUP_SIZE}u) {
      let link = airLinks[slotLinkBase + linkIndex];
      rate += vec2<f32>(link.conductance, link.exhaust) * states[priorIdx].air[link.index];
    }
    rates[lane] = rate;
    workgroupBarrier();
    for (var stride = ${WORKGROUP_SIZE / 2}u; stride > 0u; stride /= 2u) {
      if (lane < stride) {
        rates[lane] += rates[lane + stride];
      }
      workgroupBarrier();
    }
    if (lane == 0u) {
      let temperature = states[priorIdx].nodes[index];
      let roomLoss = temperature * node.roomConductance;
      var netRate = node.power + rates[0].x - roomLoss - temperature * node.airConductance;
      for (var link = 0u; link < ${MAX_SOLID_LINKS}u; link++) {
        netRate += (states[priorIdx].nodes[node.solidNodes[link]] - temperature) * node.solidConductances[link];
      }
      let prevCorr = select(states[priorIdx].correction[index], 0.0, stepParam.tickIdx == 0u && stepParam.step == 0u);
      let increment = netRate * node.stepOverCapacity - prevCorr;
      let nextTemperature = temperature + increment;
      states[nextIdx].nodes[index] = nextTemperature;
      states[nextIdx].correction[index] = (nextTemperature - temperature) - increment;
      let prevRoomLoss = select(states[priorIdx].roomLoss[index], 0.0, stepParam.step == 0u);
      states[nextIdx].roomLoss[index] = prevRoomLoss + roomLoss;
      if (index == slot.chassis) {
        let prevExhaust = select(states[priorIdx].exhaust, 0.0, stepParam.step == 0u);
        let prevSubsteps = select(states[priorIdx].substeps, 0u, stepParam.step == 0u);
        states[nextIdx].exhaust = prevExhaust + rates[0].y;
        states[nextIdx].substeps = prevSubsteps + 1u;
      }
    }
  }
}

@compute @workgroup_size(${WORKGROUP_SIZE})
fn summarize(@builtin(workgroup_id) group: vec3<u32>, @builtin(local_invocation_index) lane: u32) {
  let batchIdx = group.y;
  let slot = batch.slots[batchIdx];
  if (stepParam.tickIdx >= slot.tickCount) {
    return;
  }

  let finalSide = (slot.startParity + (stepParam.tickIdx + 1u) * slot.countPerTick) & 1u;
  let stateIdx = finalSide * batch.slotCapacity + slot.slotId;
  let slotCellBase = slot.slotId * ${MAX_GRID_TOTAL}u;

  var airSum: f32 = 0.0;
  var airMax: f32 = 0.0;
  var gpuPlenumSum: f32 = 0.0;
  var hosePocketSum: f32 = 0.0;
  var warm0: f32 = 0.0;
  var warm1: f32 = 0.0;
  var warm2: f32 = 0.0;
  var warm3: f32 = 0.0;
  var warm4: f32 = 0.0;
  var stagnantCount: u32 = 0u;
  var finiteOk: u32 = 1u;

  for (var i = lane; i < slot.fluidCount; i += ${WORKGROUP_SIZE}u) {
    let cell = cells[slotCellBase + i];
    let tempOffset = states[stateIdx].air[cell.s];
    if (!isFiniteF32(tempOffset)) {
      finiteOk = 0u;
    }
    airSum += tempOffset;
    airMax = max(airMax, tempOffset);
    let flags = cell.flags;
    if ((flags & 1u) != 0u && tempOffset >= 10.0) {
      stagnantCount += 1u;
    }
    if ((flags & 2u) != 0u) {
      gpuPlenumSum += tempOffset;
    }
    if ((flags & 4u) != 0u) {
      hosePocketSum += tempOffset;
    }
    let bucket = (flags >> 3u) & 7u;
    if (bucket != 0u) {
      let w = cell.coupledTransfer * tempOffset;
      if (bucket == 1u) { warm0 += w; }
      else if (bucket == 2u) { warm1 += w; }
      else if (bucket == 3u) { warm2 += w; }
      else if (bucket == 4u) { warm3 += w; }
      else if (bucket == 5u) { warm4 += w; }
    }
  }

  wgSumMax[lane] = vec4<f32>(airSum, airMax, gpuPlenumSum, hosePocketSum);
  wgWarm0[lane] = vec4<f32>(warm0, warm1, warm2, warm3);
  wgWarm1[lane] = vec2<u32>(bitcast<u32>(warm4), (stagnantCount << 1u) | finiteOk);
  workgroupBarrier();

  for (var stride = ${WORKGROUP_SIZE / 2}u; stride > 0u; stride /= 2u) {
    if (lane < stride) {
      let a = wgSumMax[lane];
      let b = wgSumMax[lane + stride];
      wgSumMax[lane] = vec4<f32>(a.x + b.x, max(a.y, b.y), a.z + b.z, a.w + b.w);
      wgWarm0[lane] += wgWarm0[lane + stride];
      let w1a = wgWarm1[lane];
      let w1b = wgWarm1[lane + stride];
      let sumW4 = bitcast<f32>(w1a.x) + bitcast<f32>(w1b.x);
      let stag = (w1a.y >> 1u) + (w1b.y >> 1u);
      let fin = (w1a.y & 1u) & (w1b.y & 1u);
      wgWarm1[lane] = vec2<u32>(bitcast<u32>(sumW4), (stag << 1u) | fin);
    }
    workgroupBarrier();
  }

  if (lane == 0u) {
    let outIdx = batchIdx * ${MAX_MULTI_TICKS}u + stepParam.tickIdx;
    var ok = wgWarm1[0].y & 1u;
    var totalRoomLoss: f32 = 0.0;
    for (var n = 0u; n < ${nodeCount}u; n++) {
      let nv = states[stateIdx].nodes[n];
      let rl = states[stateIdx].roomLoss[n];
      if (!isFiniteF32(nv) || !isFiniteF32(rl)) {
        ok = 0u;
      }
      summaries[outIdx].nodes[n] = nv;
      totalRoomLoss += rl;
    }
    let exh = states[stateIdx].exhaust;
    if (!isFiniteF32(exh)) {
      ok = 0u;
    }
    let invCount = 1.0 / f32(slot.countPerTick);
    summaries[outIdx].exhaustW = exh * invCount;
    summaries[outIdx].surfaceLossW = totalRoomLoss * invCount;
    summaries[outIdx].airSum = wgSumMax[0].x;
    summaries[outIdx].airMax = wgSumMax[0].y;
    summaries[outIdx].gpuPlenumSum = wgSumMax[0].z;
    summaries[outIdx].hosePocketSum = wgSumMax[0].w;
    summaries[outIdx].stagnantHotCount = wgWarm1[0].y >> 1u;
    summaries[outIdx].warmRise[0] = wgWarm0[0].x;
    summaries[outIdx].warmRise[1] = wgWarm0[0].y;
    summaries[outIdx].warmRise[2] = wgWarm0[0].z;
    summaries[outIdx].warmRise[3] = wgWarm0[0].w;
    summaries[outIdx].warmRise[4] = bitcast<f32>(wgWarm1[0].x);
    summaries[outIdx].completedSubsteps = states[stateIdx].substeps;
    summaries[outIdx].finiteOk = ok;
  }
}`;
}

function withTimeout<T>(operation: Promise<T>, waitMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('GPU thermal compute timed out.')), waitMs);
    operation.then(resolve, reject).finally(() => clearTimeout(timeout));
  });
}

interface RingBuffers {
  batchUniforms: GPUBuffer;
  nodes: GPUBuffer;
  summaries: GPUBuffer;
  summaryReadback: GPUBuffer;
  airReadback: GPUBuffer;
  group: GPUBindGroup;
  inFlight: boolean;
}

export class BatchedGpuThermalSolver implements BatchedGpuSolverLike {
  readonly ringCount = RING_COUNT;
  private active = true;
  private readonly stateWords: number;
  private readonly stateBytes: number;
  private readonly uniformAlign: number;
  private readonly stepIndexBuffer: GPUBuffer;
  private readonly cells: GPUBuffer;
  private readonly airLinks: GPUBuffer;
  private readonly states: GPUBuffer;
  private readonly rings: RingBuffers[];
  private readonly slotParity: Uint8Array;
  private readonly batchParamsWords = new Uint32Array(4 + MAX_BATCH_SLOTS * 12);
  private readonly batchParamsFloats = new Float32Array(this.batchParamsWords.buffer);
  private readonly stagingNodes: Float32Array<ArrayBuffer>;
  private readonly zeroAir: Float32Array<ArrayBuffer>;

  constructor(
    private readonly device: GPUDevice,
    private readonly advancePipeline: GPUComputePipeline,
    private readonly summaryPipeline: GPUComputePipeline,
    bindGroupLayout: GPUBindGroupLayout,
    private readonly nodeCount: number,
    readonly slotCapacity: number,
    private readonly onLost?: () => void,
  ) {
    this.stateWords = MAX_AIR_LENGTH + 3 * nodeCount + 3;
    this.stateBytes = this.stateWords * 4;
    this.uniformAlign = Math.max(16, device.limits.minUniformBufferOffsetAlignment || 256);
    this.slotParity = new Uint8Array(slotCapacity);
    this.stagingNodes = new Float32Array(slotCapacity * nodeCount * NODE_WORDS);
    this.zeroAir = new Float32Array(MAX_AIR_LENGTH);

    const { STORAGE, UNIFORM, COPY_DST, COPY_SRC, MAP_READ } = BUFFER_USAGE;
    const buffer = (size: number, usage: GPUBufferUsageFlags) => device.createBuffer({ size, usage });
    const storage = STORAGE | COPY_DST;

    const totalStepEntries = MAX_MULTI_TICKS * MAX_GPU_SUBSTEPS;
    this.stepIndexBuffer = buffer(totalStepEntries * this.uniformAlign, UNIFORM | COPY_DST);
    const stepData = new Uint32Array((totalStepEntries * this.uniformAlign) / 4);
    const strideWords = this.uniformAlign / 4;
    for (let t = 0; t < MAX_MULTI_TICKS; t++) {
      for (let s = 0; s < MAX_GPU_SUBSTEPS; s++) {
        const base = (t * MAX_GPU_SUBSTEPS + s) * strideWords;
        stepData[base] = s;
        stepData[base + 1] = t;
      }
    }
    device.queue.writeBuffer(this.stepIndexBuffer, 0, stepData);

    this.cells = buffer(slotCapacity * MAX_GRID_TOTAL * CELL_WORDS * 4, storage);
    this.airLinks = buffer(slotCapacity * 2 * MAX_GRID_TOTAL * 12, storage);
    this.states = buffer(2 * slotCapacity * this.stateBytes, storage | COPY_SRC);

    const ringNodesBytes = slotCapacity * nodeCount * NODE_WORDS * 4;
    const ringSummaryBytes = slotCapacity * MAX_MULTI_TICKS * SUMMARY_BYTES;
    const ringAirBytes = slotCapacity * MAX_AIR_LENGTH * 4;

    this.rings = Array.from({ length: RING_COUNT }, () => {
      const batchUniforms = buffer(this.batchParamsWords.byteLength, UNIFORM | COPY_DST);
      const nodes = buffer(ringNodesBytes, storage);
      const summaries = buffer(ringSummaryBytes, storage | COPY_SRC);
      const summaryReadback = buffer(ringSummaryBytes, MAP_READ | COPY_DST);
      const airReadback = buffer(ringAirBytes, MAP_READ | COPY_DST);
      const group = device.createBindGroup({
        layout: bindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: this.stepIndexBuffer, offset: 0, size: 16 } },
          { binding: 1, resource: { buffer: batchUniforms } },
          { binding: 2, resource: { buffer: this.cells } },
          { binding: 3, resource: { buffer: this.airLinks } },
          { binding: 4, resource: { buffer: nodes } },
          { binding: 5, resource: { buffer: this.states } },
          { binding: 6, resource: { buffer: summaries } },
        ],
      });
      return {
        batchUniforms,
        nodes,
        summaries,
        summaryReadback,
        airReadback,
        group,
        inFlight: false,
      };
    });

    void device.lost.then(() => this.dispose());
    device.addEventListener('uncapturederror', () => this.dispose());
  }

  get available() {
    return this.active;
  }

  resetSlot(slotId: number) {
    if (slotId >= 0 && slotId < this.slotCapacity) {
      this.slotParity[slotId] = 0;
    }
  }

  dispose() {
    if (!this.active) return;
    this.active = false;
    this.device.destroy();
    this.onLost?.();
  }

  async syncSlotAir(slotId: number, airLength: number): Promise<Float32Array<ArrayBuffer> | undefined> {
    if (!this.active || slotId < 0 || slotId >= this.slotCapacity || airLength <= 0 || airLength > MAX_AIR_LENGTH) {
      return undefined;
    }
    const ring = this.rings.find((r) => !r.inFlight);
    if (!ring) return undefined;
    ring.inFlight = true;
    try {
      const stateIdx = this.slotParity[slotId] * this.slotCapacity + slotId;
      const bytes = airLength * 4;
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(this.states, stateIdx * this.stateBytes, ring.airReadback, 0, bytes);
      this.device.queue.submit([encoder.finish()]);
      await withTimeout(ring.airReadback.mapAsync(MAP_READ, 0, bytes), COMPUTE_TIMEOUT_MS);
      try {
        const out = new Float32Array(airLength);
        out.set(new Float32Array(ring.airReadback.getMappedRange(0, bytes)));
        return out;
      } finally {
        try {
          ring.airReadback.unmap();
        } catch {
          // Ignore unmap errors.
        }
      }
    } catch {
      this.dispose();
      return undefined;
    } finally {
      ring.inFlight = false;
    }
  }

  async advanceBatch(batch: readonly BatchedSlotInput[]): Promise<BatchedSlotOutput[] | undefined> {
    if (!this.active || batch.length === 0 || batch.length > this.slotCapacity) return undefined;
    const ring = this.rings.find((r) => !r.inFlight);
    if (!ring) return undefined;
    ring.inFlight = true;

    try {
      const { device, nodeCount, stateBytes } = this;
      const { queue } = device;
      let maxAirGroups = 0;
      let maxCount = 0;
      let maxTicks = 0;
      let anyAirReadback = false;

      this.batchParamsWords.fill(0);
      let encoder = device.createCommandEncoder();

      for (let b = 0; b < batch.length; b++) {
        const item = batch[b];
        if (
          item.slotId < 0 ||
          item.slotId >= this.slotCapacity ||
          item.count < 1 ||
          item.count > MAX_GPU_SUBSTEPS ||
          item.tickCount < 1 ||
          item.tickCount > MAX_MULTI_TICKS
        ) {
          throw new Error('Invalid GPU batch slot parameters.');
        }
        const airGroups = Math.ceil(item.fluidCount / WORKGROUP_SIZE);
        if (airGroups > maxAirGroups) maxAirGroups = airGroups;
        if (item.count > maxCount) maxCount = item.count;
        if (item.tickCount > maxTicks) maxTicks = item.tickCount;
        if (item.readbackAir) anyAirReadback = true;

        const startParity = this.slotParity[item.slotId];
        const slotOffset = 4 + b * 12;
        this.batchParamsWords[slotOffset] = item.slotId;
        this.batchParamsWords[slotOffset + 1] = item.fluidCount;
        this.batchParamsWords[slotOffset + 2] = startParity;
        this.batchParamsWords[slotOffset + 3] = item.count;
        this.batchParamsWords[slotOffset + 4] = item.tickCount;
        this.batchParamsWords[slotOffset + 5] = item.chassisNode;
        this.batchParamsWords[slotOffset + 6] = item.nx;
        this.batchParamsWords[slotOffset + 7] = item.slab;
        this.batchParamsFloats[slotOffset + 8] = item.hBoard;

        if (item.coeffs) {
          const { cells, airLinks } = item.coeffs;
          if (cells.byteLength > 0) queue.writeBuffer(this.cells, item.slotId * MAX_GRID_TOTAL * CELL_WORDS * 4, cells);
          if (airLinks.byteLength > 0) queue.writeBuffer(this.airLinks, item.slotId * 2 * MAX_GRID_TOTAL * 12, airLinks);
        }

        this.stagingNodes.set(item.nodeSettings, b * nodeCount * NODE_WORDS);

        const priorStateIdx = startParity * this.slotCapacity + item.slotId;
        const priorByteOffset = priorStateIdx * stateBytes;
        if (item.uploadAir && item.air) {
          queue.writeBuffer(this.states, priorByteOffset, item.air);
          if (item.air.length < MAX_AIR_LENGTH) {
            queue.writeBuffer(
              this.states,
              priorByteOffset + item.air.byteLength,
              this.zeroAir,
              0,
              MAX_AIR_LENGTH - item.air.length,
            );
          }
          const oppStateIdx = (startParity ^ 1) * this.slotCapacity + item.slotId;
          encoder.clearBuffer(this.states, oppStateIdx * stateBytes, MAX_AIR_LENGTH * 4);
        }
        queue.writeBuffer(this.states, priorByteOffset + MAX_AIR_LENGTH * 4, item.nodeInitial);
      }

      this.batchParamsWords[0] = maxAirGroups;
      this.batchParamsWords[1] = batch.length;
      this.batchParamsWords[2] = this.slotCapacity;

      queue.writeBuffer(ring.batchUniforms, 0, this.batchParamsWords);
      queue.writeBuffer(ring.nodes, 0, this.stagingNodes, 0, batch.length * nodeCount * NODE_WORDS);

      let substepsSinceSync = 0;

      for (let t = 0; t < maxTicks; t++) {
        for (let sStart = 0; sStart < maxCount; sStart += MAX_SUBSTEPS_PER_SUBMIT) {
          const sEnd = Math.min(maxCount, sStart + MAX_SUBSTEPS_PER_SUBMIT);
          const pass = encoder.beginComputePass();
          pass.setPipeline(this.advancePipeline);
          for (let s = sStart; s < sEnd; s++) {
            pass.setBindGroup(0, ring.group, [(t * MAX_GPU_SUBSTEPS + s) * this.uniformAlign]);
            pass.dispatchWorkgroups(maxAirGroups + nodeCount, batch.length);
          }
          if (sEnd === maxCount) {
            pass.setPipeline(this.summaryPipeline);
            pass.setBindGroup(0, ring.group, [(t * MAX_GPU_SUBSTEPS) * this.uniformAlign]);
            pass.dispatchWorkgroups(1, batch.length);
          }
          pass.end();

          substepsSinceSync += sEnd - sStart;
          if (sEnd < maxCount || t + 1 < maxTicks) {
            queue.submit([encoder.finish()]);
            if (substepsSinceSync >= SUBSTEP_SYNC_INTERVAL) {
              substepsSinceSync = 0;
              await withTimeout(queue.onSubmittedWorkDone(), COMPUTE_TIMEOUT_MS);
              if (!this.active) return undefined;
            }
            encoder = device.createCommandEncoder();
          }
        }
      }

      const summaryCopyBytes = batch.length * MAX_MULTI_TICKS * SUMMARY_BYTES;
      encoder.copyBufferToBuffer(ring.summaries, 0, ring.summaryReadback, 0, summaryCopyBytes);

      const airReadbackOffsets = new Int32Array(batch.length).fill(-1);
      let airCopyBytes = 0;
      if (anyAirReadback) {
        for (let b = 0; b < batch.length; b++) {
          const item = batch[b];
          if (!item.readbackAir) continue;
          const finalParity = (this.slotParity[item.slotId] + item.tickCount * item.count) & 1;
          const finalStateIdx = finalParity * this.slotCapacity + item.slotId;
          const bytes = item.airLength * 4;
          airReadbackOffsets[b] = airCopyBytes;
          encoder.copyBufferToBuffer(this.states, finalStateIdx * stateBytes, ring.airReadback, airCopyBytes, bytes);
          airCopyBytes += bytes;
        }
      }

      queue.submit([encoder.finish()]);

      const mapPromises: Promise<void>[] = [
        withTimeout(ring.summaryReadback.mapAsync(MAP_READ, 0, summaryCopyBytes), COMPUTE_TIMEOUT_MS),
      ];
      if (anyAirReadback && airCopyBytes > 0) {
        mapPromises.push(withTimeout(ring.airReadback.mapAsync(MAP_READ, 0, airCopyBytes), COMPUTE_TIMEOUT_MS));
      }
      await Promise.all(mapPromises);

      try {
        const sumMapped = ring.summaryReadback.getMappedRange(0, summaryCopyBytes);
        const sumFloats = new Float32Array(sumMapped);
        const sumUints = new Uint32Array(sumMapped);
        const airMapped = anyAirReadback && airCopyBytes > 0 ? ring.airReadback.getMappedRange(0, airCopyBytes) : undefined;
        const airFloats = airMapped ? new Float32Array(airMapped) : undefined;

        const outputs: BatchedSlotOutput[] = new Array(batch.length);
        for (let b = 0; b < batch.length; b++) {
          const item = batch[b];
          const ticks: BatchedSlotTickOutput[] = new Array(item.tickCount);
          for (let t = 0; t < item.tickCount; t++) {
            const base = (b * MAX_MULTI_TICKS + t) * SUMMARY_WORDS;
            const completed = sumUints[base + 23];
            const finiteOk = sumUints[base + 24];
            if (!this.active || completed !== item.count || finiteOk !== 1) {
              throw new Error('GPU thermal compute did not produce a complete, finite result.');
            }
            const nodes = new Float32Array(nodeCount);
            nodes.set(sumFloats.subarray(base, base + nodeCount));
            ticks[t] = {
              nodes,
              exhaustW: sumFloats[base + 11],
              surfaceLossW: sumFloats[base + 12],
              airSummary: {
                airSum: sumFloats[base + 13],
                airMax: sumFloats[base + 14],
                gpuPlenumSum: sumFloats[base + 15],
                hosePocketSum: sumFloats[base + 16],
                stagnantHotCount: sumUints[base + 17],
                warmRise: [
                  sumFloats[base + 18],
                  sumFloats[base + 19],
                  sumFloats[base + 20],
                  sumFloats[base + 21],
                  sumFloats[base + 22],
                ],
              },
            };
          }

          let airOut: Float32Array<ArrayBuffer> | undefined;
          if (item.readbackAir && airFloats && airReadbackOffsets[b] >= 0) {
            const startWord = airReadbackOffsets[b] / 4;
            airOut = new Float32Array(item.airLength);
            airOut.set(airFloats.subarray(startWord, startWord + item.airLength));
          }

          this.slotParity[item.slotId] = (this.slotParity[item.slotId] + item.tickCount * item.count) & 1;
          outputs[b] = { ticks, ...(airOut ? { air: airOut } : {}) };
        }
        return outputs;
      } finally {
        try {
          ring.summaryReadback.unmap();
        } catch {
          // Ignore unmap errors.
        }
        if (anyAirReadback && airCopyBytes > 0) {
          try {
            ring.airReadback.unmap();
          } catch {
            // Ignore unmap errors.
          }
        }
      }
    } catch {
      this.dispose();
      return undefined;
    } finally {
      ring.inFlight = false;
    }
  }
}

export async function createBatchedGpuThermalSolver(
  maxSlots = MAX_BATCH_SLOTS,
  onLost?: () => void,
): Promise<BatchedGpuThermalSolver | undefined> {
  if (typeof navigator === 'undefined' || !navigator.gpu) return undefined;
  let device: GPUDevice | undefined;
  let abandoned = false;
  try {
    return await withTimeout(
      (async () => {
        const adapter =
          (await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })) ??
          (await navigator.gpu.requestAdapter());
        if (abandoned || !adapter?.info || adapter.info.isFallbackAdapter) return undefined;

        const maxStorage = adapter.limits?.maxStorageBufferBindingSize ?? 128 * 1024 * 1024;
        const maxBuffer = adapter.limits?.maxBufferSize ?? 256 * 1024 * 1024;
        const perSlotBytes = MAX_GRID_TOTAL * CELL_WORDS * 4;
        const limitSlots = Math.max(1, Math.floor(Math.min(maxStorage, maxBuffer) / perSlotBytes));
        const slotCapacity = Math.max(1, Math.min(MAX_GPU_SLOTS, MAX_BATCH_SLOTS, Math.floor(maxSlots), limitSlots));

        device = await adapter.requestDevice();
        if (abandoned) {
          device.destroy();
          return undefined;
        }
        const bindGroupLayout = device.createBindGroupLayout({
          entries: [
            { binding: 0, visibility: SHADER_STAGE_COMPUTE, buffer: { type: 'uniform', hasDynamicOffset: true } },
            { binding: 1, visibility: SHADER_STAGE_COMPUTE, buffer: { type: 'uniform' } },
            { binding: 2, visibility: SHADER_STAGE_COMPUTE, buffer: { type: 'read-only-storage' } },
            { binding: 3, visibility: SHADER_STAGE_COMPUTE, buffer: { type: 'read-only-storage' } },
            { binding: 4, visibility: SHADER_STAGE_COMPUTE, buffer: { type: 'read-only-storage' } },
            { binding: 5, visibility: SHADER_STAGE_COMPUTE, buffer: { type: 'storage' } },
            { binding: 6, visibility: SHADER_STAGE_COMPUTE, buffer: { type: 'storage' } },
          ],
        });
        const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] });
        const module = device.createShaderModule({ code: batchedThermalShader(THERMAL_NODE_COUNT) });
        const [advancePipeline, summaryPipeline] = await Promise.all([
          device.createComputePipelineAsync({ layout: pipelineLayout, compute: { module, entryPoint: 'advance' } }),
          device.createComputePipelineAsync({ layout: pipelineLayout, compute: { module, entryPoint: 'summarize' } }),
        ]);
        return abandoned
          ? undefined
          : new BatchedGpuThermalSolver(
              device,
              advancePipeline,
              summaryPipeline,
              bindGroupLayout,
              THERMAL_NODE_COUNT,
              slotCapacity,
              onLost,
            );
      })(),
      INIT_TIMEOUT_MS,
    );
  } catch {
    abandoned = true;
    device?.destroy();
    return undefined;
  }
}

export class GpuThermalSolver implements GpuThermalBackend {
  private lastCoefficients?: GpuThermalCoefficients;
  private linkOffsets?: Uint32Array<ArrayBuffer>;
  private totalWaitMs = 0;

  constructor(private readonly batched: BatchedGpuThermalSolver, private readonly nodeCount = THERMAL_NODE_COUNT) {}

  get available() {
    return this.batched.available;
  }

  get waitMs() {
    return this.totalWaitMs;
  }

  dispose() {
    this.batched.dispose();
  }

  async syncAir(air: Float32Array<ArrayBuffer>, airLength: number): Promise<boolean> {
    if (!this.available) return false;
    const t0 = performance.now();
    const out = await this.batched.syncSlotAir(0, airLength);
    this.totalWaitMs += performance.now() - t0;
    if (!out) return false;
    air.set(out);
    return true;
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

  async advanceMulti(request: ThermalRequest): Promise<GpuThermalTickResult[] | undefined> {
    const tickCount = request.tickCount ?? 1;
    if (!this.available || request.count < 1 || request.count > MAX_GPU_SUBSTEPS || tickCount < 1 || tickCount > MAX_MULTI_TICKS) {
      return undefined;
    }
    let coeffs: BatchedSlotInput['coeffs'];
    if (this.lastCoefficients !== request.coefficients || !this.linkOffsets) {
      const packed = packThermalCoefficients(request.coefficients, request.chassisNode, this.nodeCount);
      this.linkOffsets = packed.linkOffsets;
      this.lastCoefficients = request.coefficients;
      coeffs = { cells: packed.cells, airLinks: packed.airLinks };
    }
    const { nodeInitial, nodeSettings } = packThermalNodes(request, this.linkOffsets, this.nodeCount);
    const uploadAir = request.uploadAir !== false;
    const readbackAir = request.readbackAir !== false;
    const t0 = performance.now();
    const results = await this.batched.advanceBatch([
      {
        slotId: 0,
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
        ...(uploadAir ? { air: request.air.slice(0, request.coefficients.airLength) } : {}),
        nodeInitial,
        nodeSettings,
        coeffs,
      },
    ]);
    this.totalWaitMs += performance.now() - t0;
    if (!results || results.length !== 1) return undefined;
    const out = results[0];
    if (out.air) {
      request.air.set(out.air);
    }
    const lastTick = out.ticks[out.ticks.length - 1];
    for (let i = 0; i < this.nodeCount; i++) {
      request.nodes[i] = request.ambientC + lastTick.nodes[i];
    }
    return out.ticks.map((t) => ({
      exhaustW: t.exhaustW,
      surfaceLossW: t.surfaceLossW,
      airSummary: t.airSummary,
      nodes: t.nodes,
    }));
  }
}

export async function createGpuThermalSolver(): Promise<GpuThermalSolver | undefined> {
  const batched = await createBatchedGpuThermalSolver(1);
  return batched ? new GpuThermalSolver(batched, THERMAL_NODE_COUNT) : undefined;
}
