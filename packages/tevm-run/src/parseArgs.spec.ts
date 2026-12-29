import { describe, expect, it } from 'bun:test'
import { parseArgs } from './parseArgs.js'

describe(parseArgs.name, () => {
	it('returns the script path as the first positional', () => {
		expect(parseArgs(['bunx', 'tevm-run', './example/example.ts'])).toEqual({
			values: {},
			positionals: ['./example/example.ts'],
		})
	})

	it('strips everything up to an absolute tevm-run.js entry point', () => {
		expect(parseArgs(['/usr/bin/bun', '/pkg/src/tevm-run.js', './s.ts', 'a']).positionals).toEqual(['./s.ts', 'a'])
	})

	it('forwards flags after the script path verbatim', () => {
		expect(
			parseArgs(['bun', '/usr/local/bin/tevm-run', './s.ts', '--network', 'optimism', '-v', '--', 'x']).positionals,
		).toEqual(['./s.ts', '--network', 'optimism', '-v', '--', 'x'])
	})

	it('drops a leading -- before the script path', () => {
		expect(parseArgs(['bun', 'tevm-run', '--', './s.ts', '--flag']).positionals).toEqual(['./s.ts', '--flag'])
	})

	it('strips runtime and entry like process.argv when no tevm-run entry is present', () => {
		expect(parseArgs(['bun', './bin.js', './s.ts']).positionals).toEqual(['./s.ts'])
	})

	it('does not treat a path that merely ends in tevm-run as the entry point', () => {
		expect(parseArgs(['bun', 'tevm-run', './my-tevm-run']).positionals).toEqual(['./my-tevm-run'])
	})

	it('rejects a flag in the script position', () => {
		expect(() => parseArgs(['bun', 'tevm-run', '--watch', './s.ts'])).toThrow(TypeError)
	})

	it('rejects empty paths without promoting a later argument to the script', () => {
		expect(() => parseArgs(['tevm-run', '', 'later.ts'])).toThrow('No script path provided.')
		expect(() => parseArgs(['bun', 'tevm-run', '--', '', 'later.ts'])).toThrow('No script path provided.')
		expect(parseArgs(['tevm-run', ' ', '']).positionals).toEqual([' ', ''])
	})

	it('throws if no script path is provided', () => {
		expect(() => parseArgs(['bunx', 'tevm-run'])).toThrow('No script path provided.')
		expect(() => parseArgs(['bunx', 'tevm-run', '--'])).toThrow('No script path provided.')
	})
})

describe('embedded and bare runners', () => {
	it.each(['tevm-run', 'tevm-run.js', '/bin/tevm-run', 'C:\\tools\\tevm-run.js'])(
		'keeps %s as script data in a wrapper',
		(token) => {
			const raw = ['bun', 'wrapper.ts', './s.ts', 'a', token, 'b', '--', token]
			expect(parseArgs(raw).positionals).toEqual(raw.slice(2))
		},
	)
	it('keeps a script whose basename matches the runner', () => {
		expect(parseArgs(['bun', 'wrapper.ts', './tevm-run.js', 'arg']).positionals).toEqual(['./tevm-run.js', 'arg'])
	})
	it('does not skip a flag error to reach a later runner name', () => {
		expect(() => parseArgs(['bun', 'wrapper.ts', '--unknown', 'tevm-run', 'script.ts'])).toThrow(TypeError)
	})
	it('removes only the separator before the script', () => {
		expect(parseArgs(['bun', 'wrapper.ts', '--', '-file', '--', 'tevm-run']).positionals).toEqual([
			'-file',
			'--',
			'tevm-run',
		])
	})
	it.each(['tevm-run', '/bin/tevm-run.js', 'C:\\bin\\tevm-run'])('allows a bare %s invocation', (bin) => {
		expect(parseArgs([bin, './demo.ts', 'tevm-run']).positionals).toEqual(['./demo.ts', 'tevm-run'])
		expect(() => parseArgs([bin, '-file.ts'])).toThrow(TypeError)
		expect(parseArgs([bin, '--', '-file.ts', '--']).positionals).toEqual(['-file.ts', '--'])
	})
})

describe('runner argument ownership', () => {
	it('does not mistake a runtime whose basename only ends in tevm-run for a bare runner', () => {
		expect(parseArgs(['/usr/bin/my-tevm-run', 'wrapper.ts', 'main.ts']).positionals).toEqual(['main.ts'])
	})

	it('requires the entry basename to match even if its parent directory is named tevm-run', () => {
		expect(parseArgs(['/opt/tevm-run/bun', 'entry.ts', 'task.ts']).positionals).toEqual(['task.ts'])
	})

	it('preserves an explicit stdin script when no separator is present', () => {
		expect(parseArgs(['tevm-run', '-', '--json'])).toEqual({ values: {}, positionals: ['-', '--json'] })
	})

	it('treats a second separator as a literal script name', () => {
		expect(parseArgs(['tevm-run', '--', '--', '--', 'payload']).positionals).toEqual(['--', '--', 'payload'])
	})

	it('isolates mutable parse results from argv and other parses', () => {
		const argv = ['bun', 'runner.js', 'task.ts', 'one']
		const first = parseArgs(argv)
		first.positionals.splice(0, 2)
		expect(parseArgs(argv).positionals).toEqual(['task.ts', 'one'])
		expect(argv).toEqual(['bun', 'runner.js', 'task.ts', 'one'])
	})

	it('does not consume script-owned config and install options', () => {
		const script = ['script.ts', '--config=local.toml', '--install=disable', '--config', 'other.toml']
		expect(parseArgs(['tevm-run', ...script])).toEqual({ values: {}, positionals: script })
	})

	it('does not split or drop explicitly empty arguments', () => {
		const script = ['task.ts', '', '  ', 'a=b=c', '', '🌐']
		expect(parseArgs(['bun', 'wrapper.ts', ...script]).positionals).toEqual(script)
	})
})
