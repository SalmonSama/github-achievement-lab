import { MAX_TIMER_MS } from "./sleep.js";

export class TimeoutError extends Error {
  constructor(readonly milliseconds: number) {
    super(`Operation timed out after ${milliseconds} ms`);
    this.name = "TimeoutError";
  }
}

/** Reject at the deadline and signal the operation to stop. */
export async function withTimeout<T>(
  operation: (signal: AbortSignal) => T | PromiseLike<T>,
  milliseconds: number,
  parent?: AbortSignal,
): Promise<T> {
  if (!Number.isInteger(milliseconds) || milliseconds < 0 || milliseconds > MAX_TIMER_MS) {
    throw new RangeError("milliseconds must be an integer between 0 and 2147483647");
  }

  parent?.throwIfAborted();
  const controller = new AbortController();
  const signal = parent ? AbortSignal.any([parent, controller.signal]) : controller.signal;
  let onAbort!: () => void;
  const interrupted = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  const timer = setTimeout(() => controller.abort(new TimeoutError(milliseconds)), milliseconds);
  try {
    const result = Promise.resolve().then(() => {
      signal.throwIfAborted();
      return operation(signal);
    });
    return await Promise.race([result, interrupted]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
  }
}
