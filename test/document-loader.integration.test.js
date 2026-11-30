import assert from "node:assert/strict";
import { test } from "node:test";
import { TimeoutError } from "../dist/index.js";
import { createDocumentLoader } from "../examples/document-loader.mjs";

test("queues reads, retries a transient error, and serves successful data from cache", async () => {
  const gate = Promise.withResolvers();
  const started = Promise.withResolvers();
  const calls = [];
  const events = [];
  const loader = createDocumentLoader(async (name) => {
    calls.push(name);
    if (calls.length === 1) {
      started.resolve();
      await gate.promise;
      throw Object.assign(new Error("busy"), { code: "EAGAIN" });
    }
    return name.toUpperCase();
  }, { concurrency: 1, timeoutMs: 10_000 });
  loader.onLoaded((...event) => events.push(event));
  const first = loader.load("readme");
  const second = loader.load("license");
  await started.promise;
  assert.deepEqual(calls, ["readme"]);
  gate.resolve();
  assert.deepEqual(await Promise.all([first, second]), ["README", "LICENSE"]);
  assert.equal(await loader.load("readme"), "README");
  assert.deepEqual(calls, ["readme", "readme", "license"]);
  assert.deepEqual(events, [["readme", "source"], ["license", "source"], ["readme", "cache"]]);
});

test("passes cancellation to an overdue read and keeps serving later jobs", async () => {
  const loader = createDocumentLoader((name, signal) => {
    if (name !== "slow") return "ready";
    return new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  }, { concurrency: 1, timeoutMs: 0 });

  const slow = assert.rejects(loader.load("slow"), TimeoutError);
  const next = loader.load("fast");
  await slow;
  assert.equal(await next, "ready");
});
