import { describe, expect, it } from 'vitest'
import { formatHumanResult, formatJsonFailure, formatJsonSuccess, renderCallTrace } from './output.js'

describe('CLI output', () => {
	it('uses a stable success envelope and supports bigint', () => {
		expect(JSON.parse(formatJsonSuccess('get-chain-id', 10n, 'demo'))).toEqual({
			ok: true,
			command: 'get-chain-id',
			result: '10',
			session: 'demo',
		})
	})

	it('serializes sets and maps as typed JSON collections', () => {
		expect(JSON.parse(formatJsonSuccess('call', { set: new Set(['0x01']), map: new Map([['slot', 1n]]) }))).toEqual({
			ok: true,
			command: 'call',
			result: {
				set: ['0x01'],
				map: { slot: '1' },
			},
		})
	})

	it('uses a stable error envelope', () => {
		expect(JSON.parse(formatJsonFailure('call', new Error('reverted')))).toEqual({
			ok: false,
			command: 'call',
			error: { message: 'reverted' },
		})
	})

	it('renders a nested trace with decoded calls, gas, and reverts', () => {
		const abi = JSON.stringify([
			{
				type: 'function',
				name: 'balanceOf',
				stateMutability: 'view',
				inputs: [{ name: 'owner', type: 'address' }],
				outputs: [{ type: 'uint256' }],
			},
		])
		const trace = renderCallTrace(
			{
				type: 'CALL',
				to: '0x4200000000000000000000000000000000000006',
				input: '0x70a082310000000000000000000000000000000000000000000000000000000000000001',
				output: `0x${'0'.repeat(63)}1`,
				gasUsed: 2400n,
				calls: [
					{
						type: 'STATICCALL',
						to: '0x0000000000000000000000000000000000000001',
						input: '0x',
						output: '0x',
						gasUsed: 300n,
						revertReason: 'no balance',
					},
				],
			},
			abi,
		)
		expect(trace).toContain('balanceOf("0x0000000000000000000000000000000000000001") => 1')
		expect(trace).toContain('[gas 2400]')
		expect(trace).toContain('└─ STATICCALL')
		expect(trace).toContain('REVERT no balance')
	})

	it('formats ordinary human output', () => {
		expect(formatHumanResult('get-chain-id', 10n, {})).toBe('10')
	})
})

describe('renderCallTrace tree layout', () => {
	it('keeps sibling connectors aligned across nested frames without an abi', () => {
		const trace = renderCallTrace({
			type: 'CALL',
			to: '0xaa',
			input: '0x1234567890',
			gasUsed: 0n,
			calls: [
				{
					type: 'DELEGATECALL',
					to: '0xbb',
					input: '0x',
					calls: [{ type: 'STATICCALL', to: '0xcc', error: 'out of gas' }],
				},
				{
					type: 'CREATE',
					input: '0x6080604052',
					error: 'execution reverted',
					revertReason: 'denied',
					calls: [{ to: '0xdd' }],
				},
			],
		})
		expect(trace.split('\n')).toEqual([
			'CALL 0xaa 0x12345678 [gas 0]',
			'├─ DELEGATECALL 0xbb',
			'│  └─ STATICCALL 0xcc ERROR out of gas',
			'└─ CREATE <create> 0x60806040 REVERT denied',
			'   └─ CALL 0xdd',
		])
	})
})

describe('terminal and machine output edge cases', () => {
	it('keeps a null success result distinct from an omitted field', () => {
		expect(JSON.parse(formatJsonSuccess('lookup', null))).toStrictEqual({ command: 'lookup', ok: true, result: null })
	})

	it('serializes nested errors without stacks or implementation details', () => {
		const failure = Object.assign(new TypeError('bad input'), { internal: 'hidden' })
		expect(JSON.parse(formatJsonSuccess('batch', [failure])).result).toEqual([
			{ name: 'TypeError', message: 'bad input' },
		])
	})

	it('prefers the complete error message over a shorter summary and preserves session identity', () => {
		const message = 'line one\nline "two"'
		expect(JSON.parse(formatJsonFailure('call', { message, shortMessage: 'short' }, 'saved'))).toEqual({
			ok: false,
			command: 'call',
			session: 'saved',
			error: { message },
		})
	})

	it('falls back to shortMessage when the main message is not textual', () => {
		const failure = formatJsonFailure('call', { message: 12, shortMessage: 'invalid call' })
		expect(JSON.parse(failure).error.message).toBe('invalid call')
	})

	it('encodes structured failure details as a JSON string with exact integer values', () => {
		const failure = formatJsonFailure('mine', { height: 2n ** 100n, codes: new Set([1, 2]) })
		expect(JSON.parse(JSON.parse(failure).error.message)).toEqual({ height: String(2n ** 100n), codes: [1, 2] })
	})

	it('uses shortMessage when a thrown object has no message field', () => {
		expect(JSON.parse(formatJsonFailure('call', { shortMessage: 'x' }))).toStrictEqual({
			ok: false,
			command: 'call',
			error: { message: 'x' },
		})
	})

	it('serializes a plain thrown object as compact JSON with bigint fields as strings', () => {
		expect(JSON.parse(formatJsonFailure('call', { code: 1n })).error.message).toBe('{"code":"1"}')
	})

	it('renders a thrown undefined as text instead of dropping the error message', () => {
		expect(JSON.parse(formatJsonFailure('call', undefined))).toStrictEqual({
			ok: false,
			command: 'call',
			error: { message: 'undefined' },
		})
	})

	it('renders a thrown null as an explicit text diagnostic', () => {
		expect(JSON.parse(formatJsonFailure('call', null)).error.message).toBe('null')
	})

	it('prints text without JSON quoting in human mode', () => {
		expect(formatHumanResult('compile', 'path with spaces\nnext', {})).toBe('path with spaces\nnext')
	})

	it('does not turn a trace-shaped property on a non-call command into a call tree', () => {
		const result = { trace: { gasUsed: 0n }, height: 3n }
		expect(JSON.parse(formatHumanResult('report', result, {}))).toEqual({ trace: { gasUsed: '0' }, height: '3' })
	})

	const abi = JSON.stringify([
		{ type: 'function', name: 'totalSupply', inputs: [], outputs: [{ type: 'uint256' }], stateMutability: 'view' },
	])
	const input = '0x18160ddd' as const

	it('uses the selected ABI in human mode for a zero-argument call returning zero', () => {
		const result = { trace: { input, output: `0x${'0'.repeat(64)}` } }
		expect(formatHumanResult('call', result, { abi: `  ${abi}` })).toBe('totalSupply() => 0')
	})

	it('preserves a decoded call when the output bytes are incomplete', () => {
		expect(renderCallTrace({ input, output: '0x01' }, abi)).toBe('totalSupply()')
	})

	it('suppresses result decoding when a frame failed despite returning valid-looking bytes', () => {
		expect(renderCallTrace({ input, output: `0x${'0'.repeat(64)}`, error: 'reverted' }, abi)).toBe(
			'totalSupply() ERROR reverted',
		)
	})

	it('keeps raw selectors and gas when an inline ABI is invalid', () => {
		expect(renderCallTrace({ input, to: 'token', gasUsed: 42n }, '[malformed')).toBe('CALL token 0x18160ddd [gas 42]')
	})

	it('falls back per frame without disabling the ABI for subsequent children', () => {
		expect(renderCallTrace({ input: '0x12345678', calls: [{ input }] }, abi)).toBe(
			'CALL <create> 0x12345678\n└─ totalSupply()',
		)
	})
})
