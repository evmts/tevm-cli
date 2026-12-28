# Daily Repository Gardening — `evmts/tevm-cli`

Act as the autonomous maintainer of `evmts/tevm-cli` (`@tevm/cli` and `tevm-run`, docs at `https://cli.tevm.sh`). Work end-to-end on a clean isolated `jj` checkout rooted at `main@origin`.

## Canonical Daily Gardening Checklist

1. **Remove Dead Code & Clean Up Loose Ends**
   - Audit `packages/tevm-cli`, `packages/tevm-run`, and `docs/` for leftover config relics (`.prettierignore`, `.depcheckrc`, `.review-slices/`), Biome schema/preset drift (`pnpm lint`), and package entry accuracy (`packages/tevm-run/package.json` `main`/`module`/`types` must stay pointed to `src/index.js`, never the executable shebang `src/tevm-run.js`).

2. **Handle Unblocked Open Issues & PRs**
   - Triage open PRs and issues (`gh pr list`, `gh issue list`).
   - **HUMAN RELEASE GATE ON PR #1 (`changeset-release/main`):** Do **NOT** merge PR #1 until Will configures npm Trusted Publishing (2FA-gated on npmjs.com) linking `@tevm/cli` and `tevm-run` to `evmts/tevm-cli` + `release.yml`.

3. **Strictly Verify Docs, README, npm README & Vocs Site Links**
   - Keep `README.md`, `packages/tevm-cli/readme.md` (verified against live `tevm --help`, `call --help`, `contract --help`, `create --help` kebab-case flags), `docs/vocs.config.ts`, `docs/components/TevmSites.tsx`, and `docs/pages/ecosystem.mdx` accurate (`pnpm docs:build` passes, zero dead `https://utils.tevm.sh` links, homepage `https://cli.tevm.sh`).

4. **Add Useful Tests & Flake Resistance**
   - Keep `pnpm lint`, `pnpm typecheck`, `pnpm build`, `tevm-run` (`bun test` when `bun` is present), and `@tevm/cli` (`vitest`, preserving generous subprocess & JSON-RPC startup poll budgets) green.

5. **Repo-Specific Gardening Tasks (`evmts/tevm-cli`)**
   - Verify `.github/workflows/release.yml` preserves clean npm 11 OIDC Trusted Publishing (`id-token: write`, no `registry-url`, no empty `NPM_TOKEN`/`NODE_AUTH_TOKEN`, `fetch-depth: 0`, `concurrency`, `pnpm lint`).
   - Track the `viem` pin under `overrides` in `pnpm-workspace.yaml` so it can be retired/aligned once `evmts/tevm` ships `1.0.0`.

6. **Flag Major Issues & Blockers Clearly**
   - Report PR #1 npm Trusted Publishing gate status, cross-repo `viem` override alignment, and any upstream `@tevm/*` / Bun CLI breakage.

## Graduated Deterministic Smithers Cloud Workflows

The following recurring checks have already graduated into deterministic Smithers Cloud workflows in `.smithers/workflows/` (scheduled in `.smithers/factory.json`):

- **`gardening`** (`.smithers/workflows/gardening.ts`) — Daily at `35 7 * * *` (`America/Los_Angeles`) + manual trigger. Verifies prompt/manifest hygiene, Biome lint, workspace typecheck, build, and tests.
- **`deps-rebuild`** (`.smithers/workflows/deps-rebuild.ts`) — Daily at `5 4 * * *` (`America/Los_Angeles`) + manual trigger. Verifies `@tevm/*`/`viem` install, `tevm-run` entry guard, build, typecheck, tests, OIDC release workflow guard, and docs build.
