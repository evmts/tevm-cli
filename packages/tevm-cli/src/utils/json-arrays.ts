import { readFileSync } from 'node:fs'

/**
 * Reads an ABI option: inline JSON when it starts with `[`, otherwise a path to a JSON file.
 * Compiler artifacts hold the ABI in a field, so an object is reported rather than passed on.
 */
export function parseAbiOption(value: string): unknown[] {
	let abi: unknown
	try {
		abi = JSON.parse(value.trim().startsWith('[') ? value : readFileSync(value, 'utf8'))
	} catch {
		throw new Error('ABI must be valid inline JSON or a readable JSON file')
	}
	if (!Array.isArray(abi)) throw new Error('ABI must be a JSON array')
	return abi
}

/** Reads function or constructor arguments. A missing option means no arguments. */
export function parseArgsOption(value?: string): unknown[] {
	if (!value) return []
	let args: unknown
	try {
		args = JSON.parse(value)
	} catch {
		// Reported below with the same message as other non-arrays.
	}
	if (!Array.isArray(args)) throw new Error('Arguments must be a valid JSON array string')
	return args
}
