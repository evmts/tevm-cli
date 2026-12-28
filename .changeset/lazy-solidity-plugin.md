---
'tevm-run': patch
---

Load `@tevm/bun-plugin` only when a script first loads a `.sol` file. Scripts without Solidity imports no longer pay about a second of startup for the compiler, read `tevm.config.json`, or print its log output.
