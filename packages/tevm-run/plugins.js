import { plugin } from 'bun'

/** @typedef {Parameters<import('bun').PluginBuilder['onLoad']>[1]} OnLoad */

const startDirectory = process.cwd()

/**
 * Import `@tevm/bun-plugin` and return the `.sol` loader it registers.
 *
 * Importing the plugin pulls in solc and the bundler, which takes about a second, so it is
 * deferred until a script first loads a `.sol` file.
 *
 * Only `onLoad` is forwarded. The plugin also registers an `onResolve` hook for
 * `@tevm/contract`, but Bun's runtime never calls `onResolve` for bare package specifiers.
 *
 * @returns {Promise<OnLoad>}
 */
const loadSolidityLoader = async () => {
	const { bunPluginTevm } = await import('@tevm/bun-plugin')
	/** @type {OnLoad | undefined} */
	let solidityLoader
	const builder = /** @type {import('bun').PluginBuilder} */ (
		/** @type {unknown} */ ({
			onResolve: () => {},
			onLoad: (/** @type {unknown} */ _options, /** @type {OnLoad} */ callback) => {
				solidityLoader = callback
			},
		})
	)
	// Setup reads tevm.config.json from the working directory, which the script may have changed.
	const currentDirectory = process.cwd()
	const moved = currentDirectory !== startDirectory
	if (moved) process.chdir(startDirectory)
	/** @type {void | Promise<void>} */
	let setup
	try {
		setup = bunPluginTevm({}).setup(builder)
	} finally {
		if (moved) process.chdir(currentDirectory)
	}
	await setup
	if (!solidityLoader) throw new Error('@tevm/bun-plugin did not register a Solidity loader')
	return solidityLoader
}

/** @type {Promise<OnLoad> | undefined} */
let pendingLoader

plugin({
	name: 'tevm-run',
	setup(build) {
		build.onLoad({ filter: /\.sol$/ }, async (args) => {
			// Share one attempt, but allow a later import to retry failed setup.
			pendingLoader ??= loadSolidityLoader().catch((error) => {
				pendingLoader = undefined
				throw error
			})
			const load = await pendingLoader
			return load(args)
		})
	},
})
