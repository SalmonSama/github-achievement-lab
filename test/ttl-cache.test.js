import assert from "node:assert/strict";
import { test } from "node:test";
import { TtlCache } from "../dist/index.js";

test("expires entries at their deadlines without extending TTL on reads", () => {
  let now = 0;
  const cache = new TtlCache({ capacity: 3, ttlMs: 10, clock: () => now });
  cache.set("short", 1);
  cache.set("long", undefined, 20);
  now = 9;
  assert.equal(cache.get("short"), 1);
  now = 10;
  assert.equal(cache.get("short"), undefined);
  assert.equal(cache.has("long"), true);
  now = 20;
  assert.equal(cache.pruneExpired(), 1);
  assert.equal(cache.has("long"), false);
});

test("removes expired entries before evicting the least recently used live entry", () => {
  let now = 0;
  const cache = new TtlCache({ capacity: 2, clock: () => now });
  cache.set("live", 1);
  cache.set("expired", 2, 1);
  now = 1;
  cache.set("new", 3);
  assert.equal(cache.get("live"), 1);
  cache.set("latest", 4);
  assert.equal(cache.has("new"), false);
  assert.equal(cache.has("live"), true);
  assert.equal(cache.get("latest"), 4);
});

test("supports overwrite, zero TTL, deletion, and clear", () => {
  assert.throws(() => new TtlCache({ capacity: 0 }), RangeError);
  const cache = new TtlCache({ capacity: 1 });
  cache.set(1, "old");
  cache.set(1, "new");
  assert.equal(cache.get(1), "new");
  assert.throws(() => cache.set(1, "invalid", NaN), RangeError);
  assert.equal(cache.get(1), "new");
  cache.set(1, "expired", 0);
  assert.equal(cache.has(1), false);
  cache.set(2, "two");
  assert.equal(cache.delete(2), true);
  cache.set(3, "three");
  cache.clear();
  assert.equal(cache.has(3), false);
});
