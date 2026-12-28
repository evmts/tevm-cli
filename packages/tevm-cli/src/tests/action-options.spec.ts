import { option } from 'pastel'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { options as getBlockNumber } from '../commands/getBlockNumber.js'
import { options as getChainId } from '../commands/getChainId.js'
import { options as getGasPrice } from '../commands/getGasPrice.js'

vi.mock('../components/CliAction.js', () => ({ default: () => null }))
vi.mock('../hooks/useAction.js', () => ({ useAction: vi.fn() }))

// Catch environment defaults captured when the commands are imported, too.
vi.hoisted(() => {
	vi.stubEnv('TEVM_RUN', 'true')
	vi.stubEnv('TEVM_RPC', 'https://env.example')
	vi.stubEnv('TEVM_JSON', 'true')
})
afterAll(() => {
	vi.unstubAllEnvs()
})

describe.each([
	{ name: 'getChainId', options: getChainId, params: {} },
	{ name: 'getBlockNumber', options: getBlockNumber, params: { cacheTime: 0 } },
	{ name: 'getGasPrice', options: getGasPrice, params: {} },
])('$name action options', ({ options, params }) => {
	it('leaves environment resolution to the action and preserves explicit flags', () => {
		expect(options.parse({})).toStrictEqual({ run: false })
		const explicit = { ...params, run: true, rpc: 'https://cli.example', json: false }
		expect(options.parse(explicit)).toStrictEqual(explicit)
	})

	it('keeps command parameters first and exposes only the original action flags', () => {
		const { shape } = options
		expect(Object.keys(shape)).toEqual([...Object.keys(params), 'run', 'rpc', 'json'])
		expect(shape.run.description).toBe(
			option({ description: 'Run directly without interactive parameter editing (env: TEVM_RUN)', alias: 'r' }),
		)
		expect(shape.rpc.description).toBe(
			option({ description: 'RPC endpoint (env: TEVM_RPC)', defaultValueDescription: 'http://localhost:8545' }),
		)
		expect(shape.json.description).toBe(
			option({
				description: 'Emit the stable machine-readable JSON envelope (env: TEVM_JSON)',
				defaultValueDescription: 'false',
			}),
		)
	})
})
