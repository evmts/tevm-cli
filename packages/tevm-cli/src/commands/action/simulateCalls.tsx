import { readFileSync } from 'node:fs'
import { option } from 'pastel'
import { z } from 'zod'
import CliAction from '../../components/CliAction.js'
import { useAction } from '../../hooks/useAction.js'
import { commandOptions } from '../../utils/commandOptions.js'

// Add command description for help output
export const description =
	'Simulate a bundle of calls without committing state\nExample: tevm action simulate-calls --calls ./calls.json --rpc https://mainnet.optimism.io --run --json'

// Options definitions and descriptions
const optionDescriptions = {
	account: 'Account to simulate calls from (env: TEVM_ACCOUNT)',
	blockNumber: 'Block number to simulate at (env: TEVM_BLOCK_NUMBER)',
	blockTag: 'Block tag (latest, pending, etc.) to simulate at (env: TEVM_BLOCK_TAG)',
	calls: 'Calls as inline JSON or a JSON file path (env: TEVM_CALLS)',
	traceAssetChanges: 'Whether to trace asset changes (env: TEVM_TRACE_ASSET_CHANGES)',
	traceTransfers: 'Whether to trace transfers (env: TEVM_TRACE_TRANSFERS)',
	validation: 'Whether to enable validation mode (env: TEVM_VALIDATION)',
	rpc: 'RPC endpoint (env: TEVM_RPC)',
}

// Define a fallback ERC20 ABI
const fallbackERC20Abi = [
	{
		inputs: [],
		name: 'totalSupply',
		outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
		stateMutability: 'view',
		type: 'function',
	},
	{
		inputs: [{ internalType: 'address', name: 'account', type: 'address' }],
		name: 'balanceOf',
		outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
		stateMutability: 'view',
		type: 'function',
	},
]

// Empty args tuple
export const args = z.tuple([])

export const options = z.object({
	// ALL PARAMETERS OPTIONAL
	account: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.account,
			}),
		),

	blockNumber: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.blockNumber,
			}),
		),

	blockTag: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.blockTag,
			}),
		),

	calls: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.calls,
			}),
		),

	traceAssetChanges: z
		.boolean()
		.optional()
		.describe(
			option({
				description: optionDescriptions.traceAssetChanges,
			}),
		),

	traceTransfers: z
		.boolean()
		.optional()
		.describe(
			option({
				description: optionDescriptions.traceTransfers,
			}),
		),

	validation: z
		.boolean()
		.optional()
		.describe(
			option({
				description: optionDescriptions.validation,
			}),
		),

	...commandOptions(optionDescriptions.rpc),
})

type Props = {
	args: z.infer<typeof args>
	options: z.infer<typeof options>
}

// COMPREHENSIVE DEFAULTS
const defaultValues: Record<string, any> = {
	account: '0x5a0b54d5dc17e482fe8b0bdca5320161b95fb929',
	blockTag: 'latest',
	calls: [
		{
			to: '0xcb98643b8786950F0461f3B0edf99D88F274574D',
			value: '1000000000000000000', // 1 ETH
		},
		{
			to: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
			data: '0xdeadbeef',
		},
	],
	traceAssetChanges: true,
	traceTransfers: false,
	validation: false,
	rpc: 'http://localhost:8545',
}

// Helper function to parse call values
const parseCallValues = (calls: any[]): any[] => {
	return calls.map((call) => {
		const parsedCall = { ...call }

		// Convert value to bigint if present
		if (parsedCall.value !== undefined && typeof parsedCall.value === 'string') {
			try {
				parsedCall.value = BigInt(parsedCall.value)
			} catch (_e) {
				console.warn(`Could not convert call value "${parsedCall.value}" to BigInt`)
			}
		}

		return parsedCall
	})
}

/** Whether an error, or one that caused it, is the JSON-RPC answer for a method the server does not have. */
const isUnsupportedMethod = (error: unknown): boolean => {
	for (let current: any = error; current; current = current.cause) {
		if (current.code === -32601 || current.code === -32004) return true
	}
	return false
}

const parseCalls = (calls: unknown): any[] => {
	if (Array.isArray(calls)) {
		return calls
	}
	if (typeof calls !== 'string') {
		return defaultValues['calls']
	}
	const source = calls.trim().startsWith('[') ? calls : readFileSync(calls, 'utf8')
	const parsed = JSON.parse(source)
	if (!Array.isArray(parsed)) {
		throw new Error('Calls must be a JSON array')
	}
	for (const [index, call] of parsed.entries()) {
		if (typeof call !== 'object' || call === null || Array.isArray(call)) {
			throw new Error(`Call at index ${index} must be a JSON object`)
		}
	}
	return parsed
}

export default function SimulateCalls({ options }: Props) {
	// Use the action hook
	const actionResult = useAction({
		actionName: 'simulateCalls',
		options,
		defaultValues,
		optionDescriptions,

		// Create params
		createParams: async (enhancedOptions: Record<string, any>) => {
			const params: Record<string, any> = {}

			// Account
			if (enhancedOptions['account']) {
				params['account'] = enhancedOptions['account']
			}

			// Block identifier - only one should be used
			if (enhancedOptions['blockNumber']) {
				try {
					params['blockNumber'] = BigInt(enhancedOptions['blockNumber'])
				} catch (_e) {
					throw new Error(`Invalid block number "${enhancedOptions['blockNumber']}"`)
				}
			} else if (enhancedOptions['blockTag']) {
				params['blockTag'] = enhancedOptions['blockTag']
			}

			// Attempt to get ERC20 ABI for any calls that need it
			let abi
			try {
				// Instead of trying to import a package that doesn't exist,
				// just use the fallback ABI directly
				abi = fallbackERC20Abi
			} catch (_e) {
				console.warn('Failed to load ERC20 ABI, using fallback')
				abi = fallbackERC20Abi
			}

			// Process calls array to ensure each contract call has an ABI if needed
			const calls = parseCalls(enhancedOptions['calls'])

			const processedCalls = calls.map((call: Record<string, any>) => {
				// If it has functionName but no ABI, add the default ABI
				if (call['functionName'] && !call['abi']) {
					return { ...call, abi }
				}
				return call
			})

			// Add calls to params
			params['calls'] = parseCallValues(processedCalls)

			// Optional boolean flags
			if (enhancedOptions['traceAssetChanges'] !== undefined) {
				params['traceAssetChanges'] = enhancedOptions['traceAssetChanges']
			}

			if (enhancedOptions['traceTransfers'] !== undefined) {
				params['traceTransfers'] = enhancedOptions['traceTransfers']
			}

			if (enhancedOptions['validation'] !== undefined) {
				params['validation'] = enhancedOptions['validation']
			}

			return params
		},

		// Execute the action
		executeAction: async (client: any, params: any): Promise<any> => {
			if (client.simulateCalls) {
				try {
					return await client.simulateCalls(params)
				} catch (error) {
					// Older published TEVM clients do not expose eth_simulateV1, so run
					// independent, non-persisting calls. Any other failure is the answer.
					if (!isUnsupportedMethod(error) || typeof client.tevmCall !== 'function') throw error
					// A plain call checks no balance and reports no transfers, so it
					// would answer these two flags with a success they did not earn.
					const flag = params.validation ? '--validation' : params.traceTransfers ? '--trace-transfers' : undefined
					if (flag) throw new Error(`${flag} needs eth_simulateV1, which this client does not support`)
				}
			}

			const { calls, account, blockNumber, blockTag } = params
			if (!Array.isArray(calls)) {
				throw new Error('simulateCalls requires an array of calls')
			}
			const results = await Promise.all(
				calls.map(async (call) => {
					try {
						const result = await client.tevmCall({
							...call,
							...(account ? { from: account } : {}),
							...(blockNumber !== undefined ? { blockNumber } : { blockTag }),
						})
						return { status: 'success', data: result.rawData ?? result.data ?? '0x' }
					} catch (error) {
						return {
							status: 'failure',
							error: error instanceof Error ? error.message : String(error),
						}
					}
				}),
			)
			return { results }
		},
	})

	// If editor is active, render nothing
	if (actionResult.editorActive) {
		return null
	}

	return <CliAction {...actionResult} targetName="simulated calls" successMessage="Calls simulated successfully!" />
}
