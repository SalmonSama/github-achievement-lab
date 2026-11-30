import assert from "node:assert/strict";
import { test } from "node:test";
import { SingleFlight } from "../dist/index.js";
import { createDocumentLoader } from "../examples/document-loader.mjs";

test("shares the same promise for a key while independent keys can finish", async () => {
  const flights = new SingleFlight();
  const gate = Promise.withResolvers();
  const first = flights.run("a", () => gate.promise);
  const duplicate = flights.run("a", assert.fail);
  assert.equal(duplicate, first);
  assert.equal(await flights.run("b", () => 2), 2);

  gate.resolve(1);
  assert.equal(await duplicate, 1);
  assert.equal(await flights.run("a", () => 3), 3);
});

test("propagates synchronous errors to all callers and releases failed keys", async () => {
  const flights = new SingleFlight();
  const error = new Error("failed");
  const first = flights.run("a", () => { throw error; });
  const duplicate = flights.run("a", assert.fail);
  assert.equal(duplicate, first);
  await assert.rejects(duplicate, (actual) => actual === error);
  assert.equal(await flights.run("a", () => 42), 42);
});

test("the document loader coalesces reads before populating its cache", async () => {
  const gate = Promise.withResolvers();
  const started = Promise.withResolvers();
  const loads = [];
  const events = [];
  const loader = createDocumentLoader((name) => {
    loads.push(name);
    started.resolve();
    return gate.promise;
  }, { timeoutMs: 10_000 });
  loader.onLoaded((...event) => events.push(event));

  const first = loader.load("README.md");
  const duplicate = loader.load("README.md");
  await started.promise;
  gate.resolve("contents");
  assert.deepEqual(await Promise.all([first, duplicate]), ["contents", "contents"]);
  assert.equal(await loader.load("README.md"), "contents");
  assert.deepEqual(loads, ["README.md"]);
  assert.deepEqual(events, [["README.md", "source"], ["README.md", "cache"]]);
});
