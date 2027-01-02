# tevm-run

## 1.0.1

### Patch Changes

- [`195319f`](https://github.com/evmts/tevm-cli/commit/195319f679f63eff581605f0a3001656002aebd0) Thanks [@roninjin10](https://github.com/roninjin10)! - Keep script paths and forwarded arguments named tevm-run intact when a wrapper imports the runner.

- [`23eaf23`](https://github.com/evmts/tevm-cli/commit/23eaf239e44c01ab4d75bf990ce69db377c5fca4) Thanks [@roninjin10](https://github.com/roninjin10)! - Reject an empty script path before launching Bun. Empty arguments after the script path are still forwarded unchanged.

- [#8](https://github.com/evmts/tevm-cli/pull/8) [`329962d`](https://github.com/evmts/tevm-cli/commit/329962d4868fa94a56669ac08d8e88b5627c3302) Thanks [@roninjin10](https://github.com/roninjin10)! - Load `@tevm/bun-plugin` only when a script first loads a `.sol` file. Scripts without Solidity imports no longer pay about a second of startup for the compiler, read `tevm.config.json`, or print its log output.

- [`e035bdb`](https://github.com/evmts/tevm-cli/commit/e035bdbda04c010c81c674f57d412c570ce4cb82) Thanks [@roninjin10](https://github.com/roninjin10)! - Preserve a literal `--` as the first script argument when launching Bun through the binary, `run` or `runArgs`.

- [`07db77c`](https://github.com/evmts/tevm-cli/commit/07db77cf7c32e30887517b5eda35dc53c0803546) Thanks [@roninjin10](https://github.com/roninjin10)! - Retry failed Solidity loader setup on a later import. Keep the generated config usable after changing directories, clean up partial writes immediately, and reject failed scripts even when a caller enabled Bun shell's `nothrow` mode.

- [`f2bcc7c`](https://github.com/evmts/tevm-cli/commit/f2bcc7c595d205296be4b31e19c25445246281fa) Thanks [@roninjin10](https://github.com/roninjin10)! - Handle dash-prefixed script filenames, clean up the temporary Bun configuration on exit and include TypeScript declarations for programmatic use.

## 1.0.0

### Patch Changes

- [`326665f`](https://github.com/evmts/tevm-cli/commit/326665f1b9b952f6eb7992fdf2ae7f7f5ffbf784) Thanks [@roninjin10](https://github.com/roninjin10)! - Publish the independently versioned TEVM command-line applications from their
  new standalone repository.

- [`4f49190`](https://github.com/evmts/tevm-cli/commit/4f4919072b32a89f70050eeeb4d00d36cdf89077) Thanks [@roninjin10](https://github.com/roninjin10)! - Fix `tevm-run` failing with `preload not found "./plugins.js"` when invoked from any directory other than the package's own.
  
  Bun resolves a `bunfig.toml` `preload` entry relative to the current working directory rather than to the config file, so the packaged relative path only worked when Bun happened to run from inside the `tevm-run` package. `run()` now generates an equivalent config with an absolute preload path via the new `resolveConfigPath()` export, which behaves identically from any working directory. The existing `configPath` export is unchanged and still points at the packaged file.

- [`6d764b0`](https://github.com/evmts/tevm-cli/commit/6d764b04de0ef83be16dcfac77b3b41833d3923a) Thanks [@roninjin10](https://github.com/roninjin10)! - Forward every argument after the script path verbatim, including flags such as `--network optimism`, instead of rejecting them. Log only the script path so forwarded secrets stay out of logs, and export `runArgs`.

## 1.0.0-rc.151

### Patch Changes

- 2d9d44b: bumping potentially one last time before release
- 725f0ae: Bug fixes to lots of packages done with ai and no changeset
- Updated dependencies [2d9d44b]
- Updated dependencies [725f0ae]
  - tevm@1.0.0-rc.151
  - @tevm/bun-plugin@1.0.0-rc.151

## 1.0.0-next.148

### Patch Changes

- c337f69: Internal release
- Updated dependencies [c337f69]
  - @tevm/bun-plugin@1.0.0-next.148
  - tevm@1.0.0-next.148

## 1.0.0-next.147

### Patch Changes

- tevm@1.0.0-next.147

## 1.0.0-next.146

### Patch Changes

- Updated dependencies [c1a3cda]
  - @tevm/bun-plugin@1.0.0-next.146
  - tevm@1.0.0-next.146

## 1.0.0-next.145

### Patch Changes

- tevm@1.0.0-next.145

## 1.0.0-next.144

### Patch Changes

- tevm@1.0.0-next.144

## 1.0.0-next.143

### Patch Changes

- tevm@1.0.0-next.143

## 1.0.0-next.142

### Patch Changes

- 407646e: BUmp every package
- Updated dependencies [407646e]
  - @tevm/bun-plugin@1.0.0-next.142
  - tevm@1.0.0-next.142

## 1.0.0-next.141

### Patch Changes

- Updated dependencies [2e20a42]
  - tevm@1.0.0-next.141

## 1.0.0-next.140

### Patch Changes

- Updated dependencies [8645f66]
- Updated dependencies [3e2bead]
  - tevm@1.0.0-next.140
  - @tevm/bun-plugin@1.0.0-next.140

## 1.0.0-next.139

### Patch Changes

- @tevm/bun-plugin@1.0.0-next.139
- tevm@1.0.0-next.139

## 1.0.0-next.138

### Patch Changes

- tevm@1.0.0-next.138

## 1.0.0-next.137

### Patch Changes

- tevm@1.0.0-next.137

## 1.0.0-next.136

### Patch Changes

- tevm@1.0.0-next.136

## 1.0.0-next.135

### Patch Changes

- tevm@1.0.0-next.135

## 1.0.0-next.134

### Patch Changes

- @tevm/bun-plugin@1.0.0-next.134
- tevm@1.0.0-next.134

## 1.0.0-next.133

### Patch Changes

- tevm@1.0.0-next.133

## 1.0.0-next.132

### Patch Changes

- Updated dependencies [5c1da73]
  - tevm@1.0.0-next.132
  - @tevm/bun-plugin@1.0.0-next.131

## 1.0.0-next.131

### Patch Changes

- e91acbc: Improved docs testcoverage and jsdoc of all packages
- Updated dependencies [e91acbc]
  - @tevm/bun-plugin@1.0.0-next.131
  - tevm@1.0.0-next.131

## 1.0.0-next.130

### Patch Changes

- tevm@1.0.0-next.130

## 1.0.0-next.129

### Patch Changes

- tevm@1.0.0-next.129

## 1.0.0-next.128

### Patch Changes

- bc0c4a1: Rerelease packages
- Updated dependencies [bc0c4a1]
  - @tevm/bun-plugin@1.0.0-next.128
  - tevm@1.0.0-next.128

## 1.0.0-next.127

### Patch Changes

- tevm@1.0.0-next.127

## 1.0.0-next.126

### Patch Changes

- tevm@1.0.0-next.126

## 1.0.0-next.125

### Patch Changes

- tevm@1.0.0-next.125

## 1.0.0-next.124

### Patch Changes

- Updated dependencies [7248dbf]
- Updated dependencies [ad14f37]
  - tevm@1.0.0-next.124
  - @tevm/bun-plugin@1.0.0-next.124

## 1.0.0-next.123

### Patch Changes

- tevm@1.0.0-next.123

## 1.0.0-next.122

### Patch Changes

- Updated dependencies [96ca3f3]
  - tevm@1.0.0-next.122

## 1.0.0-next.121

### Patch Changes

- tevm@1.0.0-next.121

## 1.0.0-next.120

### Patch Changes

- tevm@1.0.0-next.120

## 1.0.0-next.119

### Patch Changes

- tevm@1.0.0-next.119

## 1.0.0-next.118

### Patch Changes

- Updated dependencies [bfba3e7]
  - @tevm/bun-plugin@1.0.0-next.118
  - tevm@1.0.0-next.118

## 1.0.0-next.117

### Patch Changes

- Updated dependencies [b53712d]
  - @tevm/bun-plugin@1.0.0-next.117
  - tevm@1.0.0-next.117

## 1.0.0-next.116

### Patch Changes

- tevm@1.0.0-next.116

## 1.0.0-next.115

### Patch Changes

- tevm@1.0.0-next.115

## 1.0.0-next.114

### Patch Changes

- Updated dependencies [8da3c59]
  - tevm@1.0.0-next.114

## 1.0.0-next.113

### Patch Changes

- tevm@1.0.0-next.113

## 1.0.0-next.112

### Patch Changes

- tevm@1.0.0-next.112

## 1.0.0-next.111

### Patch Changes

- tevm@1.0.0-next.111

## 1.0.0-next.110

### Patch Changes

- tevm@1.0.0-next.110

## 1.0.0-next.109

### Patch Changes

- Updated dependencies [4c9746e]
  - tevm@1.0.0-next.109
  - @tevm/bun-plugin@1.0.0-next.109

## 1.0.0-next.108

### Patch Changes

- Updated dependencies [bcf524e]
- Updated dependencies [eec8690]
  - tevm@1.0.0-next.108
  - @tevm/bun-plugin@1.0.0-next.108

## 2.0.0-next.107

### Patch Changes

- Updated dependencies []:
  - tevm@2.0.0-next.107
  - @tevm/bun-plugin@2.0.0-next.103

## 2.0.0-next.106

### Patch Changes

- Updated dependencies []:
  - tevm@2.0.0-next.106

## 2.0.0-next.105

### Patch Changes

- Updated dependencies [[`1dcfd69`](https://github.com/evmts/tevm-monorepo/commit/1dcfd6944f77493a00daa0d64590c2b0c0983a0f)]:
  - tevm@2.0.0-next.105
  - @tevm/bun-plugin@2.0.0-next.103

## 2.0.0-next.104

### Patch Changes

- [#1352](https://github.com/evmts/tevm-monorepo/pull/1352) [`f745b1c`](https://github.com/evmts/tevm-monorepo/commit/f745b1ce176911b6d867e439ade3107f959ddf38) Thanks [@roninjin10](https://github.com/roninjin10)! - Fixed typo in tevm-run files

## 2.0.0-next.103

### Patch Changes

- [#1347](https://github.com/evmts/tevm-monorepo/pull/1347) [`71db6fa`](https://github.com/evmts/tevm-monorepo/commit/71db6faaf08d0889de11aed9d89df61e4f6b6946) Thanks [@roninjin10](https://github.com/roninjin10)! - Added new tevm-run package

- Updated dependencies []:
  - @tevm/bun-plugin@2.0.0-next.103
  - tevm@2.0.0-next.103
