# AGENTS.md — `evmts/tevm-cli`

## Repository Role

Standalone workspace housing the command-line tools for [TEVM](https://tevm.sh/):

- `packages/tevm-cli` (`@tevm/cli`) — the `tevm` CLI binary (Pastel + Ink interactive TUI, JSON envelope output, local fork sessions, JSON-RPC `serve` server).
- `packages/tevm-run` (`tevm-run`) — Bun-based script runner preloading `@tevm/bun-plugin` for Solidity imports.
- `docs/` (`@tevm/cli-docs`) — Vocs 2.x documentation site deployed to [cli.tevm.sh](https://cli.tevm.sh/).

## Non-Negotiable Invariants

1. **No Shell Interpolation / Injection:** `tevm-run` (`runArgs`) and `@tevm/cli` must pass arguments exclusively as typed `string[]` vectors to child processes—never concatenate untrusted flags, paths, ports, or RPC URLs into a shell string.
2. **Session Path Confinement:** `getSessionPath` must strictly enforce `/^[a-zA-Z0-9._-]+$/` so session names can never escape the session directory via `..`, `/`, `\`, or null bytes.
3. **Stable Machine-Readable JSON Envelope:** Whenever `--json` (or `TEVM_JSON=true`) is active, both successes (`formatJsonSuccess`) and errors (`formatGlobalOptionsError`, `formatJsonFailure`) must emit valid JSON with `ok: boolean` and `command: string`.
4. **Strict Formatting & Linting:** All source, script, and benchmark files must pass `pnpm lint` (Biome: tabs, single quotes, trailing commas, semicolons as needed).

## Verification Commands

```bash
pnpm lint               # Biome format + lint check across workspace
pnpm typecheck          # TypeScript checks across all packages
pnpm build              # Build @tevm/cli (dist/) and check tevm-run
pnpm test               # Unit, property, and real-binary CLI e2e tests
pnpm test:fuzz          # Adversarial CLI/flag/port/RPC-URL/injection fuzzer + fast-check suites
pnpm bench              # Reproducible warmup + p50/p95/p99/ops/s CLI & tevm-run benchmarks
pnpm bench -- --smoke   # Fast CI benchmark smoke run
```

## VCS Workflow

Use Jujutsu (`jj`) exclusively (never invoke raw `git`):

```bash
jj describe -m "feat: ..."
jj bookmark set main -r @
jj git push --bookmark main
```
