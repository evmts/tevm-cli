import { Flow } from '@smthrs/flow'
import { Node } from '@smthrs/plan'
import { CiJob } from '@smthrs/sandbox'
import { Schema } from 'effect'

const promptCheck = CiJob.make('gardening-prompt', {
	steps: [
		{
			name: 'verify-prompt',
			run: 'test -s .smithers/prompts/gardening.md && head -n 5 .smithers/prompts/gardening.md',
			timeoutSeconds: 60,
		},
		{
			name: 'verify-manifest',
			run: 'node -e \'const fs = require("node:fs"); const m = JSON.parse(fs.readFileSync(".smithers/factory.json", "utf8")); if (m.apiVersion !== 1 || !Array.isArray(m.contributes?.triggers)) process.exit(1); console.log("triggers:", m.contributes.triggers.length)\'',
			timeoutSeconds: 60,
		},
	],
})

const lintBuildTest = CiJob.make('lint-build-test', {
	steps: [
		{
			name: 'install-deps',
			run: 'pnpm install --frozen-lockfile',
			timeoutSeconds: 300,
		},
		{
			name: 'lint-typecheck-build',
			run: 'pnpm lint && pnpm typecheck && pnpm build',
			timeoutSeconds: 300,
		},
		{
			name: 'workspace-tests',
			run: 'if command -v bun >/dev/null 2>&1; then pnpm test; else pnpm --filter @tevm/cli run test; fi',
			timeoutSeconds: 360,
		},
	],
})

export default Flow.make('gardening', {
	description:
		'Daily repository gardening for evmts/tevm-cli: prompt hygiene, Biome lint, workspace typecheck, build, and CLI/tevm-run tests.',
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
		promptCheck: CiJob.Result,
		lintBuildTest: CiJob.Result,
	}),
	body: (target) =>
		Node.all({
			promptCheck: promptCheck.call(target),
			lintBuildTest: lintBuildTest.call(target),
		}),
})
