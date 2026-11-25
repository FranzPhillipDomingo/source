import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const [csvPath, logPath] = process.argv.slice(2);
assert.ok(csvPath && logPath, 'Usage: node summarize.mjs <csv> <status>');

const rows = readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  .map(line => line.split(',').map(field => field.replace(/^"|"$/g, '')));
const headers = rows.shift();
const samples = rows.map(fields => {
  assert.equal(fields.length, headers.length, 'Truncated live sample');
  return Object.fromEntries(headers.map((header, index) => [header, header === 'stage' ? fields[index] : Number(fields[index])]));
});
const status = readFileSync(logPath, 'utf8');

const fields = {
  temperature: ['cpu_c', 'gpu_edge_c', 'gpu_hotspot_c', 'gpu_vram_c', 'ssd_c', 'dimm1_c', 'dimm3_c'],
  speed: ['rad_rpm', 'top_rpm', 'bottom_rpm', 'pump_rpm', 'gpu_rpm'],
  duty: ['rad_pwm', 'top_pwm', 'bottom_pwm', 'pump_pwm'],
};

const average = (records, field) => records.reduce((sum, sample) => sum + sample[field], 0) / records.length;
const maximum = (records, field) => Math.max(...records.map(sample => sample[field]));
const minimum = (records, field) => Math.min(...records.map(sample => sample[field]));
const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;
const section = (label, run) => label.map(key => run[key]).join(' / ');

const stages = [...new Set(samples.map(s => s.stage))];
console.log('| Stage | Samples / span | Tail 30 s avg temps | Peak temps | Tail 30 s RPM | Tail 30 s PWM | Min case RPM |');
console.log('| --- | ---: | --- | --- | --- | --- | --- |');
for (const stage of stages) {
  const records = samples.filter(s => s.stage === stage);
  const last = records.at(-1).elapsed_s;
  const window = records.filter(s => s.elapsed_s >= last - 30);
  const span = round(last - records[0].elapsed_s);
  const avgT = Object.fromEntries(fields.temperature.map(k => [k, round(average(window, k))]));
  const peakT = Object.fromEntries(fields.temperature.map(k => [k, round(maximum(records, k))]));
  const avgR = Object.fromEntries(fields.speed.map(k => [k, round(average(window, k), 0)]));
  const avgD = Object.fromEntries(fields.duty.map(k => [k, round(average(window, k))]));
  const minR = ['rad_rpm', 'top_rpm', 'bottom_rpm'].map(k => Math.round(minimum(records, k))).join(' / ');
  const done = status.includes(`Completed ${stage} `) || !stage.match(/-(gpu|cpu|combined)$/) ? '' : ' (incomplete)';
  console.log(`| ${stage}${done} | ${records.length} / ${span} s | ${section(fields.temperature, avgT)} | ${section(fields.temperature, peakT)} | ${section(fields.speed, avgR)} | ${section(fields.duty, avgD)} | ${minR} |`);
}
