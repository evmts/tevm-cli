#!/usr/bin/env node
/**
 * Reproducible microbenchmark suite for evmts/tevm-cli:
 * measures CLI global-option parsing, session path/state handling, JSON envelope
 * serialization, and tevm-run argv/dispatch construction throughput.
 *
 * Follows evmts/benchmark-methodology: explicit warmup, R-7 p50/p95/p99 + IQR + ops/sec.
 *
 * Usage:
 *   node bench/run.mjs [--smoke] [--iterations <n>] [--json] [--help]
 */
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { fileURLToPath, pathToFileURL } from 'node:url'

if (process.argv.includes('--help') || process.argv.includes('-h')) {
	console.log(`bench — Reproducible CLI option parsing & tevm-run dispatch benchmarks

Usage:
  node bench/run.mjs [options]

Options:
  --smoke            Fast CI smoke mode
  --iterations <n>   Measured iterations per benchmark (default: 40, smoke: 10)
  --json             Emit JSON report
  -h, --help         Show this help message`)
	process.exit(0)
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distGlobalOpts = resolve(ROOT, 'packages/tevm-cli/dist/utils/global-options.js')
if (!existsSync(distGlobalOpts)) {
	console.error('Missing built @tevm/cli artifacts. Run `pnpm build` first.')
	process.exit(1)
}

const { normalizeGlobalOptions, formatGlobalOptionsError } = await import(pathToFileURL(distGlobalOpts).href)
const { getSessionPath, normalizeSessionState, parseSessionBlockNumber } = await import(
	pathToFileURL(resolve(ROOT, 'packages/tevm-cli/dist/utils/session.js')).href
)
const { formatJsonSuccess } = await import(pathToFileURL(resolve(ROOT, 'packages/tevm-cli/dist/utils/output.js')).href)
const { parseArgs } = await import(pathToFileURL(resolve(ROOT, 'packages/tevm-run/src/parseArgs.js')).href)
const { runArgs } = await import(pathToFileURL(resolve(ROOT, 'packages/tevm-run/src/runArgs.js')).href)

const SMOKE = process.argv.includes('--smoke')
const JSON_OUT = process.argv.includes('--json')
const iterIdx = process.argv.indexOf('--iterations')
const ITERATIONS = iterIdx !== -1 ? Number(process.argv[iterIdx + 1]) : SMOKE ? 10 : 40
const WARMUP = SMOKE ? 3 : 10
const BATCH = SMOKE ? 200 : 1000

if (!Number.isInteger(ITERATIONS) || ITERATIONS < 3) {
	throw new Error(`Invalid --iterations value: ${ITERATIONS}`)
}

function percentileSorted(sorted, q) {
	if (sorted.length === 1) return sorted[0]
	const pos = q * (sorted.length - 1)
	const lo = Math.floor(pos)
	const hi = Math.ceil(pos)
	if (lo === hi) return sorted[lo]
	return sorted[lo] + (pos - lo) * (sorted[hi] - sorted[lo])
}

function runBench(name, fn) {
	for (let w = 0; w < WARMUP; w++) {
		for (let b = 0; b < BATCH; b++) fn()
	}
	const samplesNsPerOp = []
	for (let i = 0; i < ITERATIONS; i++) {
		const t0 = performance.now()
		for (let b = 0; b < BATCH; b++) fn()
		const elapsedMs = performance.now() - t0
		samplesNsPerOp.push((elapsedMs * 1_000_000) / BATCH)
	}
	samplesNsPerOp.sort((a, b) => a - b)
	const p50Ns = percentileSorted(samplesNsPerOp, 0.5)
	const p95Ns = percentileSorted(samplesNsPerOp, 0.95)
	const p99Ns = percentileSorted(samplesNsPerOp, 0.99)
	const iqrNs = percentileSorted(samplesNsPerOp, 0.75) - percentileSorted(samplesNsPerOp, 0.25)
	return {
		name,
		iterations: ITERATIONS,
		warmup: WARMUP,
		batchSize: BATCH,
		p50Ns: Number(p50Ns.toFixed(1)),
		p95Ns: Number(p95Ns.toFixed(1)),
		p99Ns: Number(p99Ns.toFixed(1)),
		iqrNs: Number(iqrNs.toFixed(1)),
		opsPerSec: Math.round(1_000_000_000 / Math.max(p50Ns, 1)),
	}
}

const savedJson = process.env['TEVM_JSON']
const savedSession = process.env['TEVM_SESSION']
const sampleArgv = [
	'node',
	'tevm',
	'call',
	'--json',
	'--session',
	'mainnet-fork',
	'--to',
	'0x0000000000000000000000000000000000000001',
	'--rpc',
	'http://127.0.0.1:8545',
]
const sampleRunArgv = [
	'/usr/local/bin/bun',
	'/usr/local/bin/tevm-run',
	'./scripts/deploy.ts',
	'--network',
	'optimism',
	'--gas-limit',
	'30000000',
]
const sampleState = {
	state: {
		'0x0000000000000000000000000000000000000001': {
			storage: { '0x00': '0x2a', '0x01': '0xdeadbeef' },
		},
	},
}

let results
try {
	const normalized = normalizeGlobalOptions(sampleArgv)
	assert.deepEqual(normalized, {
		argv: [...sampleArgv.slice(0, 3), ...sampleArgv.slice(6)],
		json: true,
		session: 'mainnet-fork',
	})
	const failure = formatGlobalOptionsError(['node', 'tevm', 'call', '--json', '--session'], new Error('missing'))
	assert.deepEqual(JSON.parse(failure.text), { ok: false, command: 'call', error: { message: 'missing' } })
	assert.equal(getSessionPath('mainnet-fork', '/tmp/tevm-sessions'), '/tmp/tevm-sessions/mainnet-fork.json')
	assert.equal(parseSessionBlockNumber('21456789', 'blockNumber'), 21456789n)
	const account = Object.keys(sampleState.state)[0]
	const storage = normalizeSessionState(sampleState).state[account].storage
	assert.deepEqual(storage, { '0x00': `0x${'2a'.padStart(64, '0')}`, '0x01': `0x${'deadbeef'.padStart(64, '0')}` })
	assert.deepEqual(JSON.parse(formatJsonSuccess('height', { height: 21456789n }, 'mainnet-fork')), {
		ok: true,
		command: 'height',
		result: { height: '21456789' },
		session: 'mainnet-fork',
	})
	assert.deepEqual(parseArgs(sampleRunArgv).positionals, sampleRunArgv.slice(2))
	const dispatch = runArgs(sampleRunArgv[2], sampleRunArgv.slice(3))
	assert.match(dispatch[1], /^--config=.+bunfig\.toml$/)
	assert.deepEqual([dispatch[0], ...dispatch.slice(2)], ['run', '--install=fallback', ...sampleRunArgv.slice(2)])
	results = [
		runBench('@tevm/cli normalizeGlobalOptions', () => normalizeGlobalOptions(sampleArgv)),
		runBench('@tevm/cli formatGlobalOptionsError(--json)', () =>
			formatGlobalOptionsError(['node', 'tevm', 'call', '--json', '--session'], new Error('--session requires a name')),
		),
		runBench('@tevm/cli session path + blockNumber', () => {
			getSessionPath('mainnet-fork', '/tmp/tevm-sessions')
			parseSessionBlockNumber('21456789', 'blockNumber')
		}),
		runBench('@tevm/cli normalizeSessionState', () => normalizeSessionState(sampleState)),
		runBench('@tevm/cli formatJsonSuccess(BigInt)', () =>
			formatJsonSuccess('get-block-number', { blockNumber: 21456789n, gasUsed: 15000000n }, 'mainnet-fork'),
		),
		runBench('tevm-run parseArgs(argv forwarding)', () => parseArgs(sampleRunArgv)),
		runBench('tevm-run runArgs(bun dispatch)', () =>
			runArgs('./scripts/deploy.ts', ['--network', 'optimism', '--gas-limit', '30000000']),
		),
	]
} finally {
	if (savedJson === undefined) delete process.env['TEVM_JSON']
	else process.env['TEVM_JSON'] = savedJson
	if (savedSession === undefined) delete process.env['TEVM_SESSION']
	else process.env['TEVM_SESSION'] = savedSession
}

if (JSON_OUT) {
	console.log(JSON.stringify({ mode: SMOKE ? 'smoke' : 'full', results }, null, 2))
} else {
	console.log(`tevm-cli bench (${SMOKE ? 'smoke' : 'full'}, warmup=${WARMUP}, iters=${ITERATIONS}, batch=${BATCH}):`)
	for (const r of results) {
		console.log(
			`  ${r.name.padEnd(44)} p50=${String(r.p50Ns).padStart(9)}ns  p95=${String(r.p95Ns).padStart(9)}ns  p99=${String(r.p99Ns).padStart(9)}ns  iqr=${String(r.iqrNs).padStart(9)}ns  ops/s=${r.opsPerSec.toLocaleString('en-US')}`,
		)
	}
}
