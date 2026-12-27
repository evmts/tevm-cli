import { afterAll, describe, expect, it } from 'bun:test'
import { mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// End-to-end tests: spawn the real `tevm-run` binary the way a user's shell would.

const processTimeout = 60_000
const sourceDirectory = dirname(fileURLToPath(import.meta.url))
const packageDirectory = dirname(sourceDirectory)
const binary = join(sourceDirectory, 'tevm-run.js')

async function tevmRun(args: string[], cwd = packageDirectory, env: Record<string, string> = {}) {
	const proc = Bun.spawn(['bun', binary, ...args], {
		cwd,
		env: { ...process.env, ...env },
		stdout: 'pipe',
		stderr: 'pipe',
	})
	// Compiling the Solidity fixture can take tens of seconds from a cold
	// dependency/compiler cache, especially on shared CI runners.
	const timeoutId = setTimeout(() => proc.kill(), processTimeout)
	try {
		const exitCode = await proc.exited
		const stdout = await new Response(proc.stdout).text()
		const stderr = await new Response(proc.stderr).text()
		return { exitCode, stdout, stderr }
	} finally {
		clearTimeout(timeoutId)
		proc.kill()
	}
}

describe('tevm-run binary', () => {
	const directories: string[] = []
	const temporaryDirectory = () => {
		const directory = realpathSync(mkdtempSync(join(tmpdir(), 'tevm-run-e2e-')))
		directories.push(directory)
		return directory
	}

	afterAll(() => {
		for (const directory of directories) rmSync(directory, { recursive: true, force: true })
	})

	it(
		'runs a dash-prefixed filename after the argument separator',
		async () => {
			const cwd = temporaryDirectory()
			writeFileSync(join(cwd, '-file.ts'), 'console.log(JSON.stringify(process.argv.slice(2)))')
			// Bun consumes the first separator. The second reaches tevm-run.
			const { exitCode, stdout, stderr } = await tevmRun(['--', '--', '-file.ts', '--flag'], cwd)
			expect(exitCode, stderr).toBe(0)
			expect(stdout).toEndWith('["--flag"]\n')
		},
		processTimeout + 5_000,
	)

	it.each([
		['./example/vanilla.ts', 0],
		['./example/fail.ts', 1],
	] as const)(
		'cleans up the temporary config after %s',
		async (script, expected) => {
			const temp = temporaryDirectory()
			const { exitCode, stderr } = await tevmRun([script], packageDirectory, { TMPDIR: temp, TMP: temp, TEMP: temp })
			expect(exitCode, stderr).toBe(expected)
			expect(readdirSync(temp).filter((name) => name.startsWith('tevm-run-'))).toEqual([])
		},
		processTimeout + 5_000,
	)

	it(
		'runs a script that imports Solidity and logs only the script path',
		async () => {
			const { exitCode, stdout, stderr } = await tevmRun(['./example/example.ts'])
			expect(exitCode, stderr).toBe(0)
			expect(stdout.split('\n').filter((line) => line.startsWith('[tevm-run]'))).toEqual([
				'[tevm-run] ./example/example.ts',
			])
			expect(stdout).toInclude('success')
			expect(stdout.toLowerCase()).toInclude('address:  0x5fbdb2315678afecb367f032d93f642f64180aa3')
			expect(stdout).toInclude('SimpleContract.get():  20n')
		},
		processTimeout + 5_000,
	)

	it(
		'works from any working directory and forwards flags verbatim',
		async () => {
			const cwd = temporaryDirectory()
			const script = join(packageDirectory, 'example', 'args.ts')
			const { exitCode, stdout, stderr } = await tevmRun([script, '--network', 'optimism', '-v', 'two words'], cwd)
			expect(exitCode, stderr).toBe(0)
			expect(stderr).not.toInclude('preload not found')
			expect(JSON.parse(stdout.trim().split('\n').at(-1) ?? '')).toEqual(['--network', 'optimism', '-v', 'two words'])
		},
		processTimeout + 5_000,
	)

	it(
		'does not load the Solidity plugin for a script without Solidity imports',
		async () => {
			// Loading the plugin parses this config, so it would fail the script.
			const cwd = temporaryDirectory()
			writeFileSync(join(cwd, 'tevm.config.json'), '{ not json')
			const script = join(packageDirectory, 'example', 'vanilla.ts')
			const { exitCode, stdout, stderr } = await tevmRun([script], cwd)
			expect(exitCode, stderr).toBe(0)
			expect(stdout).toBe(`[tevm-run] ${script}\nsuccess\n`)
		},
		processTimeout + 5_000,
	)

	it(
		'reads the Tevm config from the starting directory when the script changes directory',
		async () => {
			const directory = temporaryDirectory()
			writeFileSync(join(directory, 'tevm.config.json'), '{ not json')
			const { exitCode, stdout, stderr } = await tevmRun(['./example/chdir.ts', directory])
			expect(exitCode, stderr).toBe(0)
			expect(stdout).toEndWith(`SimpleContract ${directory}\n`)
		},
		processTimeout + 5_000,
	)

	it(
		'exits non-zero and surfaces script output when the script fails',
		async () => {
			const { exitCode, stdout, stderr } = await tevmRun(['./example/fail.ts'])
			expect(exitCode).toBe(1)
			expect(stdout).toInclude('about to fail')
			expect(stderr).toInclude('Failed with code 3')
			expect(stderr).toInclude('intentional failure')
		},
		processTimeout + 5_000,
	)

	it(
		'prints usage and exits non-zero without a script path',
		async () => {
			const { exitCode, stderr } = await tevmRun([])
			expect(exitCode).toBe(1)
			expect(stderr).toInclude('Usage: tevm-run <scriptPath> [positionals...]')
		},
		processTimeout + 5_000,
	)
})

it(
	'runs the selected script from an embedded wrapper when an argument names the runner',
	async () => {
		const cwd = mkdtempSync(join(tmpdir(), 'tevm-run-embedded-'))
		try {
			const wrapper = join(cwd, 'wrapper.ts')
			writeFileSync(
				wrapper,
				`import { run } from ${JSON.stringify(new URL('./index.js', import.meta.url).href)}\nawait run()\n`,
			)
			const result = Bun.spawnSync(['bun', wrapper, './example/args.ts', '--mode', 'two words', 'tevm-run'], {
				cwd: packageDirectory,
				timeout: processTimeout,
			})
			expect(result.exitCode, result.stderr.toString()).toBe(0)
			expect(result.stdout.toString()).toContain(JSON.stringify(['--mode', 'two words', 'tevm-run']))
		} finally {
			rmSync(cwd, { recursive: true, force: true })
		}
	},
	processTimeout + 5000,
)
