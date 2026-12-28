import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseAbiOption, parseArgsOption } from './json-arrays.js'

const abi = [{ type: 'function', name: 'value', inputs: [], outputs: [], stateMutability: 'view' }]
let directory: string
beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'tevm-json-arrays-'))
})
afterEach(() => rmSync(directory, { recursive: true, force: true }))

const file = (contents: string) => {
	const path = join(directory, 'input.json')
	writeFileSync(path, contents)
	return path
}

describe('parseAbiOption', () => {
	it('reads inline JSON and a JSON file', () => {
		expect(parseAbiOption(`\n ${JSON.stringify(abi)}`)).toEqual(abi)
		expect(parseAbiOption(file(JSON.stringify(abi)))).toEqual(abi)
	})

	it('reports a compiler artifact, whose ABI is in a field', () => {
		expect(() => parseAbiOption(file(JSON.stringify({ abi })))).toThrow('ABI must be a JSON array')
	})

	it('reports a missing file and malformed JSON', () => {
		const message = 'ABI must be valid inline JSON or a readable JSON file'
		expect(() => parseAbiOption(join(directory, 'absent.json'))).toThrow(message)
		expect(() => parseAbiOption('[1, unfinished')).toThrow(message)
		expect(() => parseAbiOption(file('not json'))).toThrow(message)
	})
})

describe('parseArgsOption', () => {
	it('reads an array and treats a missing option as no arguments', () => {
		expect(parseArgsOption('["0xaa", 2]')).toEqual(['0xaa', 2])
		expect(parseArgsOption()).toEqual([])
	})

	it.each(['{"to":"0xaa"}', '5', 'null', '"text"', '[1, unfinished'])('rejects %s', (value) => {
		expect(() => parseArgsOption(value)).toThrow('Arguments must be a valid JSON array string')
	})
})
