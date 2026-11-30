import { SingleFlight, TaskQueue, TtlCache, TypedEmitter, retry, withTimeout } from "../dist/index.js";

export function createDocumentLoader(read, { concurrency = 2, timeoutMs = 1_000 } = {}) {
  const queue = new TaskQueue({ concurrency });
  const cache = new TtlCache({ capacity: 32, ttlMs: 30_000 });
  const events = new TypedEmitter();
  const requests = new SingleFlight();

  async function loadDocument(name) {
    const cached = cache.get(name);
    if (cached !== undefined) {
      events.emit("loaded", name, "cache");
      return cached;
    }

    const text = await withTimeout((signal) => retry(
      (_attempt, attemptSignal) => read(name, attemptSignal),
      {
        attempts: 2,
        initialDelayMs: 0,
        signal,
        shouldRetry: (error) => error?.code === "EAGAIN",
      },
    ), timeoutMs);
    cache.set(name, text);
    events.emit("loaded", name, "source");
    return text;
  }

  return {
    onLoaded: (listener) => events.on("loaded", listener),
    load: (name) => requests.run(name, () => queue.enqueue(() => loadDocument(name))),
  };
}
