import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Text } from 'ink'
import { cleanup, render } from 'ink-testing-library'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAction } from './useAction.js'

vi.mock('../utils/clients.js', () => ({
	isViemAction: () => true,
	loadViemClient: async () => ({}),
}))

type Action = () => Promise<unknown>

function Probe({ executeAction, json }: { executeAction: Action; json: boolean }) {
	const { formattedError, formattedResult, isActionLoading } = useAction({
		actionName: 'getEnsAddress',
		options: { run: true, json },
		defaultValues: {},
		optionDescriptions: {},
		createParams: () => ({}),
		executeAction,
	})
	return <Text>{formattedResult ?? formattedError ?? (isActionLoading ? 'pending' : 'missing')}</Text>
}

function renderAction(executeAction: Action, json = true) {
	vi.stubEnv('TEVM_SESSION', '')
	vi.stubEnv('TEVM_JSON', 'false')
	return render(
		<QueryClientProvider client={new QueryClient()}>
			<Probe executeAction={executeAction} json={json} />
		</QueryClientProvider>,
	)
}

afterEach(() => {
	cleanup()
	vi.unstubAllEnvs()
})

describe('action output', () => {
	it.each([
		{ value: null, expected: null },
		{ value: 0n, expected: '0' },
		{ value: false, expected: false },
		{ value: '', expected: '' },
		{ value: undefined, expected: {} },
	])('waits for completion and emits JSON for $value', async ({ value, expected }) => {
		const { promise, resolve } = Promise.withResolvers<unknown>()
		const { lastFrame } = renderAction(() => promise)
		await vi.waitFor(() => expect(lastFrame()).toBe('pending'))
		resolve(value)
		await vi.waitFor(() => {
			expect(JSON.parse(lastFrame()!)).toEqual({ ok: true, command: 'get-ens-address', result: expected })
		})
	})

	it('prints null for a missing record in human output', async () => {
		const { lastFrame } = renderAction(async () => null, false)
		await vi.waitFor(() => expect(lastFrame()).toBe('null'))
	})

	it('reports a rejected action as a failure', async () => {
		const { lastFrame } = renderAction(async () => {
			throw new Error('lookup failed')
		})
		await vi.waitFor(() => {
			expect(JSON.parse(lastFrame()!)).toEqual({
				ok: false,
				command: 'get-ens-address',
				error: { message: 'lookup failed' },
			})
		})
	})
})
