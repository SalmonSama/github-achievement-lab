import assert from "node:assert/strict";
import { test } from "node:test";
import { retry } from "../dist/index.js";

test("samples full jitter from each capped backoff window", async (context) => {
  const timers = context.mock.timers;
  timers.enable({ apis: ["setTimeout"] });
  const random = context.mock.method(Math, "random", () => 0.5);
  const started = Array.from({ length: 4 }, () => Promise.withResolvers());
  let calls = 0;
  const result = retry((attempt) => {
    calls++;
    started[attempt - 1].resolve();
    if (attempt < 4) throw new Error("transient");
    return "ok";
  }, { attempts: 4, initialDelayMs: 10, maxDelayMs: 15, jitter: "full" });

  for (const [index, delay] of [5, 8, 8].entries()) {
    await started[index].promise;
    timers.tick(delay - 1);
    await Promise.resolve();
    assert.equal(calls, index + 1);
    timers.tick(1);
  }
  assert.equal(await result, "ok");
  assert.equal(random.mock.callCount(), 3);
});

test("does not sample randomness when jitter is disabled or the operation succeeds", async (context) => {
  const random = context.mock.method(Math, "random", () => 0.5);
  await retry((attempt) => {
    if (attempt === 1) throw new Error("transient");
  }, { initialDelayMs: 0 });
  await retry(() => 42, { jitter: "full" });
  assert.equal(random.mock.callCount(), 0);
  await assert.rejects(retry(assert.fail, { jitter: "unknown" }), RangeError);
});
