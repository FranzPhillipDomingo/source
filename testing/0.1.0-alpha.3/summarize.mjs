import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const [csvPath, logPath] = process.argv.slice(2);
assert.ok(csvPath && logPath, 'Usage: node summarize.mjs comparison.csv comparison-status.txt');

// The live runner writes a quoted numeric CSV with fixed English headers.
const rows = readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  .map(line => line.split(',').map(field => field.replace(/^"|"$/g, '')));
const headers = rows.shift();
const samples = rows.map(fields => {
  assert.equal(fields.length, headers.length, 'Truncated live sample');
  return Object.fromEntries(headers.map((header, index) => [header, header === 'stage' ? fields[index] : Number(fields[index])]));
});
const status = readFileSync(logPath, 'utf8');
const isCompleted = name => status.includes(`Completed ${name} `);

const fields = {
  temperature: ['cpu_c', 'gpu_edge_c', 'gpu_hotspot_c', 'gpu_vram_c', 'ssd_c', 'dimm1_c', 'dimm3_c'],
  speed: ['rad_rpm', 'top_rpm', 'bottom_rpm', 'pump_rpm', 'gpu_rpm'],
  duty: ['rad_pwm', 'top_pwm', 'bottom_pwm', 'pump_pwm'],
};

const average = (records, field) => records.reduce((sum, sample) => sum + sample[field], 0) / records.length;
const maximum = (records, field) => Math.max(...records.map(sample => sample[field]));
const section = (label, run) => label.map(key => run[key]).join(' / ');
const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;
const signed = value => value > 0 ? `+${value}` : String(value);

function getWindow(stage) {
  const records = samples.filter(sample => sample.stage === stage);
  if (records.length === 0) return null;
  const last = records.at(-1).elapsed_s;
  const window = records.filter(sample => sample.elapsed_s >= last - 30);
  const elapsed = last - records[0].elapsed_s;
  const result = {
    complete: isCompleted(stage),
    seconds: round(elapsed),
    count: records.length,
    temperature: Object.fromEntries(fields.temperature.map(key => [key, round(average(window, key))])),
    peak: Object.fromEntries(fields.temperature.map(key => [key, round(maximum(records, key))])),
    speed: Object.fromEntries(fields.speed.map(key => [key, round(average(window, key), 0)])),
    duty: Object.fromEntries(fields.duty.map(key => [key, round(average(window, key))])),
  };
  return result;
}

console.log('| Stage | Samples / span | Last 30 s temperatures | Full-stage peaks | Last 30 s RPM | Last 30 s PWM |');
console.log('| --- | ---: | --- | --- | --- | --- |');
const kinds = ['gpu', 'cpu', 'combined'];
const stages = ['baseline-idle', 'candidate-gpu-cooldown',
  ...kinds.flatMap(kind => [`baseline-${kind}`, `candidate-${kind}`])];
for (const stage of stages) {
  const run = getWindow(stage);
  if (!run) continue;
  const label = stage === 'candidate-gpu-cooldown' ? 'candidate-idle before first load' :
    run.complete || stage === 'baseline-idle' ? stage : `${stage} (incomplete)`;
  console.log(`| ${label} | ${run.count} / ${run.seconds} s | ${section(fields.temperature, run.temperature)} | ${section(fields.temperature, run.peak)} | ${section(fields.speed, run.speed)} | ${section(fields.duty, run.duty)} |`);
}
console.log('\nComplete paired differences, candidate minus main.json');
for (const kind of kinds) {
  const baseline = getWindow(`baseline-${kind}`);
  const candidate = getWindow(`candidate-${kind}`);
  if (!baseline?.complete || !candidate?.complete) continue;
  const differences = type => fields[type].map(key => signed(round(candidate[type][key] - baseline[type][key]))).join(' / ');
  console.log(`${kind.toUpperCase()} · °C ${differences('temperature')} · RPM ${differences('speed')} · PWM ${differences('duty')}`);
}
