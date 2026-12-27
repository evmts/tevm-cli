import { describe, expect, it, vi } from 'vitest'
import { generateTemplates } from './templates.js'

const project = (action: string, options: Record<string, unknown> = {}) =>
	generateTemplates(action, options, () => ({}))

describe('editor parameter generation', () => {
	it('turns inline JSON argument arrays into structured literals with nested values', () => {
		const args = [false, null, ['one', 'two'], { id: 2 }]
		const { scriptTemplate } = project('readContract', { args: JSON.stringify(args, null, 2) })
		expect(scriptTemplate).toContain(`"args": ${JSON.stringify(args)}`)
	})

	it('keeps malformed JSON-looking arguments editable as strings', () => {
		const args = ' [1, unfinished'
		expect(project('readContract', { args }).scriptTemplate).toContain(`"args": ${JSON.stringify(args)}`)
	})

	it('preserves already-parsed object parameters without double encoding', () => {
		const args = { from: '0x01', to: ['0x02', '0x03'] }
		expect(project('createEventFilter', { args }).scriptTemplate).toContain(`"args": ${JSON.stringify(args)}`)
	})

	it('renders dynamic fee strings as exact BigInt values in a Viem script', () => {
		const fees = { maxFeePerGas: '9007199254740993', maxPriorityFeePerGas: '0' }
		const { scriptTemplate } = project('estimateGas', fees)
		expect(scriptTemplate).toContain('"maxFeePerGas": BigInt("9007199254740993")')
		expect(scriptTemplate).toContain('"maxPriorityFeePerGas": BigInt("0")')
	})

	it('does not treat a numeric-looking account address as a fee quantity', () => {
		const { scriptTemplate } = project('getBalance', { address: '1234' })
		expect(scriptTemplate).toContain('"address": "1234"')
	})

	it('emits native bigint options without passing them through JSON serialization', () => {
		const { scriptTemplate } = project('getBlock', { blockNumber: 2n ** 64n })
		expect(scriptTemplate).toContain('"blockNumber": BigInt("18446744073709551616")')
	})

	it('retains explicit false and numeric zero while omitting absent parameters', () => {
		const { scriptTemplate } = project('call', { skipBalance: false, depth: 0, data: undefined })
		expect(scriptTemplate).toContain('"skipBalance": false')
		expect(scriptTemplate).toContain('"depth": 0')
		expect(scriptTemplate).not.toContain('"data":')
	})

	it('keeps an inline ABI as a single literal instead of adding the default ERC20 dependency import', () => {
		const abi = [{ type: 'function', name: 'value', inputs: [] }]
		const { scriptTemplate } = project('readContract', { abi: JSON.stringify(abi) })
		expect(scriptTemplate).toContain(`abi: ${JSON.stringify(abi)}`)
		expect(scriptTemplate).not.toContain('ERC20')
		expect(scriptTemplate).not.toContain('"abi":')
	})

	it('supplies the imported ERC20 ABI when a contract read omits it', () => {
		const { scriptTemplate } = project('readContract', { functionName: 'balanceOf' })
		expect(scriptTemplate).toContain("import { ERC20 } from '@tevm/contract'")
		expect(scriptTemplate).toContain('abi: ERC20.abi')
	})

	it('does not run the action parameter builder while preparing editable files', () => {
		const build = vi.fn()
		generateTemplates('getBlock', Object.freeze({ blockTag: 'safe' }), build)
		expect(build).not.toHaveBeenCalled()
	})
})

describe('generated project consistency', () => {
	it('configures the same endpoint as the editor instructions without forwarding it to the action', () => {
		const rpc = 'http://localhost:9123/rpc'
		const { scriptTemplate, readmeContent } = project('call', { rpc })
		expect(scriptTemplate).toContain(`fork: {transport: http("${rpc}")}`)
		expect(scriptTemplate).not.toContain('"rpc":')
		expect(readmeContent).toContain(rpc)
	})

	it('uses a public client for Viem calls and a memory client for local mutations', () => {
		const read = project('getStorageAt')
		const mutate = project('setStorageAt')
		expect(read.scriptTemplate).toContain('createPublicClient({')
		expect(read.readmeContent).toContain('Viem API')
		expect(mutate.scriptTemplate).toContain('createMemoryClient({')
		expect(mutate.readmeContent).toContain('TEVM API')
	})

	it('declares runtime packages imported by generated scripts in the project manifest', () => {
		for (const action of ['readContract', 'mine']) {
			const { packageJson, scriptTemplate } = project(action)
			const manifest = JSON.parse(packageJson)
			expect(manifest).toMatchObject({ private: true, type: 'module' })
			const imports = [...scriptTemplate.matchAll(/from '([^']+)'/g)]
			expect(imports.length).toBeGreaterThan(0)
			for (const [, specifier] of imports) expect(manifest.dependencies[specifier!]).toBeTruthy()
		}
	})

	it('registers the Solidity plugin for both script and test execution', () => {
		const { bunfigTemplate, pluginsTemplate, packageJson } = project('deploy')
		const preload = 'preload = ["./plugins.ts"]'
		const [runtime, tests] = bunfigTemplate.split('[test]')
		expect(runtime).toContain(preload)
		expect(tests).toContain(preload)
		expect(pluginsTemplate).toContain('plugin(bunPluginTevm({}))')
		expect(JSON.parse(packageJson).devDependencies['@tevm/bun-plugin']).toBeTruthy()
	})

	it('declares the types and editor plugins referenced by the generated TypeScript config', () => {
		const { tsconfigTemplate, packageJson } = project('call')
		const { compilerOptions } = JSON.parse(tsconfigTemplate)
		const { devDependencies } = JSON.parse(packageJson)
		expect(compilerOptions.types).toContain('bun-types')
		expect(compilerOptions.plugins).toContainEqual({ name: '@tevm/ts-plugin' })
		for (const name of ['bun-types', '@tevm/ts-plugin', 'typescript']) expect(devDependencies[name]).toBeTruthy()
	})
})
