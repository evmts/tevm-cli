import { strict as assert } from 'node:assert'
import { mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'

const zero = '0x0'
const modes = ['file', 'warm', 'delta']
const address = '0x' + '1'.padStart(40, '0')

function compact(value) {
	if (typeof value !== 'string' || !/^0x[\da-f]{1,64}$/i.test(value)) {
		throw new TypeError('Expected a 1–64 digit hexadecimal word')
	}
	return '0x' + BigInt(value).toString(16)
}

function location(account, slot) {
	if (typeof account !== 'string' || !/^0x[\da-f]{40}$/i.test(account)) {
		throw new TypeError('Expected a 20-byte hexadecimal address')
	}
	return account.toLowerCase() + ':' + compact(slot)
}

function quantity(value) {
	return '0x' + value.toString(16)
}

function padded(word) {
	return '0x' + (word ?? zero).slice(2).padStart(64, '0')
}

export function prepare({ base, steps }) {
	const seed = new Map(base.map(([account, slot, value]) => [location(account, slot), compact(value)]))
	const ops = steps.map(([op, name, a, b, c]) => {
		if (typeof name !== 'string' || !name) throw new TypeError('Expected a branch name')
		if (op === 'branch' && a === undefined) return [op, name, 'base']
		if (op === 'branch' && typeof a === 'string') return [op, name, a]
		if (op === 'set') return [op, name, location(a, b), compact(c)]
		if (op === 'get') return [op, name, location(a, b)]
		throw new TypeError('Unknown plan operation')
	})
	return { seed, ops }
}

// V1 session mechanics model: whole account/storage JSON after every action,
// including reads. No engine recreation, state normalization or height replay.
function files(seed) {
	const dir = mkdtempSync(join(tmpdir(), 'storage-lab-'))
	const names = new Map()
	const path = (name) => join(dir, names.get(name) + '.json')
	const load = (name) => JSON.parse(readFileSync(path(name), 'utf8'))
	const save = (name, state) => {
		const target = path(name)
		writeFileSync(target + '.tmp', JSON.stringify(state, null, 2) + '\n', { mode: 0o600 })
		renameSync(target + '.tmp', target)
	}
	const put = (data, key, word) => {
		const [account, slot] = key.split(':')
		;(data.state[account] ??= { storage: {} }).storage[slot] = word
	}
	const initial = { version: 1, state: {} }
	for (const [key, word] of seed) put(initial, key, word)
	names.set('base', 0)
	save('base', initial)
	return {
		branch(name, parent) {
			names.set(name, names.size)
			save(name, load(parent))
		},
		set(name, key, word) {
			const data = load(name)
			put(data, key, word)
			save(name, data)
		},
		get(name, key) {
			const data = load(name)
			const [account, slot] = key.split(':')
			const word = data.state[account]?.storage[slot]
			save(name, data)
			return word
		},
	}
}

// Best-current-stack model: one warm mutable state with targeted rollback and
// redo (not full reload), and no context switch for consecutive same-branch ops.
function warm(seed) {
	const state = new Map(seed)
	const changes = new Map([['base', new Map()]])
	let active = 'base'
	const resume = (name) => {
		if (active === name) return
		for (const key of changes.get(active).keys()) {
			if (seed.has(key)) state.set(key, seed.get(key))
			else state.delete(key)
		}
		for (const [key, word] of changes.get(name)) state.set(key, word)
		active = name
	}
	return {
		branch: (name, parent) => changes.set(name, new Map(changes.get(parent))),
		set(name, key, word) {
			resume(name)
			changes.get(name).set(key, word)
			state.set(key, word)
		},
		get(name, key) {
			resume(name)
			return state.get(key)
		},
	}
}

// Immutable layers shared at branch time; only an unshared tip can be mutated.
// Indirection moves work off checkout and onto reads that miss all recent edits.
function delta(seed) {
	const tips = new Map([['base', { edits: new Map(), older: null }]])
	return {
		branch(name, parent) {
			const from = tips.get(parent)
			const saved = from.edits.size === 0 ? from.older : from
			tips.set(parent, { edits: new Map(), older: saved })
			tips.set(name, { edits: new Map(), older: saved })
		},
		set: (name, key, word) => tips.get(name).edits.set(key, word),
		get(name, key) {
			for (let layer = tips.get(name); layer; layer = layer.older) {
				const word = layer.edits.get(key)
				if (word !== undefined) return word
			}
			return seed.get(key)
		},
	}
}

export function run(mode, { seed, ops }) {
	const start = performance.now()
	const factory = new Map([['file', files], ['warm', warm], ['delta', delta]]).get(mode)
	if (!factory) throw new TypeError('Choose file, warm or delta')
	const store = factory(seed)
	const ready = performance.now()
	const names = new Set(['base'])
	const results = []
	for (const [op, name, key, value] of ops) {
		if (op === 'branch') {
			if (names.has(name) || !names.has(key)) throw new Error('Invalid branch or parent')
			store.branch(name, key)
			names.add(name)
		} else {
			if (!names.has(name) || (op === 'set' && name === 'base')) throw new Error('Invalid branch access')
			if (op === 'set') store.set(name, key, value)
			else results.push({ branch: name, value: padded(store.get(name, key)) })
		}
	}
	const end = performance.now()
	return { setupMs: ready - start, replayMs: end - ready, results }
}

export const example = {
	base: [[address, '0x00', '0x002a']],
	steps: [
		['branch', 'left'],
		['set', 'left', address, '0x0', '0x0'],
		['branch', 'child', 'left'],
		['set', 'left', address, '0x0', '0xaa'],
		['branch', 'right'],
		['set', 'right', address, '0x0', '0xbb'],
		['get', 'child', address, '0x00'],
		['get', 'left', address, '0x00'],
		['get', 'right', address, '0x0'],
		['get', 'base', address, '0x0'],
	],
}

const baseWith = (n) => Array.from({ length: n }, (_, i) => [address, quantity(i), quantity(i + 1)])
const set = (name, i, word) => ['set', name, address, quantity(i), quantity(word)]
const get = (name, i) => ['get', name, address, quantity(i)]

function workloads() {
	const matrix = { base: baseWith(8192), steps: [] }
	for (let b = 0; b < 24; b++) {
		const name = 'scenario-' + b
		matrix.steps.push(['branch', name])
		for (let i = 0; i < 12; i++) matrix.steps.push(set(name, i, b * 16 + i))
	}
	for (let round = 0; round < 4; round++) {
		for (let b = 0; b < 24; b++) {
			matrix.steps.push(get('scenario-' + b, round), get('scenario-' + b, 8000 + round))
		}
	}
	const deep = { base: baseWith(2048), steps: [] }
	for (let i = 0; i < 96; i++) {
		const name = 'node-' + i
		deep.steps.push(['branch', name, i === 0 ? 'base' : 'node-' + (i - 1)], set(name, i, i + 17))
	}
	for (let i = 0; i < 576; i++) deep.steps.push(get('node-95', 1000 + i))
	const tiny = { base: baseWith(8), steps: [['branch', 'one']] }
	for (let i = 0; i < 256; i++) tiny.steps.push(set('one', i % 8, i), get('one', i % 8))
	return { matrix, deep, tiny }
}

function bench(rounds) {
	assert.ok(Number.isInteger(rounds) && rounds >= 3 && rounds <= 9)
	const stats = (xs) => {
		const sorted = xs.slice().sort((a, b) => a - b)
		return [sorted[0], sorted[Math.floor(sorted.length / 2)], sorted.at(-1)].map((x) => +x.toFixed(3))
	}
	for (const [workload, raw] of Object.entries(workloads())) {
		const plan = prepare(raw)
		const times = Object.fromEntries(modes.map((name) => [name, []]))
		const expected = run('file', plan).results
		for (const mode of ['warm', 'delta']) assert.deepEqual(run(mode, plan).results, expected)
		for (let i = 0; i < rounds; i++) {
			for (let j = 0; j < modes.length; j++) {
				const mode = modes[(i + j) % modes.length]
				const { results, ...sample } = run(mode, plan)
				assert.deepEqual(results, expected)
				times[mode].push(sample)
			}
		}
		for (const [mode, samples] of Object.entries(times)) {
			console.log(JSON.stringify({
				workload, mode, rounds, slots: plan.seed.size, ops: plan.ops.length,
				readsChecked: expected.length,
				setupMinMedianMaxMs: stats(samples.map((x) => x.setupMs)),
				replayMinMedianMaxMs: stats(samples.map((x) => x.replayMs)),
			}))
		}
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [verb, arg] = process.argv.slice(2)
	if (verb === 'bench') bench(Number(arg ?? 5))
	else if (verb === 'run') console.log(JSON.stringify(run(arg, prepare(JSON.parse(readFileSync(0, 'utf8')))).results))
	else if (verb === 'demo') {
		for (const mode of modes) console.log(mode, JSON.stringify(run(mode, prepare(example)).results))
	} else throw new Error('Usage: lab.mjs demo | run <file|warm|delta> | bench [3–9 rounds]')
}
