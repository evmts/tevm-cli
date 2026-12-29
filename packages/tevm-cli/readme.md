# `@tevm/cli`

Command-line interface for interacting with the Ethereum Virtual Machine with persistent local fork sessions, readable call traces, and stable machine-readable JSON output.

## Installation

The package supports Node.js `^24.24.0` or `^26.15.1`. To build the current
CLI, use Node.js 26.15.1 and pnpm 12.30.1 in the
[repository root](https://github.com/evmts/tevm-cli).

```bash
pnpm install --frozen-lockfile
pnpm --filter @tevm/cli build
export TEVM_CLI="$PWD/packages/tevm-cli/dist/cli.js"
node "$TEVM_CLI" --help
```

Use `node "$TEVM_CLI"` in place of `tevm` in the examples below.
Older npm packages can install a different binary. In particular,
`@tevm/cli@0.0.0` provides `create-tevm-app` and `1.0.0-rc.151` provides `cli`.

## Quick Start

### Start or Reuse a Persistent Local Session

For an offline check, create a named session and inspect it from a second process.

```bash
node "$TEVM_CLI" session local --local --json
node "$TEVM_CLI" session local --json
```

Both commands return `ok: true`, `command: "session"` and `session: "local"`.
On creation, `result.blockNumber` is the string `"0"` and `result.path` points to
the saved file. Reusing the session preserves its state and omits `result.path`.
Use a fresh name if `local` already refers to a fork.

To start from a remote chain, supply its RPC endpoint.

```bash
tevm session optimism --fork https://mainnet.optimism.io --json
```

### Execute a Raw EVM Call

```bash
tevm call \
  --to 0x4200000000000000000000000000000000000006 \
  --data 0x06fdde03 \
  --rpc https://mainnet.optimism.io \
  --run
```

### Call a Contract Function with ABI

```bash
tevm contract \
  --to 0x4200000000000000000000000000000000000006 \
  --abi ./erc20.json \
  --function-name balanceOf \
  --args '["0x41545f8b9472D758bB669ed8EaEeEcD7a9C4Ec29"]' \
  --rpc https://mainnet.optimism.io \
  --run
```

### Start a Local JSON-RPC Server

```bash
tevm serve --fork https://mainnet.optimism.io --port 8545

# Let a frontend call the server from the browser
tevm serve --port 8545 --allow-origin http://localhost:3000
```

### Create a New Project

```bash
tevm create my-tevm-app --skip-prompts --template hardhat
```

## Interactive Mode vs Direct Execution

Action commands open an interactive parameter editor by default (using `$EDITOR` or `$VISUAL`, falling back to `vim`) so you can review and edit JSON parameters before execution.

Pass `-r` / `--run` (or `--json`) to execute directly without opening an editor:

```bash
tevm call --to 0x4200000000000000000000000000000000000006 --data 0x06fdde03 --rpc https://mainnet.optimism.io --run
```

## Global Options & Environment Variables

Global options work with any command and can also be set via `TEVM_*` environment variables:

- `--json` (`TEVM_JSON`): Emit a stable machine-readable JSON envelope (`{ ok, command, result }`)
- `--session <name>` (`TEVM_SESSION`): Load and persist a named local fork session
- `-r, --run` (`TEVM_RUN`): Execute directly without interactive parameter editing
- `--rpc <url>` (`TEVM_RPC`): RPC endpoint (default: `http://localhost:8545`)

```bash
export TEVM_RPC=https://mainnet.optimism.io
export TEVM_RUN=true
export TEVM_JSON=true
```

## Common Commands

Run `tevm --help` or `tevm <command> --help` for full option lists:

- **Sessions & server**: `session`, `serve`, `mine`, `dump-state`, `load-state`
- **Calls & contracts**: `call`, `contract`, `read-contract`, `deploy`, `multicall`, `sol`
- **State & inspection**: `get-account`, `get-balance` (`action get-balance`), `get-bytecode`, `get-storage-at`, `set-account`, `set-code`, `set-nonce`, `set-storage-at`
- **Blocks, txs & ENS**: `get-block`, `get-block-number`, `get-chain-id`, `get-gas-price`, `estimate-gas`, `estimate-fees-per-gas`, `get-transaction`, `get-ens-address`, `get-ens-name`, `get-ens-text`
- **Filters & project tooling**: `create-block-filter`, `create-event-filter`, `create-contract-event-filter`, `create`, `compile`, `generate`, `tsc`

With `create-event-filter`, an address alone selects all logs at that address.
Pass `--abi` to select the events in a JSON ABI or ABI file. Use `--event-name`
to select one event before supplying indexed values with `--args`.

Pass `generate --include` a quoted list of Solidity globs. For example,
`tevm generate contract Counter --include 'src/{Counter,OldCounter}.sol,lib/Counter.sol'`
searches both directories. Only top-level commas separate patterns. Keep
the list quoted so the shell leaves braces and wildcards intact. To match
a literal comma in a name, use `\,` inside single quotes.

`generate` exits with status 1 when a file fails, including when the output already
exists. Use `--force` to regenerate existing files. When using `--output`, give
your source files unique names, ignoring case, to avoid output collisions.

### Selected `call` Options

- `--to <address>`: Contract address to call
- `--data <hex>`: Hex-encoded calldata
- `--from <address>`: Caller address (`TEVM_FROM`)
- `--value <wei>`: ETH value to send in wei
- `--gas <limit>` / `--gas-price <wei>`: Gas settings
- `--block-tag <tag-or-number>`: Block tag (`latest`, `pending`, etc.) or block number
- `--trace`: Render a readable call tree with gas per frame (combine with `--abi <file-or-json>` to decode calls)
- `--no-skip-balance`: Allow calls from an unfunded impersonated account

### Selected `contract` Options

- `--to <address>`: Contract address to call
- `--abi <path-or-json>`: Contract ABI JSON string or file path (required)
- `--function-name <name>`: Function name to call (required)
- `--args <json-array>`: JSON-encoded array of function arguments
- `--create-trace`: Return a complete execution trace with the call
- `--create-access-list`: Return an access list mapping addresses to storage keys
- `--create-transaction <mode>`: State update policy (`on-success`, `always`, `never`; default: `never`)

## Documentation

See the full CLI documentation at [cli.tevm.sh](https://cli.tevm.sh/).

## License

MIT
