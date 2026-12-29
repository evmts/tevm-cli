# tevm-run

Run TypeScript scripts with Bun and import Solidity contracts directly. `tevm-run`
registers a loader at startup and loads the Tevm Bun plugin on the first
`.sol` import. Use `.s.sol` for contracts you want to deploy.

## Install

Use Bun 1 or newer. The package also declares Node.js `^24.24.0 || ^26.15.1`.
Use Node.js 26.15.1 and pnpm 12.30.1 to set up the
[repository checkout](https://github.com/evmts/tevm-cli). From its root,
run the included example.

```sh
bun --version
pnpm install --frozen-lockfile
export TEVM_RUNNER="$PWD/packages/tevm-run/src/tevm-run.js"
(cd packages/tevm-run && bun "$TEVM_RUNNER" ./example/example.ts)
```

Expect `SimpleContract.get()` to return `20n`. If `bunx tevm-run` reports
`preload not found "./plugins.js"`, check the runner version. Published
versions including `1.0.0-rc.151` use a relative preload path. The checkout
above generates an absolute path, so you can change projects in the same shell.

## Example

In the same shell, change to `packages/tevm-run` to use the installed
workspace dependencies. You can skip the next two blocks in that directory.

For a separate Bun project, merge these pins into its `package.json` before
installing. They keep the VM packages in sync and prevent missing
`Eof` or `NoSignerAvailableError` exports during import. The actions
version also advances the block timestamp when two blocks are mined
within the same second.

```json
{
  "type": "module",
  "overrides": {
    "@ethereumjs/vm": "10.1.2",
    "@ethereumjs/evm": "10.1.2",
    "@tevm/actions": "1.0.0-rc.151"
  }
}
```

```sh
bun add tevm@1.0.0-next.149 @tevm/bun-plugin@1.0.0-next.148 viem@2.46.0
bun add -d bun-types@1.4.5
```

Save both files in your chosen directory and launch from there.
The loader reads `tevm.config.json` from the starting directory, even if
the script changes directories before importing Solidity.

```solidity
// Counter.s.sol
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Counter {
    uint256 public number = 42;
}
```

```ts
// script.ts
import { createMemoryClient } from 'tevm'
import { Counter } from './Counter.s.sol'

const client = createMemoryClient()
const { createdAddress } = await client.tevmDeploy({ ...Counter.deploy(), addToBlockchain: true })
if (!createdAddress) throw new Error('Counter deployment failed')

const counter = Counter.withAddress(createdAddress)
console.log(await client.readContract(counter.read.number()))
```

```sh
bun "$TEVM_RUNNER" ./script.ts
```

Expect the script to print `42n` and exit successfully. In a project without
Tevm configuration the plugin can log `FailedToReadConfigError` followed by
`Using default config.` before the result. The default settings work for
this counter.

The runner requires a nonempty script path. It logs that path and forwards
arguments after it unchanged, including flags and empty strings. The script's own output also
appears in the terminal.

```sh
bun "$TEVM_RUNNER" ./script.ts --network optimism
```

For a filename starting with a dash, use an explicit path such as
`bun "$TEVM_RUNNER" ./-file.ts --flag`. Bun consumes the first `--`
before the runner sees it. A `--` **after** your script path belongs to the script.
For example, `bun "$TEVM_RUNNER" ./script.ts -- value` delivers `["--", "value"]`.

The package includes TypeScript declarations for `run`, `runArgs`, `parseArgs`,
`resolveConfigPath`, `configPath`, `pluginsPath`, and `argsSchema`.
You can pass a dash-prefixed filename directly to `run(['-file.ts', '--flag'])`.
The temporary file from `resolveConfigPath()` is shared within one process.
Resolve it again in each new process because the runner removes it on exit.

## Documentation

See the [tevm-run guide](https://cli.tevm.sh/guides/tevm-run) and
[API reference](https://cli.tevm.sh/run/api) for complete examples.

## License

MIT
