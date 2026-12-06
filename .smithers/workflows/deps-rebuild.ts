import { Flow } from '@smthrs/flow'
import { Node } from '@smthrs/plan'
import { CiJob } from '@smthrs/sandbox'
import { Schema } from 'effect'

const depsBuildTest = CiJob.make('deps-build-test', {
	steps: [
		{
			name: 'check-entry-and-viem-override',
			run: 'node -e \'const fs = require("node:fs"); const root = JSON.parse(fs.readFileSync("package.json", "utf8")); const runPkg = JSON.parse(fs.readFileSync("packages/tevm-run/package.json", "utf8")); if (runPkg.main !== "./src/index.js" && runPkg.main !== "src/index.js") { console.error("tevm-run main entry drifted:", runPkg.main); process.exit(1); } console.log("viem override =", root.pnpm?.overrides?.viem, "tevm-run main =", runPkg.main);\'',
			timeoutSeconds: 60,
		},
		{
			name: 'install-build-test',
			run: 'pnpm install --frozen-lockfile && pnpm lint && pnpm typecheck && pnpm build && if command -v bun >/dev/null 2>&1; then pnpm test; else pnpm --filter @tevm/cli run test; fi',
			timeoutSeconds: 420,
		},
	],
})

const oidcAndDocsHygiene = CiJob.make('oidc-and-docs-hygiene', {
	steps: [
		{
			name: 'verify-oidc-and-links',
			run: 'test -s .github/workflows/release.yml && grep -q "id-token: write" .github/workflows/release.yml && ! grep -q "registry-url:" .github/workflows/release.yml && ! grep -q "NPM_TOKEN" .github/workflows/release.yml && ! grep -rn "utils.tevm.sh" docs/ README.md',
			timeoutSeconds: 60,
		},
		{
			name: 'build-docs-site',
			run: 'pnpm install --frozen-lockfile && pnpm docs:build',
			timeoutSeconds: 300,
		},
	],
})

export default Flow.make('deps-rebuild', {
	description:
		'Daily @tevm/* and viem dependency rebuild, tevm-run entry guard, OIDC release workflow guard, and docs build check for evmts/tevm-cli.',
	capabilities: ['sandbox:job'],
	modelInvocable: true,
	payload: {
		run: Schema.String,
		repo: Schema.String,
		sha: Schema.String,
		ref: Schema.String,
		event: Schema.String,
	},
	success: Schema.Struct({
		depsBuildTest: CiJob.Result,
		oidcAndDocsHygiene: CiJob.Result,
	}),
	body: (target) =>
		Node.all({
			depsBuildTest: depsBuildTest.call(target),
			oidcAndDocsHygiene: oidcAndDocsHygiene.call(target),
		}),
})
