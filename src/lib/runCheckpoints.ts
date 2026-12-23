import type { BenchmarkRequest } from '@/lib/physics/benchmark';
import type { BenchmarkProgressCheckpoint } from '@/lib/physics/benchmarkQueue';
import type { AutoTuneResumeStep, AutoTuneSavedCheckpoint } from '@/lib/physics/autoTuneQueue';

export type { BenchmarkProgressCheckpoint, AutoTuneResumeStep, AutoTuneSavedCheckpoint };

export type RunCheckpointKind = 'benchmark' | 'autotune';

export interface BenchmarkSavedCheckpoint {
  version: 1;
  savedAt: string;
  request: BenchmarkRequest;
  progress: BenchmarkProgressCheckpoint;
}

const generations: Record<RunCheckpointKind, number> = {
  benchmark: 0,
  autotune: 0,
};

const pendingPayloads: Record<RunCheckpointKind, { gen: number; payload: unknown } | null> = {
  benchmark: null,
  autotune: null,
};

const pendingClear: Record<RunCheckpointKind, boolean> = {
  benchmark: false,
  autotune: false,
};

const activeFlush: Record<RunCheckpointKind, Promise<void> | null> = {
  benchmark: null,
  autotune: null,
};

function flush(kind: RunCheckpointKind): Promise<void> {
  if (activeFlush[kind]) return activeFlush[kind]!;
  activeFlush[kind] = (async () => {
    try {
      while (pendingClear[kind] || pendingPayloads[kind] !== null) {
        if (pendingClear[kind]) {
          pendingClear[kind] = false;
          try {
            await fetch(`/api/run-checkpoints?kind=${kind}`, { method: 'DELETE' });
          } catch {
            // Ignore transient delete errors.
          }
        } else if (pendingPayloads[kind] !== null) {
          const entry = pendingPayloads[kind]!;
          pendingPayloads[kind] = null;
          if (entry.gen !== generations[kind]) continue;
          try {
            await fetch(`/api/run-checkpoints?kind=${kind}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(entry.payload),
            });
          } catch {
            // Ignore transient network errors; next checkpoint will retry.
          }
        }
      }
    } finally {
      activeFlush[kind] = null;
    }
  })();
  return activeFlush[kind]!;
}

export async function loadRunCheckpoint(kind: 'benchmark'): Promise<BenchmarkSavedCheckpoint | null>;
export async function loadRunCheckpoint(kind: 'autotune'): Promise<AutoTuneSavedCheckpoint | null>;
export async function loadRunCheckpoint(kind: RunCheckpointKind): Promise<BenchmarkSavedCheckpoint | AutoTuneSavedCheckpoint | null> {
  if (activeFlush[kind]) {
    await activeFlush[kind];
  }
  try {
    const res = await fetch(`/api/run-checkpoints?kind=${kind}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { checkpoint?: BenchmarkSavedCheckpoint | AutoTuneSavedCheckpoint | null };
    return data.checkpoint ?? null;
  } catch {
    return null;
  }
}

export function saveRunCheckpoint(kind: 'benchmark', payload: BenchmarkSavedCheckpoint): void;
export function saveRunCheckpoint(kind: 'autotune', payload: AutoTuneSavedCheckpoint): void;
export function saveRunCheckpoint(kind: RunCheckpointKind, payload: BenchmarkSavedCheckpoint | AutoTuneSavedCheckpoint): void {
  pendingPayloads[kind] = { gen: generations[kind], payload };
  void flush(kind);
}

export function clearRunCheckpoint(kind: RunCheckpointKind): Promise<void> {
  generations[kind] += 1;
  pendingPayloads[kind] = null;
  pendingClear[kind] = true;
  return flush(kind);
}

export function formatCheckpointAge(savedAt: string): string {
  const ms = Date.now() - new Date(savedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return 'just now';
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}
