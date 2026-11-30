import { describe, expect, it } from "vitest";
import { runBulkQueue, type ChunkOutcome } from "@/lib/reports/run-bulk-queue";
import { presetRange, rangeError } from "@/lib/reports/report-range";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `e${i + 1}`);
const okAll = (chunk: string[]): ChunkOutcome<string>[] => chunk.map((id) => ({ ok: true, value: id }));

describe("runBulkQueue", () => {
  it("chunks, bounds concurrency and reports every item", async () => {
    let active = 0;
    let peak = 0;
    const sizes: number[] = [];
    const seen: string[] = [];
    const summary = await runBulkQueue(ids(23), {
      chunkSize: 5,
      concurrency: 2,
      run: async (chunk) => {
        active++;
        peak = Math.max(peak, active);
        sizes.push(chunk.length);
        await new Promise((r) => setTimeout(r, 5));
        active--;
        return okAll(chunk);
      },
      onResult: (item) => seen.push(item)
    });
    expect(summary).toEqual({ succeeded: 23, failed: 0, skipped: 0 });
    expect(peak).toBeLessThanOrEqual(2);
    expect(sizes.sort()).toEqual([3, 5, 5, 5, 5]);
    expect(new Set(seen).size).toBe(23);
  });

  it("keeps going after a failed chunk and maps per-item failures", async () => {
    const results: Record<string, boolean> = {};
    const summary = await runBulkQueue(ids(6), {
      chunkSize: 2,
      concurrency: 1,
      run: async (chunk) => {
        if (chunk.includes("e3")) throw new Error("boom");
        return chunk.map((id) => (id === "e6" ? { ok: false as const, error: "Out of scope" } : { ok: true as const, value: id }));
      },
      onResult: (item, o) => {
        results[item] = o.ok;
      }
    });
    expect(summary).toEqual({ succeeded: 3, failed: 3, skipped: 0 });
    expect(results).toEqual({ e1: true, e2: true, e3: false, e4: false, e5: true, e6: false });
  });

  it("retries retryable errors with backoff", async () => {
    let calls = 0;
    const waits: number[] = [];
    const summary = await runBulkQueue(ids(1), {
      chunkSize: 10,
      concurrency: 1,
      retries: 2,
      retryDelayMs: 100,
      shouldRetry: () => true,
      sleep: async (ms) => {
        waits.push(ms);
      },
      run: async (chunk) => {
        calls++;
        if (calls < 3) throw new Error("429");
        return okAll(chunk);
      }
    });
    expect(summary.succeeded).toBe(1);
    expect(waits).toEqual([100, 200]);
  });

  it("stops starting chunks once cancelled", async () => {
    let cancelled = false;
    const summary = await runBulkQueue(ids(10), {
      chunkSize: 2,
      concurrency: 1,
      isCancelled: () => cancelled,
      run: async (chunk) => {
        cancelled = true;
        return okAll(chunk);
      }
    });
    expect(summary).toEqual({ succeeded: 2, failed: 0, skipped: 8 });
  });
});

describe("report ranges", () => {
  const now = new Date(2026, 10, 30);
  it("builds presets in local time", () => {
    expect(presetRange("last-month", now)).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(presetRange("this-year", now)).toEqual({ from: "2026-01-01", to: "2026-11-30" });
    expect(presetRange("last-3-months", now)).toEqual({ from: "2026-09-01", to: "2026-11-30" });
  });

  it("validates ranges", () => {
    expect(rangeError({ from: "2026-11-10", to: "2026-11-01" }, "2026-11-30")).toMatch(/on or after/);
    expect(rangeError({ from: "2026-12-01", to: "2026-12-05" }, "2026-11-30")).toMatch(/future/);
    expect(rangeError({ from: "2024-01-01", to: "2026-11-30" }, "2026-11-30")).toMatch(/366/);
    expect(rangeError({ from: "2026-11-01", to: "2026-12-31" }, "2026-11-30")).toBeNull();
  });
});
