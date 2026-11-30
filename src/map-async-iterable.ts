/**
 * Yield mapped values in source order while keeping at most limit items in flight.
 * On failure or early return, close the source and wait for running mappers.
 */
export async function* mapAsyncIterable<Input, Output>(
  source: AsyncIterable<Input>,
  limit: number,
  mapper: (value: Input, index: number) => Output | PromiseLike<Output>,
): AsyncGenerator<Output, void, unknown> {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError("limit must be a positive safe integer");
  }

  const iterator = source[Symbol.asyncIterator]();
  const running = new Set<Promise<void>>();
  const ready = new Map<number, Output>();
  let started = 0;
  let yielded = 0;
  let sourceDone = false;
  let closed = false;
  let failure: { reason: unknown } | undefined;
  let wakeConsumer: (() => void) | undefined;
  let wakeProducer: (() => void) | undefined;

  function fail(reason: unknown): void {
    failure ??= { reason };
    wakeConsumer?.();
    wakeProducer?.();
  }

  async function map(value: Input, index: number): Promise<void> {
    try {
      ready.set(index, await mapper(value, index));
    } catch (reason) {
      fail(reason);
    }
  }

  async function produce(): Promise<void> {
    try {
      while (!closed && !failure) {
        if (started - yielded >= limit) {
          await new Promise<void>((resolve) => { wakeProducer = resolve; });
          wakeProducer = undefined;
          continue;
        }

        const item = await iterator.next();
        if (item.done) {
          sourceDone = true;
          break;
        }
        if (closed || failure) break;

        const task = map(item.value, started++);
        running.add(task);
        void task.then(() => {
          running.delete(task);
          wakeConsumer?.();
        });
      }
    } catch (reason) {
      fail(reason);
    } finally {
      wakeConsumer?.();
    }
  }

  async function closeSource(): Promise<void> {
    if (!sourceDone) await iterator.return?.();
  }

  const producer = produce();
  try {
    while (!failure && (!sourceDone || yielded < started)) {
      if (!ready.has(yielded)) {
        await new Promise<void>((resolve) => { wakeConsumer = resolve; });
        wakeConsumer = undefined;
        continue;
      }

      const value = ready.get(yielded) as Output;
      ready.delete(yielded++);
      wakeProducer?.();
      yield value;
    }

    if (failure) throw failure.reason;
  } finally {
    closed = true;
    wakeProducer?.();
    const [cleanup] = await Promise.allSettled([closeSource(), producer, ...running]);
    if (!failure && cleanup.status === "rejected") throw cleanup.reason;
  }
}
