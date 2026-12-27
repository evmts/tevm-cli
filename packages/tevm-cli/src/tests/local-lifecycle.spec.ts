import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const binary = fileURLToPath(new URL('../../dist/cli.js', import.meta.url))
let directory: string
beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'tevm local sessions-'))
})
afterEach(() => rmSync(directory, { recursive: true, force: true }))

function invoke(args: string[], expected: number, session = '') {
	const result = spawnSync(process.execPath, [binary, ...args], {
		cwd: directory,
		encoding: 'utf8',
		env: { ...process.env, TEVM_SESSION_DIR: directory, TEVM_SESSION: session, TEVM_JSON: 'true' },
		timeout: 60000,
	})
	if (result.error) throw result.error
	expect(result.status, result.stderr || result.stdout).toBe(expected)
	expect(result.stderr).toBe('')
	const envelope = JSON.parse(result.stdout)
	expect(envelope.ok).toBe(expected === 0)
	expect(typeof envelope.command).toBe('string')
	return envelope
}

describe('offline session lifecycle', { timeout: 180000 }, () => {
	it('creates a local session at height zero and inspects it without rewriting the file', () => {
		const file = join(directory, 'demo.json')
		const created = invoke(['session', 'demo', '--local'], 0)
		expect(created).toMatchObject({
			command: 'session',
			session: 'demo',
			result: { name: 'demo', blockNumber: '0', path: file },
		})
		const original = readFileSync(file, 'utf8')
		const inspected = invoke(['session', 'demo'], 0)
		expect(inspected.result).toEqual(JSON.parse(original))
		expect(readFileSync(file, 'utf8')).toBe(original)
	})

	it('does not implicitly create a session during inspection', () => {
		const output = invoke(['session', 'absent'], 1)
		expect(output).toMatchObject({ command: 'session', session: 'absent' })
		expect(output.error.message).toContain('pass --fork or --local')
		expect(existsSync(join(directory, 'absent.json'))).toBe(false)
	})

	it('rejects a fork block without a fork before creating local state', () => {
		const output = invoke(['session', 'demo', '--local', '--fork-block', '12'], 1)
		expect(output.error.message).toBe('--fork-block requires --fork')
		expect(existsSync(join(directory, 'demo.json'))).toBe(false)
	})

	it('reports incompatible saved metadata in the session envelope and leaves it intact', () => {
		const file = join(directory, 'old.json')
		const text = JSON.stringify({ version: 99, name: 'old', updatedAt: '' })
		writeFileSync(file, text)
		const output = invoke(['session', 'old', '--local'], 1)
		expect(output).toMatchObject({ command: 'session', session: 'old' })
		expect(output.error.message).toContain('Unsupported or invalid TEVM session file')
		expect(readFileSync(file, 'utf8')).toBe(text)
	})

	it('persists mined blocks only in the explicit session even when another is inherited', () => {
		for (const name of ['first', 'second']) invoke(['session', name, '--local'], 0)
		const mined = invoke(['mine', '--session=second', '--block-count', '2'], 0, 'first')
		expect(mined.session).toBe('second')
		expect(JSON.parse(readFileSync(join(directory, 'first.json'), 'utf8')).blockNumber).toBe('0')
		expect(JSON.parse(readFileSync(join(directory, 'second.json'), 'utf8')).blockNumber).toBe('2')
	})

	it('honors a final JSON flag even when an invalid global option occurs earlier', () => {
		const output = invoke(['call', '--no-json', '--session=', '--json'], 1)
		expect(output).toEqual({ ok: false, command: 'call', error: { message: '--session requires a name' } })
	})
})
