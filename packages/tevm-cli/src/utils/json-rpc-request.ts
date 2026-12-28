export type JsonRpcRequest = {
	jsonrpc?: '2.0'
	id?: string | number | null
	method: string
	params?: unknown
}

export const isJsonRpcRequest = (value: unknown): value is JsonRpcRequest => {
	if (typeof value !== 'object' || value === null) return false
	const { jsonrpc, id, method, params } = value as Record<string, unknown>
	return (
		typeof method === 'string' &&
		// Existing clients may omit the version, but a wrong one is invalid.
		(jsonrpc === undefined || jsonrpc === '2.0') &&
		(id === undefined || id === null || typeof id === 'string' || typeof id === 'number') &&
		(params === undefined || (params !== null && typeof params === 'object'))
	)
}
