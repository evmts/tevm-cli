import { describe, expect, it, spyOn } from 'bun:test'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { parseArgs as parseOptions } from 'node:util'
import * as fc from 'fast-check'
import { argsSchema, configPath, parseArgs, pluginsPath, resolveConfigPath, run, runArgs } from './index.js'

type BunConfig = { preload: string[]; install: { auto: string }; test: { preload: string[] } }
const config = (file: string) => Bun.TOML.parse(readFileSync(file, 'utf8')) as BunConfig

describe('public runner configuration', () => {
	it('resolves the packaged production and test preloads to the same plugin', () => {
		const packaged = config(configPath)
		const absolute = (path: string) => resolve(dirname(configPath), path)
		expect(packaged.preload.map(absolute)).toEqual([pluginsPath])
		expect(packaged.test.preload.map(absolute)).toEqual([pluginsPath])
	})

	it('the generated config differs from the packaged one only by absolute preload paths', () => {
		const shipped = config(configPath)
		expect(config(resolveConfigPath())).toEqual({
			...shipped,
			preload: [pluginsPath],
			test: { ...shipped.test, preload: [pluginsPath] },
		})
	})

	it('keeps the command and config installation policies in agreement', () => {
		const command = runArgs('main.ts', [])
		const policy = config(resolveConfigPath()).install.auto
		expect(policy).toBe('fallback')
		expect(command[2]).toBe(`--install=${policy}`)
	})

	it('the public builder leaves packaged resources untouched', () => {
		const before = readFileSync(configPath, 'utf8')
		const command = runArgs('read.ts', [])
		expect(command[1]).not.toBe(`--config=${configPath}`)
		expect(readFileSync(configPath, 'utf8')).toBe(before)
	})

	it('never leaks the mutable global options table into parsed values', () => {
		const first = parseArgs(['tevm-run', 'first.ts'])
		const second = parseArgs(['tevm-run', 'second.ts'])
		expect(first.values).not.toBe(second.values)
		expect(first.values).not.toBe(argsSchema.options)
		Object.assign(first.values, { unrelated: true })
		expect(second.values).toEqual({})
		expect(argsSchema.options).toEqual({})
	})

	it('allows a script path matching the entry point at both vector boundaries', () => {
		const argv = ['tevm-run', 'tevm-run', '--', 'tevm-run']
		const [script, ...tail] = parseArgs(argv).positionals
		expect(runArgs(script!, tail).slice(3)).toEqual(['tevm-run', '--', '--', 'tevm-run'])
	})

	it('keeps launch syntax case sensitive even for uppercase runtime names', () => {
		const argv = ['/bin/TEVM-RUN', 'shim.js', 'actual.ts']
		expect(parseArgs(argv).positionals).toEqual(['actual.ts'])
	})

	it('does not discard a selected script merely because the runtime path has a different extension', () => {
		expect(parseArgs(['tevm-run.mjs', 'shim.js', 'job.ts']).positionals).toEqual(['job.ts'])
	})

	it('rejects an unsupported option with the same diagnostic as the exported strict schema', () => {
		const option = '--region=local'
		let message: string | undefined
		try {
			parseOptions({ ...argsSchema, args: [option] })
		} catch (error) {
			if (!(error instanceof TypeError)) throw error
			message = error.message
		}
		expect(message).toBeDefined()
		expect(() => parseArgs(['tevm-run', option, 'job.ts'])).toThrow(message!)
	})

	it('rejects a missing path before constructing or logging a command', async () => {
		const log = spyOn(console, 'log').mockImplementation(() => {})
		try {
			await expect(run([])).rejects.toThrow('No script path provided.')
			await expect(run(['', 'later.ts'])).rejects.toThrow('No script path provided.')
			expect(() => runArgs('', ['later.ts'])).toThrow('No script path provided.')
			expect(log.mock.calls).toEqual([])
		} finally {
			log.mockRestore()
		}
	})

	it('does not reclassify output-stream failures as script failures', async () => {
		const failure = new Error('log unavailable')
		const log = spyOn(console, 'log').mockImplementation(() => {
			throw failure
		})
		const stderr = spyOn(console, 'error').mockImplementation(() => {})
		try {
			await expect(run(['example/vanilla.ts'])).rejects.toBe(failure)
			expect(stderr.mock.calls).toEqual([])
		} finally {
			log.mockRestore()
			stderr.mockRestore()
		}
	})
})

describe('argument pipeline properties', () => {
	const settings = { numRuns: 250 }
	const segment = fc.stringMatching(/^[a-zA-Z0-9_]{1,10}$/)
	const name = fc.constantFrom('tevm-run', 'tevm-run.js')
	const values = fc.array(fc.string({ maxLength: 24 }), { maxLength: 12 })

	it('mixed path separators do not change bare runner ownership at the last segment', () => {
		const directory = fc.array(fc.tuple(segment, fc.constantFrom('/', '\\')), { minLength: 1, maxLength: 5 })
		fc.assert(
			fc.property(directory, name, values, (parts, base, tail) => {
				const bin = parts.map((pair) => pair.join('')).join('') + base
				expect(parseArgs([bin, 'job.ts', ...tail]).positionals).toEqual(['job.ts', ...tail])
			}),
			settings,
		)
	})

	it('a dash-prefixed filename and its explicit relative spelling construct identical commands', () => {
		fc.assert(
			fc.property(segment, values, (stem, tail) => {
				const file = `--${stem}.ts`
				const [selected, ...rest] = parseArgs(['tevm-run', '--', file, ...tail]).positionals
				expect(runArgs(selected!, rest)).toEqual(runArgs(`./${file}`, tail))
			}),
			settings,
		)
	})

	it('unknown leading long options fail without consuming the later valid script', () => {
		fc.assert(
			fc.property(segment, values, (flag, tail) => {
				expect(() => parseArgs(['tevm-run', `--${flag}`, 'job.ts', ...tail])).toThrow(TypeError)
			}),
			settings,
		)
	})

	it('every script-owned separator survives the leading separator before stdin', () => {
		fc.assert(
			fc.property(fc.integer({ min: 1, max: 20 }), values, (count, tail) => {
				const separators = Array.from({ length: count }, () => '--')
				const [script, ...rest] = parseArgs(['tevm-run', '--', '-', ...separators, ...tail]).positionals
				expect(runArgs(script!, rest).slice(3)).toEqual(['-', '--', ...separators, ...tail])
			}),
			settings,
		)
	})

	it('edits to a parsed or constructed vector cannot alter the original or the other result', () => {
		fc.assert(
			fc.property(values, (tail) => {
				const raw = ['tevm-run', 'demo.ts', ...tail]
				const parsed = parseArgs(raw).positionals
				const command = runArgs(parsed[0]!, parsed.slice(1))
				parsed.fill('edited')
				expect(command[3]).toBe('demo.ts')
				expect(command.slice(command[4] === '--' ? 5 : 4)).toEqual(tail)
				command.splice(3)
				expect(raw).toEqual(['tevm-run', 'demo.ts', ...tail])
			}),
			settings,
		)
	})
})
