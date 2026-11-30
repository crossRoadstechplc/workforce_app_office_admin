/**
 * Runs work over `items` in chunks with bounded concurrency and per-item progress callbacks.
 * A chunk that throws is retried when `shouldRetry` allows (e.g. HTTP 429), then every item in it
 * is reported as failed; other chunks keep going. Cancellation stops chunks that have not started.
 */

export type ChunkOutcome<R> = { ok: true; value: R } | { ok: false; error: string };

export type BulkQueueOptions<T, R> = {
  chunkSize: number;
  concurrency: number;
  /** Must return one outcome per input item, in the same order. */
  run: (chunk: T[]) => Promise<ChunkOutcome<R>[]>;
  onStart?: (chunk: T[]) => void;
  onResult?: (item: T, outcome: ChunkOutcome<R>) => void;
  isCancelled?: () => boolean;
  retries?: number;
  retryDelayMs?: number;
  shouldRetry?: (error: unknown) => boolean;
  sleep?: (ms: number) => Promise<void>;
};

export type BulkQueueSummary = { succeeded: number; failed: number; skipped: number };

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export async function runBulkQueue<T, R>(items: T[], opts: BulkQueueOptions<T, R>): Promise<BulkQueueSummary> {
  const chunks = chunk(items, Math.max(1, opts.chunkSize));
  const sleep = opts.sleep ?? defaultSleep;
  const summary: BulkQueueSummary = { succeeded: 0, failed: 0, skipped: 0 };
  let next = 0;

  const report = (item: T, outcome: ChunkOutcome<R>) => {
    if (outcome.ok) summary.succeeded += 1;
    else summary.failed += 1;
    opts.onResult?.(item, outcome);
  };

  const runChunk = async (part: T[]) => {
    opts.onStart?.(part);
    for (let attempt = 0; ; attempt++) {
      try {
        const outcomes = await opts.run(part);
        part.forEach((item, i) => report(item, outcomes[i] ?? { ok: false, error: "No result returned" }));
        return;
      } catch (error) {
        const canRetry = attempt < (opts.retries ?? 2) && (opts.shouldRetry?.(error) ?? false) && !opts.isCancelled?.();
        if (canRetry) {
          await sleep((opts.retryDelayMs ?? 1500) * 2 ** attempt);
          continue;
        }
        const message = error instanceof Error ? error.message : "Request failed";
        part.forEach((item) => report(item, { ok: false, error: message }));
        return;
      }
    }
  };

  const worker = async () => {
    while (next < chunks.length) {
      if (opts.isCancelled?.()) return;
      const part = chunks[next++]!;
      await runChunk(part);
    }
  };

  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency, chunks.length)) }, worker));
  summary.skipped = items.length - summary.succeeded - summary.failed;
  return summary;
}
