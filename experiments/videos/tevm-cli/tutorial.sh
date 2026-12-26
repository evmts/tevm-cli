#!/usr/bin/env bash
# Replays the product tutorial against a built CLI and records every step.
# usage: tutorial.sh <repo>/packages/tevm-cli/dist/cli.js <empty-work-dir> <transcript.json>
# Needs Node ^24.24.0 || ^26.15.1 and a CLI built with `pnpm install && pnpm build`.
set -euo pipefail
CLI=$(realpath "$1"); WORK=$(realpath "$2"); OUT=$(realpath -m "$3")
export TEVM_SESSION_DIR="$WORK/sessions" TEVM_JSON=false TEVM_SESSION=
LOG="$WORK/steps.jsonl"; : > "$LOG"

step() { # step <id> <expected-exit> <args...>
	local id=$1 want=$2 code=0 out; shift 2
	out=$(node "$CLI" "$@") || code=$?
	[ "$code" = "$want" ] || { echo "$id: exit $code, wanted $want: $out" >&2; exit 1; }
	ID=$id CODE=$code OUTPUT=$out WORK=$WORK node -e '
		const { ID, CODE, OUTPUT, WORK } = process.env
		const clean = (s) => s.replaceAll(WORK, "$WORK")
		console.log(JSON.stringify({ id: ID, args: process.argv.slice(1).map(clean), exit: Number(CODE), stdout: clean(OUTPUT) }))
	' -- "$@" >> "$LOG"
	echo "ok $id"
}

cd "$WORK"
step version 0 --version
step create 0 create counter --json
cd counter
step compile 0 compile --json
node -e '
	const fs = require("node:fs")
	const a = JSON.parse(fs.readFileSync("artifacts/Counter.json", "utf8"))
	fs.writeFileSync("abi.json", JSON.stringify(a.abi))
	fs.writeFileSync("code.txt", a.bytecode)
'
step session 0 session demo --local --json
step deploy 0 deploy --bytecode "$(cat code.txt)" --session demo --json
A=$(tail -n 1 "$LOG" | node -p 'JSON.parse(JSON.parse(require("node:fs").readFileSync(0, "utf8")).stdout).result.createdAddress')
READ=(read-contract --address "$A" --abi abi.json --function-name number --session demo --json)
step read_before 0 "${READ[@]}"
step set 0 set-storage-at --address "$A" --index 0x0 --value 41 --session demo --json
cp "$TEVM_SESSION_DIR/demo.json" "$WORK/session-after-set.json"
step read_after 0 "${READ[@]}"
step trace 0 call --to "$A" --data 0x8381f58a --trace --abi abi.json --session demo --run
step missing 1 get-block-number --session nope --json
step tx 0 contract --to "$A" --abi abi.json --function-name setNumber --args '[7]' --create-transaction always --session demo --json
step read_after_tx 0 "${READ[@]}"
step height_after_tx 0 get-block-number --session demo --json

node -e '
	const fs = require("node:fs")
	const [log, session, address, out] = process.argv.slice(1)
	const steps = fs.readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l))
	const by = Object.fromEntries(steps.map((s) => [s.id, s]))
	const result = (id) => JSON.parse(by[id].stdout).result
	const must = (c, m) => { if (!c) throw new Error(m) }
	must(result("read_before") === "0", "fresh counter is not 0")
	must(result("read_after") === "41", "override did not persist")
	must(by.trace.stdout.startsWith("number() => 41"), "trace disagrees")
	must(JSON.parse(by.missing.stdout).ok === false, "missing session accepted")
	must(result("read_after_tx") === "41", "queued transaction persisted: update the video")
	const accounts = JSON.parse(fs.readFileSync(session, "utf8")).state.state
	fs.writeFileSync(out, `${JSON.stringify({ node: process.version, storedSlot: accounts[address].storage, steps }, null, "\t")}\n`)
' -- "$LOG" "$WORK/session-after-set.json" "$A" "$OUT"
echo "transcript written to $OUT"
