// The CLI exposes flat artifact paths. Check the whole build before modifying any
// files, including on hosts with a case-insensitive filesystem.
export function checkArtifactNames(sources: Record<string, Record<string, unknown>>): void {
	const seen = new Map<string, string>()
	for (const [source, contracts] of Object.entries(sources)) {
		for (const name of Object.keys(contracts)) {
			const key = name.toLowerCase()
			const previous = seen.get(key)
			if (previous !== undefined)
				throw new Error(
					`Conflicting artifact names: ${previous} and ${source}:${name}. Use unique contract names (ignoring case).`,
				)
			seen.set(key, `${source}:${name}`)
		}
	}
}
