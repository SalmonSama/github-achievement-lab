import assert from "node:assert/strict";
import { test } from "node:test";
import { TokenBucket } from "../dist/index.js";

test("allows bursts, refills fractions, and caps idle refill", () => {
  let now = 0;
  const bucket = new TokenBucket(3, 2, () => now);
  assert.equal(bucket.tryTake(3), true);
  assert.equal(bucket.tryTake(), false);
  now = 250;
  assert.equal(bucket.tryTake(), false);
  now = 500;
  assert.equal(bucket.tryTake(), true);
  now = 60_000;
  assert.equal(bucket.tryTake(3), true);
  assert.equal(bucket.tryTake(), false);
});

test("clock rollback does not refill tokens twice", () => {
  let now = 1_000;
  const bucket = new TokenBucket(1, 1, () => now);
  assert.equal(bucket.tryTake(), true);
  now = 0;
  assert.equal(bucket.tryTake(), false);
  now = 1_000;
  assert.equal(bucket.tryTake(), false);
  now = 2_000;
  assert.equal(bucket.tryTake(), true);
});

test("rejects invalid configuration and invalid token amounts", () => {
  assert.throws(() => new TokenBucket(0, 1), RangeError);
  assert.throws(() => new TokenBucket(1, Infinity), RangeError);
  assert.throws(() => new TokenBucket(1, 1, () => NaN), RangeError);
  assert.throws(() => new TokenBucket(1, 1).tryTake(2), RangeError);
});
