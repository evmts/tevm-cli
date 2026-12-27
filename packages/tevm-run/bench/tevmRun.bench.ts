import { bench, describe } from 'vitest'
import { parseArgs } from '../src/parseArgs.js'
import { runArgs } from '../src/runArgs.js'

const benchOpts = { time: 200, warmupTime: 50, warmupIterations: 5, throws: true }
const shortArgs = ['bun', '/usr/local/bin/tevm-run', './scripts/deploy.ts']
const longArgs = [...shortArgs, ...Array.from({ length: 64 }, (_, index) => `--flag-${index}=value-${index}`)]

describe('tevm-run', () => {
	bench(
		'parseArgs (script only)',
		() => {
			if (parseArgs(shortArgs).positionals[0] !== './scripts/deploy.ts') throw new Error('unexpected')
		},
		benchOpts,
	)

	bench(
		'parseArgs (script + 64 forwarded flags)',
		() => {
			if (parseArgs(longArgs).positionals.length !== 65) throw new Error('unexpected')
		},
		benchOpts,
	)
})

const configTail = ['--config=app.toml', '--install=disable', '--label', 'two words']
const separated = ['tevm-run', '--', '-report.ts', ...configTail]
const repeated = ['bun', 'wrapper.ts', './task.ts', ...Array.from({ length: 64 }, () => 'tevm-run')]

bench(
	'bare invocation with a separator and dash-prefixed script',
	() => {
		if (parseArgs(separated).positionals[0] !== '-report.ts') throw new Error('wrong script')
	},
	benchOpts,
)

bench(
	'embedded wrapper with repeated runner names in the script tail',
	() => {
		if (parseArgs(repeated).positionals.length !== 65) throw new Error('lost arguments')
	},
	benchOpts,
)

bench(
	'assemble cached Bun config and script-owned options',
	() => {
		const vector = runArgs('./task.ts', configTail)
		if (vector[3] !== './task.ts' || vector[4] !== configTail[0]) throw new Error('wrong boundary')
	},
	benchOpts,
)

bench(
	'parse and build a complete invocation for a dash-prefixed filename',
	() => {
		const [script, ...tail] = parseArgs(separated).positionals
		const vector = runArgs(script!, tail)
		if (vector[3] !== './-report.ts' || vector.at(-1) !== 'two words') throw new Error('wrong vector')
	},
	benchOpts,
)
