import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('./check-dependencies.mjs', import.meta.url))
const { packageManager } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

function check(t, overrides, main = 'src/index.js') {
	const cwd = mkdtempSync(join(tmpdir(), 'tevm-deps-'))
	t.after(() => rmSync(cwd, { recursive: true, force: true }))
	mkdirSync(join(cwd, 'packages/tevm-run'), { recursive: true })
	writeFileSync(join(cwd, 'package.json'), JSON.stringify({ packageManager }))
	writeFileSync(join(cwd, 'packages/tevm-run/package.json'), JSON.stringify({ main }))
	writeFileSync(join(cwd, 'pnpm-workspace.yaml'), `packages:\n  - packages/*\n${overrides}\n`)
	return spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' })
}

test('reports the workspace override before installation', (t) => {
	const result = check(t, 'overrides:\n  "viem": "2.46.0"', './src/index.js')
	assert.equal(result.status, 0, result.stderr)
	assert.match(result.stdout, /viem override = 2\.46\.0 /)
})

test('rejects a workspace without a viem override', (t) => {
	const result = check(t, 'overrides:\n  other: 1.2.3')
	assert.equal(result.status, 1)
	assert.match(result.stderr, /Missing viem override/)
})

test('still rejects an unexpected tevm-run entry point', (t) => {
	const result = check(t, 'overrides:\n  viem: 2.46.0', 'src/other.js')
	assert.equal(result.status, 1)
	assert.match(result.stderr, /tevm-run main entry drifted/)
})
