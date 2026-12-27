import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPublicClient, custom, toEventSelector } from 'viem'
import { describe, expect, it, vi } from 'vitest'
import CreateContractEventFilter from '../commands/createContractEventFilter.js'
import CreateEventFilter from '../commands/createEventFilter.js'
import EstimateGas, { options as gasOptions } from '../commands/estimateGas.js'
import { useAction } from '../hooks/useAction.js'

vi.mock('pastel', () => ({ option: ({ description }: { description: string }) => description }))
vi.mock('../components/CliAction.js', () => ({ default: () => null }))
vi.mock('../hooks/useAction.js', () => ({ useAction: vi.fn(() => ({ editorActive: true })) }))

// Run each command's real parameter builder with the defaults applied by useAction.
function action(
	command: typeof CreateEventFilter | typeof CreateContractEventFilter | typeof EstimateGas,
	options: Record<string, string>,
) {
	command({ args: [], options: { run: true } })
	const config = vi.mocked(useAction).mock.calls.at(-1)![0]
	return config.createParams({ ...config.defaultValues, ...options })
}

const transfer = { type: 'event', name: 'Transfer', inputs: [{ type: 'uint256', name: 'id', indexed: true }] }
const approval = { type: 'event', name: 'Approval', inputs: [] }
const abi = JSON.stringify([transfer, approval, { type: 'function', name: 'balanceOf', inputs: [] }])

describe('event filters', () => {
	it('reads an ABI file through both event filter commands', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'tevm-events-'))
		try {
			const file = join(dir, 'events.json')
			writeFileSync(file, abi)
			const options = { abi: file, eventName: 'Approval' }
			expect(await action(CreateEventFilter, options)).toHaveProperty('event', approval)
			expect(await action(CreateContractEventFilter, options)).toMatchObject({
				abi: JSON.parse(abi),
				eventName: 'Approval',
			})
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it('sends the selected event and indexed arguments to eth_newFilter', async () => {
		const request = vi.fn(async () => '0x1')
		const client = createPublicClient({ transport: custom({ request }) })
		const params = await action(CreateEventFilter, { abi, eventName: 'Transfer', args: '[42]', fromBlock: '0' })
		await client.createEventFilter(params as Parameters<typeof client.createEventFilter>[0])
		expect(request).toHaveBeenCalledWith(
			expect.objectContaining({
				method: 'eth_newFilter',
				params: [
					expect.objectContaining({
						fromBlock: '0x0',
						topics: [toEventSelector('Transfer(uint256)'), `0x${'2a'.padStart(64, '0')}`],
					}),
				],
			}),
		)
	})

	it('preserves an address-only filter and selects every event when only an ABI is given', () => {
		const all = action(CreateEventFilter, {})
		expect(all).not.toHaveProperty('event')
		expect(all).not.toHaveProperty('events')
		expect(action(CreateEventFilter, { abi })).toHaveProperty('events', [transfer, approval])
	})

	it('preserves contract filter names, named arguments and block tags', () => {
		expect(
			action(CreateContractEventFilter, { abi, eventName: 'Transfer', args: '{"id":42}', toBlock: 'safe' }),
		).toMatchObject({
			abi: JSON.parse(abi),
			eventName: 'Transfer',
			args: { id: 42 },
			toBlock: 'safe',
		})
	})

	it('rejects missing and ambiguous event names and arguments without an event', () => {
		expect(() => action(CreateEventFilter, { abi, eventName: 'Absent' })).toThrow('Absent')
		expect(() =>
			action(CreateEventFilter, { abi: JSON.stringify([transfer, transfer]), eventName: 'Transfer' }),
		).toThrow('Transfer')
		expect(() => action(CreateEventFilter, { abi, args: '[42]' })).toThrow('event-name')
	})

	it.each([{ abi: '[bad' }, { abi: 'missing-file.json' }, { args: '{bad' }, { fromBlock: 'oops' }, { toBlock: '-1' }])(
		'rejects malformed filter input %j',
		(options) => {
			expect(() => action(CreateContractEventFilter, options)).toThrow()
			expect(() => action(CreateEventFilter, options)).toThrow()
		},
	)
})

describe('estimate-gas', () => {
	it('omits the default legacy gas price when dynamic fees are supplied', () => {
		expect(action(EstimateGas, {})).toHaveProperty('gasPrice', 1000000000n)
		expect(action(EstimateGas, { maxFeePerGas: '0x2a' })).not.toHaveProperty('gasPrice')
		expect(action(EstimateGas, { maxPriorityFeePerGas: '1' })).not.toHaveProperty('gasPrice')
	})
	it.each(['value', 'gas', 'gasPrice', 'maxFeePerGas', 'maxPriorityFeePerGas'])(
		'accepts an exact CLI string for %s',
		(field) => {
			const value = '9007199254740993'
			expect(gasOptions.parse({ [field]: value })).toHaveProperty(field, value)
			expect(action(EstimateGas, { [field]: value })).toHaveProperty(field, BigInt(value))
			expect(() => action(EstimateGas, { [field]: 'not-a-number' })).toThrow()
		},
	)
})
