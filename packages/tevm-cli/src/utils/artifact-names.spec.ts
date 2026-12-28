import { describe, expect, it } from 'vitest'
import { checkArtifactNames } from './artifact-names.js'

describe('flat artifact names', () => {
	it('allows an empty build', () => expect(() => checkArtifactNames({})).not.toThrow())
	it('allows multiple contracts and sources', () =>
		expect(() => checkArtifactNames({ a: { Coin: {}, Coin2: {} }, b: { CoinV2: {} } })).not.toThrow())
	it('compares only names in the current build', () => {
		for (let i = 0; i < 2; i++) checkArtifactNames({ a: { Coin: {} } })
	})
	it('handles Object prototype names', () =>
		expect(() => checkArtifactNames({ a: { constructor: {}, toString: {} } })).not.toThrow())
	it('includes both source names', () =>
		expect(() => checkArtifactNames({ a: { Coin: {} }, b: { Coin: {} } })).toThrow('a:Coin and b:Coin'))
	it('detects a case collision within one source', () =>
		expect(() => checkArtifactNames({ a: { Coin: {}, COIN: {} } })).toThrow('a:Coin and a:COIN'))
	it('detects a late conflict across sources', () =>
		expect(() => checkArtifactNames({ a: { Coin: {} }, b: { Other: {} }, c: { coin: {} } })).toThrow(
			'a:Coin and c:coin',
		))
})
