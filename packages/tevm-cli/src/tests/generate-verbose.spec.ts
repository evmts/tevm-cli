import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const cliPath = fileURLToPath(new URL('../../dist/cli.js', import.meta.url))
let cwd: string
beforeEach(() => {
	cwd = mkdtempSync(join(tmpdir(), 'tevm-generate-'))
	mkdirSync(join(cwd, 'src'))
	writeFileSync(join(cwd, 'tevm.config.json'), '{}')
	writeFileSync(
		join(cwd, 'src', 'Counter.sol'),
		'// SPDX-License-Identifier: MIT\npragma solidity ^0.8.20; contract Counter { uint public count; }',
	)
})
afterEach(() => rmSync(cwd, { recursive: true, force: true }))
function generate(name: string, envJson: boolean, ...args: string[]) {
	const r = spawnSync(process.execPath, [cliPath, 'generate', 'contract', name, '--dir', cwd, '--force', ...args], {
		cwd,
		env: { ...process.env, TEVM_JSON: String(envJson), TEVM_SESSION: '', NO_COLOR: '1' },
		encoding: 'utf8',
		timeout: 60000,
	})
	if (r.error) throw r.error
	return r
}
describe('verbose generation in the built CLI', () => {
	it('preserves commas inside globs while still selecting the next include', () => {
		mkdirSync(join(cwd, 'extra'))
		writeFileSync(join(cwd, 'extra', 'CounterTwo.sol'), 'pragma solidity ^0.8.20; contract CounterTwo {}')
		writeFileSync(join(cwd, 'src', 'CounterOther.sol'), 'pragma solidity ^0.8.20; contract CounterOther {}')
		const r = generate('Counter', true, '--include', 'src/{Counter,Unused}.sol,extra/Counter[T,]wo.sol')
		expect(r.status, r.stdout + r.stderr).toBe(0)
		const data = JSON.parse(r.stdout)
		expect(data).toMatchObject({ ok: true, command: 'generate' })
		expect(data.result.files).toHaveLength(2)
		expect(existsSync(join(cwd, 'src', 'Counter.sol.ts'))).toBe(true)
		expect(existsSync(join(cwd, 'extra', 'CounterTwo.sol.ts'))).toBe(true)
		expect(existsSync(join(cwd, 'src', 'CounterOther.sol.ts'))).toBe(false)
	}, 75000)
	it('separates progress and generated paths from JSON', () => {
		const r = generate('Counter', false, '--verbose', '--json')
		expect(r.status).toBe(0)
		const data = JSON.parse(r.stdout)
		expect(data).toMatchObject({ ok: true, command: 'generate' })
		expect(data.result.files).toHaveLength(1)
		expect(existsSync(join(cwd, 'src', 'Counter.sol.ts'))).toBe(true)
		expect(r.stderr).toContain('Generating types')
		expect(r.stderr).toContain('Generated:')
	}, 75000)
	it('preserves failure envelopes in environment JSON mode', () => {
		const r = generate('Absent', true, '--verbose')
		expect(r.status).toBe(1)
		expect(JSON.parse(r.stdout)).toMatchObject({
			ok: false,
			command: 'generate',
			error: { message: expect.stringContaining('No files found') },
		})
		expect(r.stderr).toContain('Generating types')
	}, 75000)
	it('returns a failure status in human mode for a missing contract', () => {
		const r = generate('Absent', false)
		expect(r.status).toBe(1)
		expect(r.stdout).toContain('No files found')
	}, 75000)
	it('checks flat outputs for collisions before overwriting even with --force', () => {
		mkdirSync(join(cwd, 'src', 'nested'))
		writeFileSync(join(cwd, 'src', 'nested', 'Counter.sol'), 'contract Counter {}')
		mkdirSync(join(cwd, 'out'))
		const target = join(cwd, 'out', 'Counter.sol.ts')
		writeFileSync(target, 'preserve this')
		const r = generate('Counter', true, '--output', 'out')
		expect(r.status).toBe(1)
		expect(JSON.parse(r.stdout)).toMatchObject({
			ok: false,
			command: 'generate',
			error: { message: expect.stringContaining('Output path collision') },
		})
		expect(readFileSync(target, 'utf8')).toBe('preserve this')
	}, 75000)
	it('retains human progress when JSON mode is disabled', () => {
		const r = generate('Counter', true, '--verbose', '--no-json')
		expect(r.status).toBe(0)
		expect(r.stdout).toContain('Generating types')
		expect(r.stdout).toContain('Generated:')
	}, 75000)
})
