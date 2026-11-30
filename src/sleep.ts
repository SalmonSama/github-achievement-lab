export const MAX_TIMER_MS = 2_147_483_647;

/** Wait for a timer, or reject with the signal's abort reason. */
export async function sleep(milliseconds: number, signal?: AbortSignal): Promise<void> {
  if (!Number.isInteger(milliseconds) || milliseconds < 0 || milliseconds > MAX_TIMER_MS) {
    throw new RangeError("milliseconds must be an integer between 0 and 2147483647");
  }

  signal?.throwIfAborted();

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);

    function onAbort(): void {
      clearTimeout(timer);
      reject(signal?.reason);
    }

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
