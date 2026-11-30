import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, readConfig } from "../dist/index.js";

test("returns typed values with defaults and respects false and zero", () => {
  const schema = {
    WORKERS: { type: "integer", min: 0, max: 10, default: 3 },
    TRACE: { type: "boolean", default: true },
  };
  assert.deepEqual(readConfig({ WORKERS: "0", TRACE: "false", OTHER: "ignored" }, schema), {
    WORKERS: 0, TRACE: false,
  });
  assert.deepEqual(readConfig({}, schema), { WORKERS: 3, TRACE: true });
});

test("aggregates missing, invalid and invalid-schema errors without leaking raw values", () => {
  assert.throws(() => readConfig({ WORKERS: "sensitive-value", TRACE: "TRUE" }, {
    WORKERS: { type: "integer", min: 1 },
    TRACE: { type: "boolean" },
    PORT: { type: "integer" },
    RETRIES: { type: "integer", max: 2, default: 3 },
  }), (error) => {
    assert.ok(error instanceof ConfigError);
    assert.doesNotMatch(error.message, /sensitive-value|TRUE/);
    assert.deepEqual(error.issues, [
      { key: "WORKERS", code: "invalid" }, { key: "TRACE", code: "invalid" },
      { key: "PORT", code: "missing" }, { key: "RETRIES", code: "invalid-schema" },
    ]);
    return true;
  });
});

test("ignores inherited input and rejects non-decimal and unsafe integers", () => {
  const schema = { WORKERS: { type: "integer", default: 2 } };
  assert.deepEqual(readConfig(Object.create({ WORKERS: "9" }), schema), { WORKERS: 2 });
  for (const raw of ["", " ", "2.5", "1e3", "0x10", "9007199254740992"]) {
    assert.throws(() => readConfig({ WORKERS: raw }, schema), ConfigError);
  }
});
