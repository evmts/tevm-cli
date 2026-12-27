import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLoggingRequestProxy, useLogStore } from './logStore.js'

const state = useLogStore.getState
afterEach(() => {
	useLogStore.setState(useLogStore.getInitialState(), true)
	vi.restoreAllMocks()
	vi.useRealTimers()
})

describe('request log history', () => {
	it('records the local timestamp when the request is received', () => {
		vi.useFakeTimers()
		const instant = new Date('2025-04-03T12:30:00Z')
		vi.setSystemTime(instant)
		state().addLog('request', 'eth_chainId')
		expect(state().logs).toEqual([
			{ id: 1, timestamp: instant.toLocaleTimeString(), type: 'request', content: 'eth_chainId' },
		])
	})

	it('preserves previous history snapshots for subscribers while appending responses', () => {
		state().addLog('request', 'first')
		const previous = state().logs
		state().addLog('response', { block: 1 })
		expect(previous).toHaveLength(1)
		expect(state().logs.map(({ id }) => id)).toEqual([1, 2])
	})

	it('evicts old content while keeping the latest message in order', () => {
		for (let i = 1; i <= 250; i++) state().addLog('response', String(i))
		const entries = state().logs
		expect(entries.length).toBeLessThan(250)
		expect(entries.map(({ content }) => content)).toEqual(
			Array.from({ length: entries.length }, (_, i) => String(251 - entries.length + i)),
		)
		expect(entries.at(-1)?.id).toBe(250)
	})

	it('clears visible rows without reusing their identities', () => {
		state().addLog('request', 'first')
		state().clearLogs()
		expect(state().logs).toEqual([])
		state().addLog('response', 'last')
		expect(state().logs.map(({ id }) => id)).toEqual([2])
	})

	it('falls back to readable text when a value is not JSON serializable', () => {
		state().addLog('response', 9007199254740993n)
		expect(state().logs[0]?.content).toBe('9007199254740993')
	})
})

describe('request proxy', () => {
	it('keeps the original argument list and response identity when verbose logging is off', async () => {
		const result = { height: 9 }
		const request = vi.fn(async () => result)
		const proxy = createLoggingRequestProxy(request, false)
		const params = { method: 'eth_blockNumber' }
		expect(await proxy(params, false, 0)).toBe(result)
		expect(request).toHaveBeenCalledWith(params, false, 0)
		expect(state().logs).toEqual([])
	})

	it('rethrows a nonverbose failure without logging a partial request', async () => {
		const failure = new Error('unavailable')
		const proxy = createLoggingRequestProxy(vi.fn().mockRejectedValue(failure), false)
		await expect(proxy('call')).rejects.toBe(failure)
		expect(state().logs).toEqual([])
	})

	it('captures request arguments before the underlying client can mutate them', async () => {
		const proxy = createLoggingRequestProxy((params: { id: number }) => {
			params.id = 99
			return null
		}, true)
		await proxy({ id: 1 })
		expect(JSON.parse(state().logs[0]!.content)).toEqual([{ id: 1 }])
		expect(state().logs[1]).toMatchObject({ type: 'response', content: 'null' })
	})

	it('records synchronous exceptions in place of a successful response', async () => {
		const failure = new Error('invalid parameters')
		const proxy = createLoggingRequestProxy(() => {
			throw failure
		}, true)
		await expect(proxy('call')).rejects.toBe(failure)
		expect(state().logs.map(({ type }) => type)).toEqual(['request', 'error'])
	})

	it('records overlapping requests in start order and responses in completion order', async () => {
		const first = Promise.withResolvers<string>()
		const proxy = createLoggingRequestProxy(
			(label: string) => (label === 'first' ? first.promise : 'done second'),
			true,
		)
		const pending = proxy('first')
		await proxy('second')
		expect(state().logs.map(({ type }) => type)).toEqual(['request', 'request', 'response'])
		first.resolve('done first')
		await pending
		expect(
			state()
				.logs.slice(2)
				.map(({ content }) => content),
		).toEqual(['done second', 'done first'])
	})

	it('does not resurrect cleared requests when an in-flight promise rejects', async () => {
		const deferred = Promise.withResolvers<string>()
		const proxy = createLoggingRequestProxy(() => deferred.promise, true)
		const pending = proxy('call')
		state().clearLogs()
		const failure = { code: -32000, message: 'failed' }
		deferred.reject(failure)
		await expect(pending).rejects.toBe(failure)
		expect(state().logs).toHaveLength(1)
		expect(state().logs[0]?.type).toBe('error')
		expect(JSON.parse(state().logs[0]!.content)).toEqual(failure)
	})
})
