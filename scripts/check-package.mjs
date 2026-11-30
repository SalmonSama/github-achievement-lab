import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const npmCli = process.env.npm_execpath;
assert.ok(npmCli, "Run this check with npm run check:package");
const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
const root = fileURLToPath(new URL("../", import.meta.url));
const tempRoot = realpathSync(tmpdir());
const consumer = realpathSync(mkdtempSync(join(tempRoot, "async-toolkit-consumer-")));
assert.equal(dirname(consumer), tempRoot);

try {
  const [pack] = JSON.parse(execFileSync(process.execPath, [
    npmCli, "pack", "--json", "--ignore-scripts", "--pack-destination", consumer,
  ], { cwd: root, encoding: "utf8" }));
  assert.equal(basename(pack.filename), pack.filename);
  const packedPaths = pack.files.map(({ path }) => path);
  for (const path of ["README.md", "LICENSE", "dist/index.js", "dist/index.d.ts"]) {
    assert.ok(packedPaths.includes(path), `Missing packed file: ${path}`);
  }

  writeFileSync(join(consumer, "package.json"), JSON.stringify({
    name: "async-toolkit-consumer-smoke-test",
    private: true,
    type: "module",
  }));
  execFileSync(process.execPath, [
    npmCli, "install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund",
    "--no-package-lock", join(consumer, pack.filename),
  ], { cwd: consumer, stdio: "inherit" });
  execFileSync(process.execPath, [
    "--input-type=module", "--eval",
    'import assert from "node:assert/strict"; import { mapLimit } from "async-toolkit"; assert.deepEqual(await mapLimit([1, 2], 2, value => value * 2), [2, 4]);',
  ], { cwd: consumer, stdio: "inherit" });

  const typeTests = join(root, "type-tests");
  const fixtures = readdirSync(typeTests).filter((name) => name.endsWith(".ts")).sort();
  assert.ok(fixtures.length > 0, "Expected TypeScript consumer fixtures");
  for (const name of fixtures) copyFileSync(join(typeTests, name), join(consumer, name));
  execFileSync(process.execPath, [
    tsc, "--target", "ES2022", "--module", "NodeNext", "--strict",
    "--noUncheckedIndexedAccess", "--noEmit", ...fixtures,
  ], { cwd: consumer, stdio: "inherit" });
  console.log("Packed library passed runtime and TypeScript consumer checks.");
} finally {
  assert.equal(realpathSync(consumer), consumer);
  rmSync(consumer, { recursive: true, force: true });
}
