import assert from "node:assert/strict";
import { test } from "node:test";
import { retry } from "../dist/index.js";

test("retries transient failures and returns the first successful result", async () => {
  const attempts = [];
  const result = await retry((attempt) => {
    attempts.push(attempt);
    if (attempt < 3) throw new Error("transient");
    return "done";
  }, { initialDelayMs: 0 });
  assert.equal(result, "done");
  assert.deepEqual(attempts, [1, 2, 3]);
});

test("doubles delays up to the configured cap", async (context) => {
  const timers = context.mock.timers;
  timers.enable({ apis: ["setTimeout"] });
  const started = Array.from({ length: 4 }, () => Promise.withResolvers());
  const pending = retry((attempt) => {
    started[attempt - 1].resolve();
    if (attempt < 4) throw new Error("transient");
    return "done";
  }, { attempts: 4, initialDelayMs: 10, maxDelayMs: 15 });

  for (const [index, delay] of [10, 15, 15].entries()) {
    await started[index].promise;
    timers.tick(delay - 1);
    const waiting = Symbol("waiting");
    assert.equal(await Promise.race([started[index + 1].promise, waiting]), waiting);
    timers.tick(1);
  }
  assert.equal(await pending, "done");
});

test("respects the attempt limit and caller's retry filter", async () => {
  const errors = [new Error("first"), new Error("last")];
  await assert.rejects(retry(
    (attempt) => { throw errors[attempt - 1]; },
    { attempts: 2, initialDelayMs: 0 },
  ), (error) => error === errors[1]);

  let calls = 0;
  await assert.rejects(retry(
    () => { calls++; return Promise.reject(errors[0]); },
    { shouldRetry: (error, attempt) => error !== errors[0] || attempt !== 1 },
  ), (error) => error === errors[0]);
  assert.equal(calls, 1);
});

test("propagates cancellation and skips further attempts", async () => {
  const controller = new AbortController();
  const reason = new Error("stop");
  let calls = 0;
  const pending = retry((attempt, signal) => {
    assert.equal(attempt, 1);
    assert.equal(signal, controller.signal);
    calls++;
    throw new Error("transient");
  }, { signal: controller.signal, initialDelayMs: 10_000, maxDelayMs: 10_000 });
  controller.abort(reason);
  await assert.rejects(pending, (error) => error === reason);
  assert.equal(calls, 1);
  await assert.rejects(retry(assert.fail, { signal: controller.signal }), (error) => error === reason);
});

test("rejects invalid options before invoking the operation", async () => {
  for (const options of [
    { attempts: 0 },
    { attempts: Infinity },
    { initialDelayMs: -1 },
    { initialDelayMs: 50, maxDelayMs: 49 },
    { maxDelayMs: 2_147_483_648 },
  ]) {
    await assert.rejects(retry(assert.fail, options), RangeError);
  }
});
