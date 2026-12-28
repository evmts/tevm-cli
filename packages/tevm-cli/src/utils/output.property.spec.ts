import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { formatHumanResult, formatJsonFailure, formatJsonSuccess, renderCallTrace } from './output.js'

/** A CLI value generated together with the plain JSON value it must decode to. */
type Pair = { input: unknown; expected: unknown }

const params = { seed: 49283617, numRuns: 200 }
const same = (value: unknown): Pair => ({ input: value, expected: value })

const text = fc.string({ unit: 'binary', maxLength: 12 })
// The prefix keeps generated keys clear of `message`, `toJSON`, and prototype names.
const key = fc.string({ unit: 'grapheme', maxLength: 6 }).map((suffix) => `k${suffix}`)
const session = fc.option(fc.string({ unit: 'binary', minLength: 1, maxLength: 12 }), { nil: undefined })
const decimal = fc.stringMatching(/^(0|-?[1-9][0-9]{0,80})$/)
const finite = fc.double({ noNaN: true, noDefaultInfinity: true }).filter((value) => !Object.is(value, -0))

const failure = fc
	.record({ ErrorType: fc.constantFrom(Error, TypeError, RangeError), message: text, detail: text })
	.map(({ ErrorType, message, detail }) => ({
		error: Object.assign(new ErrorType(message, { cause: detail }), { shortMessage: `short ${detail}`, data: 1n }),
		name: ErrorType.name,
		message,
	}))

const leaf: fc.Arbitrary<Pair> = fc.oneof(
	fc.constant(same(null)),
	fc.boolean().map(same),
	text.map(same),
	fc.integer().map(same),
	finite.map(same),
	decimal.map((digits) => ({ input: BigInt(digits), expected: digits })),
	failure.map(({ error, name, message }) => ({ input: error, expected: { name, message } })),
)

const { node, container } = fc.letrec<{ node: Pair; container: Pair }>((tie) => {
	const entries = fc.uniqueArray(fc.tuple(key, tie('node')), { maxLength: 4, selector: ([name]) => name })
	const expectedObject = (pairs: [string, Pair][]) =>
		Object.fromEntries(pairs.map(([name, pair]) => [name, pair.expected]))
	return {
		node: fc.oneof({ maxDepth: 4, withCrossShrink: true }, leaf, tie('container')),
		container: fc.oneof(
			fc.array(tie('node'), { maxLength: 4 }).map((pairs) => ({
				input: pairs.map((pair) => pair.input),
				expected: pairs.map((pair) => pair.expected),
			})),
			// Inputs are unique, so the Set keeps every generated member in insertion order.
			fc.uniqueArray(tie('node'), { maxLength: 4, selector: (pair) => pair.input }).map((pairs) => ({
				input: new Set(pairs.map((pair) => pair.input)),
				expected: pairs.map((pair) => pair.expected),
			})),
			entries.map((pairs) => ({
				input: new Map(pairs.map(([name, pair]) => [name, pair.input])),
				expected: expectedObject(pairs),
			})),
			// Unset optional fields must disappear rather than become null.
			entries.map((pairs) => ({
				input: { ...Object.fromEntries(pairs.map(([name, pair]) => [name, pair.input])), unset: undefined },
				expected: expectedObject(pairs),
			})),
		),
	}
})

describe('output envelope properties', () => {
	it('round-trips nested results, commands, and optional sessions through standard JSON', () => {
		fc.assert(
			fc.property(text, node, session, (command, { input, expected }, name) => {
				expect(JSON.parse(formatJsonSuccess(command, input, name))).toStrictEqual({
					ok: true,
					command,
					result: expected,
					...(name === undefined ? {} : { session: name }),
				})
			}),
			params,
		)
	})

	it('serializes every occurrence of a shared value in full', () => {
		fc.assert(
			fc.property(container, ({ input, expected }) => {
				const result = { first: input, again: new Map([['nested', new Set([input])]]) }
				expect(JSON.parse(formatJsonSuccess('batch', result)).result).toStrictEqual({
					first: expected,
					again: { nested: [expected] },
				})
			}),
			params,
		)
	})

	it('exposes only the exact message of a thrown error', () => {
		fc.assert(
			fc.property(text, failure, session, (command, { error, message }, name) => {
				expect(JSON.parse(formatJsonFailure(command, error, name))).toStrictEqual({
					ok: false,
					command,
					error: { message },
					...(name === undefined ? {} : { session: name }),
				})
			}),
			params,
		)
	})

	it('keeps thrown collections recoverable from a textual error message', () => {
		fc.assert(
			fc.property(container, ({ input, expected }) => {
				const { message } = JSON.parse(formatJsonFailure('call', input)).error
				expect(message).toBeTypeOf('string')
				expect(JSON.parse(message)).toStrictEqual(expected)
			}),
			params,
		)
	})

	it('reports thrown strings and bigints as unquoted text', () => {
		fc.assert(
			fc.property(text, decimal, (thrown, digits) => {
				expect(JSON.parse(formatJsonFailure('call', thrown)).error).toStrictEqual({ message: thrown })
				expect(JSON.parse(formatJsonFailure('call', BigInt(digits))).error).toStrictEqual({ message: digits })
			}),
			params,
		)
	})

	it('preserves the same nested data in human output', () => {
		fc.assert(
			fc.property(container, ({ input, expected }) => {
				expect(JSON.parse(formatHumanResult('report', input, {}))).toStrictEqual(expected)
			}),
			params,
		)
	})
})

describe('file-backed call traces', () => {
	it('decodes both boolean return values, then falls back when the file ceases to contain an ABI', () => {
		const dir = mkdtempSync(join(tmpdir(), 'tevm-trace-'))
		const file = join(dir, 'abi.json')
		const abi = [
			{
				type: 'function',
				name: 'transfer',
				stateMutability: 'nonpayable',
				inputs: [{ type: 'address' }, { type: 'uint256' }],
				outputs: [{ type: 'bool' }],
			},
		]
		const word = (n: number) => n.toString(16).padStart(64, '0')
		const input = `0xa9059cbb${word(1)}${word(23)}` as const
		try {
			writeFileSync(file, JSON.stringify(abi))
			for (const value of [false, true]) {
				const output = `0x${word(Number(value))}` as const
				expect(renderCallTrace({ input, output }, file)).toBe(
					`transfer("0x0000000000000000000000000000000000000001", 23) => ${value}`,
				)
			}
			writeFileSync(file, JSON.stringify({ abi }))
			expect(renderCallTrace({ input, to: 'token' }, file)).toBe('CALL token 0xa9059cbb')
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})
})
