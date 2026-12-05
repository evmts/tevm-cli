import { expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { configPath, pluginsPath, resolveConfigPath } from './configPath.js'

test('should return config path', () => {
	expect(configPath).toBe(join(__dirname, '..', 'bunfig.toml'))
})

test('should point pluginsPath at the packaged plugins.js', () => {
	expect(pluginsPath).toBe(join(__dirname, '..', 'plugins.js'))
	expect(isAbsolute(pluginsPath)).toBe(true)
	expect(existsSync(pluginsPath)).toBe(true)
})

test('resolveConfigPath writes and caches a bunfig with an absolute preload path', () => {
	const first = resolveConfigPath()
	const second = resolveConfigPath()

	expect(second).toBe(first)
	expect(isAbsolute(first)).toBe(true)
	expect(existsSync(first)).toBe(true)

	const contents = readFileSync(first, 'utf8')
	expect(contents).toContain(`preload = [${JSON.stringify(pluginsPath)}]`)
	expect(contents).toContain('auto = "fallback"')
})
