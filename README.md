# Async Toolkit

[![CI](https://github.com/SalmonSama/github-achievement-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/SalmonSama/github-achievement-lab/actions/workflows/ci.yml)

TypeScript utilities for Node.js scripts and services, with task queues, rate limiting, retries, deadlines, typed events, TTL caching, and environment validation. The compiled ESM modules have no runtime dependencies.

## Quick start

Requires Node.js 22 or later. Clone the repository, install the TypeScript compiler, and run the example.

```sh
git clone https://github.com/SalmonSama/github-achievement-lab.git
cd github-achievement-lab
npm ci
npm run build
node examples/quickstart.mjs
```

The example runs at most two jobs at once and simulates a transient failure. It prints the jobs in input order with attempt counts of `1`, `2`, and `1`.

Run `npm test` to build and run the unit tests. The build produces ESM JavaScript and TypeScript declarations in `dist/`.

## Choose an async utility

| Workload | Utility |
| --- | --- |
| Transform a finite array and collect an ordered result | [`mapLimit`](#limit-concurrent-work) |
| Process a large or ongoing async source with bounded buffering | [`mapAsyncIterable`](#map-a-stream-of-inputs) |
| Schedule independent jobs as they arrive | [`TaskQueue`](#queue-tasks-as-they-arrive) |
| Cap how often operations start and allow small bursts | [`TokenBucket`](#limit-request-rates) |
| Share in-flight work for the same key | [`SingleFlight`](#coalesce-duplicate-requests) |
| Reuse completed results for a bounded period | [`TtlCache`](#cache-recent-results) |

A queue limits concurrent work. A token bucket limits admissions over time. Combine them when an upstream service enforces both limits. Give each operation a deadline if it can otherwise occupy a slot indefinitely.

## Install from a local tarball

Build and pack the checkout with `npm run build` and `npm pack`. From a Node.js project that uses ESM, install the resulting `async-toolkit-0.1.0.tgz` by its local path. Import the utilities from `"async-toolkit"`. The tarball includes TypeScript declarations.

Run `npm run check:package` to pack a temporary tarball, install it into an isolated consumer, and check runtime and TypeScript imports.

## Limit concurrent work

Use `mapLimit(items, limit, mapper)` to process an array without starting every operation at once. The result array keeps the input order.

```js
import { readFile } from "node:fs/promises";
import { mapLimit } from "./dist/index.js";

const paths = ["README.md", "CONTRIBUTING.md", "LICENSE"];
const sizes = await mapLimit(paths, 2, async (path) => {
  const contents = await readFile(path);
  return contents.byteLength;
});
console.log(sizes);
```

If a mapper fails, the toolkit stops starting new work once it observes the failure. It waits for running calls to settle, then rejects with the first observed failure.

## Map a stream of inputs

Use `mapAsyncIterable(source, concurrency, mapper)` with an async iterable, such as a paginated feed or a stream of lines.

```js
import { mapAsyncIterable } from "./dist/index.js";

async function* lines() {
  yield " queued ";
  yield " done ";
}

for await (const status of mapAsyncIterable(lines(), 2, (line) => line.trim())) {
  console.log(status);
}
```

Results keep source order. Work and buffering are bounded by the concurrency limit. An early exit or failure closes the source and drains work already started. Source reads and active mappers must settle for cleanup to finish.

## Wait with cancellation

Use `sleep(milliseconds, signal?)` to wait between polling attempts or to pause before retrying. Pass an `AbortSignal` to stop the wait early. The promise rejects with the signal's abort reason.

```js
import { sleep } from "./dist/index.js";

await sleep(250, AbortSignal.timeout(1_000));
```

## Retry transient failures

Use `retry(operation, options?)` to run an operation again after a failure. The defaults are three total attempts, a 100 ms starting delay, and a 2,000 ms delay cap. Set `shouldRetry(error, attempt)` to restrict retries to errors your application treats as transient.

```js
import { retry } from "./dist/index.js";

const response = await retry(async (_attempt, signal) => {
  const response = await fetch("https://example.com/", { signal });
  if (response.status === 503) throw new Error("temporarily unavailable");
  return response;
}, {
  shouldRetry: (error) => error.message === "temporarily unavailable",
  signal: AbortSignal.timeout(5_000),
});
```

Prefer retrying idempotent operations. The signal cancels backoff and is passed to the operation so it can stop in-flight work.

Set `jitter: "full"` when many clients may retry at once. Each retry samples a whole-millisecond delay from zero through the current backoff limit. The backoff limit still doubles up to `maxDelayMs`. Omitting `jitter` preserves the fixed schedule.

## Set a deadline

Use `withTimeout((signal) => fetch(url, { signal }), 1_000)` to bound how long the caller waits. The deadline rejects with `TimeoutError` and aborts the supplied signal. The operation must honor that signal to stop its work. An optional third argument propagates cancellation from a parent signal.

## Limit request rates

`new TokenBucket(10, 5)` starts with room for a burst of ten requests and replenishes five tokens per second. Call `bucket.tryTake()` before starting an operation. When it returns false, the caller decides whether to defer or reject the request. Each bucket is local to one process.

## Queue tasks as they arrive

Create `new TaskQueue({ concurrency: 4, maxPending: 100 })` and call `queue.enqueue(() => runJob())` for each incoming job. Waiting tasks start in arrival order. The returned promise carries that task's own result or failure. An enqueue beyond capacity rejects with `QueueFullError`. Use `await queue.onIdle()` to wait for active and queued tasks to finish.

## Emit typed events

```ts
import { TypedEmitter } from "./dist/index.js";

const events = new TypedEmitter<{ progress: [completed: number, total: number] }>();
const unsubscribe = events.on("progress", (completed, total) => {
  console.log(`${completed}/${total}`);
});
events.emit("progress", 3, 5);
unsubscribe();
```

Listeners run synchronously in registration order. A listener that throws stops the current dispatch. Use `once` for one-shot subscriptions. Changes to subscriptions take effect on the next dispatch.

## Cache recent results

Create `new TtlCache({ capacity: 256, ttlMs: 30_000 })` for a bounded in-memory cache. Use `cache.set(key, value)` and `cache.get(key)`. The optional third argument to `set` overrides the TTL. A hit updates recency without extending its deadline. Use `has` to distinguish a stored `undefined` from a miss, and `pruneExpired()` to clear expired entries on demand.

## Validate runtime settings

```js
import { readConfig } from "./dist/index.js";

const settings = readConfig(process.env, {
  WORKERS: { type: "integer", min: 1, max: 32, default: 4 },
  TRACE: { type: "boolean", default: false },
});
```

Integer inputs must be base-10 integer strings. Boolean inputs accept only `true` and `false`. Defaults apply to missing inputs. A `ConfigError` reports all invalid or missing keys without copying raw values into its diagnostics.

## Coalesce duplicate requests

Use `new SingleFlight<Key, Value>()` and call `flights.run(key, () => read(key))`. Concurrent callers for the same key receive the first caller's promise. After either success or failure, the next call can start fresh. Combine it with a cache to reuse completed results.

## Load and cache local documents

After the build, run `node examples/load-repo-docs.mjs`. The example queues file reads, retries transient `EAGAIN` errors, puts a deadline on each read, and reports where each result came from. The second read of the README comes from the cache.

## Measure throughput

Run `npm run build` and then `node bench/throughput.mjs`. The benchmark warms up each scenario and reports median throughput for 20,000 operations on the current Node.js version. The scheduling cases use the same workload and concurrency cap. The cache cases measure hits and insertion at capacity separately. Compare runs on the same machine and Node.js version.

## Contributing

See the [contribution guide](CONTRIBUTING.md). The project is available under the [MIT License](LICENSE).
