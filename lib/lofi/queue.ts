// Generic concurrency-limited task queue. This is the extension point for
// future bulk Lo-Fi conversion (e.g. converting a whole album at once).
// Framework/browser agnostic so it stays unit-testable.

export interface QueueTask<T> {
  key: string;
  run: () => Promise<T>;
}

export interface QueueStatus {
  pending: number;
  running: number;
  completed: number;
  failed: number;
}

export class ConcurrencyQueue<T> {
  private readonly concurrency: number;
  private tasks: QueueTask<T>[] = [];
  private running = 0;
  private results = new Map<string, { ok: true; value: T } | { ok: false; error: string }>();
  private onStatus: ((s: QueueStatus) => void) | null = null;

  constructor(concurrency = 2) {
    this.concurrency = Math.max(1, Math.floor(concurrency));
  }

  add(task: QueueTask<T>): this {
    this.tasks.push(task);
    return this;
  }

  onStatusChange(cb: (s: QueueStatus) => void): this {
    this.onStatus = cb;
    return this;
  }

  get resultsByKey(): ReadonlyMap<string, { ok: true; value: T } | { ok: false; error: string }> {
    return this.results;
  }

  private emit(): void {
    this.onStatus?.({
      pending: this.tasks.length,
      running: this.running,
      completed: this.results.size,
      failed: [...this.results.values()].filter((r) => !r.ok).length,
    });
  }

  private pump(): void {
    while (this.running < this.concurrency && this.tasks.length > 0) {
      const task = this.tasks.shift()!;
      this.running++;
      this.emit();
      task
        .run()
        .then((value) => {
          this.results.set(task.key, { ok: true, value });
        })
        .catch((err) => {
          this.results.set(task.key, { ok: false, error: err instanceof Error ? err.message : String(err) });
        })
        .finally(() => {
          this.running--;
          this.emit();
          this.pump();
        });
    }
  }

  /** Starts processing. Resolves once every task has settled (success or fail). */
  async runAll(): Promise<ReadonlyMap<string, { ok: true; value: T } | { ok: false; error: string }>> {
    this.pump();
    while (this.running > 0 || this.tasks.length > 0) {
      await new Promise((r) => setTimeout(r, 50));
    }
    return this.results;
  }
}

/**
 * Convenience helper: run an array of async work items with limited concurrency,
 * reporting status via the optional callback.
 */
export async function runWithConcurrency<T>(
  items: QueueTask<T>[],
  concurrency = 2,
  onStatus?: (s: QueueStatus) => void
): Promise<ReadonlyMap<string, { ok: true; value: T } | { ok: false; error: string }>> {
  const queue = new ConcurrencyQueue<T>(concurrency);
  if (onStatus) queue.onStatusChange(onStatus);
  items.forEach((t) => queue.add(t));
  return queue.runAll();
}