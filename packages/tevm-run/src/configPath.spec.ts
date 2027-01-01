import { expect, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { configPath, pluginsPath, resolveConfigPath } from './configPath.js'

test('should return config path', () => {
	expect(configPath).toBe(join(__dirname, '..', 'bunfig.toml'))
})

test('should point pluginsPath at the packaged plugins.js', () => {
	expect(pluginsPath).toBe(join(__dirname, '..', 'plugins.js'))
	expect(isAbsolute(pluginsPath)).toBe(true)
	expect(existsSync(pluginsPath)).toBe(true)
})

test('resolveConfigPath writes and caches a bunfig with an absolute preload path', () => {
	const first = resolveConfigPath()
	const second = resolveConfigPath()

	expect(second).toBe(first)
	expect(isAbsolute(first)).toBe(true)
	expect(existsSync(first)).toBe(true)

	const contents = readFileSync(first, 'utf8')
	expect(contents).toContain(`preload = [${JSON.stringify(pluginsPath)}]`)
	expect(contents).toContain('auto = "fallback"')
})

// Six choices per step: resolve directly, build a command, or reject an empty
// script, each with either a usable temp directory or a regular file in its place.
const requests = (directory: string) =>
	[null, 'job.ts', ''].flatMap((script) => [directory, 'blocked'].map((root) => ({ root, script })))

// A final valid resolve must work even if both prior attempts failed.
const traces = requests('a').flatMap((first) =>
	requests('b').map((second) => [first, second, { root: 'a', script: null }]),
)

// The earliest valid request to a usable root determines the owner for the entire prefix.
function model(trace: (typeof traces)[number]) {
	return trace.map(({ script }, index) => {
		const owner = trace.slice(0, index + 1).find((step) => step.script !== '' && step.root !== 'blocked')
		const result = script === '' ? 'No script path provided.' : (owner?.root ?? 'ENOTDIR')
		return { result, directories: owner ? 1 : 0, paths: owner ? 1 : 0 }
	})
}

// Isolate the process-wide cache and observe the actual filesystem before exit.
const probe = `
	import { readdirSync, statSync } from 'node:fs'
	import { dirname, relative, resolve } from 'node:path'
	import { resolveConfigPath, runArgs } from ${JSON.stringify(new URL('./index.js', import.meta.url).href)}

	const files = new Set()
	function request({ root, script }) {
		process.env.TMPDIR = process.env.TMP = process.env.TEMP = resolve(root)
		let path
		try {
			path = script === null ? resolveConfigPath() : runArgs(script, [])[1].slice('--config='.length)
		} catch (error) {
			return error.code ?? error.message
		}
		if (!statSync(path).isFile()) throw Error('missing config')
		files.add(path)
		return relative(process.cwd(), dirname(dirname(path)))
	}
	const observations = JSON.parse(process.argv[1]).map((step) => {
		const result = request(step)
		const directories = readdirSync('a').length + readdirSync('b').length
		return { result, directories, paths: files.size }
	})
	console.log(JSON.stringify(observations))
	process.exitCode = 23
`

test('caches only the first successful config and removes it on nonzero exit for all 36 request pairs', () => {
	const cwd = mkdtempSync(join(tmpdir(), 'tevm-run-cache-'))
	try {
		mkdirSync(join(cwd, 'a'))
		mkdirSync(join(cwd, 'b'))
		writeFileSync(join(cwd, 'blocked'), 'keep')
		expect(traces).toHaveLength(36)
		for (const trace of traces) {
			const label = JSON.stringify(trace)
			const child = Bun.spawnSync([process.execPath, '--no-install', '-e', probe, label], { cwd, timeout: 5000 })
			expect(child.exitCode, label + child.stderr.toString()).toBe(23)
			expect(JSON.parse(child.stdout.toString()), label).toEqual(model(trace))
			expect(readdirSync(join(cwd, 'a')), label).toEqual([])
			expect(readdirSync(join(cwd, 'b')), label).toEqual([])
			expect(readFileSync(join(cwd, 'blocked'), 'utf8'), label).toBe('keep')
		}
	} finally {
		rmSync(cwd, { recursive: true, force: true })
	}
}, 30_000)
