# Contributing

See [open issues](https://github.com/SalmonSama/github-achievement-lab/issues) for scoped work with acceptance criteria. For changes to queue or cache performance, use the benchmark documented in the README and describe the workload and Node.js version in your pull request.

1. Fork or clone the repository and create a branch from `main`.
2. Run `npm ci` with Node.js 22 or later.
3. Add tests for changed behavior and update the README when the public API changes.
4. Run `npm test` and describe the change and verification in your pull request.

Run `npm run check:package` when changing exports, build output, or package metadata. CI checks the packed library on Linux and Windows.

## Pair programming

Two contributors can pair on an implementation, a regression test, or a benchmark and submit it as a shared change. Agree on attribution with everyone who contributed. Use each real contributor's GitHub-linked email or GitHub-provided noreply address. With consent, leave a blank line after the commit message and add one trailer per additional author.

```text
Co-authored-by: Contributor Name <github-linked-email@example.com>
```

Before merging, check that GitHub shows the intended co-authors. If the merge combines commits, preserve the relevant trailers in the final commit.
