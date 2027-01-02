import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSeededRng, readIntFlag } from './fuzz-options.mjs'

// Random access to a one-based draw, using exact unsigned arithmetic instead of
// a mutable Number state and signed Math.imul results. See verify/smt/fuzz-seed.smt2.
const modulus = 2n ** 32n
const increment = 0x6d2b79f5n

function wordAt(seed, draw) {
	const state = (BigInt(seed) + BigInt(draw) * increment) % modulus
	const first = ((state ^ (state / 2n ** 15n)) * (state | 1n)) % modulus
	const product = (first ^ (first / 2n ** 7n)) * (first | 61n)
	const second = ((first + product) % modulus) ^ first
	return Number(second ^ (second / 2n ** 14n))
}

test('seeded draws agree with direct indexing across the unsigned and signed boundaries', () => {
	for (const high of [0, 0x7fff, 0x8000, 0xffff]) {
		for (let low = 0; low <= 0xffff; low++) {
			const seed = high * 0x10000 + low
			const next = createSeededRng(seed)
			for (let draw = 1; draw <= 4; draw++) {
				assert.equal(next(), wordAt(seed, draw) / Number(modulus), `seed=${seed}, draw=${draw}`)
			}
		}
	}
})

test('hexadecimal replay seeds and decimal trial counts have independent integer limits', () => {
	const trialLimit = 2n ** 53n
	for (const seed of [0n, 0x7fffffffn, 0x80000000n, modulus - 1n, modulus]) {
		for (const trials of [0n, 1n, modulus - 1n, modulus, trialLimit - 1n, trialLimit]) {
			const argv = ['--seed', `0x${seed.toString(16)}`, '--trials', String(trials)]
			const readSeed = () => readIntFlag('--seed', -1, argv)
			const readTrials = () => readIntFlag('--trials', -1, argv)
			if (seed < modulus) assert.equal(readSeed(), Number(seed))
			else assert.throws(readSeed, { message: `Invalid --seed value: ${argv[1]}` })
			if (trials > 0n && trials < trialLimit) assert.equal(readTrials(), Number(trials))
			else assert.throws(readTrials, { message: `Invalid --trials value: ${trials}` })
		}
	}
})

test('decimal and hexadecimal seed flags reproduce the same draws across a state wrap', () => {
	const wrap = Number(modulus - increment)
	for (const seed of [wrap - 1, wrap, wrap + 1, 0x7e7c1101]) {
		const original = readIntFlag('--seed', 0, ['--trials', '750', '--seed', String(seed)])
		const replay = readIntFlag('--seed', 0, ['--seed', `0x${original.toString(16)}`, '--trials', '750'])
		const next = createSeededRng(original)
		const again = createSeededRng(replay)
		for (let draw = 1; draw <= 750; draw++) {
			const expected = wordAt(seed, draw) / Number(modulus)
			assert.equal(next(), expected, `decimal seed=${seed}, draw=${draw}`)
			assert.equal(again(), expected, `replayed seed=${seed}, draw=${draw}`)
		}
	}
})
