import { describe, expect, it } from 'vitest'
import { generateTemplates } from './templates.js'

describe('editor script literals', () => {
	it.each(['readContract', 'tevmCall'])('preserves quotes and whitespace for %s', (action) => {
		const rpc = "http://localhost/o'brien"
		const value = 'two "words"\nnew line'
		const { scriptTemplate } = generateTemplates(action, { rpc, args: value, label: value }, () => ({}))
		expect(scriptTemplate).toContain(`http(${JSON.stringify(rpc)})`)
		expect(scriptTemplate).toContain(`"args": ${JSON.stringify(value)}`)
		expect(scriptTemplate).toContain(`"label": ${JSON.stringify(value)}`)
	})
})

describe('editor client dispatch', () => {
	const script = (name: string, options: Record<string, unknown> = {}) =>
		generateTemplates(name, options, () => ({})).scriptTemplate
	it.each([
		['get-account', 'tevmGetAccount'],
		['set-account', 'tevmSetAccount'],
		['dump-state', 'tevmDumpState'],
		['load-state', 'tevmLoadState'],
		['call', 'tevmCall'],
		['deploy', 'tevmDeploy'],
		['mine', 'tevmMine'],
		['contract', 'tevmContract'],
		['setNonce', 'setNonce'],
		['getChainId', 'getChainId'],
		['readContract', 'readContract'],
	])('renders %s using the client method %s', (name, method) => {
		expect(script(name)).toContain(`client.${method}({`)
	})
	it('keeps full precision for balance and nonce', () => {
		const text = script('set-account', { balance: '9007199254740993', nonce: '0' })
		expect(text).toContain('"balance": BigInt("9007199254740993")')
		expect(text).toContain('"nonce": BigInt("0")')
	})
	it.each(['state', 'stateDiff'])('retains %s as a record', (key) => {
		const data = { '0x00': '0x0f' }
		expect(script('set-account', { [key]: data })).toContain(`"${key}": ${JSON.stringify(data)}`)
		expect(script('set-account', { [key]: JSON.stringify(data) })).toContain(
			`"${key}": JSON.parse(${JSON.stringify(JSON.stringify(data))})`,
		)
	})
	it('prefers inline state and leaves the file alone', () => {
		const text = script('load-state', { stateJson: '{}', stateFile: 'unused.json' })
		expect(text).toContain('state: JSON.parse("{}")')
		expect(text).not.toContain('unused.json')
	})
	it('resolves a state file before the editor changes directories', () => {
		const text = script('load-state', { stateFile: 'snapshot file.json' })
		expect(text).toContain('state: JSON.parse(readFileSync(')
		expect(text).toContain(JSON.stringify(process.cwd()).slice(1, -1))
		expect(text).toContain('snapshot file.json')
	})
	it('keeps CLI output settings out of the dump method', () => {
		const text = script('dump-state', {
			blockTag: 'latest',
			outputFile: 'snapshot.json',
			session: 'demo',
			json: true,
			run: true,
		})
		expect(text).toContain('"blockTag": "latest"')
		expect(text).not.toMatch(/snapshot.json|"session"|"json"|"run"/)
	})
})
