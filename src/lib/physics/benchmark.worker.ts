/// <reference lib="webworker" />

import { registerProfiles } from '@/lib/fanProfiles';
import { runBenchmark, type BenchmarkMessage, type BenchmarkRequest } from './benchmark';

const worker = self as unknown as DedicatedWorkerGlobalScope;
function send(message: BenchmarkMessage) {
  worker.postMessage(message);
}

worker.onmessage = ({ data }: MessageEvent<BenchmarkRequest>) => {
  try {
    if (data.customProfiles?.length) registerProfiles(data.customProfiles);
    const results = runBenchmark(data, (progress) => send({ kind: 'progress', ...progress }));
    send({ kind: 'complete', results });
  } catch (error) {
    send({ kind: 'error', message: error instanceof Error ? error.message : 'Benchmark stopped.' });
  }
};
