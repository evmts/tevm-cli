#!/usr/bin/env bash
set -euo pipefail

# Exercise npm's own resolution outside the pnpm workspace.
unset CDPATH
consumer=$(mktemp -d)
# Keep the destination and exit trap anchored across both directory changes.
case "$consumer" in
    /*) ;;
    *) consumer="$PWD/$consumer" ;;
esac
trap 'rm -r -- "$consumer"' EXIT
archive=$(cd packages/tevm-cli && npm pack --silent --ignore-scripts --pack-destination "$consumer")
cd "$consumer"
printf '%s\n' '{"private":true}' > package.json
npm install --ignore-scripts --no-audit --no-fund "./$archive"

export TEVM_SESSION_DIR="$consumer/sessions"
export TEVM_SESSION='' TEVM_JSON=false
cli=./node_modules/.bin/tevm
"$cli" --help > help.txt
grep -q 'Usage: tevm ' help.txt
status=0
"$cli" serve --json --logging-level verbose > error.json || status=$?
test "$status" -eq 1
"$cli" session local --local --json > session.json
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const failure = JSON.parse(readFileSync('error.json', 'utf8'))
assert.equal(failure.ok, false)
assert.equal(failure.command, 'serve')
assert.match(failure.error.message, /verbose/)
const session = JSON.parse(readFileSync('session.json', 'utf8'))
assert.equal(session.ok, true)
assert.equal(session.command, 'session')
assert.equal(session.result.name, 'local')
JS
