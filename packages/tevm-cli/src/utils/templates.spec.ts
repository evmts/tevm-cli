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
