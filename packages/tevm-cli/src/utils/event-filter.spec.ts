import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contractEventFilterParams, eventFilterParams } from './event-filter.js'

describe('event selection', () => {
	it('provides the ERC20 Transfer event with two indexed addresses by default', () => {
		const result = eventFilterParams({ eventName: 'Transfer' })
		expect(result).toHaveProperty('event', {
			type: 'event',
			name: 'Transfer',
			anonymous: false,
			inputs: [
				{ name: 'from', type: 'address', indexed: true },
				{ name: 'to', type: 'address', indexed: true },
				{ name: 'value', type: 'uint256', indexed: false },
			],
		})
	})

	it('does not mix the default transfer event into an explicitly empty ABI', () => {
		expect(() => eventFilterParams({ abi: '[]', eventName: 'Transfer' })).toThrow('found 0')
	})

	it('requires an event declaration when an ABI is supplied without a name', () => {
		const abi = JSON.stringify([{ type: 'function', name: 'balanceOf' }])
		expect(() => eventFilterParams({ abi })).toThrow('ABI contains no events')
	})

	it('does not count a same-named function as an event overload', () => {
		const event = { type: 'event', name: 'Tick', inputs: [] }
		const abi = JSON.stringify([{ type: 'function', name: 'Tick' }, event])
		expect(eventFilterParams({ abi, eventName: 'Tick' })).toHaveProperty('event', event)
	})

	it('keeps the complete ABI for contract filtering even when event overloads share a name', () => {
		const entries = [
			{ type: 'event', name: 'Tick', inputs: [] },
			{ type: 'event', name: 'Tick', inputs: [{ type: 'bool', indexed: true }] },
			{ type: 'error', name: 'Paused', inputs: [] },
		]
		const abi = `  \n${JSON.stringify(entries)}`
		expect(contractEventFilterParams({ abi, eventName: 'Tick' }).abi).toEqual(entries)
	})

	it('rejects an artifact object in a file that should hold a bare ABI array', () => {
		const directory = mkdtempSync(join(tmpdir(), 'tevm-filter-'))
		try {
			const abi = join(directory, 'artifact.json')
			writeFileSync(abi, JSON.stringify({ abi: [] }))
			expect(() => contractEventFilterParams({ abi })).toThrow('ABI must be a JSON array')
		} finally {
			rmSync(directory, { recursive: true, force: true })
		}
	})
})

describe('filter argument and range conversion', () => {
	it('keeps large decimal and hexadecimal endpoints exact', () => {
		const result = eventFilterParams({ fromBlock: '9007199254740993', toBlock: '0x2000000000000A' })
		expect(result).toMatchObject({ fromBlock: 9007199254740993n, toBlock: 9007199254741002n })
	})

	it('keeps symbolic endpoints distinct from an unspecified range', () => {
		const result = eventFilterParams({ fromBlock: 'earliest', toBlock: 'pending' })
		expect(result).toMatchObject({ fromBlock: 'earliest', toBlock: 'pending' })
		expect(eventFilterParams({}).fromBlock).toBeUndefined()
	})

	it('rejects scientific notation instead of rounding the block number', () => {
		expect(() => contractEventFilterParams({ toBlock: '1e12' })).toThrow('Invalid block identifier "1e12"')
	})

	it('retains null wildcards and nested alternatives in positional event arguments', () => {
		const args = [null, ['0x01', '0x02']]
		expect(eventFilterParams({ eventName: 'Transfer', args: JSON.stringify(args) }).args).toEqual(args)
	})

	it('allows an explicitly empty argument object without a selected event', () => {
		expect(eventFilterParams({ args: '{}' }).args).toStrictEqual({})
	})

	it('rejects valid JSON scalar arguments before building a filter', () => {
		expect(() => eventFilterParams({ eventName: 'Transfer', args: '"alice"' })).toThrow('JSON array or object')
	})

	it('does not reuse the default argument array across filters', () => {
		const first = eventFilterParams({})
		first.args.push('0x1')
		expect(eventFilterParams({}).args).toEqual([])
	})
})
