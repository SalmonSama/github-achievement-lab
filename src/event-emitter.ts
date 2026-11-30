type Subscription = (args: unknown[]) => void;

/** Dispatch synchronous events whose payloads are defined as tuples. */
export class TypedEmitter<Events extends { [Name in keyof Events]: unknown[] }> {
  readonly #listeners = new Map<keyof Events, Set<Subscription>>();

  on<Name extends keyof Events>(
    event: Name,
    listener: (...args: Events[Name]) => void,
  ): () => void {
    const entry: Subscription = (args) => listener(...args as Events[Name]);
    let listeners = this.#listeners.get(event);
    if (!listeners) {
      listeners = new Set();
      this.#listeners.set(event, listeners);
    }
    const subscriptions = listeners;
    subscriptions.add(entry);

    return () => {
      if (subscriptions.delete(entry) && subscriptions.size === 0) {
        this.#listeners.delete(event);
      }
    };
  }

  once<Name extends keyof Events>(
    event: Name,
    listener: (...args: Events[Name]) => void,
  ): () => void {
    let called = false;
    const unsubscribe = this.on(event, (...args) => {
      if (called) return;
      called = true;
      unsubscribe();
      listener(...args);
    });
    return unsubscribe;
  }

  emit<Name extends keyof Events>(event: Name, ...args: Events[Name]): void {
    const listeners = this.#listeners.get(event);
    if (!listeners) return;
    for (const listener of Array.from(listeners)) listener(args);
  }
}
