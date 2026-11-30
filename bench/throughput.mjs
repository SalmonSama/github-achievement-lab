import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { mapLimit, TaskQueue, TtlCache } from "../dist/index.js";

const count = 20_000;
const concurrency = 8;
const values = Array.from({ length: count }, (_, index) => index);
const expectedSum = count * (count - 1) / 2;
const scenarios = [
  {
    name: "mapLimit scheduling",
    run: async () => {
      const results = await mapLimit(values, concurrency, (value) => value);
      return results.reduce((sum, value) => sum + value, 0);
    },
    expected: expectedSum,
  },
  {
    name: "TaskQueue scheduling",
    run: async () => {
      const queue = new TaskQueue({ concurrency });
      const results = await Promise.all(values.map((value) => queue.enqueue(() => value)));
      await queue.onIdle();
      return results.reduce((sum, value) => sum + value, 0);
    },
    expected: expectedSum,
  },
  {
    name: "TtlCache hits (128 keys)",
    run: () => {
      const cache = new TtlCache({ capacity: 128 });
      for (let index = 0; index < 128; index++) cache.set(index, 1);
      let hits = 0;
      for (const value of values) hits += cache.get(value % 128);
      return hits;
    },
    expected: count,
  },
  {
    name: "TtlCache inserts with eviction (128 keys)",
    run: () => {
      const cache = new TtlCache({ capacity: 128, ttlMs: 100, clock: () => 0 });
      for (const value of values) cache.set(value, value);
      assert.equal(cache.has(count - 129), false);
      return cache.get(count - 1);
    },
    expected: count - 1,
  },
];

console.log(`Node ${process.version} | ${count} operations per sample | median of 5 samples`);
for (const { name, run, expected } of scenarios) {
  for (let index = 0; index < 2; index++) assert.equal(await run(), expected);

  const durations = [];
  for (let index = 0; index < 5; index++) {
    const start = performance.now();
    const result = await run();
    durations.push(performance.now() - start);
    assert.equal(result, expected);
  }
  const median = durations.sort((left, right) => left - right)[2];
  const throughput = Math.round(count / (median / 1_000));
  console.log(`${name}: ${median.toFixed(2)} ms, ${throughput.toLocaleString("en-US")} ops/s`);
}
