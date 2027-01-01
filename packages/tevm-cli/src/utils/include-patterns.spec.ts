import { deepStrictEqual } from 'node:assert'
import { describe, expect, it } from 'vitest'
import { splitIncludePatterns } from './include-patterns.js'

// Each token occupies one symbol. Erase innermost matched pairs until only
// unmatched delimiters remain. An unmatched opener cannot hide a comma.
function expectedPatterns(tokens: string[], pair: RegExp) {
	let visible = tokens.map((token) => (token === '@(' ? '(' : token.length === 1 ? token : '.')).join('')
	while (pair.test(visible)) visible = visible.replace(pair, (match) => ' '.repeat(match.length))

	const patterns = ['']
	for (const [i, token] of tokens.entries()) {
		if (visible[i] === ',') patterns.push('')
		else patterns[patterns.length - 1] += token
	}
	return patterns
}

describe('generate --include', () => {
	// Only one kind of group is open-ended in each grammar, so delimiters
	// can nest but never cross. An extglob cannot span a path separator.
	it.each([
		{ kind: 'braces', open: '{', close: '}', inner: '@(a,b)', pair: /\{[^{}]*\}/ },
		{ kind: 'extglobs', open: '@(', close: ')', inner: '{a,b}', pair: /\([^()/]*\)/ },
	])('splits only exposed commas in all sequences of up to six tokens with $kind', ({ open, close, inner, pair }) => {
		const alphabet = [',', '/', '\\,', '[},)]', open, close, inner]
		let checked = 0
		function visit(tokens: string[]) {
			const input = tokens.join('')
			deepStrictEqual(splitIncludePatterns(input), expectedPatterns(tokens, pair), JSON.stringify(input))
			checked++
			if (tokens.length < 6) {
				for (const token of alphabet) visit([...tokens, token])
			}
		}
		visit([])
		expect(checked).toBe(137257)
	})

	it.each(['@', '?', '!', '+', '*'])('ends an unfinished %s group at a slash and recognizes later groups', (op) => {
		const patterns = [`src/${op}(old`, 'lib/{A,B}.sol', `${op}(C,D).sol)`, 'last.sol']
		expect(splitIncludePatterns(patterns.join(','))).toEqual(patterns)
	})

	it('recognizes classes again after a path component with an unterminated class', () => {
		const patterns = ['src/[old', 'lib/[!\\],].sol', 'test/[^][:digit:],].sol', 'last.sol']
		expect(splitIncludePatterns(patterns.join(','))).toEqual(patterns)
	})

	it('keeps a closed inner group when an escaped closing brace leaves the outer group open', () => {
		const patterns = ['src/{A', '{B,C}', 'D\\}.sol', 'last.sol']
		expect(splitIncludePatterns(patterns.join(','))).toEqual(patterns)
	})

	it.each([
		['src/**/*.sol'],
		['src/*.sol', 'lib/**/*.sol'],
		['{src,lib}/{Old,{V1,V2}}.sol', 'test/*.sol'],
		['[a,b]*.sol', '[{,}].sol', '[[]*.sol'],
		['src/one\\,two.sol', 'three.sol'],
		['literal\\{.sol', 'four.sol'],
		['end\\\\', 'new.sol'],
		['@(one,two|+(a,b)).sol', 'last.sol'],
		['src/[old.sol', 'lib/*.sol'],
		['src/{old.sol', 'lib/*.sol'],
		['src/@(old.sol', 'lib/*.sol'],
		['{a,[b}.sol', 'c.sol'],
		['[],]x.sol', '[!],]x.sol', '[[:alpha:],]x.sol'],
		['a}.sol', 'b).sol', 'c].sol'],
		['a.sol', 'end\\'],
		['目录/🧪.sol', 'has spaces.sol'],
		['', ' leading space', 'trailing space ', ''],
	])('preserves each pattern when the first is %s', (...patterns) => {
		expect(splitIncludePatterns(patterns.join(','))).toEqual(patterns)
	})
})
