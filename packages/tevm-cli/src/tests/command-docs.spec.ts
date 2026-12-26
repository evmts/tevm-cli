import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const docs = new URL('../../../../docs/pages/cli/', import.meta.url)
const pages = readdirSync(docs).filter((name) => name.endsWith('.mdx') && name !== 'index.mdx')
it.each(pages)('uses the checkout binary in the %s working example', (page) => {
	const source = readFileSync(new URL(page, docs), 'utf8')
	const example = source.split('## Working example')[1]?.split('## ')[0] ?? ''
	const bash = [...example.matchAll(/\x60{3}bash\n([\s\S]*?)\x60{3}/g)].map((match) => match[1]).join('\n')
	expect(bash).not.toContain('npm install --global @tevm/cli')
	expect(bash).not.toMatch(/^\s*tevm\s/m)
	const name = page.slice(0, -4)
	const commands = [...bash.matchAll(/^node "\$TEVM_CLI" (?:action )?([\w-]+)/gm)].map((match) => match[1])
	expect(commands).toContain(name)
})
