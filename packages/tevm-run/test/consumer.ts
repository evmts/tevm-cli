import { parseArgs, resolveConfigPath, run, runArgs } from 'tevm-run'

const { positionals } = parseArgs(['bun', 'tevm-run', './script.ts'])
export const config: string = resolveConfigPath()
export const command: string[] = runArgs('./script.ts', positionals)
export const text: string = (await run(positionals)).text()
// @ts-expect-error run expects an argument vector.
await run(123)
// @ts-expect-error The Bun result must retain its types.
export const wrong: number = (await run(positionals)).text()
