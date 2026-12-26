import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

// Offline end-to-end tests for `tevm session <name> --fork <url>` and the commands that reuse the session.
//
// The upstream is a loopback JSON-RPC server whose state is a pure function of the block height, so every value
// the CLI prints says which upstream block it was read from. That is the oracle: a read which is not pinned to the
// session's fork block returns a different number instead of the same number for the wrong reason.

const cliPath = fileURLToPath(new URL('../../dist/cli.js', import.meta.url))

const reader = '0x00000000000000000000000000000000000000aa'
const holder = '0x00000000000000000000000000000000000000bb'
// PUSH0 CALLDATALOAD SLOAD PUSH0 MSTORE PUSH1 0x20 PUSH0 RETURN: returns the storage slot named by the calldata.
const versioned = '0x00000000000000000000000000000000000000cc'
const codeAt = (block: bigint) => `0x61${block.toString(16).padStart(4, '0')}00`
const readerCode = '0x5f35545f5260205ff3'

const quantity = (value: bigint) => `0x${value.toString(16)}`
const word = (value: bigint) => `0x${value.toString(16).padStart(64, '0')}`

const balanceAt = (block: bigint) => 1_000_000n + block
const slotAt = (slot: bigint, block: bigint) => (slot + 1n) * 1_000_000n + block

const emptyTrieRoot = '0x56e81f171bcc55a6ff8345e692c0f86e5b48e01b996cadc001622fb5e363b421'
const emptyCodeHash = '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'

const upstream = {
	url: '',
	head: 0n,
	methods: [] as string[],
}

const resolveBlock = (tag: unknown) => (typeof tag === 'string' && tag.startsWith('0x') ? BigInt(tag) : upstream.head)

function answer(method: string, params: any[]): unknown {
	switch (method) {
		case 'eth_chainId':
			return quantity(900n)
		case 'eth_blockNumber':
			return quantity(upstream.head)
		case 'eth_getBlockByNumber': {
			const number = resolveBlock(params[0])
			return {
				number: quantity(number),
				hash: word(0xb10c_0000n + number),
				parentHash: word(0xb10c_0000n + number - 1n),
				timestamp: quantity(1_780_000_000n + number),
				stateRoot: word(0x57a7_0000n + number),
				transactionsRoot: emptyTrieRoot,
				receiptsRoot: emptyTrieRoot,
				sha3Uncles: '0x1dcc4de8dec75d7aab85b567b6ccd41ad312451b948a7413f0a142fd40d49347',
				logsBloom: `0x${'0'.repeat(512)}`,
				miner: `0x${'0'.repeat(40)}`,
				mixHash: word(0n),
				nonce: '0x0000000000000000',
				difficulty: '0x0',
				totalDifficulty: '0x0',
				extraData: '0x',
				size: '0x200',
				gasLimit: quantity(30_000_000n),
				gasUsed: '0x0',
				baseFeePerGas: '0x7',
				transactions: [],
				uncles: [],
			}
		}
		case 'eth_getBalance':
			return quantity(balanceAt(resolveBlock(params[1])))
		case 'eth_getTransactionCount':
			return '0x5'
		case 'eth_getCode':
			if (params[0].toLowerCase() === versioned) return codeAt(resolveBlock(params[1]))
			return params[0].toLowerCase() === reader ? readerCode : '0x'
		case 'eth_getStorageAt':
			return word(slotAt(BigInt(params[1]), resolveBlock(params[2])))
		case 'eth_getProof': {
			const block = resolveBlock(params[2])
			return {
				address: params[0],
				balance: quantity(balanceAt(block)),
				nonce: '0x5',
				codeHash: [reader, versioned].includes(params[0].toLowerCase()) ? word(1n) : emptyCodeHash,
				storageHash: emptyTrieRoot,
				accountProof: [],
				storageProof: params[1].map((key: string) => ({
					key,
					value: quantity(slotAt(BigInt(key), block)),
					proof: [],
				})),
			}
		}
		default:
			throw new Error(`the fake upstream does not support ${method}`)
	}
}

const server = createServer((request, response) => {
	let body = ''
	request.on('data', (chunk) => {
		body += chunk
	})
	request.on('end', () => {
		const respond = ({ id, method, params = [] }: { id: number; method: string; params?: any[] }) => {
			upstream.methods.push(method)
			try {
				return { jsonrpc: '2.0', id, result: answer(method, params) }
			} catch (error) {
				return { jsonrpc: '2.0', id, error: { code: -32601, message: (error as Error).message } }
			}
		}
		const parsed = JSON.parse(body)
		response.setHeader('content-type', 'application/json')
		response.end(JSON.stringify(Array.isArray(parsed) ? parsed.map(respond) : respond(parsed)))
	})
})

let sessions: string
const sessionFile = (name: string) => path.join(sessions, `${name}.json`)

/** Run the built binary. Asynchronous because the upstream lives on this process's event loop. */
async function tevm(...args: string[]) {
	const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('TEVM_')))
	const child = spawn(process.execPath, [cliPath, ...args, '--json'], {
		env: { ...env, TEVM_SESSION_DIR: sessions },
		stdio: ['ignore', 'pipe', 'pipe'],
		timeout: 60_000,
	})
	let stdout = ''
	let stderr = ''
	child.stdout.on('data', (chunk) => {
		stdout += chunk
	})
	child.stderr.on('data', (chunk) => {
		stderr += chunk
	})
	const exitCode = await new Promise<number | null>((resolve, reject) => {
		child.once('error', reject)
		child.once('close', resolve)
	})
	if (!stdout.trim()) throw new Error(`tevm ${args.join(' ')} printed no JSON. stderr: ${stderr}`)
	return { exitCode, output: JSON.parse(stdout) }
}

async function ok(...args: string[]) {
	const { exitCode, output } = await tevm(...args)
	expect(output, `tevm ${args.join(' ')}: ${JSON.stringify(output)}`).toMatchObject({ ok: true })
	expect(exitCode).toBe(0)
	return output.result
}

async function fails(...args: string[]): Promise<string> {
	const { exitCode, output } = await tevm(...args)
	expect(output, `tevm ${args.join(' ')}: ${JSON.stringify(output)}`).toMatchObject({ ok: false })
	expect(exitCode).toBe(1)
	return output.error.message
}

/** Read a slot by executing the forked contract, so the value has travelled through the EVM. */
async function sload(session: string, slot: bigint) {
	return BigInt((await ok('call', '--to', reader, '--data', word(slot), '--session', session)).rawData)
}

const balance = async (session: string, address: string) =>
	BigInt(await ok('action', 'get-balance', '--address', address, '--session', session))

describe('fork sessions', { timeout: 120_000 }, () => {
	beforeAll(async () => {
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
		upstream.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
	})

	afterAll(async () => {
		server.closeAllConnections()
		await new Promise((resolve) => server.close(resolve))
	})

	beforeEach(() => {
		sessions = mkdtempSync(path.join(tmpdir(), 'tevm-cli-fork-session-'))
		upstream.head = 100n
		upstream.methods = []
	})

	afterEach(() => {
		rmSync(sessions, { recursive: true, force: true })
	})

	it('keeps reading the block the session was created at after the upstream advances', async () => {
		expect(await ok('session', 'pinned', '--fork', upstream.url)).toMatchObject({
			forkUrl: upstream.url,
			forkBlock: '100',
			blockNumber: '100',
		})
		upstream.head = 250n

		expect(await ok('get-block-number', '--session', 'pinned')).toBe('100')
		expect(await balance('pinned', holder)).toBe(balanceAt(100n))
		expect(await sload('pinned', 0n)).toBe(slotAt(0n, 100n))

		// Negative control: the upstream really has moved, and an unpinned read sees it.
		expect(BigInt(await ok('action', 'get-balance', '--address', holder, '--rpc', upstream.url))).toBe(balanceAt(250n))
	})

	it('honours an explicit --fork-block behind the upstream head', async () => {
		expect(await ok('session', 'old', '--fork', upstream.url, '--fork-block', '42')).toMatchObject({
			forkBlock: '42',
			blockNumber: '42',
		})
		expect(await ok('get-block-number', '--session', 'old')).toBe('42')
		expect(await sload('old', 3n)).toBe(slotAt(3n, 42n))
	})

	it('layers local writes over the fork across processes and never sends them upstream', async () => {
		await ok('session', 'overlay', '--fork', upstream.url)
		// The write is the first command to touch the account, so nothing about it has been cached yet.
		await ok('set-storage-at', '--address', reader, '--index', '0x0', '--value', '42', '--session', 'overlay')
		await ok('set-account', '--address', holder, '--balance', '5', '--session', 'overlay')
		await ok('mine', '--block-count', '2', '--session', 'overlay')
		upstream.head = 250n

		// Written state survives into later processes, at the locally mined height.
		expect(await ok('get-block-number', '--session', 'overlay')).toBe('102')
		expect(await sload('overlay', 0n)).toBe(42n)
		expect(await balance('overlay', holder)).toBe(5n)
		// Everything else still comes from the fork block: not zero, not the local height, not the upstream head.
		expect(await sload('overlay', 1n)).toBe(slotAt(1n, 100n))
		expect(await balance('overlay', reader)).toBe(balanceAt(100n))

		expect(upstream.methods.length).toBeGreaterThan(0)
		expect(upstream.methods.filter((method) => !/^eth_(get|chainId$|blockNumber$)/.test(method))).toEqual([])
		// Mining must not move the pin, or the next process would fork from a block the session never saw.
		expect(JSON.parse(readFileSync(sessionFile('overlay'), 'utf8'))).toMatchObject({
			forkUrl: upstream.url,
			forkBlock: '100',
			blockNumber: '102',
		})
	})

	it('refuses to rebind an existing session and leaves its saved state alone', async () => {
		await ok('session', 'bound', '--fork', upstream.url)
		await ok('set-account', '--address', holder, '--balance', '5', '--session', 'bound')
		const saved = readFileSync(sessionFile('bound'), 'utf8')

		expect(await fails('session', 'bound', '--fork', `${upstream.url}/other`)).toContain('already exists with fork')
		expect(await fails('session', 'bound', '--local')).toContain('already exists with fork')
		expect(await fails('session', 'bound', '--fork', upstream.url, '--fork-block', '99')).toContain(
			'already exists at fork block 100',
		)
		expect(readFileSync(sessionFile('bound'), 'utf8')).toBe(saved)

		// Re-running the original command is how scripts reopen a session. It must not start it over.
		upstream.head = 250n
		expect(await ok('session', 'bound', '--fork', upstream.url)).toMatchObject({ forkBlock: '100' })
		expect(readFileSync(sessionFile('bound'), 'utf8')).toBe(saved)
		expect(await balance('bound', holder)).toBe(5n)
	})

	it('does not save anything when a command fails', async () => {
		await ok('session', 'safe', '--fork', upstream.url)
		await ok('set-account', '--address', holder, '--balance', '5', '--session', 'safe')
		const saved = readFileSync(sessionFile('safe'), 'utf8')

		await fails('load-state', '--state-json', '{not json', '--session', 'safe')
		expect(readFileSync(sessionFile('safe'), 'utf8')).toBe(saved)

		// Port 1 is never listening, so the head of this fork cannot be resolved.
		await fails('session', 'unreachable', '--fork', 'http://127.0.0.1:1')
		expect(existsSync(sessionFile('unreachable'))).toBe(false)
	})

	it('pins a session file without a fork block on its first use', async () => {
		writeFileSync(
			sessionFile('unpinned'),
			JSON.stringify({ version: 1, name: 'unpinned', forkUrl: upstream.url, updatedAt: '2026-07-27T00:00:00.000Z' }),
		)
		expect(await ok('get-block-number', '--session', 'unpinned')).toBe('100')
		upstream.head = 250n
		expect(await ok('get-block-number', '--session', 'unpinned')).toBe('100')
		expect(await sload('unpinned', 0n)).toBe(slotAt(0n, 100n))
	})

	it('reads historical bytecode at the requested block without moving a session fork', async () => {
		await ok('session', 'pin', '--fork', upstream.url)
		upstream.head = 210n
		const read = ['get-bytecode', '--address', versioned, '--session', 'pin']
		expect(await ok(...read, '--block-number', '99')).toBe(codeAt(99n))
		expect(await ok(...read, '--block-number', '0x0')).toBe(codeAt(0n))
		expect(await ok(...read)).toBe(codeAt(100n))
		expect(await ok('get-block-number', '--session', 'pin')).toBe('100')
	})
	it('keeps current bytecode overrides and rejects unsaved local history', async () => {
		await ok('session', 'overlay', '--fork', upstream.url)
		const read = ['get-bytecode', '--address', versioned, '--session', 'overlay']
		await ok('set-code', '--address', versioned, '--bytecode', '0x600100', '--session', 'overlay')
		await ok('mine', '--block-count', '2', '--session', 'overlay')
		expect(await ok(...read, '--block-tag', 'latest')).toBe('0x600100')
		expect(await ok(...read, '--block-number', '102')).toBe('0x600100')
		expect(await ok(...read, '--block-number', '99')).toBe(codeAt(99n))
		expect(await fails(...read, '--block-number', '101')).toContain('history')
		expect(await fails(...read, '--block-number', '103')).toContain('ahead')
		expect(await ok(...read)).toBe('0x600100')
	})
	it('rejects unsupported bytecode selectors without mutating a local session', async () => {
		await ok('session', 'chain', '--local')
		const read = ['get-bytecode', '--address', versioned, '--session', 'chain']
		const before = readFileSync(sessionFile('chain'), 'utf8')
		expect(await fails(...read, '--block-number', '-1')).toContain('Invalid block number')
		expect(await fails(...read, '--block-tag', 'safe')).toContain('not supported')
		expect(await fails(...read, '--block-tag', 'latest', '--block-number', '1')).toContain('either')
		expect(readFileSync(sessionFile('chain'), 'utf8')).toBe(before)
	})
})
