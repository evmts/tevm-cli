import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mock } from 'node:test'
import { formatGlobalOptionsError, normalizeGlobalOptions } from '../packages/tevm-cli/dist/utils/global-options.js'

const tokens = ['--json', '--no-json', '--json=false', '--json=FALSE', '--json=', '--session=demo', 'call']
const cases = []
function generate(initial, args) {
	cases.push([initial, args])
	if (args.length < 4) for (const token of tokens) generate(initial, [...args, token])
}
generate(false, [])
generate(true, [])
function runOracle(entries, args = []) {
	const result = spawnSync('verify/lean/.lake/build/bin/oracle', args, {
		input: entries.map((entry) => JSON.stringify(entry)).join('\n'),
		encoding: 'utf8',
	})
	if (result.error?.code === 'ENOENT') {
		throw new Error('Missing Lean oracle. Run (cd verify/lean && lake build) first.', { cause: result.error })
	}
	if (result.error) throw result.error
	assert.equal(result.status, 0, result.stderr)
	return result.stdout.trimEnd().split('\n')
}
const modes = runOracle(cases)
assert.equal(modes.length, cases.length)
for (const [index, [initial, args]] of cases.entries()) {
	process.env['TEVM_JSON'] = String(initial)
	const argv = ['node', 'tevm', 'call', ...args]
	const failure = formatGlobalOptionsError([...argv, '--session'], new Error('missing session'))
	const actual = normalizeGlobalOptions(argv)
	assert.equal(String(actual.json), modes[index], JSON.stringify(argv))
	assert.equal(failure.stream, actual.json ? 'stdout' : 'stderr', JSON.stringify(argv))
	if (actual.json) {
		const { ok, command, error } = JSON.parse(failure.text)
		assert.deepEqual([ok, command, error?.message], [false, 'call', 'missing session'], JSON.stringify(argv))
	}
}
console.log(`${cases.length} differential vectors passed`)

const { parseArgs } = await import('../packages/tevm-run/src/parseArgs.js')
const vectors = []
const words = ['tevm-run', 'tevm-run.js', '/pkg/tevm-run', 'C:\\bin\\tevm-run.js', '--', '--flag', 'two words', '']
for (const prefix of [['bun', 'wrapper.ts'], ['bun', '/bin/tevm-run'], ['tevm-run'], ['C:\\bin\\tevm-run.js']]) {
	for (const script of [['./s.ts'], ['tevm-run'], ['--', '--'], ['--', '-file'], [''], ['--', '']]) {
		for (const a of words) for (const b of words) vectors.push([...prefix, ...script, a, b])
	}
}
const positions = runOracle(vectors, ['--runner'])
assert.equal(positions.length, vectors.length)
for (const [index, argv] of vectors.entries()) {
	// Lean strips the runner prefix. Validation must reject an empty first
	// positional without promoting a later argument or rejecting empty tails.
	const expected = JSON.parse(positions[index])
	if (expected[0] === '') {
		const usage = mock.method(console, 'error', () => {})
		try {
			assert.throws(() => parseArgs(argv), /No script path provided/, JSON.stringify(argv))
			assert.equal(usage.mock.callCount(), 1)
		} finally {
			usage.mock.restore()
		}
	} else {
		assert.deepEqual(parseArgs(argv).positionals, expected, JSON.stringify(argv))
	}
}
console.log(`${vectors.length} runner vectors passed`)
