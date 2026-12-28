import { create } from 'zustand'

// Method names are caller-controlled too. Never echo arbitrary strings into the terminal or logs.
const knownMethods = new Set([
	'eth_accounts',
	'eth_blockNumber',
	'eth_call',
	'eth_chainId',
	'eth_estimateGas',
	'eth_feeHistory',
	'eth_gasPrice',
	'eth_getBalance',
	'eth_getBlockByHash',
	'eth_getBlockByNumber',
	'eth_getCode',
	'eth_getFilterChanges',
	'eth_getFilterLogs',
	'eth_getLogs',
	'eth_getProof',
	'eth_getStorageAt',
	'eth_getTransactionByHash',
	'eth_getTransactionCount',
	'eth_getTransactionReceipt',
	'eth_maxPriorityFeePerGas',
	'eth_newBlockFilter',
	'eth_newFilter',
	'eth_newPendingTransactionFilter',
	'eth_sendRawTransaction',
	'eth_sendTransaction',
	'eth_simulateV1',
	'eth_uninstallFilter',
	'net_version',
	'web3_clientVersion',
	'tevm_call',
	'tevm_deploy',
	'tevm_dumpState',
	'tevm_getAccount',
	'tevm_loadState',
	'tevm_mine',
	'tevm_setAccount',
	'anvil_setBalance',
	'evm_mine',
	'evm_revert',
	'evm_snapshot',
])

type RpcEvent = { requestId: number; method: string } & (
	| { type: 'request' }
	| { type: 'response'; durationMs: number }
	| { type: 'error'; durationMs: number; code: number }
)

export type LogEntry = RpcEvent & { id: number; timestamp: string }

export interface LogStore {
	logs: LogEntry[]
	nextId: number
	clearLogs: () => void
}

export const useLogStore = create<LogStore>((set) => ({
	logs: [],
	nextId: 1,
	clearLogs: () => set({ logs: [] }),
}))

function record(event: RpcEvent, json: boolean) {
	try {
		if (json) {
			if (event.type !== 'request') process.stderr.write(`${JSON.stringify({ event: 'tevm.rpc', ...event })}\n`)
			return
		}
		useLogStore.setState(({ logs, nextId }) => ({
			logs: [...logs.slice(-99), { id: nextId, timestamp: new Date().toLocaleTimeString(), ...event }],
			nextId: nextId + 1,
		}))
	} catch {
		// A failed diagnostic write or subscriber must not change the RPC result.
	}
}

function ownValue(value: unknown, key: string): unknown {
	try {
		if (typeof value === 'object' && value !== null) return Object.getOwnPropertyDescriptor(value, key)?.value
	} catch {
		// Ignore inaccessible properties without invoking getters or serializing the object.
	}
	return undefined
}

// Independent of wire IDs, which may be absent, repeated or sensitive.
let nextRequestId = 1

export function createLoggingRequestProxy(originalRequest: any, verbose: boolean, json = false) {
	return async function proxiedRequest(this: unknown, ...args: any[]) {
		if (!verbose) return originalRequest.apply(this, args)

		const method = ownValue(args[0], 'method')
		const operation = {
			requestId: nextRequestId++,
			method: typeof method === 'string' && method.length <= 64 && knownMethods.has(method) ? method : 'unknown',
		}
		record({ ...operation, type: 'request' }, json)
		const start = performance.now()
		const elapsed = () => Math.round((performance.now() - start) * 1000) / 1000
		try {
			const result = await originalRequest.apply(this, args)
			record({ ...operation, type: 'response', durationMs: elapsed() }, json)
			return result
		} catch (error) {
			const code = ownValue(error, 'code')
			record(
				{
					...operation,
					type: 'error',
					durationMs: elapsed(),
					code: typeof code === 'number' && Number.isSafeInteger(code) ? code : -32603,
				},
				json,
			)
			throw error
		}
	}
}
