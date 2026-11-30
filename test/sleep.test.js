import assert from "node:assert/strict";
import { test } from "node:test";
import { sleep } from "../dist/index.js";

test("waits for a timer turn", async () => {
  let resolved = false;
  const pending = sleep(0).then(() => { resolved = true; });
  await Promise.resolve();
  assert.equal(resolved, false);
  await pending;
  assert.equal(resolved, true);
});

test("rejects on abort before or during the wait", async () => {
  const reason = new Error("shutdown");
  await assert.rejects(sleep(10_000, AbortSignal.abort(reason)), (error) => error === reason);

  const controller = new AbortController();
  const pending = sleep(10_000, controller.signal);
  controller.abort(reason);
  await assert.rejects(pending, (error) => error === reason);
});

test("rejects delays that Node would otherwise clamp", async () => {
  for (const milliseconds of [-1, 0.1, 2_147_483_648, Infinity, NaN]) {
    await assert.rejects(sleep(milliseconds), RangeError);
  }
});
