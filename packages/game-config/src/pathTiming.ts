/**
 * How the tests time the search for paths. A pause of the machine makes one batch slow, and slow code
 * makes all of them slow: the quietest batch is measured, so the budgets judge the code alone.
 */

// `process` is not typed in this platform-neutral package, so the flag is read defensively.
const onCi = Boolean(
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.CI,
);

/** Milliseconds. The shared machines of CI take about ten times longer than the reference one. */
export const PATH_BUDGET = onCi ? { median: 10, p95: 20 } : { median: 5, p95: 5 };

export interface PathTimes {
  readonly median: number;
  readonly p95: number;
}

const BATCHES = 5;

function timeBatch(run: () => void, samples: number): PathTimes {
  const times = new Float64Array(samples);
  for (let index = 0; index < samples; index += 1) {
    const startedAt = performance.now();
    run();
    times[index] = performance.now() - startedAt;
  }
  times.sort();
  return { median: times[Math.floor(samples / 2)]!, p95: times[Math.floor(samples * 0.95)]! };
}

/** Times `run` in batches of `samples`, after a first one that only warms the compiler up. */
export function timePaths(run: () => void, samples: number): PathTimes {
  timeBatch(run, samples);
  const batches = Array.from({ length: BATCHES }, () => timeBatch(run, samples));
  return batches.reduce((best, batch) => (batch.p95 < best.p95 ? batch : best));
}
