import assert from "node:assert/strict";
import { test } from "node:test";
import { mapAsyncIterable } from "../dist/index.js";

test("preserves order and bounds work buffered behind a slow item", async () => {
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  let pulls = 0;
  async function* source() {
    for (const value of [10, 20, 30]) {
      pulls++;
      yield value;
    }
  }

  const stream = mapAsyncIterable(source(), 2, async (value, index) => {
    if (index === 0) await first.promise;
    if (index === 1) second.resolve();
    return value + index;
  });
  const initial = stream.next();
  await second.promise;
  assert.equal(pulls, 2);
  first.resolve();

  const results = [(await initial).value];
  for await (const item of stream) results.push(item);
  assert.deepEqual(results, [10, 21, 32]);
});

test("yields a ready result while the next source read is pending", async () => {
  const nextItem = Promise.withResolvers();
  const pending = Promise.withResolvers();
  async function* source() {
    yield 1;
    pending.resolve();
    yield await nextItem.promise;
  }

  const stream = mapAsyncIterable(source(), 2, (value) => value);
  const first = stream.next();
  await pending.promise;
  assert.deepEqual(await first, { value: 1, done: false });
  nextItem.resolve(2);
  assert.deepEqual(await stream.next(), { value: 2, done: false });
  assert.equal((await stream.next()).done, true);
});

test("closes the source on mapper failure and waits for the other mapper", async () => {
  const failFirst = Promise.withResolvers();
  const finishSecond = Promise.withResolvers();
  const secondStarted = Promise.withResolvers();
  const closed = Promise.withResolvers();
  const reason = new Error("mapper failed");

  async function* source() {
    try {
      yield 1;
      yield 2;
      assert.fail("read past the failed window");
    } finally {
      closed.resolve();
    }
  }

  const stream = mapAsyncIterable(source(), 2, async (value) => {
    if (value === 1) {
      await failFirst.promise;
      throw reason;
    }
    secondStarted.resolve();
    await finishSecond.promise;
  });

  let rejected = false;
  const result = assert.rejects(stream.next(), (error) => error === reason)
    .then(() => { rejected = true; });
  await secondStarted.promise;
  failFirst.resolve();
  await closed.promise;
  assert.equal(rejected, false);
  finishSecond.resolve();
  await result;
});

test("closes the source when the consumer stops early", async () => {
  let cleanedUp = false;
  async function* source() {
    try {
      yield 1;
      yield 2;
      yield 3;
    } finally {
      cleanedUp = true;
    }
  }
  for await (const item of mapAsyncIterable(source(), 1, (value) => value)) {
    assert.equal(item, 1);
    break;
  }
  assert.equal(cleanedUp, true);
});

test("preserves source failures and validates the limit before reading", async () => {
  const error = new Error("source failed");
  const source = {
    async *[Symbol.asyncIterator]() { throw error; },
  };
  await assert.rejects(mapAsyncIterable(source, 1, assert.fail).next(), (actual) => actual === error);
  await assert.rejects(mapAsyncIterable(source, 0, assert.fail).next(), RangeError);
});
