import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('./check-release-links.sh', import.meta.url))

function fixture(t) {
	const cwd = mkdtempSync(join(tmpdir(), 'release check '))
	t.after(() => rmSync(cwd, { recursive: true, force: true }))
	mkdirSync(join(cwd, 'docs/nested'), { recursive: true })
	mkdirSync(join(cwd, '.github/workflows'), { recursive: true })
	const write = (name, contents) => writeFileSync(join(cwd, name), contents)
	const release = (contents) => write('.github/workflows/release.yml', contents)
	release('id-token: write')
	write('README.md', 'utilsXtevmYsh')
	const check = () => {
		const result = spawnSync('sh', [script], { cwd, encoding: 'utf8' })
		assert.ifError(result.error)
		assert.equal(result.signal, null)
		return result
	}
	return { cwd, write, release, check }
}

test('accepts a clean scan and rejects literal stale links in nested docs and the README', (t) => {
	const { write, check } = fixture(t)
	assert.equal(check().status, 0)
	for (const file of ['docs/nested/guide.mdx', 'README.md']) {
		write(file, 'https://utils.tevm.sh/')
		const stale = check()
		assert.equal(stale.status, 1)
		assert.ok(stale.stdout.includes(file))
		write(file, 'updated')
	}
})

test('missing scan inputs fail even when the remaining files are clean', (t) => {
	const { cwd, check } = fixture(t)
	for (const file of ['docs', 'README.md']) {
		const source = join(cwd, file)
		renameSync(source, `${source}.away`)
		const result = check()
		assert.ok(result.status > 1, result.stderr)
		assert.ok(result.stderr.includes(file))
		renameSync(`${source}.away`, source)
	}
})

test('requires OIDC and rejects registry and token overrides', (t) => {
	const { release, check } = fixture(t)
	for (const contents of ['', 'other', 'id-token: write\nregistry-url: example', 'id-token: write\nNPM_TOKEN']) {
		release(contents)
		assert.equal(check().status, 1)
	}
})
