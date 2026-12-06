import { MAX_GRID_SLAB, MAX_GRID_TOTAL } from './airflowField';
import { THERMAL_NODE_COUNT } from './thermalModel';

const MAX_AIR_LENGTH = MAX_GRID_TOTAL + 2 * MAX_GRID_SLAB;
const WORKGROUP_SIZE = 128;
const MAX_SOLID_LINKS = 3;
const NODE_WORDS = 6 + 2 * MAX_SOLID_LINKS;
const INIT_TIMEOUT_MS = 2500;
const COMPUTE_TIMEOUT_MS = 500;
// Bound the work in a single submission, including unusually stiff thermal states.
const MAX_GPU_SUBSTEPS = 256;
// The TypeScript DOM library exposes the flag types but omits these enums.
const BUFFER_USAGE = { MAP_READ: 0x0001, COPY_SRC: 0x0004, COPY_DST: 0x0008, UNIFORM: 0x0040, STORAGE: 0x0080 };
const MAP_READ = 0x0001;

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
  airCapacity: number;
}

interface ThermalRequest {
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
}

export interface GpuThermalResult {
  exhaustW: number;
  surfaceLossW: number;
}

// Each dispatch advances both the grid and the solid network from the same
// state. Separate workgroups reduce air-to-solid heat exchange for each node.
function thermalShader(nodeCount: number) {
  return /* wgsl */ `
struct Params {
  fluidCount: u32,
  pureCount: u32,
  airGroups: u32,
  chassis: u32,
  hBoard: f32,
  nx: u32,
  slab: u32,
}

struct Cell {
  index: u32,
  decay: f32,
  incoming: array<f32, 6>,
}

struct Exchange {
  node: u32,
  transfer: f32,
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
}

@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> cells: array<Cell>;
@group(0) @binding(2) var<storage, read> exchange: array<Exchange>;
@group(0) @binding(3) var<storage, read> wall: array<f32>;
@group(0) @binding(4) var<storage, read> airLinks: array<AirLink>;
@group(0) @binding(5) var<storage, read> nodes: array<Node>;
@group(0) @binding(6) var<storage, read> prior: State;
@group(0) @binding(7) var<storage, read_write> updated: State;
var<workgroup> rates: array<vec2<f32>, ${WORKGROUP_SIZE}>;

@compute @workgroup_size(${WORKGROUP_SIZE})
fn advance(@builtin(workgroup_id) group: vec3<u32>, @builtin(local_invocation_index) lane: u32) {
  if (group.x < params.airGroups) {
    let index = group.x * ${WORKGROUP_SIZE}u + lane;
    if (index < params.fluidCount) {
      let cell = cells[index];
      let s = cell.index;
      let temperature = prior.air[s];
      var delta = cell.incoming[0] * prior.air[s - 1u] + cell.incoming[1] * prior.air[s + 1u]
        + cell.incoming[2] * prior.air[s - params.nx] + cell.incoming[3] * prior.air[s + params.nx]
        + cell.incoming[4] * prior.air[s - params.slab] + cell.incoming[5] * prior.air[s + params.slab]
        - cell.decay * temperature + params.hBoard;
      if (index >= params.pureCount) {
        let coupled = exchange[index - params.pureCount];
        delta += coupled.transfer * prior.nodes[coupled.node];
      }
      updated.air[s] = temperature + delta + wall[s] * prior.nodes[params.chassis];
    }
  } else {
    let index = group.x - params.airGroups;
    let node = nodes[index];
    var rate = vec2<f32>(0.0);
    for (var linkIndex = node.airStart + lane; linkIndex < node.airEnd; linkIndex += ${WORKGROUP_SIZE}u) {
      let link = airLinks[linkIndex];
      rate += vec2<f32>(link.conductance, link.exhaust) * prior.air[link.index];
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
      let temperature = prior.nodes[index];
      let roomLoss = temperature * node.roomConductance;
      var netRate = node.power + rates[0].x - roomLoss - temperature * node.airConductance;
      for (var link = 0u; link < ${MAX_SOLID_LINKS}u; link++) {
        netRate += (prior.nodes[node.solidNodes[link]] - temperature) * node.solidConductances[link];
      }
      // Keep small increments from disappearing when added to a warm node.
      let increment = netRate * node.stepOverCapacity - prior.correction[index];
      let nextTemperature = temperature + increment;
      updated.nodes[index] = nextTemperature;
      updated.correction[index] = (nextTemperature - temperature) - increment;
      updated.roomLoss[index] = prior.roomLoss[index] + roomLoss;
      if (index == params.chassis) {
        updated.exhaust = prior.exhaust + rates[0].y;
        updated.substeps = prior.substeps + 1u;
      }
    }
  }
}`;
}

function withTimeout<T>(operation: Promise<T>, waitMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('GPU thermal compute timed out.')), waitMs);
    operation.then(resolve, reject).finally(() => clearTimeout(timeout));
  });
}

export class GpuThermalSolver {
  private active = true;
  private coefficients?: GpuThermalCoefficients;
  private readonly linkOffsets: Uint32Array<ArrayBuffer>;
  private readonly initialState: Float32Array<ArrayBuffer>;
  private readonly nodeSettings: Float32Array<ArrayBuffer>;
  private readonly nodeWords: Uint32Array<ArrayBuffer>;
  private readonly params = new Uint32Array(8);
  private readonly paramFloats = new Float32Array(this.params.buffer);
  private readonly group: [GPUBindGroup, GPUBindGroup];
  private readonly state: [GPUBuffer, GPUBuffer];
  private readonly uniforms: GPUBuffer;
  private readonly cells: GPUBuffer;
  private readonly exchange: GPUBuffer;
  private readonly wall: GPUBuffer;
  private readonly airLinks: GPUBuffer;
  private readonly nodes: GPUBuffer;
  private readonly readback: GPUBuffer;

  constructor(private readonly device: GPUDevice, private readonly pipeline: GPUComputePipeline, private readonly nodeCount: number) {
    this.linkOffsets = new Uint32Array(nodeCount + 1);
    this.initialState = new Float32Array(MAX_AIR_LENGTH + 3 * nodeCount + 2);
    this.nodeSettings = new Float32Array(nodeCount * NODE_WORDS);
    this.nodeWords = new Uint32Array(this.nodeSettings.buffer);
    const { STORAGE, UNIFORM, COPY_DST, COPY_SRC, MAP_READ } = BUFFER_USAGE;
    const buffer = (size: number, usage: GPUBufferUsageFlags) => device.createBuffer({ size, usage });
    const storage = STORAGE | COPY_DST;
    this.uniforms = buffer(this.params.byteLength, UNIFORM | COPY_DST);
    this.cells = buffer(MAX_GRID_TOTAL * 32, storage);
    this.exchange = buffer(MAX_GRID_TOTAL * 8, storage);
    this.wall = buffer(MAX_AIR_LENGTH * 4, storage);
    this.airLinks = buffer(2 * MAX_GRID_TOTAL * 12, storage);
    this.nodes = buffer(this.nodeSettings.byteLength, storage);
    const stateBytes = this.initialState.byteLength;
    this.state = [buffer(stateBytes, storage | COPY_SRC), buffer(stateBytes, storage | COPY_SRC)];
    this.readback = buffer(stateBytes, MAP_READ | COPY_DST);
    const group = (source: GPUBuffer, target: GPUBuffer) => device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [this.uniforms, this.cells, this.exchange, this.wall, this.airLinks, this.nodes, source, target]
        .map((resource, binding) => ({ binding, resource: { buffer: resource } })),
    });
    this.group = [group(this.state[0], this.state[1]), group(this.state[1], this.state[0])];
    void device.lost.then(() => this.dispose());
    device.addEventListener('uncapturederror', () => this.dispose());
  }

  get available() { return this.active; }

  dispose() {
    if (!this.active) return;
    this.active = false;
    this.device.destroy();
  }

  private uploadCoefficients(coefficients: GpuThermalCoefficients, chassis: number) {
    const {
      fluidCount, pureCount, coupledCount, boundaryCount, step, coupledNodes,
      exchangeH, exchangeCapacity, boundary, airCapacity,
    } = coefficients;
    const queue = this.device.queue;
    const exchange = new Float32Array(coupledCount * 2);
    const exchangeWords = new Uint32Array(exchange.buffer);
    const wall = new Float32Array(MAX_AIR_LENGTH);
    const boundaryFloats = new Float32Array(boundary.buffer, boundary.byteOffset, boundary.length);
    const counts = new Uint32Array(this.nodeCount);
    counts[chassis] = boundaryCount;
    for (let i = 0; i < coupledCount; i++) {
      const node = coupledNodes[i];
      exchangeWords[i * 2] = node;
      exchange[i * 2 + 1] = exchangeH[i];
      counts[node]++;
    }
    const offsets = this.linkOffsets;
    for (let i = 0; i < counts.length; i++) offsets[i + 1] = offsets[i] + counts[i];
    const next = offsets.slice(0, -1);
    const links = new Float32Array(offsets[this.nodeCount] * 3);
    const linkWords = new Uint32Array(links.buffer);
    for (let i = 0; i < coupledCount; i++) {
      const offset = next[coupledNodes[i]]++ * 3;
      linkWords[offset] = step[(pureCount + i) * 8];
      links[offset + 1] = exchangeCapacity[i];
    }
    for (let i = 0; i < boundaryCount; i++) {
      const offset = next[chassis]++ * 3;
      const base = i * 4;
      const cell = boundary[base];
      linkWords[offset] = cell;
      links[offset + 1] = boundaryFloats[base + 1] * airCapacity;
      links[offset + 2] = boundaryFloats[base + 2] * airCapacity;
      wall[cell] = boundaryFloats[base + 3];
    }
    queue.writeBuffer(this.cells, 0, step, 0, fluidCount * 8);
    queue.writeBuffer(this.exchange, 0, exchange);
    queue.writeBuffer(this.wall, 0, wall);
    queue.writeBuffer(this.airLinks, 0, links);
    this.coefficients = coefficients;
  }

  async advance(request: ThermalRequest): Promise<GpuThermalResult | undefined> {
    if (!this.active || request.count > MAX_GPU_SUBSTEPS) return undefined;
    try {
      const { device, nodeCount, initialState, nodeSettings, nodeWords, params } = this;
      const { coefficients, count, h, hBoard, nodes, power, ambientC, air, chassisNode } = request;
      const airGroups = Math.ceil(coefficients.fluidCount / WORKGROUP_SIZE);
      params.set([coefficients.fluidCount, coefficients.pureCount, airGroups, chassisNode]);
      this.paramFloats[4] = hBoard;
      params[5] = coefficients.nx;
      params[6] = coefficients.slab;
      if (this.coefficients !== coefficients) this.uploadCoefficients(coefficients, chassisNode);

      initialState.set(air);
      initialState.fill(0, air.length, MAX_AIR_LENGTH);
      initialState.fill(0, MAX_AIR_LENGTH + nodeCount);
      nodeSettings.fill(0);
      for (let i = 0; i < nodeCount; i++) {
        initialState[MAX_AIR_LENGTH + i] = nodes[i] - ambientC;
        const offset = i * NODE_WORDS;
        nodeSettings[offset] = power[i];
        nodeSettings[offset + 2] = request.airConductance[i];
        nodeSettings[offset + 3] = h / request.nodeCapacity[i];
        nodeWords[offset + 4] = this.linkOffsets[i];
        nodeWords[offset + 5] = this.linkOffsets[i + 1];
      }
      for (const [node, conductance] of request.roomLinks) nodeSettings[node * NODE_WORDS + 1] = conductance;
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

      const { queue } = device;
      queue.writeBuffer(this.uniforms, 0, params);
      queue.writeBuffer(this.nodes, 0, nodeSettings);
      queue.writeBuffer(this.state[0], 0, initialState);
      const encoder = device.createCommandEncoder();
      encoder.clearBuffer(this.state[1]);
      const pass = encoder.beginComputePass();
      pass.setPipeline(this.pipeline);
      for (let step = 0; step < count; step++) {
        pass.setBindGroup(0, this.group[step % 2]);
        pass.dispatchWorkgroups(airGroups + nodeCount);
      }
      pass.end();
      encoder.copyBufferToBuffer(this.state[count % 2], 0, this.readback, 0, initialState.byteLength);
      queue.submit([encoder.finish()]);
      await withTimeout(this.readback.mapAsync(MAP_READ), COMPUTE_TIMEOUT_MS);
      try {
        const mapped = this.readback.getMappedRange();
        const result = new Float32Array(mapped);
        const completed = new Uint32Array(mapped)[result.length - 1];
        if (!this.active || completed !== count || !result.subarray(0, -1).every(Number.isFinite)) {
          throw new Error('GPU thermal compute did not produce a complete, finite result.');
        }
        air.set(result.subarray(0, air.length));
        for (let i = 0; i < nodeCount; i++) nodes[i] = ambientC + result[MAX_AIR_LENGTH + i];
        let roomLoss = 0;
        for (let i = 0; i < nodeCount; i++) roomLoss += result[MAX_AIR_LENGTH + 2 * nodeCount + i];
        return { exhaustW: result[result.length - 2] / count, surfaceLossW: roomLoss / count };
      } finally {
        this.readback.unmap();
      }
    } catch {
      this.dispose();
      return undefined;
    }
  }
}

export async function createGpuThermalSolver(): Promise<GpuThermalSolver | undefined> {
  if (typeof navigator === 'undefined' || !navigator.gpu) return undefined;
  let device: GPUDevice | undefined;
  let abandoned = false;
  try {
    return await withTimeout((async () => {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'low-power' });
      if (abandoned || !adapter?.info || adapter.info.isFallbackAdapter) return undefined;
      device = await adapter.requestDevice();
      if (abandoned) {
        device.destroy();
        return undefined;
      }
      const module = device.createShaderModule({ code: thermalShader(THERMAL_NODE_COUNT) });
      const pipeline = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'advance' } });
      return abandoned ? undefined : new GpuThermalSolver(device, pipeline, THERMAL_NODE_COUNT);
    })(), INIT_TIMEOUT_MS);
  } catch {
    abandoned = true;
    device?.destroy();
    return undefined;
  }
}
