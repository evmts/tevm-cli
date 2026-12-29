import { afterEach, describe, expect, it } from 'bun:test'
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const timeout = 20_000
const directories: string[] = []

afterEach(() => {
	for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

// Exercise the package entrypoints from outside the workspace. Copy only the runtime
// files, and use a local plugin peer so no compiler download or RPC is involved.
function install() {
	const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'runner consumer ')))
	directories.push(cwd)
	const pkg = join(cwd, 'node_modules', 'tevm-run')
	const peer = join(cwd, 'node_modules', '@tevm', 'bun-plugin')
	mkdirSync(join(pkg, 'src'), { recursive: true })
	mkdirSync(peer, { recursive: true })
	for (const name of ['package.json', 'plugins.js', 'bunfig.toml', 'index.d.ts']) {
		copyFileSync(join(root, name), join(pkg, name))
	}
	for (const name of ['argsSchema', 'configPath', 'index', 'parseArgs', 'run', 'runArgs', 'tevm-run']) {
		const file = join('src', `${name}.js`)
		copyFileSync(join(root, file), join(pkg, file))
	}
	const manifest = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'))
	const bin = join(pkg, manifest.bin['tevm-run'])
	const write = (name: string, contents: string) => writeFileSync(join(cwd, name), contents)
	write('package.json', JSON.stringify({ name: 'consumer', type: 'module' }))
	writeFileSync(
		join(peer, 'package.json'),
		JSON.stringify({ name: '@tevm/bun-plugin', type: 'module', main: 'index.js' }),
	)
	const plugin = (contents: string) => writeFileSync(join(peer, 'index.js'), contents)
	plugin(`
		import { basename } from 'node:path'
		export function bunPluginTevm() {
			return {
				setup(builder) {
					builder.onLoad({ filter: /[.]sol$/ }, ({path}) => ({
						contents: 'export default ' + JSON.stringify(basename(path)),
						loader: 'js'
					}))
				}
			}
		}
	`)
	const spawn = (args: string[], code = 0) => {
		const child = Bun.spawnSync([process.execPath, ...args], {
			cwd,
			timeout,
			env: { ...process.env, TMPDIR: cwd, TMP: cwd, TEMP: cwd },
		})
		const stdout = child.stdout.toString()
		const stderr = child.stderr.toString()
		expect(child.exitCode, stdout + stderr).toBe(code)
		return { stdout, stderr }
	}
	function consumer(body: string) {
		write('consumer.ts', "import * as runner from 'tevm-run'\n" + body)
		return spawn(['./consumer.ts'])
	}
	return { bin, cwd, pkg, plugin, spawn, write, consumer }
}

describe('installed tevm-run consumer', () => {
	it(
		'resolves packaged resources from the public entrypoint, independent of cwd',
		() => {
			const { pkg, consumer } = install()
			const { stdout } = consumer('console.log(JSON.stringify([runner.pluginsPath, runner.configPath]))')
			expect(JSON.parse(stdout)).toEqual([join(pkg, 'plugins.js'), join(pkg, 'bunfig.toml')])
		},
		timeout + 5000,
	)

	it(
		'makes the exported schema directly usable with node:util',
		() => {
			const { consumer } = install()
			const { stdout } = consumer(`
			import { parseArgs } from 'node:util'
			const result = parseArgs({ ...runner.argsSchema, args: ['one', 'two'] })
			let rejected = false
			try { parseArgs({ ...runner.argsSchema, args: ['--unknown'] }) } catch (error) { rejected = error instanceof TypeError }
			console.log(JSON.stringify([result.positionals, rejected]))
		`)
			expect(JSON.parse(stdout)).toEqual([['one', 'two'], true])
		},
		timeout + 5000,
	)

	it(
		'uses the same runtime config through the public builder and resolver',
		() => {
			const { consumer, cwd } = install()
			const { stdout } = consumer(`
			const config = runner.resolveConfigPath()
			const command = runner.runArgs('demo.ts', [])
			console.log(JSON.stringify([config, command[1], await Bun.file(config).exists()]))
		`)
			const [config, flag, present] = JSON.parse(stdout)
			expect(flag).toBe(`--config=${config}`)
			expect(present).toBe(true)
			expect(dirname(dirname(config))).toBe(cwd)
			expect(existsSync(config)).toBe(false)
		},
		timeout + 5000,
	)

	it(
		'keeps a relative temp directory usable across directory changes and cleans it up',
		() => {
			const { consumer, cwd } = install()
			const { stdout } = consumer(`
			import { mkdirSync, existsSync } from 'node:fs'
			import { isAbsolute } from 'node:path'
			mkdirSync('temp')
			process.env.TMPDIR = process.env.TEMP = process.env.TMP = 'temp'
			const file = runner.resolveConfigPath()
			process.chdir('temp')
			console.log(JSON.stringify([file, isAbsolute(file), existsSync(runner.resolveConfigPath())]))
		`)
			const [file, absolute, readable] = JSON.parse(stdout)
			expect(absolute).toBe(true)
			expect(readable).toBe(true)
			expect(dirname(dirname(file))).toBe(join(cwd, 'temp'))
			expect(existsSync(dirname(file))).toBe(false)
		},
		timeout + 5000,
	)

	it(
		'removes partial writes immediately and only attaches an exit hook on success',
		() => {
			const { spawn, write } = install()
			write(
				'fail.ts',
				`
			import { mock } from 'bun:test'
			import * as fs from 'node:fs'
			const real = { ...fs }
			let failures = 2
			mock.module('node:fs', () => ({
				...real,
				writeFileSync(path, data) {
					real.writeFileSync(path, data)
					if (failures-- > 0) throw Error('disk full')
				}
			}))
			const { resolveConfigPath } = await import('tevm-run')
			const before = process.listenerCount('exit')
			for (let i = 0; i < 2; i++) {
				try { resolveConfigPath() } catch (error) { console.log(error.message) }
			}
			console.log('left', real.readdirSync('.').filter(name => name.startsWith('tevm-run-')).length)
			console.log('hooks', process.listenerCount('exit') - before)
			console.log('retry', real.existsSync(resolveConfigPath()), process.listenerCount('exit') - before)
		`,
			)
			const { stdout } = spawn(['./fail.ts'])
			expect(stdout).toBe('disk full\ndisk full\nleft 0\nhooks 0\nretry true 1\n')
		},
		timeout + 5000,
	)

	it(
		'leaves unrelated sibling files in the config directory without changing the exit status',
		() => {
			const { consumer } = install()
			const { stdout } = consumer(`
			import { join, dirname } from 'node:path'
			const config = runner.resolveConfigPath()
			const sibling = join(dirname(config), 'output.txt')
			await Bun.write(sibling, 'keep')
			console.log(JSON.stringify({ config, sibling }))
		`)
			const { config, sibling } = JSON.parse(stdout)
			expect(existsSync(config)).toBe(false)
			expect(readFileSync(sibling, 'utf8')).toBe('keep')
		},
		timeout + 5000,
	)

	it(
		'does not register additional exit hooks on repeated command construction',
		() => {
			const { consumer } = install()
			const { stdout } = consumer(`
			const before = process.listenerCount('exit')
			for (let i = 0; i < 50; i++) runner.runArgs('file.ts', [String(i)])
			console.log(process.listenerCount('exit') - before)
		`)
			expect(stdout.trim()).toBe('1')
		},
		timeout + 5000,
	)

	it(
		'runs the manifest binary with a local peer loader and a dynamic Solidity import',
		() => {
			const { bin, write, spawn } = install()
			write('Number.s.sol', 'contract Number {}')
			write('read.ts', "console.log((await import('./Number.s.sol')).default)")
			const { stdout } = spawn([bin, './read.ts'])
			expect(stdout).toBe('[tevm-run] ./read.ts\nNumber.s.sol\n')
		},
		timeout + 5000,
	)

	it(
		'passes explicit programmatic arguments instead of the wrapper argument vector',
		() => {
			const { write, spawn } = install()
			write('script.ts', 'console.log(JSON.stringify(process.argv.slice(2)))')
			write(
				'wrapper.ts',
				`
			import { run } from 'tevm-run'
			const result = await run(['./script.ts', 'chosen'])
			console.log('captured', result.text().trim())
		`,
			)
			const { stdout } = spawn(['./wrapper.ts', './unselected.ts', 'ignored'])
			expect(stdout).toBe('[tevm-run] ./script.ts\n["chosen"]\ncaptured ["chosen"]\n')
		},
		timeout + 5000,
	)

	it(
		'delivers literal separators to the script through both the binary and run()',
		() => {
			const { bin, write, consumer, spawn } = install()
			write('echo.ts', 'console.log(JSON.stringify(process.argv.slice(2)))')
			for (const args of [['--'], ['--', '--', '', 'end'], ['first', '--', 'last']]) {
				const expected = `[tevm-run] ./echo.ts\n${JSON.stringify(args)}\n`
				expect(spawn([bin, './echo.ts', ...args]).stdout).toBe(expected)
				expect(consumer(`await runner.run(${JSON.stringify(['./echo.ts', ...args])})`).stdout).toBe(expected)
			}
		},
		timeout + 5000,
	)

	it(
		'rejects a nonzero exit even when the caller disabled shell exceptions',
		() => {
			const { write, consumer } = install()
			write('failed.ts', 'process.exit(17)')
			const { stdout } = consumer(`
			import { $ } from 'bun'
			$.nothrow()
			try { await runner.run(['./failed.ts']) } catch (error) { console.log('rejected', error.cause.exitCode) }
			console.log('caller', (await $\`bun ./failed.ts\`).exitCode)
		`)
			expect(stdout).toEndWith('rejected 17\ncaller 17\n')
		},
		timeout + 5000,
	)

	it(
		'keeps output and exit status separate for concurrent programmatic calls',
		() => {
			const { write, consumer } = install()
			write('first.ts', "await Bun.sleep(10); console.log('first')")
			write('second.ts', "console.log('second')")
			const { stdout } = consumer(`
			const outputs = await Promise.all([runner.run(['./first.ts']), runner.run(['./second.ts'])])
			console.log(JSON.stringify(outputs.map(out => [out.exitCode, out.text().trim()])))
		`)
			expect(JSON.parse(stdout.trim().split('\n').at(-1)!)).toEqual([
				[0, 'first'],
				[0, 'second'],
			])
		},
		timeout + 5000,
	)

	it(
		'a failed embedded invocation does not poison the next operation',
		() => {
			const { write, consumer } = install()
			write('bad.ts', 'process.exit(6)')
			write('ok.ts', "console.log('recovered')")
			const { stdout, stderr } = consumer(`
			try { await runner.run(['./bad.ts']) } catch (e) { console.log('cause', e.cause.exitCode) }
			const output = await runner.run(['./ok.ts'])
			console.log('next', output.exitCode, output.text().trim())
		`)
			expect(stderr).toContain('Failed with code 6')
			expect(stdout).toContain('cause 6')
			expect(stdout).toEndWith('next 0 recovered\n')
		},
		timeout + 5000,
	)

	it(
		'uses the test-specific preload when a consumer launches bun test with the generated config',
		() => {
			const { write, consumer } = install()
			write('Fixture.sol', 'contract Fixture {}')
			write(
				'peer.test.ts',
				`
			import { expect, test } from 'bun:test'
			import name from './Fixture.sol'
			test('peer active', () => expect(name).toBe('Fixture.sol'))
		`,
			)
			const { stdout } = consumer(`
			const suite = Bun.spawnSync([process.execPath, 'test', '--config=' + runner.resolveConfigPath(), './peer.test.ts'])
			if (suite.exitCode !== 0) throw new Error(suite.stderr.toString())
			console.log('suite passed')
		`)
			expect(stdout.trim()).toBe('suite passed')
		},
		timeout + 5000,
	)
})

describe('lazy Solidity peer lifecycle', () => {
	// Each fixture runs in its own Bun process so a cached loader cannot leak across cases.
	function fixture(setup: string, program: string, code = 0) {
		const { bin, write, plugin, spawn, cwd } = install()
		plugin(`
			import { basename } from 'node:path'
			console.log('peer imported')
			export function bunPluginTevm(options) {
				return { setup(builder) {
					console.log('setup')
					${setup}
				} }
			}
		`)
		write('A.sol', 'contract A {}')
		write('B.s.sol', 'contract B {}')
		write('demo.ts', program)
		mkdirSync(join(cwd, 'work'))
		return { ...spawn([bin, './demo.ts'], code), cwd }
	}
	const loader = `
		builder.onLoad({filter: /[.]sol$/}, ({ path }) => {
			console.log('load', basename(path))
			return { loader: 'js', contents: 'export default ' + JSON.stringify(basename(path)) }
		})
	`

	it(
		'waits for asynchronous peer setup before resolving the first import',
		() => {
			const setup = `return Bun.sleep(5).then(() => { ${loader} })`
			const { stdout } = fixture(setup, "console.log('resolved', (await import('./A.sol')).default)")
			expect(stdout).toEndWith('setup\nload A.sol\nresolved A.sol\n')
		},
		timeout + 5000,
	)

	it(
		'shares in-flight setup across parallel imports without merging their results',
		() => {
			const { stdout } = fixture(
				`return Bun.sleep(5).then(() => { ${loader} })`,
				`
			const files = await Promise.all([import('./A.sol'), import('./B.s.sol')])
			console.log(JSON.stringify(files.map(file => file.default)))
		`,
			)
			expect(stdout.split('\n').filter((line) => line === 'setup')).toHaveLength(1)
			expect(stdout).toEndWith('["A.sol","B.s.sol"]\n')
		},
		timeout + 5000,
	)

	it(
		'ignores peer resolution hooks while retaining its Solidity load callback',
		() => {
			const { stdout } = fixture(
				`
			builder.onResolve({ filter: /.*/ }, () => { throw Error('unexpected resolution') })
			${loader}
		`,
				"await import('./A.sol')",
			)
			expect(stdout).toEndWith('load A.sol\n')
		},
		timeout + 5000,
	)

	it(
		'reports a peer that finished setup without registering its loader',
		() => {
			const { stderr } = fixture('return undefined', "await import('./A.sol')", 1)
			expect(stderr).toContain('@tevm/bun-plugin did not register a Solidity loader')
		},
		timeout + 5000,
	)

	it(
		'restores the script directory after synchronous setup failure',
		() => {
			const { stdout, cwd } = fixture(
				"throw Error('setup stopped')",
				`
			process.chdir('work')
			try { await import('./A.sol') } catch (error) { console.log(error.message, process.cwd()) }
		`,
			)
			expect(stdout).toContain('setup stopped')
			expect(stdout).toContain(join(cwd, 'work'))
		},
		timeout + 5000,
	)

	it(
		'restores the caller directory before asynchronous setup resumes',
		() => {
			const { stdout, cwd } = fixture(
				`
			console.log('before', process.cwd())
			return Bun.sleep(5).then(() => {
				console.log('after', process.cwd())
				${loader}
			})
		`,
				"process.chdir('work'); await import('./A.sol')",
			)
			expect(stdout).toContain(`before ${cwd}\n`)
			expect(stdout).toContain(`after ${join(cwd, 'work')}\n`)
		},
		timeout + 5000,
	)

	it(
		'propagates a rejected setup instead of substituting a missing-loader error',
		() => {
			const { stderr } = fixture(
				"return Promise.reject(Error('cannot configure peer'))",
				"await import('./B.s.sol')",
				1,
			)
			expect(stderr).toContain('cannot configure peer')
			expect(stderr).not.toContain('did not register a Solidity loader')
		},
		timeout + 5000,
	)

	it(
		'retries a rejected peer setup on the next contract import',
		() => {
			const { stdout } = fixture(
				`
			if (!globalThis.attempted) {
				globalThis.attempted = true
				return Promise.reject(Error('setup unavailable'))
			}
			${loader}
		`,
				`
			try { await import('./A.sol') } catch (error) { console.log(error.message) }
			console.log('second', (await import('./B.s.sol')).default)
		`,
			)
			expect(stdout).toEndWith('setup unavailable\nsetup\nload B.s.sol\nsecond B.s.sol\n')
		},
		timeout + 5000,
	)

	it(
		'a failed individual load leaves the initialized loader available for a different contract',
		() => {
			const { stdout } = fixture(
				`
			builder.onLoad({filter: /[.]sol$/}, ({path}) => {
				if (basename(path) === 'A.sol') throw Error('first file failed')
				return { loader: 'js', contents: 'export default 42' }
			})
		`,
				`
			try { await import('./A.sol') } catch { console.log('first rejected') }
			console.log('second', (await import('./B.s.sol')).default)
		`,
			)
			expect(stdout.split('\n').filter((line) => line === 'setup')).toHaveLength(1)
			expect(stdout).toEndWith('first rejected\nsecond 42\n')
		},
		timeout + 5000,
	)

	it(
		'does not mistake a TypeScript module with .sol in its basename for a contract',
		() => {
			const { write, plugin, bin, spawn } = install()
			plugin("throw Error('loaded too early')")
			write('metadata.sol.ts', 'export const value = 42')
			write('metadata.ts', "import { value } from './metadata.sol.ts'; console.log(value)")
			expect(spawn([bin, './metadata.ts']).stdout).toEndWith('42\n')
		},
		timeout + 5000,
	)
})
