import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const cliPath = fileURLToPath(new URL('../../dist/cli.js', import.meta.url))
let cwd: string
beforeEach(() => {
	cwd = mkdtempSync(join(tmpdir(), 'tevm-compile-'))
})
afterEach(() => rmSync(cwd, { recursive: true, force: true }))
function source(folder: string, body: string) {
	const path = join(cwd, 'src', folder)
	mkdirSync(path, { recursive: true })
	writeFileSync(join(path, 'Counter.sol'), '// SPDX-License-Identifier: MIT\npragma solidity ^0.8.20; ' + body)
}
function compile(...args: string[]) {
	const r = spawnSync(process.execPath, [cliPath, 'compile', ...args], {
		cwd,
		env: { ...process.env, TEVM_JSON: 'false', TEVM_SESSION: '', NO_COLOR: '1' },
		encoding: 'utf8',
		timeout: 60000,
	})
	if (r.error) throw r.error
	return r
}
describe('compiled CLI artifacts', () => {
	it('fails a human invocation with no sources', () => {
		const r = compile()
		expect(r.status).toBe(1)
		expect(r.stdout).toContain('No Solidity files')
	}, 75000)
	it('fails a human invocation on compiler diagnostics', () => {
		source('broken', 'contract Counter {')
		const r = compile()
		expect(r.status).toBe(1)
		expect(r.stdout).toContain('ParserError')
	}, 75000)
	it('fails before touching existing artifacts or writing unrelated ones', () => {
		source('a', 'contract A {} contract Counter {}')
		source('b', 'contract Counter { uint public b; }')
		const out = join(cwd, 'artifacts')
		mkdirSync(out)
		writeFileSync(join(out, 'Counter.json'), 'previous')
		const r = compile('--json')
		expect(r.status).toBe(1)
		const failure = JSON.parse(r.stdout)
		expect(failure).toMatchObject({ command: 'compile', ok: false })
		expect(failure.error.message.replaceAll('\\', '/')).toContain('src/a/Counter.sol:Counter')
		expect(failure.error.message.replaceAll('\\', '/')).toContain('src/b/Counter.sol:Counter')
		expect(readdirSync(out)).toEqual(['Counter.json'])
		expect(readFileSync(join(out, 'Counter.json'), 'utf8')).toBe('previous')
	}, 75000)
	it('rejects case collisions in human output', () => {
		source('a', 'contract Counter {}')
		source('b', 'contract counter {}')
		const r = compile()
		expect(r.status).toBe(1)
		expect(r.stdout).toContain('Conflicting artifact names')
	}, 75000)
	it('keeps flat names and ABIs for distinct contracts', () => {
		source('a', 'contract Counter { uint public count; }')
		source('b', 'contract Other {}')
		const r = compile('--json')
		expect(r.status).toBe(0)
		const data = JSON.parse(r.stdout)
		expect(data.result.artifacts.sort()).toEqual(['Counter', 'Other'].map((n) => join('artifacts', n + '.json')))
		expect(JSON.parse(readFileSync(join(cwd, 'artifacts', 'Counter.json'), 'utf8')).abi[0].name).toBe('count')
	}, 75000)
})
