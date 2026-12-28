import { argsSchema, configPath, parseArgs, pluginsPath, resolveConfigPath, run, runArgs } from 'tevm-run'

const { positionals } = parseArgs(['bun', 'tevm-run', './script.ts'])
export const config: string = resolveConfigPath()
export const command: string[] = runArgs('./script.ts', positionals)
export const text: string = (await run(positionals)).text()
// @ts-expect-error run expects an argument vector.
await run(123)
// @ts-expect-error The Bun result must retain its types.
export const wrong: number = (await run(positionals)).text()

// Consumers use the package declaration without importing Bun globally in their tsconfig.
export const inputs: readonly string[] = ['--label', 'test']
export const files: string[] = [configPath, pluginsPath]
export const strict: true = argsSchema.strict
export const positional: true = argsSchema.allowPositionals
export const argumentsFromReadonly: string[] = runArgs('main.ts', inputs)
export const embedded: Promise<import('bun').$.ShellOutput> = run()
export const exitCode: number = (await embedded).exitCode
export const diagnostic: Uint8Array = (await embedded).stderr
// @ts-expect-error A runtime option cannot be registered by editing the public schema.
argsSchema.options['network'] = { type: 'string' }
// @ts-expect-error Forwarded script arguments are strings even for numeric flags.
runArgs('main.ts', ['--count', 2])
// @ts-expect-error Missing script arguments must be supplied explicitly to runArgs.
runArgs('main.ts')
// @ts-expect-error The launcher consumes raw argv, not a command line string.
parseArgs('bun tevm-run ./main.ts')
