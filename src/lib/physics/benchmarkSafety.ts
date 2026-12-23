const CHECK_INTERVAL_MS = 200;
const PRESSURE_PREFLIGHT_MS = 1_400;
const SERIOUS_PRESSURE_MS = 2_500;

export type SafetyPressureLevel = 'normal' | 'elevated' | 'high';

type PressureSource = 'cpu' | 'thermals';
type PressureState = 'nominal' | 'fair' | 'serious' | 'critical';
type PressureReading = { source: PressureSource; state: PressureState };

interface BenchmarkPressureObserver {
  observe(source: PressureSource, options: { sampleInterval: number }): Promise<void>;
  disconnect(): void;
}

type PressureObserverConstructor = {
  new (callback: (records: PressureReading[]) => void): BenchmarkPressureObserver;
  knownSources?: readonly string[];
};

export function monitorBenchmarkSafety(
  onReady: () => void,
  onUnsafe: (message: string) => void,
  onPressureChange?: (level: SafetyPressureLevel) => void,
) {
  const PressureObserver = (globalThis as { PressureObserver?: PressureObserverConstructor }).PressureObserver;
  const sources = (['cpu', 'thermals'] as const).filter((source) =>
    PressureObserver && (PressureObserver.knownSources?.includes(source) ?? source === 'cpu'));
  const seriousSince = new Map<PressureSource, number>();
  const fairSources = new Set<PressureSource>();
  const page = globalThis.document;
  let started = performance.now();
  let checking = true;
  let stalls = 0;
  let cleanTicks = 0;
  let pressureLevel: SafetyPressureLevel = 'normal';
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let observer: BenchmarkPressureObserver | undefined;

  function setPressureLevel(next: SafetyPressureLevel) {
    if (next === pressureLevel) return;
    pressureLevel = next;
    onPressureChange?.(next);
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    page?.removeEventListener('visibilitychange', resetCheck);
    observer?.disconnect();
  }

  function unsafe(message: string) {
    stop();
    onUnsafe(message);
  }

  function pressureMessage(source: PressureSource) {
    const resource = source === 'cpu' ? 'CPU' : 'system thermal';
    return `The browser reported high ${resource} pressure.`;
  }

  if (PressureObserver && sources.length) {
    try {
      observer = new PressureObserver((records) => {
        if (stopped) return;
        for (const { source, state } of records) {
          if (state === 'critical' || (checking && state === 'serious')) {
            unsafe(pressureMessage(source));
            return;
          }
          if (state === 'serious') {
            fairSources.delete(source);
            if (!seriousSince.has(source)) seriousSince.set(source, performance.now());
            if (!checking && !page?.hidden) {
              cleanTicks = 0;
              setPressureLevel('high');
            }
          } else if (state === 'fair') {
            seriousSince.delete(source);
            fairSources.add(source);
            if (!checking && !page?.hidden && pressureLevel === 'normal') {
              cleanTicks = 0;
              setPressureLevel('elevated');
            }
          } else {
            seriousSince.delete(source);
            fairSources.delete(source);
          }
        }
      });
      for (const source of sources) void observer.observe(source, { sampleInterval: 1_000 }).catch(() => {});
    } catch {
      // Pressure observation can be blocked by browser or site policy.
    }
  }

  function scheduleCheck() {
    const expected = performance.now() + CHECK_INTERVAL_MS;
    timer = setTimeout(() => {
      const now = performance.now();
      const delay = now - expected;
      const visible = !page?.hidden;
      stalls = visible && delay >= 150 ? stalls + 1 : 0;
      if (visible && ((checking && stalls > 0) || stalls >= 2 || delay >= 650)) {
        unsafe('The browser stopped responding promptly.');
        return;
      }
      for (const [source, since] of seriousSince) {
        if (now - since >= SERIOUS_PRESSURE_MS) {
          unsafe(pressureMessage(source));
          return;
        }
      }
      if (visible && checking && (!observer || now - started >= PRESSURE_PREFLIGHT_MS)) {
        checking = false;
        onReady();
      }
      if (visible && !checking) {
        if (stalls >= 1 || seriousSince.size > 0) {
          cleanTicks = 0;
          setPressureLevel('high');
        } else if (delay >= 80 || fairSources.size > 0) {
          cleanTicks = 0;
          setPressureLevel('elevated');
        } else if (delay < 50 && seriousSince.size === 0 && fairSources.size === 0) {
          cleanTicks++;
          if (cleanTicks >= 3) setPressureLevel('normal');
        }
      }
      if (!stopped) scheduleCheck();
    }, CHECK_INTERVAL_MS);
  }

  function resetCheck() {
    clearTimeout(timer);
    stalls = 0;
    started = performance.now();
    scheduleCheck();
  }

  page?.addEventListener('visibilitychange', resetCheck);
  scheduleCheck();
  return stop;
}
