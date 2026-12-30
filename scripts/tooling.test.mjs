import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))

function run(...args) {
	return spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' })
}

test('benchmark reports include IQR for every workload', () => {
	const text = run('bench/run.mjs', '--smoke')
	const json = run('bench/run.mjs', '--smoke', '--json')
	assert.equal(text.status, 0, text.stderr)
	assert.equal(json.status, 0, json.stderr)
	const rows = text.stdout.trimEnd().split('\n').slice(1)
	const { results } = JSON.parse(json.stdout)
	assert.ok(results.length > 0)
	assert.equal(rows.length, results.length)
	for (const [index, { name, iqrNs }] of results.entries()) {
		assert.ok(Number.isFinite(iqrNs) && iqrNs >= 0, name)
		assert.ok(rows[index].trimStart().startsWith(name), name)
		assert.match(rows[index], /\biqr=\s*\d+(?:\.\d+)?ns\b/)
	}
})

test('fuzzing fails when dispatch drops a forwarded argument', (t) => {
	const dir = mkdtempSync(join(tmpdir(), 'tevm-fuzz-'))
	t.after(() => rmSync(dir, { recursive: true, force: true }))
	const runner = join(dir, 'packages/tevm-run/src')
	mkdirSync(runner, { recursive: true })
	mkdirSync(join(dir, 'scripts'))
	symlinkSync(join(root, 'packages/tevm-cli'), join(dir, 'packages/tevm-cli'), 'junction')
	const script = join(dir, 'scripts/fuzz.mjs')
	copyFileSync(join(root, 'scripts/fuzz.mjs'), script)
	copyFileSync(join(root, 'scripts/fuzz-options.mjs'), join(dir, 'scripts/fuzz-options.mjs'))
	const source = new URL('../packages/tevm-run/src/', import.meta.url)
	writeFileSync(join(runner, 'parseArgs.js'), `export { parseArgs } from '${source}parseArgs.js'`)
	writeFileSync(
		join(runner, 'runArgs.js'),
		`import { runArgs as dispatch } from '${source}runArgs.js'
		export const runArgs = (script, args) => dispatch(script, args.slice(0, -1))`,
	)
	const result = run(script, '--trials', '10')
	assert.equal(result.status, 1, result.stderr)
	assert.match(result.stderr, /forwarded arg 3 mutated/)
	assert.doesNotMatch(result.stdout, /fuzz OK/)
})

test('fuzz seeds cover the full unsigned 32-bit range without wrapping', () => {
	for (const seed of [0, 0xffffffff]) {
		const result = run('scripts/fuzz.mjs', '--trials', '1', '--seed', String(seed))
		assert.equal(result.status, 0, result.stderr)
		assert.ok(result.stdout.includes(`[seed=0x${seed.toString(16)}]`))
	}
	assert.match(run('scripts/fuzz.mjs', '--trials', '0').stderr, /Invalid --trials value/)
	for (const seed of ['', '-1', '4294967296', '4294967297']) {
		const result = run('scripts/fuzz.mjs', '--trials', '1', '--seed', seed)
		assert.equal(result.status, 1)
		assert.match(result.stderr, /Invalid --seed value/)
	}
})

test('rejects rounded trial counts before requiring the built CLI', () => {
	const result = spawnSync(process.execPath, ['scripts/fuzz.mjs', '--trials', '9007199254740993'], {
		encoding: 'utf8',
		timeout: 5000,
	})
	assert.equal(result.status, 1)
	assert.match(result.stderr, /Invalid --trials value: 9007199254740993/)
})

test('packed CLI check cleans a relative temporary directory after installation fails', (t) => {
	const cwd = mkdtempSync(join(tmpdir(), 'packed cli '))
	t.after(() => rmSync(cwd, { recursive: true, force: true }))
	mkdirSync(join(cwd, 'packages/tevm-cli'), { recursive: true })
	mkdirSync(join(cwd, 'scratch'))
	const command = (name, body) => writeFileSync(join(cwd, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
	command('mktemp', 'mkdir "scratch/consumer dir" && echo "scratch/consumer dir"')
	command(
		'npm',
		'if [ "$1" = pack ]; then touch "$5/test.tgz" && echo test.tgz; else test -f ./test.tgz && exit 42; fi',
	)
	const result = spawnSync('bash', [join(root, 'scripts/check-packed-cli.sh')], {
		cwd,
		env: { ...process.env, PATH: `${cwd}:${process.env.PATH}` },
		encoding: 'utf8',
	})
	assert.equal(result.status, 42, result.stderr)
	assert.deepEqual(readdirSync(join(cwd, 'scratch')), [])
})
