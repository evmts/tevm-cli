# PORT-4016 · Branchable storage rehearsals
An Ethereum app developer should be able to keep a matrix of local storage
scenarios open, jump between them, and fork any retained scenario without
copying the seed state or mutating the scenario they forked. The useful result
is an exact, repeatable isolation check before changing a test harness.

This offline prototype uses the state semantics shared by the existing
set-storage-at/get-storage-at surface (address + slot, exact 256-bit value,
zero for a missing slot). It is not an EVM, a CLI-compatible implementation,
a state import/export format, or a substitute for tevm serve.

From this directory:
~~~
node --test lab.test.mjs
node lab.mjs demo
node lab.mjs bench 5
printf '%s\n' '{"base":[],"steps":[["branch","trial"],["get","trial","0x0000000000000000000000000000000000000001","0x0"]]}' | node lab.mjs run delta
~~~

Input for run is a JSON object with base rows [address, slot, value] and steps
["branch", name, parent?] (default parent is base),
["set", name, address, slot, value] and ["get", name, address, slot].
Base is immutable. Branches capture the parent's state at creation and can
then be resumed in any order. Output is an ordered array of read results.

- file: separate named snapshots, JSON round trip and atomic rename on every
  action (including reads). This is a mechanics model; it omits the current
  CLI's startup, EVM load/dump, block-height restoration and RPC work.
- warm: one mutable Map, checkpoints as flat changed-slot maps, and
  undo/redo only when changing branches. An optimistic stand-in for integrating
  this job with one warm TEVM client; no listener, HTTP or EVM was timed.
- delta: shared immutable storage overlays. Branch creation avoids copying
  the base and context switches do no work, but inherited reads can walk a
  long chain. Branches live only within one invocation; no eviction.

The benchmark rotates model order after one warmup each and verifies exact
ordered read parity outside each timed sample. It includes an interleaved
24-branch matrix, a 96-ancestor chain of cold reads, and a tiny serial control.
Input preparation is excluded; setup and full replay are measured separately.
File mode leaves temporary snapshots in TMPDIR; use a disposable directory.
This measures neither durability after a crash nor real contract execution.

Decision gate: EXPERIMENT, not SWITCH. On a locked TEVM engine and identical
local fixture, require exact parity for state, receipts, logs, reverts and
fork reads. At 256 retained branches of a million-slot seed require at least
3x lower p95 resume-to-first-read latency than warm rollback/redo, and no more
than 25% higher p95 for the single-branch and 96-ancestor controls. Keep the
existing surface if these fail; test an indexed or compacted overlay first.
