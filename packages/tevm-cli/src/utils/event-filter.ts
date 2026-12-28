import { readFileSync } from 'node:fs'

// ERC20 Transfer Event ABI as a default
const DEFAULT_EVENT_ABI = [
	{
		anonymous: false,
		inputs: [
			{
				indexed: true,
				name: 'from',
				type: 'address',
			},
			{
				indexed: true,
				name: 'to',
				type: 'address',
			},
			{
				indexed: false,
				name: 'value',
				type: 'uint256',
			},
		],
		name: 'Transfer',
		type: 'event',
	},
]

type FilterOptions = {
	address?: string
	abi?: string
	eventName?: string
	args?: string
	fromBlock?: string
	toBlock?: string
}

function parseBlock(block?: string) {
	if (block === undefined || ['latest', 'earliest', 'pending', 'safe', 'finalized'].includes(block)) return block
	if (/^(?:[0-9]+|0x[0-9a-f]+)$/i.test(block)) return BigInt(block)
	throw new Error(`Invalid block identifier "${block}"`)
}

function parseAbi(value?: string) {
	if (value === undefined) return DEFAULT_EVENT_ABI
	const abi = JSON.parse(value.trim().startsWith('[') ? value : readFileSync(value, 'utf8'))
	if (!Array.isArray(abi)) throw new Error('ABI must be a JSON array')
	return abi
}

function filterParams({ address, fromBlock, toBlock, args }: FilterOptions) {
	const parsed = JSON.parse(args ?? '[]')
	if (!parsed || typeof parsed !== 'object') throw new Error('Args must be a JSON array or object')
	return { address, fromBlock: parseBlock(fromBlock), toBlock: parseBlock(toBlock), args: parsed }
}

export function contractEventFilterParams(options: FilterOptions) {
	return { ...filterParams(options), abi: parseAbi(options.abi), eventName: options.eventName }
}

export function eventFilterParams(options: FilterOptions) {
	const params = filterParams(options)
	if (options.eventName === undefined && Object.keys(params.args).length)
		throw new Error('--args requires --event-name')
	if (options.abi === undefined && options.eventName === undefined) return params

	const events = parseAbi(options.abi).filter((item) => item?.type === 'event')
	if (options.eventName === undefined) {
		if (!events.length) throw new Error('ABI contains no events')
		return { ...params, events }
	}

	const matches = events.filter((item) => item.name === options.eventName)
	if (matches.length !== 1)
		throw new Error(`Expected one ABI event named "${options.eventName}", found ${matches.length}`)
	return { ...params, event: matches[0] }
}
