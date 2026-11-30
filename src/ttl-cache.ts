export interface TtlCacheOptions {
  capacity: number;
  ttlMs?: number;
  clock?: () => number;
}

interface CacheEntry<Value> {
  value: Value;
  expiresAt: number;
}

/** A bounded, process-local cache. Successful reads refresh eviction order. */
export class TtlCache<Key, Value> {
  readonly #entries = new Map<Key, CacheEntry<Value>>();
  readonly #capacity: number;
  readonly #ttlMs: number;
  readonly #clock: () => number;

  constructor({ capacity, ttlMs = Infinity, clock = () => performance.now() }: TtlCacheOptions) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) {
      throw new RangeError("capacity must be a positive safe integer");
    }
    this.#validateTtl(ttlMs);
    this.#capacity = capacity;
    this.#ttlMs = ttlMs;
    this.#clock = clock;
  }

  set(key: Key, value: Value, ttlMs = this.#ttlMs): void {
    this.#validateTtl(ttlMs);
    const now = this.#clock();
    this.#entries.delete(key);
    if (ttlMs === 0) return;

    if (this.#entries.size === this.#capacity) {
      this.#removeExpired(now);
      if (this.#entries.size === this.#capacity) {
        const oldest = this.#entries.keys().next();
        if (!oldest.done) this.#entries.delete(oldest.value);
      }
    }
    this.#entries.set(key, { value, expiresAt: now + ttlMs });
  }

  get(key: Key): Value | undefined {
    const entry = this.#getLive(key);
    if (!entry) return undefined;
    this.#entries.delete(key);
    this.#entries.set(key, entry);
    return entry.value;
  }

  has(key: Key): boolean {
    return this.#getLive(key) !== undefined;
  }

  delete(key: Key): boolean {
    return this.#entries.delete(key);
  }

  clear(): void {
    this.#entries.clear();
  }

  pruneExpired(): number {
    return this.#removeExpired(this.#clock());
  }

  #getLive(key: Key): CacheEntry<Value> | undefined {
    const entry = this.#entries.get(key);
    if (entry && entry.expiresAt <= this.#clock()) {
      this.#entries.delete(key);
      return undefined;
    }
    return entry;
  }

  #removeExpired(now: number): number {
    const before = this.#entries.size;
    for (const [key, entry] of this.#entries) {
      if (entry.expiresAt <= now) this.#entries.delete(key);
    }
    return before - this.#entries.size;
  }

  #validateTtl(ttlMs: number): void {
    if (Number.isNaN(ttlMs) || ttlMs < 0) {
      throw new RangeError("ttlMs must be non-negative or Infinity");
    }
  }
}
