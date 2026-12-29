# TEVM CLI

This repository contains the app-shaped command-line tools for
[TEVM](https://tevm.sh/):

- [`@tevm/cli`](./packages/tevm-cli) provides the `tevm` binary and its
  Ink-powered interactive interface.
- [`tevm-run`](./packages/tevm-run) provides a Bun-based runner for TEVM
  scripts.

The packages were extracted from
[`evmts/tevm`](https://github.com/evmts/tevm) with their
Git history intact. Core TEVM packages remain independently published npm
dependencies, so this repository can be versioned and released on its own.

## Run from this checkout

Use Node.js 26.15.1 and pnpm 12.30.1 at the repository root. The current
checkout provides a `tevm` binary. The published `@tevm/cli@0.0.0` exposes
`create-tevm-app`, and `@tevm/cli@1.0.0-rc.151` exposes `cli`. Build locally to
use the command set and dependency versions in this repository.

```sh
pnpm install --frozen-lockfile
pnpm --filter @tevm/cli build
export TEVM_CLI="$PWD/packages/tevm-cli/dist/cli.js"
node "$TEVM_CLI" --version
node "$TEVM_CLI" session local --local --json
```

In the same shell, substitute `node "$TEVM_CLI"` for `tevm` in the
[CLI examples](packages/tevm-cli/readme.md). For a Bun script, run the
[local runner](packages/tevm-run/readme.md) against the included Solidity example.

```sh
export TEVM_RUNNER="$PWD/packages/tevm-run/src/tevm-run.js"
(cd packages/tevm-run && bun "$TEVM_RUNNER" ./example/example.ts)
```

The included example reads `20n` from `SimpleContract.get()`.

## Test the packed CLI outside the workspace

After building the checkout, run these commands from the repository root.
The isolated npm project uses the versions from the workspace lockfile. The subshell removes it on exit, including after a failed install.
With `@tevm/evm@1.0.0-next.148`, a fresh install can select
`@ethereumjs/evm@10.2.0`, which no longer exports `EOFContainer`. That stops
the CLI before even `--help` can run.

```sh
(
  consumer=$(mktemp -d) || exit 1
  trap 'rm -r -- "$consumer"' EXIT
  archive=$(cd packages/tevm-cli && npm pack --silent --ignore-scripts --pack-destination "$consumer") &&
  (
    cd "$consumer" &&
    npm init -y &&
    npm install --ignore-scripts --save-exact "./$archive" @ethereumjs/evm@10.1.2 @ethereumjs/vm@10.1.2 viem@2.46.0 &&
    ./node_modules/.bin/tevm --version &&
    TEVM_SESSION_DIR="$consumer/sessions" ./node_modules/.bin/tevm session local --local --json
  )
)
```

## Development

This workspace uses Node 26 and pnpm 12.

```sh
nvm use
npm install --global pnpm@12.30.1
pnpm install
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:fuzz
pnpm bench
```

`tevm-run` itself executes and tests scripts with Bun, so Bun must also be
installed when working on that package. See [`AGENTS.md`](./AGENTS.md) for
maintainer invariants, security boundaries, and `jj` workflow conventions.

### Test, Fuzz & Benchmark Suites

| Suite | Command | What it covers |
| --- | --- | --- |
| Unit + e2e | `pnpm test` | Both packages. `tevm-cli` builds first, then spawns the real `tevm` binary (`src/tests/`); `tevm-run` spawns the real `tevm-run` binary (`src/tevm-run.spec.ts`). |
| CLI e2e only | `pnpm --filter @tevm/cli test:e2e` | `--help`, `--version`, unknown commands, missing `--session` names, bad sessions, plus full session, deploy, and `serve` flows. |
| Adversarial Fuzz | `pnpm test:fuzz` | Deterministic 750-trial adversarial CLI args/flags/ports/RPC-URLs/injection fuzzer (`scripts/fuzz.mjs`) plus 5,000-run `fast-check` suites for `@tevm/cli` and `tevm-run`. |
| Tooling regressions | `node --test scripts/tooling.test.mjs` | After building the CLI, check benchmark output and verify that dropped script arguments fail the fuzz suite. |
| Benchmarks | `pnpm bench` | Reproducible warmup + `p50`/`p95`/`p99`/`IQR`/`ops/s` microbenchmarks (`bench/run.mjs`) measuring CLI option parsing, session helpers, JSON envelope serialization, and `tevm-run` dispatch throughput (`-- --smoke` for CI). |
| Vitest Benchmarks | `pnpm bench:vitest` | Per-package Vitest benchmark suites for `@tevm/cli` and `tevm-run`. |

Tests that need a live fork RPC read `TEVM_RPC_URLS_MAINNET` and
`TEVM_RPC_URLS_OPTIMISM`. Locally they fall back to public RPCs; in CI they skip
when those secrets are absent.

## Documentation

The documentation site lives in [`docs/`](./docs) and is built with
[Vocs](https://vocs.dev) 2.x.

```sh
pnpm docs        # dev server
pnpm docs:build  # static build to docs/dist/public
pnpm docs:preview
```

The Docs workflow validates the static build and uploads the artifact. Vercel's Git
integration deploys `main` to [cli.tevm.sh](https://cli.tevm.sh/) and posts preview
deployments on pull requests.

## Releases

Changesets describe version changes. Merges to `main` create or update a
release pull request; merging that release pull request publishes public npm
packages with provenance once npm trusted publishing is configured for
`evmts/tevm-cli` and `release.yml`.

Package documentation is hosted at [cli.tevm.sh](https://cli.tevm.sh/). The
umbrella TEVM documentation remains at [tevm.sh](https://tevm.sh/).

## License

MIT

## Verification and performance

| Gate | Command | Coverage |
| --- | --- | --- |
| Unit and integration | `pnpm test` | Exercises both binaries, persisted sessions, Solidity imports and pinned-chain RPC responses. Configure the mainnet and Optimism RPC variables for live tests in CI. |
| JSON mode | `(cd verify/lean && lake build) && node verify/differential.mjs` | After building the CLI, checks JSON mode against the Lean model, error routing and JSON error envelopes across 5,602 argument vectors. Also compares 1,536 runner argument vectors with the Lean prefix model and verifies that empty script paths fail. |
| SMT | `python3 verify/smt/run_smt_suite.py` | Checks 7 production file digests, then asks Z3 for satisfiable premises and an unsatisfiable counterexample for each of 5 models. The path model assumes POSIX mkdtemp semantics. |
| Runtime boundaries | `python3 scripts/check-safety-audit.py` | Reconciles 29 reviewed runtime file hashes in [SAFETY.md](SAFETY.md) against the production scanner. |
| Fuzzing | `pnpm test:fuzz` | Exercises CLI options, session names, JSON envelopes and script argument forwarding. |
| Benchmarks | `pnpm bench -- --json` | Checks expected outputs before timing 7 workloads. Reports p50, p95, p99, IQR and operations per second. |

## Tested behavior

The fuzz runner rejects trial counts outside the safe integer range. For example, `node scripts/fuzz.mjs --trials 9007199254740993` exits with status 1 and reports the original value even before you build the CLI.

The [tooling tests](scripts/tooling.test.mjs) run the benchmark reporter and check that each workload includes its interquartile range. They also check that fuzz seeds cover the unsigned 32-bit range and that a dropped argument fails the fuzz run.

The [release and link checks](scripts/check-release-links.test.mjs) also verify that missing documentation inputs fail the scan.

Run from the repository root.

```sh
node --test scripts/check-release-links.test.mjs && sh scripts/check-release-links.sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm --filter @tevm/cli build
node --test --test-concurrency=1 scripts/tooling.test.mjs scripts/check-dependencies.test.mjs
```

If you change a linked test, update this guide in the same change. [How Smithers checks changes](https://github.com/smithersai/action/blob/201f5da6e2334d60b13ad220f33c391a5403cbab/docs/impact.md)
