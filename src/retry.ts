import { MAX_TIMER_MS, sleep } from "./sleep.js";

export interface RetryOptions {
  attempts?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  jitter?: "none" | "full";
  signal?: AbortSignal;
  shouldRetry?: (error: unknown, attempt: number) => boolean;
}

/** Retry an operation with capped exponential backoff. Attempts start at 1. */
export async function retry<Result>(
  operation: (attempt: number, signal?: AbortSignal) => Result | PromiseLike<Result>,
  {
    attempts = 3,
    initialDelayMs = 100,
    maxDelayMs = 2_000,
    jitter = "none",
    signal,
    shouldRetry = () => true,
  }: RetryOptions = {},
): Promise<Result> {
  if (!Number.isSafeInteger(attempts) || attempts < 1) {
    throw new RangeError("attempts must be a positive safe integer");
  }
  if (
    !Number.isInteger(initialDelayMs) || !Number.isInteger(maxDelayMs) ||
    initialDelayMs < 0 || maxDelayMs < initialDelayMs || maxDelayMs > MAX_TIMER_MS
  ) {
    throw new RangeError("delays must satisfy 0 <= initialDelayMs <= maxDelayMs <= 2147483647");
  }

  if (jitter !== "none" && jitter !== "full") {
    throw new RangeError("jitter must be none or full");
  }

  let delayMs = initialDelayMs;
  for (let attempt = 1; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await operation(attempt, signal);
    } catch (error) {
      signal?.throwIfAborted();
      if (attempt >= attempts || !shouldRetry(error, attempt)) throw error;
    }
    const waitMs = jitter === "full" ? Math.floor(Math.random() * (delayMs + 1)) : delayMs;
    await sleep(waitMs, signal);
    delayMs = Math.min(delayMs * 2, maxDelayMs);
  }
}
