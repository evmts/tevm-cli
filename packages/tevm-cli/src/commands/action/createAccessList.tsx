import { option } from 'pastel'
import { z } from 'zod'
import CliAction from '../../components/CliAction.js'
import { useAction } from '../../hooks/useAction.js'
import { commandOptions } from '../../utils/commandOptions.js'

// Add command description for help output
export const description =
	'Create an EIP-2930 access list\nExample: tevm action create-access-list --to 0x4200000000000000000000000000000000000006 --rpc https://mainnet.optimism.io --run'

// Options definitions and descriptions
const optionDescriptions = {
	account: 'Account (address) to create an access list for (env: TEVM_ACCOUNT)',
	blockNumber: 'Block number to create an access list for (env: TEVM_BLOCK_NUMBER)',
	blockTag: 'Block tag to create an access list for (env: TEVM_BLOCK_TAG)',
	data: 'Contract function selector with encoded arguments (env: TEVM_DATA)',
	gasPrice: 'Price (in wei) to pay per gas (for Legacy Transactions) (env: TEVM_GAS_PRICE)',
	maxFeePerGas: 'Max fee per gas in wei (for EIP-1559 Transactions) (env: TEVM_MAX_FEE_PER_GAS)',
	maxPriorityFeePerGas:
		'Max priority fee per gas in wei (for EIP-1559 Transactions) (env: TEVM_MAX_PRIORITY_FEE_PER_GAS)',
	to: 'Transaction recipient address (env: TEVM_TO)',
	value: 'Value (in wei) sent with this transaction (env: TEVM_VALUE)',
	rpc: 'RPC endpoint (env: TEVM_RPC)',
}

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

	data: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.data,
			}),
		),

	gasPrice: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.gasPrice,
			}),
		),

	maxFeePerGas: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.maxFeePerGas,
			}),
		),

	maxPriorityFeePerGas: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.maxPriorityFeePerGas,
			}),
		),

	to: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.to,
			}),
		),

	value: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.value,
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
	account: '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266',
	blockTag: 'latest',
	data: '0xdeadbeef',
	to: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
	rpc: 'http://localhost:8545',
}

// Helper functions to parse values
const parseBigInt = (name: string, value: string): bigint => {
	try {
		return BigInt(value)
	} catch (_e) {
		throw new Error(`Invalid ${name} "${value}": expected a whole number`)
	}
}

const parseBlockNumber = (blockNumber?: string): bigint | undefined => {
	if (!blockNumber) return undefined
	try {
		return BigInt(blockNumber)
	} catch (_e) {
		throw new Error(`Invalid block number "${blockNumber}"`)
	}
}

export default function CreateAccessList({ options }: Props) {
	// Use the action hook
	const actionResult = useAction({
		actionName: 'createAccessList',
		options,
		defaultValues,
		optionDescriptions,

		// Create params
		createParams: (enhancedOptions: Record<string, any>) => {
			const params: Record<string, any> = {}

			// Account
			if (enhancedOptions['account']) {
				params['account'] = enhancedOptions['account']
			}

			// Block identifier - only one should be used
			if (enhancedOptions['blockNumber']) {
				params['blockNumber'] = parseBlockNumber(enhancedOptions['blockNumber'])
			} else if (enhancedOptions['blockTag']) {
				params['blockTag'] = enhancedOptions['blockTag']
			}

			// Transaction data
			if (enhancedOptions['data']) {
				params['data'] = enhancedOptions['data']
			}

			// Gas pricing - shouldn't mix legacy and EIP-1559
			if (enhancedOptions['gasPrice']) {
				params['gasPrice'] = parseBigInt('--gas-price', enhancedOptions['gasPrice'])
			} else {
				if (enhancedOptions['maxFeePerGas']) {
					params['maxFeePerGas'] = parseBigInt('--max-fee-per-gas', enhancedOptions['maxFeePerGas'])
				}

				if (enhancedOptions['maxPriorityFeePerGas']) {
					params['maxPriorityFeePerGas'] = parseBigInt(
						'--max-priority-fee-per-gas',
						enhancedOptions['maxPriorityFeePerGas'],
					)
				}
			}

			// Transaction details
			if (enhancedOptions['to']) {
				params['to'] = enhancedOptions['to']
			}

			if (enhancedOptions['value']) {
				params['value'] = parseBigInt('--value', enhancedOptions['value'])
			}

			return params
		},

		// Execute the action
		executeAction: async (client: any, params: any): Promise<any> => {
			return await client.createAccessList(params)
		},
	})

	// If editor is active, render nothing
	if (actionResult.editorActive) {
		return null
	}

	return (
		<CliAction
			{...actionResult}
			targetName={`transaction to ${actionResult.options['to'] || '0x7099...c8'}`}
			successMessage="Access list created successfully!"
		/>
	)
}
