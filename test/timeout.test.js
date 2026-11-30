import assert from "node:assert/strict";
import { test } from "node:test";
import { TimeoutError, withTimeout } from "../dist/index.js";

test("returns results and preserves operation failures", async () => {
  assert.equal(await withTimeout(() => 42, 500), 42);
  const error = new Error("failed");
  await assert.rejects(withTimeout(() => { throw error; }, 500), (actual) => actual === error);
  await assert.rejects(withTimeout(assert.fail, -1), RangeError);
});

test("rejects at the deadline even if the operation keeps running", async () => {
  let signal;
  await assert.rejects(withTimeout((value) => {
    signal = value;
    return new Promise(() => {});
  }, 0), (error) => error instanceof TimeoutError && error.milliseconds === 0 && error === signal.reason);
});

test("propagates parent cancellation without waiting for the deadline", async () => {
  const controller = new AbortController();
  const started = Promise.withResolvers();
  const running = withTimeout((signal) => {
    started.resolve(signal);
    return new Promise(() => {});
  }, 10_000, controller.signal);
  const signal = await started.promise;
  controller.abort(new Error("shutdown"));
  await assert.rejects(running, (error) => error === signal.reason && error === controller.signal.reason);
  await assert.rejects(withTimeout(assert.fail, 100, controller.signal), (error) => error === signal.reason);
});
