import { afterAll, beforeAll, describe, expect, it, spyOn } from 'bun:test'
import * as fc from 'fast-check'
import { parseArgs } from './parseArgs.js'
import { runArgs } from './runArgs.js'

const runs = Number(process.env['FUZZ_RUNS'] ?? 500)
const entry = fc.constantFrom('tevm-run', 'tevm-run.js', '/usr/local/bin/tevm-run', 'C:\\bin\\tevm-run.js')
const scriptPath = fc
	.string({ minLength: 1, maxLength: 40 })
	.filter((value) => !value.startsWith('-') && !/(^|[\\/])tevm-run(\.js)?$/.test(value))
const forwarded = fc.array(fc.oneof(fc.constant('--'), fc.string({ maxLength: 30 })), { maxLength: 12 })

describe('parseArgs fuzz', () => {
	// parseArgs prints usage before throwing; keep thousands of runs from flooding the log.
	let errorSpy: ReturnType<typeof spyOn>
	beforeAll(() => {
		errorSpy = spyOn(console, 'error').mockImplementation(() => {})
	})
	afterAll(() => errorSpy.mockRestore())

	it('forwards every argument after the script path unchanged', async () => {
		await fc.assert(
			fc.property(entry, scriptPath, forwarded, (bin, script, rest) => {
				expect(parseArgs(['bun', bin, script, ...rest]).positionals).toEqual([script, ...rest])
			}),
			{ numRuns: runs },
		)
	})

	it('removes exactly one separator in a bare invocation and preserves all script data', () => {
		fc.assert(
			fc.property(
				entry,
				fc.oneof(scriptPath, entry, fc.constantFrom('--', '-file', '--help')),
				forwarded,
				(bin, script, rest) => {
					expect(parseArgs([bin, '--', script, ...rest]).positionals).toEqual([script, ...rest])
				},
			),
			{ numRuns: runs },
		)
	})

	it('either returns a non-empty script path or throws a typed error for arbitrary argv', async () => {
		await fc.assert(
			fc.property(fc.array(fc.string({ maxLength: 30 }), { maxLength: 12 }), (argv) => {
				let positionals: string[]
				try {
					positionals = parseArgs(argv).positionals
				} catch (error) {
					expect(error).toBeInstanceOf(Error)
					return
				}
				expect(positionals.length).toBeGreaterThan(0)
				expect(positionals[0]).not.toBe('')
				expect(argv.slice(-positionals.length)).toEqual(positionals)
			}),
			{ numRuns: runs },
		)
	})
})

it('never reinterprets runner names anywhere in a wrapped script argument list', async () => {
	await fc.assert(
		fc.property(scriptPath, forwarded, entry, forwarded, (script, before, marker, after) => {
			const data = [script, ...before, marker, ...after]
			expect(parseArgs(['bun', 'wrapper.ts', ...data]).positionals).toEqual(data)
		}),
		{ numRuns: runs },
	)
})

it('bare and embedded entry points build identical Bun vectors for separated scripts', () => {
	fc.assert(
		fc.property(entry, scriptPath, forwarded, (bin, script, tail) => {
			const build = (argv: string[]) => {
				const [path, ...args] = parseArgs(argv).positionals
				return runArgs(path!, args)
			}
			expect(build([bin, '--', script, ...tail])).toEqual(build(['bun', 'wrapper.ts', '--', script, ...tail]))
		}),
		{ numRuns: runs },
	)
})

it('escapes only the selected dash-prefixed filename, never its repeated occurrences in the tail', () => {
	fc.assert(
		fc.property(fc.string({ minLength: 1, maxLength: 30 }), forwarded, (suffix, tail) => {
			const name = `-${suffix}`
			const vector = runArgs(name, [name, ...tail, name])
			expect(vector[3]).toBe(`./${name}`)
			expect(vector.slice(vector[4] === '--' ? 5 : 4)).toEqual([name, ...tail, name])
		}),
		{ numRuns: runs },
	)
})

it('extending a script argument list preserves its contents after Bun consumes a leading separator', () => {
	fc.assert(
		fc.property(scriptPath, forwarded, forwarded, (script, before, after) => {
			const prefix = runArgs(script, before).slice(0, 4)
			const argv = ['tevm-run', script, ...before, ...after]
			const [selected, ...args] = parseArgs(argv).positionals
			const built = runArgs(selected!, args)
			expect(built.slice(0, 4)).toEqual(prefix)
			expect(built.slice(built[4] === '--' ? 5 : 4)).toEqual([...before, ...after])
		}),
		{ numRuns: runs },
	)
})

it('near-match runtime names must still consume their wrapper argument', () => {
	fc.assert(
		fc.property(entry, fc.stringMatching(/^[a-z]{1,8}$/), scriptPath, (name, suffix, script) => {
			expect(parseArgs([name + suffix, 'wrapper.ts', script]).positionals).toEqual([script])
		}),
		{ numRuns: runs },
	)
})
