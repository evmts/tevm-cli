import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLoggingRequestProxy, useLogStore } from './logStore.js'

const state = useLogStore.getState
afterEach(() => {
	useLogStore.setState(useLogStore.getInitialState(), true)
	vi.restoreAllMocks()
	vi.useRealTimers()
})

describe('request log history', () => {
	it('records the local timestamp and preserves previous history snapshots', async () => {
		vi.useFakeTimers()
		const instant = new Date('2025-04-03T12:30:00Z')
		vi.setSystemTime(instant)
		const proxy = createLoggingRequestProxy(() => '0x384', true)
		const pending = proxy({ method: 'eth_chainId' })
		const previous = state().logs
		await pending
		expect(previous).toHaveLength(1)
		expect(previous[0]).toMatchObject({
			id: 1,
			timestamp: instant.toLocaleTimeString(),
			type: 'request',
			method: 'eth_chainId',
		})
		expect(state().logs.map(({ id }) => id)).toEqual([1, 2])
	})

	it('keeps the latest 100 entries in order and never reuses row IDs after a clear', async () => {
		const proxy = createLoggingRequestProxy(() => 9007199254740993n, true)
		for (let i = 0; i < 125; i++) await proxy({ method: 'eth_blockNumber' })
		expect(state().logs.map(({ id }) => id)).toEqual(Array.from({ length: 100 }, (_, i) => 151 + i))
		state().clearLogs()
		expect(state().logs).toEqual([])
		await proxy({ method: 'eth_chainId' })
		expect(state().logs.map(({ id }) => id)).toEqual([251, 252])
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

	it('rethrows a nonverbose failure without logging a partial request or writing to stderr', async () => {
		const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
		const failure = new Error('unavailable')
		const proxy = createLoggingRequestProxy(vi.fn().mockRejectedValue(failure), false, true)
		await expect(proxy('call')).rejects.toBe(failure)
		expect(state().logs).toEqual([])
		expect(stderr).not.toHaveBeenCalled()
	})

	it('snapshots only the known method and never serializes arguments or results', async () => {
		const result = { toJSON: vi.fn(), secret: 'response-secret' }
		const receiver = { name: 'client' }
		const request = vi.fn(function (this: unknown, params: { method: string }) {
			expect(this).toBe(receiver)
			params.method = 'eth_call'
			return result
		})
		const proxy = createLoggingRequestProxy(request, true)
		const input = { method: 'eth_sendRawTransaction', id: 'wire-secret', params: ['raw-secret'], toJSON: vi.fn() }
		expect(await proxy.call(receiver, input, 'extra-secret')).toBe(result)
		expect(request).toHaveBeenCalledWith(input, 'extra-secret')
		expect(state().logs.map(({ method }) => method)).toEqual(['eth_sendRawTransaction', 'eth_sendRawTransaction'])
		expect(JSON.stringify(state().logs)).not.toContain('secret')
		expect(input.toJSON).not.toHaveBeenCalled()
		expect(result.toJSON).not.toHaveBeenCalled()
	})

	it('pairs overlapping calls independently of wire IDs or completion order and measures each duration', async () => {
		vi.useFakeTimers()
		const first = Promise.withResolvers<string>()
		const request = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce('done second')
		const proxy = createLoggingRequestProxy(request, true)
		const params = { method: 'eth_call', id: 1 }
		const pending = proxy(params)
		vi.advanceTimersByTime(10)
		const second = proxy(params)
		vi.advanceTimersByTime(5)
		await second
		expect(state().logs.map(({ type }) => type)).toEqual(['request', 'request', 'response'])
		vi.advanceTimersByTime(20)
		first.resolve('done first')
		await pending
		const [a, b, completedB, completedA] = state().logs
		expect(a!.requestId).not.toBe(b!.requestId)
		expect(completedB).toMatchObject({ requestId: b!.requestId, durationMs: 5, type: 'response' })
		expect(completedA).toMatchObject({ requestId: a!.requestId, durationMs: 35, type: 'response' })
	})

	it('keeps the operation identity when an in-flight promise rejects after clearing', async () => {
		const deferred = Promise.withResolvers<string>()
		const proxy = createLoggingRequestProxy(() => deferred.promise, true)
		const pending = proxy({ method: 'eth_call' })
		const requestId = state().logs[0]!.requestId
		state().clearLogs()
		const failure = Object.assign(new Error('secret'), { code: -32000, data: 'secret' })
		deferred.reject(failure)
		await expect(pending).rejects.toBe(failure)
		expect(state().logs).toHaveLength(1)
		expect(state().logs[0]).toMatchObject({ type: 'error', method: 'eth_call', code: -32000, requestId })
		expect(JSON.stringify(state().logs)).not.toContain('secret')
	})

	it.each(['secret', Number.NaN, 1.5, Number.MAX_SAFE_INTEGER + 1, undefined])(
		'uses the internal error code for a synchronous failure with unsafe code %s',
		async (code) => {
			const failure = Object.assign(new Error('secret'), { code })
			const proxy = createLoggingRequestProxy(() => {
				throw failure
			}, true)
			await expect(proxy({ method: 'eth_secret' })).rejects.toBe(failure)
			expect(state().logs.map(({ type }) => type)).toEqual(['request', 'error'])
			expect(state().logs[1]).toMatchObject({ code: -32603, method: 'unknown' })
			expect(JSON.stringify(state().logs)).not.toContain('secret')
		},
	)

	it('does not invoke getters or replace exceptions when logging', async () => {
		const getter = vi.fn(() => {
			throw new Error('unreadable')
		})
		const failure = Object.defineProperty({}, 'code', { get: getter })
		const proxy = createLoggingRequestProxy(vi.fn().mockRejectedValue(failure), true)
		await expect(proxy(Object.defineProperty({}, 'method', { get: getter }))).rejects.toBe(failure)
		expect(getter).not.toHaveBeenCalled()
		expect(state().logs[1]).toMatchObject({ type: 'error', method: 'unknown', code: -32603 })
	})

	it('writes one bounded JSON outcome per call to stderr only, without populating the UI store', async () => {
		const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
		const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true)
		const failure = { message: 'secret', code: -32601 }
		const proxy = createLoggingRequestProxy(
			vi.fn().mockResolvedValueOnce('secret').mockRejectedValueOnce(failure),
			true,
			true,
		)
		expect(await proxy({ method: 'eth_chainId', params: ['secret'] })).toBe('secret')
		await expect(proxy({ method: 'eth_\nsecret'.repeat(10_000) })).rejects.toBe(failure)
		expect(stdout).not.toHaveBeenCalled()
		expect(state().logs).toEqual([])
		expect(stderr).toHaveBeenCalledTimes(2)
		const outcomes = stderr.mock.calls.map(([line]) => {
			expect(line).toMatch(/^[^\n]{1,200}\n$/)
			expect(line).not.toContain('secret')
			return JSON.parse(String(line))
		})
		expect(outcomes).toMatchObject([
			{ event: 'tevm.rpc', method: 'eth_chainId', type: 'response', durationMs: expect.any(Number) },
			{ event: 'tevm.rpc', method: 'unknown', type: 'error', code: -32601, durationMs: expect.any(Number) },
		])
		expect(outcomes[0].requestId).not.toBe(outcomes[1].requestId)
	})

	it('preserves a successful result and the original exception when stderr fails', async () => {
		vi.spyOn(process.stderr, 'write').mockImplementation(() => {
			throw new Error('write failed')
		})
		const failure = new Error('unavailable')
		const proxy = createLoggingRequestProxy(vi.fn().mockResolvedValueOnce(7).mockRejectedValueOnce(failure), true, true)
		expect(await proxy({ method: 'eth_chainId' })).toBe(7)
		await expect(proxy({ method: 'eth_call' })).rejects.toBe(failure)
	})
})
