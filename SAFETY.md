# Runtime safety audit

The checker inventories production modules that directly use filesystem, process, HTTP, environment-write and selected EVM mutation APIs. Each digest covers the entire file. Review changed boundaries before updating their digests.

| Production module | Reviewed SHA-256 | Evidence |
| --- | --- | --- |
| `packages/tevm-cli/src/cli.tsx` | `c3a622daeda3caedcb6ffe2e7e157673ec922fc132c549df75117f63ce279a7f` | [ARG] Option parsing failures set exit status 1 after writing the error to its selected stream. |
| `packages/tevm-cli/src/commands/action/simulateCalls.tsx` | `3d95fe53b1eccb3d2d7ca6e5adb3acf49fccd03417f6a3bc742077f43577a9c4` | [ARG] The calls operand selects inline JSON or a caller-selected UTF-8 file. JSON.parse decodes the contents as data. |
| `packages/tevm-cli/src/commands/compile.tsx` | `4797861bb8d1a8dd4eb4b29908df238d62dcc2c87ac996f70a5b8abbaef58bc0` | [ARG] Reads Solidity sources from the selected working directory and writes compiler output into the artifacts directory. |
| `packages/tevm-cli/src/commands/contract.tsx` | `1ba26c701e3fb05742ad9bfabe94bacaf3d14c424703114e6b1c5b2e3689017e` | [ARG] ABI input can name a caller-selected file. Its contents are read as UTF-8 and decoded as JSON. |
| `packages/tevm-cli/src/commands/create.tsx` | `73efd73538034d9c69256a940ac4fef4c66444a6424efe6e6ca06a81fbe1dcad` | [ARG] Creates the project directory and writes template content into project files. |
| `packages/tevm-cli/src/commands/createContractEventFilter.tsx` | `d847cd47b06adc9f36aaad7863da6aa5a7db9c2390f513f0a0651234f43a41a4` | [ARG] ABI input can name a caller-selected file. Its contents are read as UTF-8 and decoded as JSON. |
| `packages/tevm-cli/src/commands/createEventFilter.tsx` | `03e79c57669bfd4d361f06e19399bcf5d96461bdb990bb358bb4a7df23e39ee0` | [ARG] ABI input can name a caller-selected file. Its contents are read as UTF-8 and decoded as JSON. |
| `packages/tevm-cli/src/commands/deploy.tsx` | `f1397d042f7ab468a421ac92c55750800baf9071391ffb290a136f7134ca0789` | [ARG] Loads caller-supplied ABI JSON and initializes the deployment account through the selected client. |
| `packages/tevm-cli/src/commands/dumpState.tsx` | `c046a3a8d65e8b1bd488896a6e0f0eb2efda1204fc05924b93b93163c1e69cd3` | [ARG] Writes serialized state to the caller-selected output file, which can replace an existing file. |
| `packages/tevm-cli/src/commands/generate.tsx` | `e6f2b74fb1f210e428513962cb223351d419d38718ed18960476d880e9d1ceed` | [ARG] Writes generated TypeScript to the selected output path after creating its directory. |
| `packages/tevm-cli/src/commands/loadState.tsx` | `da154ce0fc2942c7553b5584db645ba1bc92df93f53626b781aad24982e310d1` | [ARG] Decodes the selected state file as JSON before sending it to tevmLoadState. |
| `packages/tevm-cli/src/commands/mine.tsx` | `9e70ccd116220a49158f7dc3c194c8d1d96d79612986301f2eb5360f17296473` | [ARG] Passes the parsed block count and interval to the selected client. |
| `packages/tevm-cli/src/commands/multicall.tsx` | `11437beaf2b430a036bd119f6437ee42119effc0d185ce0ba9b3cbe0ceab5659` | [ARG] Decodes inline contract descriptions or reads them from the selected JSON file. |
| `packages/tevm-cli/src/commands/readContract.tsx` | `df0970dc0fc3efb5188fbe39145c3eb5444f866f9a883bc2e0c30a3133b0b4d3` | [ARG] ABI input can name a caller-selected file. Its contents are read as UTF-8 and decoded as JSON. |
| `packages/tevm-cli/src/commands/setAccount.tsx` | `ba59e4c546a3a080bcf1741cb76dd126c913de8f5928d1aead3ee7932ed79448` | [ARG] Account mutations are issued through tevmSetAccount on the selected client. |
| `packages/tevm-cli/src/commands/setStorageAt.tsx` | `5dc7b81197acace8d9e5ccbfbf5a70daa33f32fae6d8de45dc091141ccf5d2f1` | [ARG] Passes the requested account, slot and value to the selected client. |
| `packages/tevm-cli/src/commands/sol.tsx` | `fcc46e3b7dd27fc4d0a46ee5310a5bccbc942645eafe18814423a9b3b8de6b59` | [ARG] Reads Solidity source from the resolved source path and mines the deployment block. |
| `packages/tevm-cli/src/commands/tsc.tsx` | `0238e4f0e5e3e6ecc066cbc773d127564a074b41f2f919616b385b8d26cdd1c3` | [ARG] The compiler subprocess receives process.execPath and an argument array. |
| `packages/tevm-cli/src/hooks/useAction.tsx` | `72b2545d4adf67ba76e0bc26f08831d7a190c1617d4a900d2fc4e3e919f2f4c5` | [ARG] Restores the selected session into the memory client after expanding compact storage words. |
| `packages/tevm-cli/src/utils/editor.js` | `5b590aa10fb44216290f39ad0e36b58ea0c5f9d97cf4797b8ab3756f21ad46f1` | [ARG] Editor and Bun subprocesses receive separate argv elements. |
| `packages/tevm-cli/src/utils/global-options.ts` | `bbfb6a21d2edb785c7bb52f8fa32e2e2d8b0b93446aa35daf9bba63bceefb5c3` | [FV] JsonMode models JSON option precedence. The differential suite checks production output. |
| `packages/tevm-cli/src/utils/output.ts` | `ed47b3f7792dcbd44a618fe35c50abf849483495d6f10e2a7f3dc39c0cebfc7b` | [ARG] ABI input can name a caller-selected file. Its contents are read as UTF-8 and decoded as JSON. |
| `packages/tevm-cli/src/utils/server.ts` | `046b98dc0bd65122afc3ec5331037bf34c15ad13b288b092fdb86fdd82f50b16` | [ARG] The HTTP handler bounds request body size before JSON parsing. server.spec.ts checks that only pages on the --allow-origin origin can read replies, and that no page can by default. |
| `packages/tevm-cli/src/utils/session.ts` | `b8acf39b5a4b08a0cc1509d5669e6ce5cb2944513969d0cc4e2eb8b812369141` | [TEST] session.spec.ts exercises name validation, persistence and state normalization. |
| `packages/tevm-cli/src/utils/templates.js` | `f9beb08e345095a4c2004ead6c92ae4f1b1958fe47b4331c2cb69e33a6962adc` | [TEST] templates.spec.ts checks quoted RPC endpoints and script parameters. |
| `packages/tevm-run/src/configPath.js` | `752923358df4c3c17ba6e7d349983df5d53ef9105a93bc996b0cace04eeaadec` | [TEST] configPath.spec.ts checks config caching and absolute preload resolution. |
| `packages/tevm-run/src/run.js` | `e58277730615eb65925db30a780e492349160d90eb212bdb415c447abee6ff15` | [TEST] run.spec.ts checks argument forwarding and rejection with the child status. |
| `packages/tevm-run/src/tevm-run.js` | `fc626bff219f80d09a53ad0939c28ae71a470941a025da6cc32ca1f3216d95e3` | [TEST] tevm-run.spec.ts checks process exit status for failed scripts. |
| `packages/tevm-cli/src/state/Store.ts` | `0cdef29ad78fda219ae5f899eb0b7daac72ac59d37ca31b05de7361dd82b079f` | [ARG] Navigation updates use Zustand setters and clamp backward movement at step zero. |
| `packages/tevm-cli/src/stores/logStore.ts` | `d7d2bebc450cdb0702578bfaeaea8fbb367982773266ce482a9411e4119f5707` | [ARG] Appending a request keeps only the last hundred prior entries before adding the next event. |
