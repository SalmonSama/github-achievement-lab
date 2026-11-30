import assert from "node:assert/strict";
import { test } from "node:test";
import { QueueFullError, TaskQueue } from "../dist/index.js";

test("starts tasks in order and keeps waiters until all active work is done", async () => {
  const queue = new TaskQueue({ concurrency: 2 });
  const gates = Array.from({ length: 3 }, () => Promise.withResolvers());
  const startedThird = Promise.withResolvers();
  const order = [];
  const tasks = gates.map((gate, index) => queue.enqueue(async () => {
    order.push(index);
    if (index === 2) startedThird.resolve();
    return await gate.promise;
  }));
  assert.equal(queue.activeCount, 2);
  assert.equal(queue.pendingCount, 1);

  let idle = false;
  const idlePromise = queue.onIdle().then(() => { idle = true; });
  gates[1].resolve("second");
  await startedThird.promise;
  assert.deepEqual(order, [0, 1, 2]);
  assert.equal(idle, false);
  gates[2].resolve("third");
  gates[0].resolve("first");
  assert.deepEqual(await Promise.all(tasks), ["first", "second", "third"]);
  await idlePromise;
  assert.equal(queue.activeCount, 0);
  assert.equal(queue.pendingCount, 0);
});

test("rejects overflow and continues after a task fails", async () => {
  const queue = new TaskQueue({ maxPending: 1 });
  const failure = new Error("task failed");
  const first = queue.enqueue(() => { throw failure; });
  const second = queue.enqueue(() => 2);
  await assert.rejects(queue.enqueue(assert.fail), QueueFullError);
  await assert.rejects(first, (error) => error === failure);
  assert.equal(await second, 2);
  await queue.onIdle();
});

test("supports no waiting room and validates queue options", async () => {
  assert.throws(() => new TaskQueue({ concurrency: 0 }), RangeError);
  assert.throws(() => new TaskQueue({ maxPending: -1 }), RangeError);
  const queue = new TaskQueue({ maxPending: 0 });
  await queue.onIdle();
  const running = queue.enqueue(() => 1);
  await assert.rejects(queue.enqueue(assert.fail), QueueFullError);
  await running;
  await queue.onIdle();
  assert.equal(await queue.enqueue(() => 2), 2);
});
