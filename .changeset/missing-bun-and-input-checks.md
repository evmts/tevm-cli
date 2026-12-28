---
'@tevm/cli': patch
---

Fix interactive mode, which opened the editor and then always failed: the shipped lockfile did not match the generated project. The project now pins versions that install and run together. A missing Bun, a failed install or a killed editor is reported.

`simulate-calls` reports the server's error instead of a made-up result. It refuses `--validation` and `--trace-transfers` on a client without `eth_simulateV1` instead of ignoring them. `set-code`, `set-nonce`, `set-storage-at` and `send-raw-transaction` require their target with `--run` instead of using a default. Invalid ABI, arguments, simulated calls and access list numbers are named. `call --trace` traces the code and balance the call uses. `compile --watch` compiles only after a change.
