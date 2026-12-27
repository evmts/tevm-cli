import { describe, expect, it } from 'bun:test'
import { resolveConfigPath } from './configPath.js'
import { runArgs } from './runArgs.js'

describe(runArgs.name, () => {
	it('builds the bun arguments with the resolved config and forwards positionals verbatim', () => {
		expect(runArgs('./s.ts', ['a', 'b c', '--flag'])).toEqual([
			'run',
			`--config=${resolveConfigPath()}`,
			'--install=fallback',
			'./s.ts',
			'a',
			'b c',
			'--flag',
		])
	})

	it('keeps dash-prefixed paths separate from Bun options and preserves stdin', () => {
		expect(runArgs('-file.ts', ['--flag']).slice(-2)).toEqual(['./-file.ts', '--flag'])
		expect(runArgs('--help', []).at(-1)).toBe('./--help')
		expect(runArgs('-', []).at(-1)).toBe('-')
	})
})
