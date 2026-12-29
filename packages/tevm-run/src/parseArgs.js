import { parseArgs as nodeParseArgs } from 'node:util'
import { argsSchema } from './argsSchema.js'

/** Matches the `tevm-run` entry point as a bare name or as the final path segment. */
const ENTRY_POINT = /(^|[\\/])tevm-run(\.js)?$/

/**
 * Split a raw `process.argv` into the script path and the arguments forwarded to it.
 *
 * Strip the runtime and entry script from process.argv. A bare invocation starting
 * with tevm-run instead of the runtime has only one prefix element. A leading `--`
 * before the script path is accepted and dropped. All subsequent arguments belong
 * to the script, even when they name the runner.
 *
 * @param {string[]} rawArgs - Raw argument vector, normally `process.argv`.
 * @returns {{ values: Record<string, never>, positionals: string[] }} Parsed arguments whose
 *   first positional is the script path.
 * @throws {Error} If no script path follows `tevm-run`.
 * @throws {TypeError} If a `--flag` appears before the script path, because `tevm-run` has no
 *   flags of its own and {@link argsSchema} is strict.
 * @example
 * ```js
 * import { parseArgs } from 'tevm-run'
 *
 * const { positionals } = parseArgs(['/bin/bun', '/usr/local/bin/tevm-run', './script.ts', '--network', 'optimism'])
 * console.log(positionals)
 * // [ './script.ts', '--network', 'optimism' ]
 * ```
 */
export const parseArgs = (rawArgs) => {
	const afterEntry = rawArgs.slice(ENTRY_POINT.test(rawArgs[0] ?? '') ? 1 : 2)
	const positionals = afterEntry[0] === '--' ? afterEntry.slice(1) : afterEntry
	const scriptPath = positionals[0]
	if (scriptPath === undefined || scriptPath === '') {
		console.error('Usage: tevm-run <scriptPath> [positionals...]')
		throw new Error('No script path provided.')
	}
	if (afterEntry[0] !== '--' && scriptPath.startsWith('-')) {
		// Delegate to node:util so unknown flags fail with its standard TypeError.
		nodeParseArgs({ ...argsSchema, args: [scriptPath] })
	}
	return { values: {}, positionals }
}
