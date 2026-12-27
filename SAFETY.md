# Runtime safety audit

The checker inventories production modules that directly use filesystem, process, HTTP, environment-write and selected EVM mutation APIs. Each digest covers the entire file. Review changed boundaries before updating their digests.

| Production module | Reviewed SHA-256 | Evidence |
| --- | --- | --- |
| `packages/tevm-cli/src/cli.tsx` | `a9a466518f90b604b420fe4d337d5c48f0733a1dd708bcbf0db34dd91a0fca4b` | [ARG] Option parsing failures set exit status 1 after writing the error to its selected stream. |
| `packages/tevm-cli/src/commands/action/simulateCalls.tsx` | `3d95fe53b1eccb3d2d7ca6e5adb3acf49fccd03417f6a3bc742077f43577a9c4` | [ARG] The calls operand selects inline JSON or a caller-selected UTF-8 file. JSON.parse decodes the contents as data. |
| `packages/tevm-cli/src/commands/compile.tsx` | `f453eb858292ab61f2ad6ced50590526b64da018b85f63a0d1310141dbc3bf5d` | [ARG] Reads Solidity sources from the selected working directory and writes compiler output into the artifacts directory. |
| `packages/tevm-cli/src/commands/contract.tsx` | `1ba26c701e3fb05742ad9bfabe94bacaf3d14c424703114e6b1c5b2e3689017e` | [ARG] ABI input can name a caller-selected file. Its contents are read as UTF-8 and decoded as JSON. |
| `packages/tevm-cli/src/commands/create.tsx` | `0fb1b01a12004e2f7213084b43df29452325226a68db79a2a583b96716e853ed` | [TEST] cli-integration.spec.ts checks the scaffolded source and its repeatable build command. |
| `packages/tevm-cli/src/commands/deploy.tsx` | `f1397d042f7ab468a421ac92c55750800baf9071391ffb290a136f7134ca0789` | [ARG] Loads caller-supplied ABI JSON and initializes the deployment account through the selected client. |
| `packages/tevm-cli/src/commands/dumpState.tsx` | `f76f9c51f5a6b15a6de8c455ae8381064eec4acf956b761fc783ac758d3b884a` | [ARG] Writes serialized state to the caller-selected output file, which can replace an existing file. |
| `packages/tevm-cli/src/commands/generate.tsx` | `1768c34dd64476c47ec783ecc6d720b3993865be7231321dc41cdc58dd2a980f` | [TEST] generate-verbose.spec.ts checks generation failures and output collisions before files are written. |
| `packages/tevm-cli/src/commands/loadState.tsx` | `da154ce0fc2942c7553b5584db645ba1bc92df93f53626b781aad24982e310d1` | [ARG] Decodes the selected state file as JSON before sending it to tevmLoadState. |
| `packages/tevm-cli/src/commands/mine.tsx` | `9e70ccd116220a49158f7dc3c194c8d1d96d79612986301f2eb5360f17296473` | [ARG] Passes the parsed block count and interval to the selected client. |
| `packages/tevm-cli/src/commands/multicall.tsx` | `11437beaf2b430a036bd119f6437ee42119effc0d185ce0ba9b3cbe0ceab5659` | [ARG] Decodes inline contract descriptions or reads them from the selected JSON file. |
| `packages/tevm-cli/src/commands/readContract.tsx` | `df0970dc0fc3efb5188fbe39145c3eb5444f866f9a883bc2e0c30a3133b0b4d3` | [ARG] ABI input can name a caller-selected file. Its contents are read as UTF-8 and decoded as JSON. |
| `packages/tevm-cli/src/commands/setAccount.tsx` | `ba59e4c546a3a080bcf1741cb76dd126c913de8f5928d1aead3ee7932ed79448` | [ARG] Account mutations are issued through tevmSetAccount on the selected client. |
| `packages/tevm-cli/src/commands/setStorageAt.tsx` | `5dc7b81197acace8d9e5ccbfbf5a70daa33f32fae6d8de45dc091141ccf5d2f1` | [ARG] Passes the requested account, slot and value to the selected client. |
| `packages/tevm-cli/src/commands/sol.tsx` | `fcc46e3b7dd27fc4d0a46ee5310a5bccbc942645eafe18814423a9b3b8de6b59` | [ARG] Reads Solidity source from the resolved source path and mines the deployment block. |
| `packages/tevm-cli/src/commands/tsc.tsx` | `0238e4f0e5e3e6ecc066cbc773d127564a074b41f2f919616b385b8d26cdd1c3` | [ARG] The compiler subprocess receives process.execPath and an argument array. |
| `packages/tevm-cli/src/hooks/useAction.tsx` | `a003d7de20ff5555975b84140025ee7a50092be6b3161ea5a0b78e5aa3692399` | [ARG] Restores the selected session into the memory client after expanding compact storage words. Output tests distinguish a missing record from an unfinished query. |
| `packages/tevm-cli/src/utils/editor.js` | `5b590aa10fb44216290f39ad0e36b58ea0c5f9d97cf4797b8ab3756f21ad46f1` | [ARG] Editor and Bun subprocesses receive separate argv elements. |
| `packages/tevm-cli/src/utils/event-filter.ts` | `3c0078c0625a9b24684cbb561d295c0e56f54c050e2f50dc18e06057880684ce` | [TEST] command-params.spec.ts covers reading the selected UTF-8 ABI file in both filter commands and rejecting malformed input. |
| `packages/tevm-cli/src/utils/global-options.ts` | `841580a791b0634e7a519dae9727aee56bd0e6bb18a059ea57b13d1543b91464` | [FV] JsonMode models JSON option precedence. The differential suite checks production output. Parser tests verify that a session name cannot replace the command in an error response. |
| `packages/tevm-cli/src/utils/output.ts` | `ed47b3f7792dcbd44a618fe35c50abf849483495d6f10e2a7f3dc39c0cebfc7b` | [ARG] ABI input can name a caller-selected file. Its contents are read as UTF-8 and decoded as JSON. |
| `packages/tevm-cli/src/utils/server.ts` | `ebc2b69c8ec2195ff272e5daab80da2194e352fb9c5ab82cb32f920c4278defa` | [ARG] The HTTP handler bounds request body size before JSON parsing. Server tests check decimal chain IDs and their canonical output. |
| `packages/tevm-cli/src/utils/session.ts` | `b8acf39b5a4b08a0cc1509d5669e6ce5cb2944513969d0cc4e2eb8b812369141` | [TEST] session.spec.ts exercises name validation, persistence and state normalization. |
| `packages/tevm-cli/src/utils/templates.js` | `940d116152974a9bc4ecb62adb2a45a0fec13083f1567f3772dbb2d1ec534c4e` | [TEST] templates.spec.ts checks quoted RPC endpoints and script parameters. |
| `packages/tevm-run/src/configPath.js` | `77ca41d2245a08890ec44f112990c965856b6026fdbfab653fc77347d8f16437` | [TEST] configPath.spec.ts checks caching and absolute preload resolution. tevm-run.spec.ts checks cleanup on success and failure. |
| `packages/tevm-run/src/run.js` | `e58277730615eb65925db30a780e492349160d90eb212bdb415c447abee6ff15` | [TEST] run.spec.ts checks argument forwarding and rejection with the child status. |
| `packages/tevm-run/src/tevm-run.js` | `fc626bff219f80d09a53ad0939c28ae71a470941a025da6cc32ca1f3216d95e3` | [TEST] tevm-run.spec.ts checks process exit status for failed scripts. |
| `packages/tevm-cli/src/state/Store.ts` | `0cdef29ad78fda219ae5f899eb0b7daac72ac59d37ca31b05de7361dd82b079f` | [ARG] Navigation updates use Zustand setters and clamp backward movement at step zero. |
| `packages/tevm-cli/src/stores/logStore.ts` | `d7d2bebc450cdb0702578bfaeaea8fbb367982773266ce482a9411e4119f5707` | [ARG] Appending a request keeps only the last hundred prior entries before adding the next event. |
