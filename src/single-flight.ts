/** Share one pending operation per key. Settled results are released. */
export class SingleFlight<Key, Value> {
  readonly #pending = new Map<Key, Promise<Value>>();

  run(key: Key, operation: () => Value | PromiseLike<Value>): Promise<Value> {
    const pending = this.#pending.get(key);
    if (pending) return pending;

    const result = Promise.resolve().then(operation).finally(() => {
      this.#pending.delete(key);
    });
    this.#pending.set(key, result);
    return result;
  }
}
