/// <reference types="bun-types" />

/** Schema passed to `parseArgs` from `node:util`. It declares no options. */
export declare const argsSchema: {
	options: Record<string, never>
	strict: true
	allowPositionals: true
}

/** Absolute path to the packaged `plugins.js`. */
export declare const pluginsPath: string

/** Absolute path to the packaged `bunfig.toml`. Use {@link resolveConfigPath} from other directories. */
export declare const configPath: string

/** Write a `bunfig.toml` that works from any directory and return its path. It is removed on process exit. */
export declare const resolveConfigPath: () => string

/** Split a raw `process.argv` into the script path and its forwarded arguments. Throws without a script path. */
export declare const parseArgs: (rawArgs: string[]) => {
	values: Record<string, never>
	positionals: string[]
}

/** Run `[scriptPath, ...scriptArgs]` with Bun. Defaults to `process.argv` and rejects on a non-zero exit. */
export declare const run: (positionals?: string[]) => Promise<import('bun').$.ShellOutput>

/** Build the arguments that follow `bun` when running a script. */
export declare const runArgs: (scriptPath: string, positionals: ReadonlyArray<string>) => string[]
