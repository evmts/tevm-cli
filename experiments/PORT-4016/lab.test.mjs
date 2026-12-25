import assert from 'node:assert/strict'
import { test } from 'node:test'
import { example, prepare, run } from './lab.mjs'

const account = '0x' + '0'.repeat(39) + '1'
const other = '0x' + '0'.repeat(39) + '2'
const max = '0x' + 'f'.repeat(64)
const word = (s) => '0x' + s.padStart(64, '0')

for (const mode of ['file', 'warm', 'delta']) {
	test(mode + ' snapshots siblings and parent at the exact fork point', () => {
		assert.deepEqual(
			run(mode, prepare(example)).results,
			[
				{ branch: 'child', value: word('0') },
				{ branch: 'left', value: word('aa') },
				{ branch: 'right', value: word('bb') },
				{ branch: 'base', value: word('2a') },
			],
		)
	})

	test(mode + ' keeps 256-bit values exact, isolates addresses, and reads missing as zero', () => {
		const plan = prepare({
			base: [[account, max, max], [other, max, '0x42']],
			steps: [
				['branch', 'audit'],
				['get', 'audit', other, max.toUpperCase()],
				['get', 'audit', account, max],
				['set', 'audit', account, '0x1', max],
				['get', 'audit', account, '0x01'],
				['get', 'base', account, '0x01'],
				['get', 'audit', other, '0x01'],
			],
		})
		assert.deepEqual(run(mode, plan).results.map((x) => x.value), [word('42'), max, max, word('0'), word('0')])
	})

	test(mode + ' rejects uncreated branches, duplicate names and writes to the root', () => {
		for (const steps of [
			[['branch', 'child', 'unknown']],
			[['branch', 'child'], ['branch', 'child']],
			[['set', 'base', account, '0x0', '0x0']],
			[['get', 'unknown', account, '0x0']],
		]) {
			assert.throws(() => run(mode, prepare({ base: [], steps })), /Invalid branch/)
		}
	})
}

test('zero padding is accepted but a value wider than an EVM word is rejected', () => {
	assert.throws(() => prepare({ base: [[account, '0x00', max + 'f']], steps: [] }), /hexadecimal word/)
})
