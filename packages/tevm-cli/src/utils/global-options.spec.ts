import { afterEach, describe, expect, it } from 'vitest'
import { formatGlobalOptionsError, normalizeGlobalOptions, shouldRunDirectly } from './global-options.js'

const originalJson = process.env['TEVM_JSON']
const originalSession = process.env['TEVM_SESSION']

afterEach(() => {
	if (originalJson === undefined) delete process.env['TEVM_JSON']
	else process.env['TEVM_JSON'] = originalJson
	if (originalSession === undefined) delete process.env['TEVM_SESSION']
	else process.env['TEVM_SESSION'] = originalSession
})

describe('global CLI options', () => {
	it('extracts json and session flags from any command position', () => {
		const result = normalizeGlobalOptions([
			'node',
			'tevm',
			'set-account',
			'--json',
			'--session=demo',
			'--address',
			'0x01',
		])
		expect(result).toEqual({
			argv: ['node', 'tevm', 'set-account', '--address', '0x01'],
			json: true,
			session: 'demo',
		})
		expect(process.env['TEVM_JSON']).toBe('true')
		expect(process.env['TEVM_SESSION']).toBe('demo')
	})

	it('requires a session name', () => {
		expect(() => normalizeGlobalOptions(['node', 'tevm', 'call', '--session'])).toThrow('--session requires a name')
		expect(() => normalizeGlobalOptions(['node', 'tevm', 'call', '--session='])).toThrow('--session requires a name')
	})

	it('runs JSON actions directly without an editor', () => {
		expect(shouldRunDirectly({ json: true, run: false })).toBe(true)
		expect(shouldRunDirectly({ json: false, run: true })).toBe(true)
		expect(shouldRunDirectly({ json: false, run: false })).toBe(false)
	})

	it('formats global-option errors as one stderr line by default', () => {
		delete process.env['TEVM_JSON']
		expect(
			formatGlobalOptionsError(['node', 'tevm', 'call', '--session'], new Error('--session requires a name')),
		).toEqual({ stream: 'stderr', text: 'error: --session requires a name\n' })
	})

	it('formats global-option errors as a JSON failure envelope under --json', () => {
		delete process.env['TEVM_JSON']
		const { stream, text } = formatGlobalOptionsError(
			['node', 'tevm', '--json', 'get-chain-id', '--session'],
			new Error('--session requires a name'),
		)
		expect(stream).toBe('stdout')
		expect(JSON.parse(text)).toEqual({
			ok: false,
			command: 'get-chain-id',
			error: { message: '--session requires a name' },
		})
		process.env['TEVM_JSON'] = 'true'
		expect(formatGlobalOptionsError(['node', 'tevm', 'call'], new Error('x')).stream).toBe('stdout')
		expect(formatGlobalOptionsError(['node', 'tevm', 'call', '--no-json'], new Error('x')).stream).toBe('stderr')
	})
})

describe('environment and option precedence', () => {
	it('retains environment defaults when no global arguments are passed', () => {
		process.env['TEVM_JSON'] = 'true'
		process.env['TEVM_SESSION'] = 'inherited'
		expect(normalizeGlobalOptions(['node', 'tevm', 'call'])).toEqual({
			json: true,
			session: 'inherited',
			argv: ['node', 'tevm', 'call'],
		})
	})

	it('lets the last session override replace both the inherited and earlier inline selection', () => {
		process.env['TEVM_SESSION'] = 'old'
		const result = normalizeGlobalOptions(['node', 'tevm', '--session=first', 'call', '--session', 'last'])
		expect(result.session).toBe('last')
		expect(process.env['TEVM_SESSION']).toBe('last')
		expect(result.argv).toEqual(['node', 'tevm', 'call'])
	})

	it('does not commit partial environment changes when a later session argument is invalid', () => {
		process.env['TEVM_JSON'] = 'false'
		process.env['TEVM_SESSION'] = 'saved'
		expect(() => normalizeGlobalOptions(['node', 'tevm', '--json', '--session=new', '--session='])).toThrow()
		expect(process.env['TEVM_JSON']).toBe('false')
		expect(process.env['TEVM_SESSION']).toBe('saved')
	})

	it('ignores truthy strings when deciding whether to bypass the editor', () => {
		expect(shouldRunDirectly({ run: 'true', json: 'false' })).toBe(false)
	})

	it.each([
		{ env: 'false', args: ['--json', '--session', 'demo', 'call', '--session'], command: 'call' },
		{ env: 'true', args: ['--session', 'demo', '--session=other', 'call', '--session='], command: 'call' },
		{ env: 'true', args: ['--session', 'demo', '--session'], command: 'tevm' },
	])('skips session names in JSON errors for $args', ({ env, args, command }) => {
		process.env['TEVM_JSON'] = env
		const argv = ['node', 'tevm', ...args]
		const message = '--session requires a name'
		expect(() => normalizeGlobalOptions(argv)).toThrow(message)
		const result = formatGlobalOptionsError(argv, new Error(message))
		expect(result.stream).toBe('stdout')
		expect(JSON.parse(result.text)).toEqual({ ok: false, command, error: { message } })
	})

	it('identifies the root command when a global error happens without a subcommand', () => {
		const result = formatGlobalOptionsError(['node', 'tevm', '--session=', '--json'], 'missing')
		expect(result.stream).toBe('stdout')
		expect(JSON.parse(result.text)).toEqual({ ok: false, command: 'tevm', error: { message: 'missing' } })
	})

	it('keeps lookalike command options and positional empty strings intact', () => {
		const argv = ['node', 'tevm', 'call', '--json-file', '', '--session-id', 'demo']
		expect(normalizeGlobalOptions(argv).argv).toEqual(argv)
	})
})
