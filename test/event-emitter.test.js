import assert from "node:assert/strict";
import { test } from "node:test";
import { TypedEmitter } from "../dist/index.js";

test("delivers payloads in order and returns idempotent unsubscribe functions", () => {
  const events = new TypedEmitter();
  const calls = [];
  const remove = events.on("progress", (...args) => calls.push(["first", ...args]));
  events.on("progress", (...args) => calls.push(["second", ...args]));
  events.emit("progress", 2, "out of 5");
  remove();
  remove();
  events.emit("progress", 3);
  assert.deepEqual(calls, [
    ["first", 2, "out of 5"], ["second", 2, "out of 5"], ["second", 3],
  ]);
});

test("once subscriptions run once even during a reentrant dispatch", () => {
  const events = new TypedEmitter();
  const calls = [];
  events.on("tick", (step) => {
    if (step === 1) events.emit("tick", 2);
  });
  events.once("tick", (step) => calls.push(step));
  const cancel = events.once("tick", assert.fail);
  cancel();
  events.emit("tick", 1);
  events.emit("tick", 3);
  assert.deepEqual(calls, [2]);
});

test("listener changes affect later emits and errors reach the caller", () => {
  const events = new TypedEmitter();
  const calls = [];
  events.once("change", () => {
    remove();
    events.on("change", () => calls.push("new"));
  });
  const remove = events.on("change", () => calls.push("original"));
  events.emit("change");
  events.emit("change");
  assert.deepEqual(calls, ["original", "new"]);
  const error = new Error("listener failed");
  events.on("error", () => { throw error; });
  assert.throws(() => events.emit("error"), (actual) => actual === error);
});
