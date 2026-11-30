/** A process-local, timer-free limiter with a configurable burst size. */
export class TokenBucket {
  #tokens: number;
  #updatedAt: number;
  readonly #capacity: number;
  readonly #tokensPerMs: number;
  readonly #clock: () => number;

  constructor(capacity: number, tokensPerSecond: number, clock = () => performance.now()) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) {
      throw new RangeError("capacity must be a positive safe integer");
    }
    const tokensPerMs = tokensPerSecond / 1_000;
    if (!Number.isFinite(tokensPerMs) || tokensPerMs <= 0) {
      throw new RangeError("tokensPerSecond must be finite and positive");
    }
    this.#capacity = capacity;
    this.#tokens = capacity;
    this.#tokensPerMs = tokensPerMs;
    this.#clock = clock;
    this.#updatedAt = this.#readClock();
  }

  /** Consume tokens if available. A failed attempt leaves the balance intact. */
  tryTake(tokens = 1): boolean {
    if (!Number.isSafeInteger(tokens) || tokens < 1 || tokens > this.#capacity) {
      throw new RangeError("tokens must be a positive integer within capacity");
    }
    const now = Math.max(this.#updatedAt, this.#readClock());
    this.#tokens = Math.min(
      this.#capacity,
      this.#tokens + (now - this.#updatedAt) * this.#tokensPerMs,
    );
    this.#updatedAt = now;

    if (this.#tokens < tokens) return false;
    this.#tokens -= tokens;
    return true;
  }

  #readClock(): number {
    const now = this.#clock();
    if (!Number.isFinite(now)) throw new RangeError("clock must return finite milliseconds");
    return now;
  }
}
