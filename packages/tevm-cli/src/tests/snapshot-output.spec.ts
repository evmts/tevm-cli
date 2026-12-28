import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { COMMANDS } from '../../../../docs/components/CommandExplorer.js'

const cliPath = fileURLToPath(new URL('../../dist/cli.js', import.meta.url))
let cwd: string
const address = '0x1000000000000000000000000000000000000001'
function invoke(file: string, ...args: string[]) {
	const r = spawnSync(process.execPath, [cliPath, ...args, '--json'], {
		cwd,
		env: {
			...process.env,
			TEVM_JSON: 'false',
			TEVM_SESSION: '',
			TEVM_OUTPUT_FILE: file,
			TEVM_SESSION_DIR: join(cwd, 'sessions'),
			NO_COLOR: '1',
		},
		encoding: 'utf8',
		timeout: 60000,
	})
	if (r.error) throw r.error
	return { status: r.status, data: JSON.parse(r.stdout) }
}
describe('snapshot output selection', { timeout: 75000 }, () => {
	beforeAll(() => {
		cwd = mkdtempSync(join(tmpdir(), 'tevm-output-'))
		expect(invoke('', 'session', 'counter', '--local').status).toBe(0)
		expect(invoke('', 'set-account', '--address', address, '--balance', '17', '--session', 'counter').status).toBe(0)
	}, 135000)
	afterAll(() => rmSync(cwd, { recursive: true, force: true }))
	it('restores the balance from the Command Explorer demos in a separate session', () => {
		for (const name of ['set-account', 'dump-state']) {
			for (const { command } of COMMANDS[name].script) {
				const [node, cli, ...args] = command.split(' ')
				expect([node, cli]).toEqual(['node', '"$TEVM_CLI"'])
				if (args[0] !== 'session') expect(args).toContain('--run')
				expect(invoke('', ...args).data, command).toMatchObject({ ok: true })
			}
		}
		const balance = invoke('', 'action', 'get-balance', '--address', address, '--session', 'restored', '--run')
		expect(balance.data).toMatchObject({ ok: true, result: '1000000000000000000' })
	}, 360000)
	it('writes the returned account state to the environment path', () => {
		const r = invoke('snapshot.json', 'dump-state', '--session', 'counter')
		expect(r.status).toBe(0)
		const saved = JSON.parse(readFileSync(join(cwd, 'snapshot.json'), 'utf8'))
		expect(saved).toEqual(r.data.result.state)
		expect(BigInt(saved[address].balance)).toBe(17n)
	})
	it('respects an explicit file without touching the environment destination', () => {
		const previous = join(cwd, 'previous.json')
		writeFileSync(previous, 'previous')
		const r = invoke(previous, 'dump-state', '--session', 'counter', '--output-file', 'explicit.json')
		expect(r.status).toBe(0)
		expect(JSON.parse(readFileSync(join(cwd, 'explicit.json'), 'utf8'))).toEqual(r.data.result.state)
		expect(readFileSync(previous, 'utf8')).toBe('previous')
	})
	it('reports a write failure as one JSON error', () => {
		const r = invoke('missing/snapshot.json', 'dump-state', '--session', 'counter')
		expect(r.status).toBe(1)
		expect(r.data).toMatchObject({
			ok: false,
			command: 'dump-state',
			error: { message: expect.stringContaining('Failed to write state') },
		})
	})
})
