import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

// The built CLI on inputs a user can plausibly type. No network.

const cliPath = fileURLToPath(new URL('../../dist/cli.js', import.meta.url))
const address = '0x00000000000000000000000000000000000000aa'
let scratch: string
beforeEach(() => {
	scratch = mkdtempSync(join(tmpdir(), 'tevm-cli-inputs-'))
})
afterEach(() => rmSync(scratch, { recursive: true, force: true }))

function tevm(args: string[], env: Record<string, string> = {}) {
	const result = spawnSync(process.execPath, [cliPath, ...args], {
		cwd: scratch,
		encoding: 'utf8',
		env: {
			...process.env,
			TEVM_JSON: 'false',
			TEVM_SESSION: '',
			TEVM_SESSION_DIR: join(scratch, 'sessions'),
			...env,
		},
		timeout: 60_000,
	})
	if (result.error) throw result.error
	return result
}

function local(...args: string[]) {
	const { stdout, stderr } = tevm([...args, '--session', 'local', '--json'])
	if (!stdout.trim()) throw new Error(`no JSON output: ${stderr}`)
	return JSON.parse(stdout)
}

/** Returns `value` as one 32-byte word. */
const returns = (value: number) => `0x60${value.toString(16).padStart(2, '0')}60005260206000f3`
const word = (value: number) => `0x${value.toString(16).padStart(64, '0')}`

describe('input checks in the built CLI', { timeout: 180_000 }, () => {
	it('names the problem when the ABI or the arguments are not arrays', () => {
		tevm(['session', 'local', '--local', '--json'])
		const contract = (abi: string, args: string) =>
			local('contract', '--to', address, '--abi', abi, '--function-name', 'value', '--args', args, '--run')
		expect(contract('{"abi":[]}', '[]').error.message).toContain('ABI must be')
		writeFileSync(join(scratch, 'artifact.json'), '{"abi":[]}')
		expect(contract('artifact.json', '[]').error.message).toContain('ABI must be a JSON array')
		expect(contract('[]', '{"a":1}').error.message).toContain('Arguments must be a valid JSON array string')
	})

	it.each(['--validation', '--trace-transfers'])('does not answer %s when the client cannot honor it', (flag) => {
		tevm(['session', 'local', '--local', '--json'])
		const calls = JSON.stringify([{ to: address, value: '5000000000000000000000000000000' }])
		expect(local('action', 'simulate-calls', '--calls', calls, flag, '--run')).toMatchObject({
			ok: false,
			error: { message: expect.stringContaining(`${flag} needs eth_simulateV1`) },
		})
	})

	it.each(['[null]', '[5]', '[[]]'])('rejects the simulated calls %s', (calls) => {
		tevm(['session', 'local', '--local', '--json'])
		const result = local('action', 'simulate-calls', '--calls', calls, '--run')
		expect(result).toMatchObject({
			ok: false,
			error: { message: expect.stringContaining('Call at index 0 must be a JSON object') },
		})
	})

	it('traces the deployed bytecode the call runs and leaves the session code alone', () => {
		tevm(['session', 'local', '--local', '--json'])
		expect(local('set-code', '--address', address, '--bytecode', returns(1), '--run').ok).toBe(true)
		const call = local('call', '--to', address, '--deployed-bytecode', returns(2), '--trace', '--run')
		expect(call, JSON.stringify(call)).toMatchObject({
			ok: true,
			result: { rawData: word(2), trace: { output: word(2) } },
		})
		expect(local('get-bytecode', '--address', address, '--run').result).toBe(returns(1))
	})

	it('refuses to trace creation code, which has no call to trace', () => {
		tevm(['session', 'local', '--local', '--json'])
		expect(local('call', '--code', returns(1), '--trace', '--run')).toMatchObject({
			ok: false,
			error: { message: expect.stringContaining('--trace cannot be combined with --code') },
		})
	})

	it.each([
		['set-code', ['set-code'], 'requires --address'],
		['set-nonce', ['set-nonce', '--nonce', '3'], 'requires --address'],
		['set-storage-at', ['set-storage-at'], 'requires --address'],
		['send-raw-transaction', ['action', 'send-raw-transaction'], 'requires --serialized-transaction'],
	])('%s names a missing target instead of using a default', (command, args, message) => {
		tevm(['session', 'local', '--local', '--json'])
		expect(local(...args, '--run')).toMatchObject({
			ok: false,
			command,
			error: { message: expect.stringContaining(message) },
		})
		expect(local('get-bytecode', '--address', `0x${'0'.repeat(40)}`, '--run').result ?? '0x').toBe('0x')
	})

	it('rejects an access list value that is not a number', () => {
		tevm(['session', 'local', '--local', '--json'])
		expect(local('action', 'create-access-list', '--to', address, '--value', '1.5', '--run')).toMatchObject({
			ok: false,
			error: { message: expect.stringContaining('Invalid --value "1.5"') },
		})
	})

	it('traces a call that skips the balance check', () => {
		tevm(['session', 'local', '--local', '--json'])
		local('set-code', '--address', address, '--bytecode', returns(1), '--run')
		const poor = `0x${'b'.repeat(40)}`
		const call = local('call', '--to', address, '--from', poor, '--value', '5', '--trace', '--run')
		expect(call, JSON.stringify(call)).toMatchObject({
			ok: true,
			result: { rawData: word(1), trace: { output: word(1) } },
		})
		expect(local('action', 'get-balance', '--address', poor, '--run').result).toBe('0')
	})
})

describe('compile --watch', { timeout: 60_000 }, () => {
	const until = async (label: string, check: () => boolean) => {
		for (let i = 0; i < 200; i++) {
			if (check()) return
			await new Promise((resolve) => setTimeout(resolve, 100))
		}
		throw new Error(`timed out waiting for ${label}`)
	}

	it('compiles again only when a source changes', async () => {
		const source = (body: string) =>
			`// SPDX-License-Identifier: MIT\npragma solidity ^0.8.20; contract Watched { ${body} }`
		mkdirSync(join(scratch, 'src'))
		writeFileSync(join(scratch, 'src', 'Watched.sol'), source(''))
		const artifact = join(scratch, 'artifacts', 'Watched.json')
		const written = () => statSync(artifact, { throwIfNoEntry: false })?.mtimeMs
		const child = spawn(process.execPath, [cliPath, 'compile', '--watch'], {
			cwd: scratch,
			env: { ...process.env, TEVM_JSON: 'false' },
			stdio: 'ignore',
		})
		try {
			await until('the first artifact', () => written() !== undefined)
			const first = written()
			await new Promise((resolve) => setTimeout(resolve, 3_000))
			expect(written()).toBe(first)

			writeFileSync(join(scratch, 'src', 'Watched.sol'), source('uint256 public added;'))
			await until('the changed artifact', () => readFileSync(artifact, 'utf8').includes('added'))
		} finally {
			child.kill('SIGKILL')
		}
	})
})

describe('contract name and include filters', { timeout: 180_000 }, () => {
	beforeEach(() => {
		writeFileSync(join(scratch, 'tevm.config.json'), '{}')
		for (const [directory, name] of [
			['one', 'Alpha'],
			['two', 'Beta'],
		] as const) {
			mkdirSync(join(scratch, directory))
			writeFileSync(
				join(scratch, directory, `${name}.sol`),
				`// SPDX-License-Identifier: MIT\npragma solidity ^0.8.20; contract ${name} {}`,
			)
		}
	})

	it('accepts spaces and empty entries in a comma-separated include list', () => {
		const { stdout } = tevm(['generate', 'contract', '--include', 'one/*.sol, two/*.sol,', '--force', '--json'])
		const output = JSON.parse(stdout)
		expect(output.ok, stdout).toBe(true)
		expect(output.result.files).toHaveLength(2)
	})

	it('names the files it wrote when another file fails', () => {
		writeFileSync(join(scratch, 'two', 'Beta.sol'), 'contract Beta { nonsense }')
		const { stdout, status } = tevm(['generate', 'contract', '--include', '*/*.sol', '--force', '--json'])
		expect(status).toBe(1)
		const { message } = JSON.parse(stdout).error
		expect(message).toContain('Beta.sol')
		expect(message).toMatch(/Files written before this failure: .*Alpha\.sol\.ts/)
	})

	it.each(['[', 'Alph.', '('])('matches the name %s literally', (name) => {
		const { stdout } = tevm(['generate', 'contract', name, '--include', '*/*.sol', '--force', '--json'])
		expect(JSON.parse(stdout)).toMatchObject({
			ok: false,
			error: { message: expect.stringContaining('No files found') },
		})
	})
})

describe('interactive mode', { timeout: 180_000 }, () => {
	it('says how to continue when Bun is not installed', () => {
		const temporary = join(scratch, 'tmp')
		mkdirSync(temporary)
		const { status, stdout, stderr } = tevm(['call', '--to', address], {
			EDITOR: '/usr/bin/true',
			PATH: join(scratch, 'empty'),
			TMPDIR: temporary,
			CI: '',
		})
		expect(status).toBe(1)
		expect(`${stdout}${stderr}`).toContain('Install Bun, or pass --run to skip the editor')
		expect(stderr).not.toContain('Unhandled')
		expect(readdirSync(temporary)).toEqual([])
	})

	it('does not run the script when a signal ends the editor', () => {
		const editor = join(scratch, 'editor')
		writeFileSync(editor, '#!/bin/sh\nkill -9 $$\n')
		chmodSync(editor, 0o755)
		const { status, stdout, stderr } = tevm(['call', '--to', address], { EDITOR: editor, TMPDIR: scratch, CI: '' })
		expect(status).toBe(1)
		expect(`${stdout}${stderr}`).not.toMatch(/bun install|Execut/)
	})

	it('writes call options in the form the client accepts', async () => {
		const { generateTemplates } = await import('../utils/templates.js')
		const { scriptTemplate } = generateTemplates('call', { value: '1000', gas: '21000', trace: true }, () => ({}))
		expect(scriptTemplate).toContain('"value": BigInt("1000")')
		expect(scriptTemplate).toContain('"gas": BigInt("21000")')
		expect(scriptTemplate).toContain('"createTrace": true')
		expect(scriptTemplate).not.toContain('"trace"')
	})

	it('loads an ABI file into the generated script', async () => {
		const { generateTemplates } = await import('../utils/templates.js')
		const abi = [{ type: 'function', name: 'value', inputs: [] }]
		const path = join(scratch, 'abi.json')
		writeFileSync(path, JSON.stringify(abi))
		const { scriptTemplate } = generateTemplates('readContract', { abi: path }, () => ({}))
		expect(scriptTemplate).toContain(`abi: ${JSON.stringify(abi)}`)
		expect(scriptTemplate).not.toContain('ERC20')
	})
})
