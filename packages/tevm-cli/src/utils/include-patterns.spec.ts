import { describe, expect, it } from 'vitest'
import { splitIncludePatterns } from './include-patterns.js'

describe('generate --include', () => {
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
