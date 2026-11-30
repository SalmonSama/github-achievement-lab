import assert from "node:assert/strict";
import { test } from "node:test";
import { TaskQueue } from "../dist/index.js";

test("starts appended jobs in order across a large burst and another idle cycle", async () => {
  const queue = new TaskQueue();
  const release = Promise.withResolvers();
  const checkpoint = Promise.withResolvers();
  const resumed = Promise.withResolvers();
  const calls = [];

  const first = queue.enqueue(() => release.promise);
  const tasks = Array.from({ length: 1024 }, (_, index) => queue.enqueue(async () => {
    calls.push(index);
    if (index === 511) {
      checkpoint.resolve();
      await resumed.promise;
    }
  }));
  release.resolve();
  await checkpoint.promise;
  const appended = queue.enqueue(() => calls.push(1024));
  resumed.resolve();

  await Promise.all([first, ...tasks, appended]);
  await queue.onIdle();
  assert.deepEqual(calls, Array.from({ length: 1025 }, (_, index) => index));

  await queue.enqueue(() => calls.push(1025));
  await queue.onIdle();
  assert.equal(calls.at(-1), 1025);
});
