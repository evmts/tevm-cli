import { bench, describe } from 'vitest'
import { generateRandomName } from '../src/utils/generateRandomName.js'
import { normalizeGlobalOptions } from '../src/utils/global-options.js'
import { formatJsonFailure, formatJsonSuccess, renderCallTrace } from '../src/utils/output.js'
import {
	getSessionPath,
	normalizeSessionState,
	parseSessionBlockNumber,
	restoreSessionBlockNumber,
} from '../src/utils/session.js'

const benchOpts = { time: 200, warmupTime: 50, warmupIterations: 5, throws: true }
const argv = [
	'node',
	'tevm',
	'call',
	'--to',
	'0x4200000000000000000000000000000000000006',
	'--json',
	'--session=demo',
	'--run',
]
const result = { rawData: '0x01', executionGasUsed: 21000n, logs: [] }

describe('@tevm/cli', () => {
	bench(
		'normalizeGlobalOptions (call with --json --session)',
		() => {
			if (normalizeGlobalOptions(argv).session !== 'demo') throw new Error('unexpected')
		},
		benchOpts,
	)

	bench(
		'getSessionPath + parseSessionBlockNumber',
		() => {
			getSessionPath('optimism', '/tmp/sessions')
			if (parseSessionBlockNumber('123456789', 'blockNumber') !== 123456789n) throw new Error('unexpected')
		},
		benchOpts,
	)

	bench(
		'formatJson (bigint result envelope)',
		() => {
			if (!formatJsonSuccess('call', result, 'demo').includes('21000')) throw new Error('unexpected')
		},
		benchOpts,
	)

	bench(
		'generateRandomName()',
		() => {
			if (!generateRandomName()) throw new Error('unexpected')
		},
		benchOpts,
	)
})

const storage = Object.fromEntries(Array.from({ length: 256 }, (_, n) => [String(n), `0x${n.toString(16)}`]))
const state = { state: { user: { storage } } }
const trace = { to: 'root', calls: Array.from({ length: 64 }, (_, n) => ({ to: String(n), gasUsed: BigInt(n) })) }
const balances = new Map(Array.from({ length: 64 }, (_, n) => [`account${n}`, BigInt(n) << 128n] as const))
const client = { getBlockNumber: async () => 1n << 100n, tevmMine: async () => undefined }
const session = { version: 1 as const, name: 'test', updatedAt: '', blockNumber: String((1n << 100n) + 3n) }

bench(
	'normalize 256 compact storage slots',
	() => {
		const next = normalizeSessionState(state) as typeof state
		if (next.state.user.storage['1']?.length !== 66) throw new Error('invalid storage')
	},
	benchOpts,
)

bench(
	'render a wide trace with branch connectors and gas',
	() => {
		if (!renderCallTrace(trace).endsWith('└─ CALL 63 [gas 63]')) throw new Error('missing frame')
	},
	benchOpts,
)

bench(
	'serialize a balance map with large integer values',
	() => {
		if (!formatJsonSuccess('dump-state', balances).includes('account63')) throw new Error('missing balance')
	},
	benchOpts,
)

bench(
	'serialize structured failures with session context',
	() => {
		const message = formatJsonFailure('call', { gas: 123n, code: 'reverted' }, 'demo')
		if (!message.includes('reverted')) throw new Error('missing failure')
	},
	benchOpts,
)

bench(
	'restore a small delta at a large base height using an in-memory client',
	async () => {
		await restoreSessionBlockNumber(client, session)
	},
	benchOpts,
)
