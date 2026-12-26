# Sources

Repository links are pinned to commit `fa12fb25f6a25bf7e63bfbf269156fcfd84c3a32`, dated 19 December 2026. Main was at
this commit on 25 December 2026. npm data was read on 25 December 2026.

## State

| Claim | Source |
| --- | --- |
| Source version 1.0.0, command name `tevm` | [packages/tevm-cli/package.json](https://github.com/evmts/tevm-cli/blob/fa12fb25f6a25bf7e63bfbf269156fcfd84c3a32/packages/tevm-cli/package.json) |
| Published versions, dates, tags and command names | [registry.npmjs.org/@tevm/cli](https://registry.npmjs.org/@tevm/cli), summarized in `data/registry.json` |
| `tevm-run` release date | [registry.npmjs.org/tevm-run](https://registry.npmjs.org/tevm-run) |
| Hardhat, Foundry and Ganache release dates | [hardhat](https://registry.npmjs.org/hardhat), [@foundry-rs/forge](https://registry.npmjs.org/@foundry-rs/forge), [ganache](https://registry.npmjs.org/ganache) |
| Intended users, and an EVM in every process | [docs/pages/index.mdx](https://github.com/evmts/tevm-cli/blob/fa12fb25f6a25bf7e63bfbf269156fcfd84c3a32/docs/pages/index.mdx), [docs/pages/guides/sessions.mdx](https://github.com/evmts/tevm-cli/blob/fa12fb25f6a25bf7e63bfbf269156fcfd84c3a32/docs/pages/guides/sessions.mdx) |

Not available: GitHub stars, forks, contributors, issues and pull requests (API access was refused), npm downloads
(`api.npmjs.org` was blocked), and any count of real users. The state video shows these as missing. Release counts are
not a measure of use. The chart of neighbours uses npm dates only, and leaves out nightly builds.

## Product

`data/transcript.json` is the recorded output of `tutorial.sh`, run against a CLI built from the commit above with Node
26.15.1. The video trims JSON output to a few fields. The advice to use `tevm serve` for transactions comes from the
sessions guide. That part was not run for this video.

## Engineering

| Step | Source, under `packages/tevm-cli/src` |
| --- | --- |
| Parse and route | `cli.tsx`, `utils/global-options.ts` |
| Load, run, dump | `hooks/useAction.tsx`, `commands/setStorageAt.tsx` |
| Pad, replay, write | `utils/session.ts` |
| Print | `utils/output.ts`, `components/RawOutput.tsx` |

`data/source.json` holds the exact excerpts and line numbers. `check.py --source` compares them with a checkout.

`data/height.json` holds the timings: the full run time of `tevm get-block-number` for sessions saved at five block
heights, five runs each after one unrecorded round. The machine was shared with other work, so treat the numbers as
a trend and not a benchmark. An earlier attempt with heights up to 4,000 stopped when the 4,000 run
returned no output. The cause was not investigated. What a session leaves out (receipts and logs) comes from the sessions guide. The loss of
unmined transactions was observed in the tutorial run.
