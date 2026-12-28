import { option } from 'pastel'
import { z } from 'zod'
import CliAction from '../../components/CliAction.js'
import { useAction } from '../../hooks/useAction.js'
import { commandOptions } from '../../utils/commandOptions.js'

// Add command description for help output
export const description =
	'Send a signed raw transaction\nExample: tevm action send-raw-transaction --serialized-transaction "$SIGNED_TX" --rpc http://localhost:8545 --run'

// Options definitions and descriptions
const optionDescriptions = {
	serializedTransaction: 'The signed serialized transaction (env: TEVM_SERIALIZED_TRANSACTION)',
	rpc: 'RPC endpoint (env: TEVM_RPC)',
}

// Empty args tuple
export const args = z.tuple([])

export const options = z.object({
	// ALL PARAMETERS OPTIONAL
	serializedTransaction: z
		.string()
		.optional()
		.describe(
			option({
				description: optionDescriptions.serializedTransaction,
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
	rpc: 'http://localhost:8545',
}

export default function SendRawTransaction({ options }: Props) {
	// Use the action hook
	const actionResult = useAction({
		actionName: 'sendRawTransaction',
		options,
		defaultValues,
		optionDescriptions,

		// Create params
		createParams: (enhancedOptions: Record<string, any>) => {
			const serializedTransaction = enhancedOptions['serializedTransaction']
			if (!serializedTransaction) {
				throw new Error('send-raw-transaction requires --serialized-transaction (or TEVM_SERIALIZED_TRANSACTION)')
			}
			return { serializedTransaction }
		},

		// Execute the action
		executeAction: async (client: any, params: any): Promise<any> => {
			return await client.sendRawTransaction(params)
		},
	})

	// If editor is active, render nothing
	if (actionResult.editorActive) {
		return null
	}

	return (
		<CliAction {...actionResult} targetName="serialized transaction" successMessage="Transaction sent successfully!" />
	)
}
