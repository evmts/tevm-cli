# @tevm/cli

## 1.1.0

### Minor Changes

- [#7](https://github.com/evmts/tevm-cli/pull/7) [`a5c03d9`](https://github.com/evmts/tevm-cli/commit/a5c03d93c810ae46a617bf4813064272e91cc29c) Thanks [@roninjin10](https://github.com/roninjin10)! - Add `tevm serve --allow-origin <origin>` so a frontend in a browser can call the server and read its replies. Pass one origin such as `http://localhost:3000`, or `*` for any. Without the flag the server sends no cross-origin headers, as before.

### Patch Changes

- [`1ae057a`](https://github.com/evmts/tevm-cli/commit/1ae057a4fb328df21de769314d6c346da3017284) Thanks [@roninjin10](https://github.com/roninjin10)! - Handle invalid entries individually in JSON-RPC batches. Keep valid calls and notifications running and return responses in request order.

- [`a75554d`](https://github.com/evmts/tevm-cli/commit/a75554df52a467daf56a5e5a4193208f5103713f) Thanks [@roninjin10](https://github.com/roninjin10)! - Correct event filters and gas estimates, report generation failures, check output collisions before writing and allow repeated scaffold builds. Restore backward tab navigation in the server UI.

- [`83a6413`](https://github.com/evmts/tevm-cli/commit/83a64139bbf13554c7e7774404ccf049cde5f5e8) Thanks [@roninjin10](https://github.com/roninjin10)! - Return a failing status on one-shot compilation errors. Reject contracts with conflicting artifact names before writing any output and report both source paths.

- [`cd8ee0c`](https://github.com/evmts/tevm-cli/commit/cd8ee0c876110a83edfed5eae6e0fa5ced21659c) Thanks [@roninjin10](https://github.com/roninjin10)! - Honor TEVM_RUN=true when choosing between direct execution and the interactive editor.

- [`9c45043`](https://github.com/evmts/tevm-cli/commit/9c45043ea4cdbc94e784636de3c7d634a1ff3554) Thanks [@roninjin10](https://github.com/roninjin10)! - Use the memory client's TEVM methods in generated editor scripts, preserve account balances and storage records, and pass state snapshots as state.

- [`1229ad7`](https://github.com/evmts/tevm-cli/commit/1229ad73b8282b47d6510c85be1906c9c6a7b6e7) Thanks [@roninjin10](https://github.com/roninjin10)! - Keep commas inside brace expressions, character classes and extended globs when parsing `generate --include`. Preserve escaped commas for the glob matcher.

- [`e5fffa9`](https://github.com/evmts/tevm-cli/commit/e5fffa9b553a4869ba8476737cbf8b742ddcdfc5) Thanks [@roninjin10](https://github.com/roninjin10)! - Emit a single JSON failure envelope for invalid command arguments, including missing parameters and schema errors. Keep human diagnostics and successful help output unchanged.

- [`99b1c99`](https://github.com/evmts/tevm-cli/commit/99b1c997c179b1256d3c5500f613d0001d599b0a) Thanks [@roninjin10](https://github.com/roninjin10)! - Keep the EthereumJS EVM and VM packages compatible with the installed TEVM runtime so a clean npm install can start the CLI without consumer overrides.

- [`66896c9`](https://github.com/evmts/tevm-cli/commit/66896c99fd80291350650c757e5908ea8d5e9eaf) Thanks [@roninjin10](https://github.com/roninjin10)! - Read historical bytecode from the requested upstream block in named forks. Keep local overrides at the session head and report unavailable local history or unsupported selectors explicitly.

- [`74ca964`](https://github.com/evmts/tevm-cli/commit/74ca964c9cc5223493a4eaa1c4c88610c5b2b3b0) Thanks [@roninjin10](https://github.com/roninjin10)! - Keep `tevm serve --json` output parseable when debug logging is enabled. The server now writes its logs to stderr and reserves stdout for the JSON response.

- [`0492836`](https://github.com/evmts/tevm-cli/commit/049283617df0ea80372761eef11a622d21fdb485) Thanks [@roninjin10](https://github.com/roninjin10)! - Replace raw RPC payloads in `tevm serve --verbose` with paired request IDs, method names, durations and numeric error codes. JSON mode writes one summary per completed call to stderr and keeps stdout reserved for the startup response.

- [`aadb50b`](https://github.com/evmts/tevm-cli/commit/aadb50be59ccaaa614f3288398f059dd77782efa) Thanks [@roninjin10](https://github.com/roninjin10)! - Report the actual listening port when serve uses port 0. Return a structured startup failure when a port is already in use.

- [`3984018`](https://github.com/evmts/tevm-cli/commit/3984018453bedf3a87cba09cd418b55b052d043b) Thanks [@roninjin10](https://github.com/roninjin10)! - Honor TEVM_OUTPUT_FILE in dump-state, giving an explicit --output-file priority over the environment.

- [`9d31687`](https://github.com/evmts/tevm-cli/commit/9d31687118216ea529060c614848bad170ae498d) Thanks [@roninjin10](https://github.com/roninjin10)! - Keep verbose generation diagnostics on stderr in JSON mode so consumers can parse the single envelope on stdout.

## 1.0.0

### Patch Changes

- [`326665f`](https://github.com/evmts/tevm-cli/commit/326665f1b9b952f6eb7992fdf2ae7f7f5ffbf784) Thanks [@roninjin10](https://github.com/roninjin10)! - Publish the independently versioned TEVM command-line applications from their
  new standalone repository.

- [`6d764b0`](https://github.com/evmts/tevm-cli/commit/6d764b04de0ef83be16dcfac77b3b41833d3923a) Thanks [@roninjin10](https://github.com/roninjin10)! - Report a missing `--session` name as `error: --session requires a name` (or a JSON failure envelope under `--json`) with exit code 1, instead of crashing with a stack trace.

## 1.0.0-rc.151

### Patch Changes

- 2d9d44b: bumping potentially one last time before release
- 725f0ae: Bug fixes to lots of packages done with ai and no changeset
- Updated dependencies [2d9d44b]
- Updated dependencies [725f0ae]
  - @tevm/memory-client@1.0.0-rc.151
  - @tevm/actions@1.0.0-rc.151
  - @tevm/utils@1.0.0-rc.151
  - @tevm/base-bundler@1.0.0-rc.151
  - @tevm/bundler-cache@1.0.0-rc.151
  - @tevm/config@1.0.0-rc.151
  - @tevm/common@1.0.0-rc.151
  - @tevm/jsonrpc@1.0.0-rc.151
  - @tevm/server@1.0.0-rc.151

## 1.0.0-next.148

### Patch Changes

- c337f69: Internal release
- Updated dependencies [826c7fa]
- Updated dependencies [9e0e1cd]
- Updated dependencies [c337f69]
- Updated dependencies [05fa934]
  - @tevm/actions@1.0.0-next.148
  - @tevm/bundler-cache@1.0.0-next.148
  - @tevm/base-bundler@1.0.0-next.148
  - @tevm/config@1.0.0-next.148
  - @tevm/memory-client@1.0.0-next.148
  - @tevm/jsonrpc@1.0.0-next.148
  - @tevm/common@1.0.0-next.148
  - @tevm/server@1.0.0-next.148
  - @tevm/utils@1.0.0-next.148

## 1.0.0-next.147

### Patch Changes

- Updated dependencies [a360683]
  - @tevm/actions@1.0.0-next.147
  - @tevm/memory-client@1.0.0-next.147
  - @tevm/server@1.0.0-next.147

## 1.0.0-next.146

### Patch Changes

- c1a3cda: pnpm up --latest all packages
- Updated dependencies [c1a3cda]
  - @tevm/bundler-cache@1.0.0-next.146
  - @tevm/base-bundler@1.0.0-next.146
  - @tevm/config@1.0.0-next.146
  - @tevm/memory-client@1.0.0-next.146
  - @tevm/actions@1.0.0-next.146
  - @tevm/jsonrpc@1.0.0-next.146
  - @tevm/common@1.0.0-next.146
  - @tevm/server@1.0.0-next.146
  - @tevm/utils@1.0.0-next.146

## 1.0.0-next.145

### Patch Changes

- @tevm/actions@1.0.0-next.145
- @tevm/memory-client@1.0.0-next.145
- @tevm/server@1.0.0-next.145

## 1.0.0-next.144

### Patch Changes

- @tevm/actions@1.0.0-next.144
- @tevm/memory-client@1.0.0-next.144
- @tevm/server@1.0.0-next.144

## 1.0.0-next.143

### Patch Changes

- Updated dependencies [ead0e33]
- Updated dependencies [a6ee30b]
- Updated dependencies [92bde4c]
  - @tevm/actions@1.0.0-next.143
  - @tevm/memory-client@1.0.0-next.143
  - @tevm/server@1.0.0-next.143

## 1.0.0-next.142

### Patch Changes

- 407646e: BUmp every package
- Updated dependencies [407646e]
  - @tevm/base-bundler@1.0.0-next.142
  - @tevm/bundler-cache@1.0.0-next.142
  - @tevm/config@1.0.0-next.142
  - @tevm/actions@1.0.0-next.142
  - @tevm/common@1.0.0-next.142
  - @tevm/jsonrpc@1.0.0-next.142
  - @tevm/memory-client@1.0.0-next.142
  - @tevm/server@1.0.0-next.142
  - @tevm/utils@1.0.0-next.142

## 1.0.0-next.141

### Patch Changes

- Updated dependencies [2e20a42]
  - @tevm/actions@1.0.0-next.141
  - @tevm/memory-client@1.0.0-next.141
  - @tevm/server@1.0.0-next.141

## 1.0.0-next.140

### Patch Changes

- Updated dependencies [3e2bead]
- Updated dependencies [7751df4]
  - @tevm/memory-client@1.0.0-next.140
  - @tevm/actions@1.0.0-next.140
  - @tevm/server@1.0.0-next.140
  - @tevm/base-bundler@1.0.0-next.140
  - @tevm/bundler-cache@1.0.0-next.140

## 1.0.0-next.139

### Patch Changes

- @tevm/base-bundler@1.0.0-next.139
- @tevm/bundler-cache@1.0.0-next.139
- @tevm/actions@1.0.0-next.139
- @tevm/memory-client@1.0.0-next.139
- @tevm/server@1.0.0-next.139

## 1.0.0-next.138

### Patch Changes

- 37d9d8f: Fix \_\_dirname error

## 1.0.0-next.137

### Patch Changes

- f928ce1: Fix broken typescript build of cli

## 1.0.0-next.136

### Patch Changes

- 4181dc3: Fix bad publish

## 1.0.0-next.135

### Patch Changes

- 7967f6d: Fixed bug with cli dist not being published

## 1.0.0-next.134

### Minor Changes

- 9c7ec0e: Add serve command

### Patch Changes

- @tevm/base-bundler@1.0.0-next.134
- @tevm/bundler-cache@1.0.0-next.134
- @tevm/actions@1.0.0-next.134
- @tevm/memory-client@1.0.0-next.134
- @tevm/server@1.0.0-next.134

## 1.0.0-next.133

### Patch Changes

- Updated dependencies [7134c77]
  - @tevm/actions@1.0.0-next.133
  - @tevm/memory-client@1.0.0-next.133
  - @tevm/server@1.0.0-next.133

## 1.0.0-next.132

### Patch Changes

- Updated dependencies [bda9ff4]
- Updated dependencies [5c1da73]
- Updated dependencies [b6d85c8]
- Updated dependencies [3461670]
  - @tevm/actions@1.0.0-next.132
  - @tevm/memory-client@1.0.0-next.132
  - @tevm/server@1.0.0-next.132
  - @tevm/common@1.0.0-next.132
