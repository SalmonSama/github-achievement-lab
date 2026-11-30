import assert from "node:assert/strict";
import { test } from "node:test";
import { mapLimit } from "../dist/index.js";

test("caps concurrency and preserves input order", async () => {
  const gate = Promise.withResolvers();
  const started = Promise.withResolvers();
  let active = 0;
  let peak = 0;
  const pending = mapLimit([3, 4, 5], 2, async (value, index) => {
    peak = Math.max(peak, ++active);
    if (index === 0) await gate.promise;
    if (index === 1) started.resolve();
    active--;
    return value * 2;
  });
  await started.promise;
  gate.resolve();
  assert.deepEqual(await pending, [6, 8, 10]);
  assert.equal(peak, 2);
});

test("handles empty input and rejects invalid limits", async () => {
  assert.deepEqual(await mapLimit([], 2, assert.fail), []);
  for (const limit of [0, -1, 1.5, Infinity, NaN]) {
    await assert.rejects(mapLimit([], limit, assert.fail), RangeError);
  }
});

test("drains running calls and stops launching work after a failure", async () => {
  const gate = Promise.withResolvers();
  const calls = [];
  const failure = new Error("mapper failed");
  const pending = mapLimit([0, 1, 2], 2, async (value) => {
    calls.push(value);
    if (value === 0) throw failure;
    await gate.promise;
  });

  const rejected = assert.rejects(pending, (error) => error === failure);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, [0, 1]);
  gate.resolve();
  await rejected;
  assert.deepEqual(calls, [0, 1]);
});
