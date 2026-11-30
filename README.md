# Async Toolkit

[![CI](https://github.com/SalmonSama/github-achievement-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/SalmonSama/github-achievement-lab/actions/workflows/ci.yml)

TypeScript utilities for controlling concurrency in Node.js scripts and tools. The compiled ESM modules have no runtime dependencies.

## Build and test

Requires Node.js 22 or later.

```sh
npm ci
npm test
```

Run `npm run build` to produce JavaScript and TypeScript declarations in `dist/`.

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

## Wait with cancellation

Use `sleep(milliseconds, signal?)` to wait between polling attempts or to pause before retrying. Pass an `AbortSignal` to stop the wait early. The promise rejects with the signal's abort reason.

```js
import { sleep } from "./dist/index.js";

await sleep(250, AbortSignal.timeout(1_000));
```

## Contributing

See the [contribution guide](CONTRIBUTING.md). The project is available under the [MIT License](LICENSE).
