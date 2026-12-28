import { option } from 'pastel'
import { z } from 'zod'

/**
 * Only --run defaults to false during parsing. Leave omitted --rpc and --json
 * undefined so the command can resolve environment values and defaults later.
 */
export function commandOptions(rpcDescription: string) {
	return {
		// Interactive mode flag
		run: z
			.boolean()
			.default(false)
			.describe(
				option({
					description: 'Run directly without interactive parameter editing (env: TEVM_RUN)',
					alias: 'r',
				}),
			),

		// Transport options
		rpc: z
			.string()
			.optional()
			.describe(
				option({
					description: rpcDescription,
					defaultValueDescription: 'http://localhost:8545',
				}),
			),

		// Output formatting
		json: z
			.boolean()
			.optional()
			.describe(
				option({
					description: 'Emit the stable machine-readable JSON envelope (env: TEVM_JSON)',
					defaultValueDescription: 'false',
				}),
			),
	}
}
