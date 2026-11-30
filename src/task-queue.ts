export class QueueFullError extends Error {
  constructor() {
    super("The task queue is full");
    this.name = "QueueFullError";
  }
}

export interface TaskQueueOptions {
  concurrency?: number;
  maxPending?: number;
}

/** Schedule work in arrival order with a fixed concurrency limit. */
export class TaskQueue {
  readonly #concurrency: number;
  readonly #maxPending: number;
  readonly #pending = new Set<() => Promise<void>>();
  #pendingOrder = this.#pending.values();
  readonly #idle = new Set<() => void>();
  #active = 0;

  constructor({ concurrency = 1, maxPending = Infinity }: TaskQueueOptions = {}) {
    if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
      throw new RangeError("concurrency must be a positive safe integer");
    }
    if (maxPending !== Infinity && (!Number.isSafeInteger(maxPending) || maxPending < 0)) {
      throw new RangeError("maxPending must be a non-negative safe integer or Infinity");
    }
    this.#concurrency = concurrency;
    this.#maxPending = maxPending;
  }

  get activeCount(): number {
    return this.#active;
  }

  get pendingCount(): number {
    return this.#pending.size;
  }

  enqueue<T>(task: () => T | PromiseLike<T>): Promise<T> {
    if (this.#active >= this.#concurrency && this.#pending.size >= this.#maxPending) {
      return Promise.reject(new QueueFullError());
    }

    return new Promise<T>((resolve, reject) => {
      this.#pending.add(async () => {
        try {
          resolve(await task());
        } catch (error) {
          reject(error);
        }
      });
      this.#startNext();
    });
  }

  onIdle(): Promise<void> {
    if (this.#active === 0 && this.#pending.size === 0) return Promise.resolve();
    return new Promise<void>((resolve) => this.#idle.add(resolve));
  }

  #startNext(): void {
    if (this.#active >= this.#concurrency) return;
    const task = this.#pendingOrder.next().value;
    if (!task) {
      // A completed iterator stays done after new entries are added.
      this.#pendingOrder = this.#pending.values();
      if (this.#active === 0) {
        for (const resolve of this.#idle) resolve();
        this.#idle.clear();
      }
      return;
    }

    this.#pending.delete(task);
    this.#active++;
    void Promise.resolve().then(task).then(() => {
      this.#active--;
      this.#startNext();
    });
  }
}
