import { useQuery } from '@tanstack/react-query'
import { cleanup, render } from 'ink-testing-library'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAction } from './useAction.js'

// Observe query selection without opening an editor, installing packages or
// contacting a node. No query function should run in this test.
vi.mock('@tanstack/react-query', () => ({ useQuery: vi.fn(() => ({})) }))

function Probe({ run }: { run: boolean }) {
	useAction({
		actionName: 'getChainId',
		options: { run },
		defaultValues: {},
		optionDescriptions: {},
		createParams: () => ({}),
		executeAction: async () => 1,
	})
	return null
}

afterEach(() => {
	cleanup()
	vi.unstubAllEnvs()
	vi.clearAllMocks()
})

describe('direct execution selection', () => {
	it.each([
		{ run: false, env: 'true', json: 'false', direct: true },
		{ run: true, env: 'false', json: 'false', direct: true },
		{ run: false, env: 'false', json: 'true', direct: true },
		{ run: false, env: 'false', json: 'false', direct: false },
		{ run: false, env: '', json: 'false', direct: false },
		{ run: false, env: '1', json: 'false', direct: false },
	])('selects direct=$direct for flag=$run TEVM_RUN=$env TEVM_JSON=$json', async ({ run, env, json, direct }) => {
		vi.stubEnv('TEVM_RUN', env)
		vi.stubEnv('TEVM_JSON', json)
		render(<Probe run={run} />)
		await vi.waitFor(() => expect(useQuery).toHaveBeenCalled())
		const calls = vi.mocked(useQuery).mock.calls.map(([query]) => [query.queryKey[0], query.enabled])
		expect(calls).toContainEqual(['getChainId', direct])
		expect(calls).toContainEqual(['interactive-editor-getChainId', !direct])
	})
})
