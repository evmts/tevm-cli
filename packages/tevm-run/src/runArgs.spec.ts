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

it('keeps script-owned Bun flag names after the script boundary', () => {
	const own = ['--config=script.toml', '--install=disable', '--', '-']
	const actual = runArgs('task.ts', own)
	expect(actual.slice(0, 3)).toEqual(['run', `--config=${resolveConfigPath()}`, '--install=fallback'])
	expect(actual.slice(3)).toEqual(['task.ts', ...own])
})

it('does not rewrite a dash-prefixed basename that already has a directory', () => {
	expect(runArgs('tasks/-report.ts', []).slice(3)).toEqual(['tasks/-report.ts'])
})

it('allows the caller to reuse a frozen argument list across independently mutable runs', () => {
	const tail = Object.freeze(['--name', 'Ada Lovelace'])
	const first = runArgs('first.ts', tail)
	first.pop()
	expect(runArgs('second.ts', tail).slice(3)).toEqual(['second.ts', '--name', 'Ada Lovelace'])
})
