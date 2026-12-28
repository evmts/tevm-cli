import { bench } from 'vitest'
import { resolveConfigPath } from '../src/configPath.js'
import { parseArgs } from '../src/parseArgs.js'
import { runArgs } from '../src/runArgs.js'

const opts = { time: 200, warmupTime: 50, warmupIterations: 5, throws: true }
const config = resolveConfigPath()

bench(
	'reuse the process config across a batch of queued jobs',
	() => {
		for (let i = 0; i < 100; i++) {
			if (resolveConfigPath() !== config) throw new Error('config changed')
		}
	},
	opts,
)

const rejected = ['bun', 'wrapper.ts', '--unknown', './script.ts']
bench(
	'dispatch an unsupported leading option through strict node:util parsing',
	() => {
		try {
			parseArgs(rejected)
		} catch (error) {
			if (error instanceof TypeError) return
			throw error
		}
		throw new Error('option was accepted')
	},
	opts,
)

const filenames = Array.from({ length: 1024 }, (_, index) => `fixtures/batch ${index}.json`)
const batch = ['bun', 'wrapper.ts', './import.ts', ...filenames]
bench(
	'forward a large list of generated fixture paths through an embedded runner',
	() => {
		const [script, ...tail] = parseArgs(batch).positionals
		const args = runArgs(script!, tail)
		if (args.length !== 1028 || args.at(-1) !== filenames.at(-1)) throw new Error('incomplete batch')
	},
	opts,
)
