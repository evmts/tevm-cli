// Times get-block-number against sessions saved at rising block heights.
// usage: node measure_height.mjs <repo>/packages/tevm-cli/dist/cli.js <session.json> <out.json>
// <session.json> is $WORK/sessions/demo.json left by tutorial.sh. Session copies go to a folder beside <out.json>.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const [cli, base, out] = process.argv.slice(2)
const heights = [0, 100, 200, 300, 400]
const reps = 5
const dir = path.join(path.dirname(path.resolve(out)), 'sessions')
mkdirSync(dir, { recursive: true })
const s = JSON.parse(readFileSync(base, 'utf8'))
const samples = Object.fromEntries(heights.map((h) => [h, []]))
for (let r = -1; r < reps; r++) {
	for (const h of heights) {
		writeFileSync(path.join(dir, `h${h}.json`), JSON.stringify({ ...s, name: `h${h}`, blockNumber: String(h) }))
		const t0 = performance.now()
		const p = spawnSync(process.execPath, [cli, 'get-block-number', '--session', `h${h}`, '--json'], {
			encoding: 'utf8',
			env: { ...process.env, TEVM_SESSION_DIR: dir },
		})
		const ms = performance.now() - t0
		if (!p.stdout) throw new Error(`height ${h}: no output, status ${p.status}, signal ${p.signal}: ${p.stderr}`)
		const j = JSON.parse(p.stdout)
		if (!j.ok || j.result !== String(h)) throw new Error(p.stdout)
		if (r >= 0) samples[h].push(Math.round(ms))
	}
}
const rows = heights.map((h) => ({
	height: h,
	medianMs: [...samples[h]].sort((a, b) => a - b)[reps >> 1],
	samplesMs: samples[h],
}))
writeFileSync(
	out,
	`${JSON.stringify({ command: 'get-block-number', reps, node: process.version, rows }, null, '\t')}\n`,
)
console.log(JSON.stringify(rows))
