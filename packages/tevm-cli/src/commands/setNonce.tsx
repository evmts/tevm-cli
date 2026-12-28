import { option } from 'pastel'
import { z } from 'zod'
import CliAction from '../components/CliAction.js'
import { useAction } from '../hooks/useAction.js'
import { commandOptions } from '../utils/commandOptions.js'

// Add command description for help output
export const description =
	'Set an account nonce in local state\nExample: tevm set-nonce --address 0x0000000000000000000000000000000000000001 --nonce 7 --session demo --run'

// Options definitions and descriptions
const optionDescriptions = {
	address: 'Account address to set nonce for (env: TEVM_ADDRESS)',
	nonce: 'Nonce value to set (env: TEVM_NONCE)',
	rpc: 'RPC endpoint (env: TEVM_RPC)',
}

// Empty args tuple
export const args = z.tuple([])

export const options = z.object({
	// ALL PARAMETERS OPTIONAL
	address: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.address,
			}),
		),

	nonce: z
		.number()
		.optional()
		.describe(
			option({
				description: optionDescriptions.nonce,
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
	nonce: 1,
	rpc: 'http://localhost:8545',
}

export default function SetNonce({ options }: Props) {
	// Use the action hook
	const actionResult = useAction({
		actionName: 'setNonce',
		options,
		defaultValues,
		optionDescriptions,

		// Create params
		createParams: (enhancedOptions: Record<string, any>) => {
			if (!enhancedOptions['address']) throw new Error('set-nonce requires --address (or TEVM_ADDRESS)')
			return {
				address: enhancedOptions['address'],
				nonce: enhancedOptions['nonce'] !== undefined ? enhancedOptions['nonce'] : defaultValues['nonce'],
			}
		},

		// Execute the action
		executeAction: async (client: any, params: any): Promise<any> => {
			// Check if client has test actions
			if (!client.setNonce) {
				throw new Error(
					'setNonce action is not available on this client. Make sure you are using an Anvil or TEVM client.',
				)
			}
			return await client.setNonce(params)
		},
	})

	// If editor is active, render nothing
	if (actionResult.editorActive) {
		return null
	}

	return (
		<CliAction
			{...actionResult}
			targetName={`account ${actionResult.options['address'] || '0x0000...0000'}`}
			successMessage="Account nonce set successfully!"
		/>
	)
}
