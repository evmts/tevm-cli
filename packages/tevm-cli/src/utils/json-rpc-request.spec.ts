import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { isJsonRpcRequest } from './json-rpc-request.js'

describe('JSON-RPC request shape', () => {
	const call = { jsonrpc: '2.0', method: 'eth_chainId' }
	it.each([{}, { id: 0 }, { id: '' }, { id: null }, { params: [] }, { params: {} }])('accepts %j', (fields) => {
		expect(isJsonRpcRequest({ ...call, ...fields })).toBe(true)
	})
	it.each([
		{ id: true },
		{ id: [] },
		{ id: {} },
		{ jsonrpc: '1.0' },
		{ jsonrpc: null },
		{ params: 1 },
		{ params: 'invalid' },
		{ params: null },
		{ method: 2 },
	])('rejects %j', (fields) => {
		expect(isJsonRpcRequest({ ...call, ...fields })).toBe(false)
	})
	it('preserves valid ids, including falsy ids, with structured arguments', () => {
		fc.assert(
			fc.property(fc.oneof(fc.integer(), fc.string(), fc.constant(null)), fc.array(fc.integer()), (id, params) => {
				expect(isJsonRpcRequest({ ...call, id, params })).toBe(true)
			}),
			{ numRuns: 1000, seed: 518911 },
		)
	})
})
