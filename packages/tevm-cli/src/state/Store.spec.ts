import { afterEach, describe, expect, it } from 'vitest'
import { useStore } from './Store.js'

const state = useStore.getState

afterEach(() => {
	useStore.setState(useStore.getInitialState(), true)
})

describe('interactive project creation', () => {
	it('keeps the draft name separate from the committed selection', () => {
		state().setInput({ input: 'nameInput', value: 'draft' })
		expect(state()).toMatchObject({ nameInput: 'draft', name: '', currentStep: 0 })
	})

	it('bounds back navigation at the first prompt', () => {
		state().goToPreviousStep({})
		expect(state().currentStep).toBe(0)
	})

	it('keeps prior selections when returning to revise a later answer', () => {
		state().selectAndContinue({ name: 'name', value: 'example' })
		state().selectAndContinue({ name: 'framework', value: 'foundry' })
		state().goToPreviousStep({})
		expect(state()).toMatchObject({ name: 'example', framework: 'foundry', currentStep: 1 })
		state().selectAndContinue({ name: 'framework', value: 'hardhat' })
		expect(state()).toMatchObject({ name: 'example', framework: 'hardhat', currentStep: 2 })
	})

	it('allows a boolean opt-out to be reversed without affecting the other setup choices', () => {
		state().selectAndContinue({ name: 'noGit', value: true })
		state().selectAndContinue({ name: 'noInstall', value: true })
		state().goToPreviousStep({})
		state().selectAndContinue({ name: 'noInstall', value: false })
		expect(state()).toMatchObject({ noGit: true, noInstall: false, currentPage: 'interactive' })
	})

	it('publishes the final selection and the creating page in one update', () => {
		const pages: string[] = []
		const stop = useStore.subscribe(({ currentPage, packageManager }) => {
			pages.push(`${currentPage}:${packageManager}`)
		})
		try {
			state().selectAndContinue({ name: 'packageManager', value: 'pnpm', nextPage: true })
			expect(pages).toEqual(['creating:pnpm'])
		} finally {
			stop()
		}
	})
})
