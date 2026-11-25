import { clamp } from '@/lib/caseGeometry';
import type { SliceMetric } from './airflowField';

type ColorStop = readonly [value: number, r: number, g: number, b: number];

export const FIELD_SCALES: Record<SliceMetric, readonly ColorStop[]> = {
  temp: [
    [15, 96, 116, 244],
    [20, 76, 163, 250],
    [25, 95, 216, 250],
    [30, 201, 245, 228],
    [35, 255, 226, 147],
    [45, 255, 148, 87],
    [60, 246, 77, 106],
  ],
  speed: [[0, 37, 115, 230], [1.75, 106, 218, 229], [3.5, 255, 240, 140]],
  pressure: [[-15, 49, 161, 246], [0, 123, 148, 162], [15, 255, 195, 60]],
};

export function sampleFieldColor(stops: readonly ColorStop[], value: number, rgb: Float32Array) {
  let index = 1;
  while (index < stops.length - 1 && value > stops[index][0]) index++;
  const low = stops[index - 1];
  const high = stops[index];
  const t = clamp((value - low[0]) / (high[0] - low[0]), 0, 1);
  for (let channel = 0; channel < 3; channel++) {
    rgb[channel] = low[channel + 1] + (high[channel + 1] - low[channel + 1]) * t;
  }
}

export function scaleCss(stops: readonly ColorStop[]) {
  const low = stops[0][0];
  const range = stops[stops.length - 1][0] - low;
  const colors = stops.map(([value, r, g, b]) => `rgb(${r}, ${g}, ${b}) ${((value - low) / range) * 100}%`);
  return `linear-gradient(90deg, ${colors.join(', ')})`;
}
