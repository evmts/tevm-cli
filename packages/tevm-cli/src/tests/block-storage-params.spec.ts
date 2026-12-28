import { afterEach, describe, expect, it, vi } from 'vitest'
import GetBlock from '../commands/getBlock.js'
import GetStorageAt from '../commands/getStorageAt.js'
import SetStorageAt from '../commands/setStorageAt.js'
import { useAction } from '../hooks/useAction.js'

vi.mock('pastel', () => ({ option: ({ description }: { description: string }) => description }))
vi.mock('../components/CliAction.js', () => ({ default: () => null }))
vi.mock('../hooks/useAction.js', () => ({ useAction: vi.fn(() => ({ editorActive: true })) }))

afterEach(() => {
	vi.clearAllMocks()
})

// Capture only the pure builder and client adapter. No editor, network or action hook runs.
function commandConfig(command: typeof GetBlock | typeof GetStorageAt | typeof SetStorageAt) {
	command({ args: [], options: { run: true } })
	const config = vi.mocked(useAction).mock.calls.at(-1)![0]
	return {
		build: (input: Record<string, unknown>) => config.createParams({ ...config.defaultValues, ...input }),
		async execute(input: Record<string, unknown>, client: object) {
			const options = { ...config.defaultValues, ...input }
			return config.executeAction(client, await config.createParams(options), options)
		},
	}
}

const address = '0x00000000000000000000000000000000000000ab'
const word = (hex: string) => `0x${hex.padStart(64, '0')}`

describe('get-block parameter selection', () => {
	it('requests the latest block and transaction hashes by default', () => {
		expect(commandConfig(GetBlock).build({})).toStrictEqual({ blockTag: 'latest', includeTransactions: false })
	})

	it('uses a hash without trying to parse a lower-priority block number', () => {
		const args = { blockHash: word('f'), blockNumber: 'invalid', blockTag: 'finalized' }
		expect(commandConfig(GetBlock).build(args)).toStrictEqual({ blockHash: args.blockHash, includeTransactions: false })
	})

	it('prefers an exact large block number over an explicit block tag', () => {
		const params = commandConfig(GetBlock).build({ blockNumber: '9007199254740993', blockTag: 'safe' })
		expect(params).toStrictEqual({ blockNumber: 9007199254740993n, includeTransactions: false })
	})

	it('passes the full-transaction switch through to the client without global flags', async () => {
		const getBlock = vi.fn(async () => ({ transactions: [] }))
		await commandConfig(GetBlock).execute({ includeTransactions: true, json: true, session: 'demo' }, { getBlock })
		expect(getBlock).toHaveBeenCalledWith({ includeTransactions: true, blockTag: 'latest' })
	})

	it('names the malformed identifier instead of silently selecting the current head', () => {
		expect(() => commandConfig(GetBlock).build({ blockNumber: '12.5' })).toThrow('Invalid block number "12.5"')
	})
})

describe('storage read parameter selection', () => {
	it('selects the zero slot when no index is given', () => {
		expect(commandConfig(GetStorageAt).build({ address })).toStrictEqual({
			address,
			slot: word('0'),
			blockTag: 'latest',
		})
	})

	it('retains a full-width slot even when it exceeds safe integer precision', () => {
		const slot = `0x${'f'.repeat(64)}`
		expect(commandConfig(GetStorageAt).build({ slot })).toHaveProperty('slot', slot)
	})

	it('requires an explicit hex prefix on a read slot', () => {
		expect(() => commandConfig(GetStorageAt).build({ slot: '123' })).toThrow('Expected a hex value')
	})

	it('rejects read slots wider than a word before making a client request', async () => {
		const getStorageAt = vi.fn()
		const request = commandConfig(GetStorageAt).execute({ slot: `0x${'1'.repeat(65)}` }, { getStorageAt })
		await expect(request).rejects.toThrow('at most 32 bytes')
		expect(getStorageAt).not.toHaveBeenCalled()
	})

	it('uses an exact genesis block for both the RPC read and local account lookup', async () => {
		const getStorageAt = vi.fn(async () => '0x0')
		const tevmGetAccount = vi.fn(async () => ({}))
		const params = { address, slot: '0x1', blockNumber: '0', blockTag: 'safe' }
		await commandConfig(GetStorageAt).execute(params, { getStorageAt, tevmGetAccount })
		expect(getStorageAt).toHaveBeenCalledWith({ address, slot: word('1'), blockNumber: 0n })
		expect(tevmGetAccount).toHaveBeenCalledWith({ address, returnStorage: true, blockTag: 0n })
	})

	it('returns the RPC bytes unchanged for clients without local account access', async () => {
		const client = { getStorageAt: async () => '0x00ff' }
		expect(await commandConfig(GetStorageAt).execute({ address }, client)).toBe('0x00ff')
	})

	it('expands a compact local word and consults the requested finality tag', async () => {
		const tevmGetAccount = vi.fn(async () => ({ storage: { [word('a')]: '0xabc' } }))
		const client = { getStorageAt: async () => word('f'), tevmGetAccount }
		const params = { address, slot: '0xa', blockTag: 'finalized' }
		expect(await commandConfig(GetStorageAt).execute(params, client)).toBe(word('abc'))
		expect(tevmGetAccount).toHaveBeenCalledWith({ address, returnStorage: true, blockTag: 'finalized' })
	})

	it('keeps the RPC value when local storage only has unrelated slots', async () => {
		const client = {
			getStorageAt: async () => word('fa'),
			tevmGetAccount: async () => ({ storage: { [word('b')]: '0x10' } }),
		}
		expect(await commandConfig(GetStorageAt).execute({ address, slot: '0xa' }, client)).toBe(word('fa'))
	})

	it('does not consult local storage after a failed RPC read', async () => {
		const failure = new Error('no block')
		const client = { getStorageAt: vi.fn().mockRejectedValue(failure), tevmGetAccount: vi.fn() }
		await expect(commandConfig(GetStorageAt).execute({ address }, client)).rejects.toBe(failure)
		expect(client.tevmGetAccount).not.toHaveBeenCalled()
	})
})

describe('storage write conversion', () => {
	it('converts decimal slot and value strings to independently padded words', () => {
		const result = commandConfig(SetStorageAt).build({ address, index: '16', value: '9007199254740993' })
		expect(result).toStrictEqual({ address, index: word('10'), value: word('20000000000001') })
	})

	it('accepts unprefixed hex words containing letters', () => {
		const result = commandConfig(SetStorageAt).build({ address, index: '0xA', value: 'face' })
		expect(result).toMatchObject({ index: word('A'), value: word('face') })
	})

	it('rejects a negative storage value rather than formatting a signed word', () => {
		expect(() => commandConfig(SetStorageAt).build({ address, value: '-1' })).toThrow('non-negative decimal integer')
	})

	it('does not truncate an oversized decimal input after conversion to hex', () => {
		expect(() => commandConfig(SetStorageAt).build({ address, value: String(1n << 256n) })).toThrow(
			'longer than 32 bytes',
		)
	})

	it('refuses to write to an address nobody chose', () => {
		expect(() => commandConfig(SetStorageAt).build({ value: '1' })).toThrow('requires --address')
	})

	it('clears just the selected slot using a state diff rather than replacing the account', async () => {
		const tevmSetAccount = vi.fn(async () => ({ success: true }))
		const result = await commandConfig(SetStorageAt).execute({ address, index: '0xf', value: '0' }, { tevmSetAccount })
		expect(tevmSetAccount).toHaveBeenCalledWith({ address, stateDiff: { [word('f')]: word('0') } })
		expect(result).toEqual({ success: true })
	})
})
