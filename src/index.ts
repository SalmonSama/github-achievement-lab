/**
 * Map an array with a cap on concurrently running mapper calls.
 * Results follow input order. On failure, no new work starts once a failure
 * is observed. In-flight calls finish before the first error is rethrown.
 */
export async function mapLimit<Input, Output>(
  values: readonly Input[],
  limit: number,
  mapper: (value: Input, index: number) => Output | PromiseLike<Output>,
): Promise<Output[]> {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError("limit must be a positive safe integer");
  }

  const items = Array.from(values);
  const results: Output[] = new Array(items.length);
  let next = 0;
  let failure: { reason: unknown } | undefined;

  async function worker(): Promise<void> {
    while (!failure && next < items.length) {
      const index = next++;
      try {
        results[index] = await mapper(items[index]!, index);
      } catch (reason) {
        failure ??= { reason };
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  if (failure) throw failure.reason;
  return results;
}

export { sleep } from "./sleep.js";
export { retry, type RetryOptions } from "./retry.js";
export { TimeoutError, withTimeout } from "./timeout.js";
export { TokenBucket } from "./token-bucket.js";
export { QueueFullError, TaskQueue, type TaskQueueOptions } from "./task-queue.js";
export { TypedEmitter } from "./event-emitter.js";
export { TtlCache, type TtlCacheOptions } from "./ttl-cache.js";
export { ConfigError, readConfig, type ConfigIssue } from "./config.js";
export { mapAsyncIterable } from "./map-async-iterable.js";
export { SingleFlight } from "./single-flight.js";
