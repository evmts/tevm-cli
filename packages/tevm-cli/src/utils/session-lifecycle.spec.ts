import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeSessionState, readSession, restoreSessionBlockNumber, writeSession } from './session.js'

const session = { version: 1 as const, name: 'demo', updatedAt: '2026-01-01T00:00:00Z' }
const directories: string[] = []
const scratch = () => {
	const root = mkdtempSync(join(tmpdir(), 'tevm-session-'))
	directories.push(root)
	return root
}

afterEach(() => {
	for (const path of directories.splice(0)) rmSync(path, { force: true, recursive: true })
})

describe('persisted session transitions', () => {
	it('creates nested directories on the first write without creating them on reads', () => {
		const root = scratch()
		const directory = join(root, 'nested', 'sessions')
		expect(readSession('demo', directory)).toBeUndefined()
		expect(readdirSync(root)).toEqual([])
		expect(writeSession(session, directory)).toBe(join(directory, 'demo.json'))
		expect(readSession('demo', directory)).toEqual(session)
	})

	it('replaces an old snapshot without retaining omitted account state or temporary files', () => {
		const dir = scratch()
		writeSession({ ...session, state: { old: true } }, dir)
		const next = { ...session, blockNumber: '42' }
		writeSession(next, dir)
		expect(readSession('demo', dir)).toEqual(next)
		expect(readdirSync(dir)).toEqual(['demo.json'])
	})

	it('keeps similarly named sessions independent', () => {
		const dir = scratch()
		writeSession(session, dir)
		const other = { ...session, name: 'demo.2', blockNumber: '8' }
		writeSession(other, dir)
		writeSession({ ...session, blockNumber: '5' }, dir)
		expect(readSession(other.name, dir)).toEqual(other)
	})

	it('keeps the last usable file when serializing a new snapshot fails', () => {
		const dir = scratch()
		const file = writeSession(session, dir)
		const original = readFileSync(file, 'utf8')
		expect(() => writeSession({ ...session, state: { invalid: 1n } }, dir)).toThrow(TypeError)
		expect(readFileSync(file, 'utf8')).toBe(original)
	})

	it('reports unsupported persisted versions with the offending path', () => {
		const dir = scratch()
		const file = join(dir, 'demo.json')
		writeFileSync(file, JSON.stringify({ ...session, version: 2 }))
		expect(() => readSession('demo', dir)).toThrow(`Unsupported or invalid TEVM session file: ${file}`)
	})

	it('refuses a file whose internal name differs from the requested session', () => {
		const dir = scratch()
		writeFileSync(join(dir, 'other.json'), JSON.stringify(session))
		expect(() => readSession('other', dir)).toThrow('Unsupported or invalid')
	})

	it('distinguishes truncated data from an absent session', () => {
		const dir = scratch()
		writeFileSync(join(dir, 'demo.json'), '{"version":1,')
		expect(() => readSession('demo', dir)).toThrow(SyntaxError)
	})
})

const clientAt = (height: bigint) => ({
	getBlockNumber: vi.fn(async () => height),
	tevmMine: vi.fn(async () => undefined),
})

describe('session height replay', () => {
	it('leaves a client untouched when no height was saved', async () => {
		const client = clientAt(0n)
		await restoreSessionBlockNumber(client, session)
		expect(client.getBlockNumber).not.toHaveBeenCalled()
		expect(client.tevmMine).not.toHaveBeenCalled()
	})

	it('does not request a zero-block mine for an already restored session', async () => {
		const client = clientAt(42n)
		await restoreSessionBlockNumber(client, { ...session, blockNumber: '42' })
		expect(client.getBlockNumber).toHaveBeenCalledOnce()
		expect(client.tevmMine).not.toHaveBeenCalled()
	})

	it('reports both heights rather than attempting to rewind a newer client', async () => {
		const client = clientAt(11n)
		await expect(restoreSessionBlockNumber(client, { ...session, blockNumber: '8' })).rejects.toThrow(
			'Session blockNumber 8 is behind the restored base block 11',
		)
		expect(client.tevmMine).not.toHaveBeenCalled()
	})

	it('subtracts as bigint before narrowing an otherwise unsafe absolute height', async () => {
		const start = 1n << 100n
		const client = clientAt(start)
		await restoreSessionBlockNumber(client, { ...session, blockNumber: String(start + 1n) })
		expect(client.tevmMine).toHaveBeenCalledWith({ blockCount: 1, interval: 1 })
	})

	it('accepts the greatest exactly supported mining delta', async () => {
		const client = clientAt(0n)
		await restoreSessionBlockNumber(client, { ...session, blockNumber: String(Number.MAX_SAFE_INTEGER) })
		expect(client.tevmMine).toHaveBeenCalledWith({ blockCount: Number.MAX_SAFE_INTEGER, interval: 1 })
	})

	it('rejects an unsafe mining delta before touching client state', async () => {
		const client = clientAt(0n)
		await expect(restoreSessionBlockNumber(client, { ...session, blockNumber: String(1n << 53n) })).rejects.toThrow(
			'too large to restore safely',
		)
		expect(client.tevmMine).not.toHaveBeenCalled()
	})

	it('propagates height-read errors without a mining attempt', async () => {
		const client = clientAt(0n)
		const failure = new Error('unavailable')
		client.getBlockNumber.mockRejectedValueOnce(failure)
		await expect(restoreSessionBlockNumber(client, { ...session, blockNumber: '1' })).rejects.toBe(failure)
		expect(client.tevmMine).not.toHaveBeenCalled()
	})

	it('propagates mining errors without replaying the transaction', async () => {
		const client = clientAt(0n)
		const failure = new Error('mining stopped')
		client.tevmMine.mockRejectedValueOnce(failure)
		await expect(restoreSessionBlockNumber(client, { ...session, blockNumber: '1' })).rejects.toBe(failure)
		expect(client.tevmMine).toHaveBeenCalledOnce()
	})
})

describe('state normalization', () => {
	it('preserves opaque account data and padded, empty, malformed and oversize words', () => {
		const storage = { padded: `0x${'a'.repeat(64)}`, empty: '0x', invalid: '0xgg', large: `0x${'1'.repeat(65)}` }
		const state = { state: { user: { balance: '0x1', code: '0x2', storage } } }
		expect(normalizeSessionState(state)).toStrictEqual(state)
	})

	it('normalizes compact words across accounts while skipping absent storage', () => {
		const state = { empty: null, user: { storage: null }, a: { storage: { x: '0x0' } }, b: { storage: { y: '0xAbF' } } }
		expect(normalizeSessionState({ state })).toEqual({
			state: {
				empty: null,
				user: { storage: null },
				a: { storage: { x: `0x${'0'.repeat(64)}` } },
				b: { storage: { y: `0x${'0'.repeat(61)}AbF` } },
			},
		})
	})

	it('detaches nested metadata even when the state has no account table', () => {
		const original = { metadata: { labels: ['base'] } }
		const copy = normalizeSessionState(original) as typeof original
		copy.metadata.labels.push('modified')
		expect(original.metadata.labels).toEqual(['base'])
	})
})
