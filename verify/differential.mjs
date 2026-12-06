import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { formatGlobalOptionsError, normalizeGlobalOptions } from '../packages/tevm-cli/dist/utils/global-options.js'

const tokens = ['--json', '--no-json', '--json=false', '--json=FALSE', '--json=', '--session=demo', 'call']
const cases = []
function generate(initial, args) {
	cases.push([initial, args])
	if (args.length < 4) for (const token of tokens) generate(initial, [...args, token])
}
generate(false, [])
generate(true, [])
const oracle = spawnSync('verify/lean/.lake/build/bin/oracle', {
	input: cases.map((entry) => JSON.stringify(entry)).join('\n'),
	encoding: 'utf8',
})
assert.equal(oracle.status, 0, oracle.stderr)
const modes = oracle.stdout.trimEnd().split('\n')
assert.equal(modes.length, cases.length)
for (const [index, [initial, args]] of cases.entries()) {
	process.env['TEVM_JSON'] = String(initial)
	const argv = ['node', 'tevm', 'call', ...args]
	const failure = formatGlobalOptionsError([...argv, '--session'], new Error('missing session'))
	const actual = normalizeGlobalOptions(argv)
	assert.equal(String(actual.json), modes[index], JSON.stringify(argv))
	assert.equal(failure.stream, actual.json ? 'stdout' : 'stderr', JSON.stringify(argv))
	if (actual.json) assert.equal(JSON.parse(failure.text).ok, false)
}
console.log(`${cases.length} differential vectors passed`)
