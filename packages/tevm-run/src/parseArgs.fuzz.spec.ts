import { afterAll, beforeAll, describe, expect, it, spyOn } from 'bun:test'
import * as fc from 'fast-check'
import { parseArgs } from './parseArgs.js'

const runs = Number(process.env['FUZZ_RUNS'] ?? 500)
const entry = fc.constantFrom('tevm-run', 'tevm-run.js', '/usr/local/bin/tevm-run', 'C:\\bin\\tevm-run.js')
const scriptPath = fc
	.string({ minLength: 1, maxLength: 40 })
	.filter((value) => !value.startsWith('-') && !/(^|[\\/])tevm-run(\.js)?$/.test(value))
const forwarded = fc.array(fc.string({ maxLength: 30 }), { maxLength: 12 })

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
