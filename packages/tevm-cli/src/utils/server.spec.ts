import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { initializeServer, parseAllowedOrigin } from './server.js'

const appOrigin = 'http://localhost:3000'
const otherOrigin = 'http://localhost:4000'
const stops: Array<() => Promise<void>> = []

async function startServer(allowOrigin?: string) {
	const { server } = await initializeServer({
		port: 0,
		host: '127.0.0.1',
		chainId: '900',
		forkBlockNumber: 'latest',
		loggingLevel: 'fatal',
		verbose: false,
		...(allowOrigin === undefined ? {} : { allowOrigin }),
	})
	stops.push(
		() =>
			new Promise((resolve) => {
				server.close(() => resolve())
				server.closeAllConnections()
			}),
	)
	return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

/** Ask permission the way a browser does before it posts JSON to another origin. */
const preflight = (url: string, origin: string) =>
	fetch(url, {
		method: 'OPTIONS',
		headers: {
			origin,
			'access-control-request-method': 'POST',
			'access-control-request-headers': 'content-type',
		},
	})

const post = (url: string, origin: string, body: unknown) =>
	fetch(url, {
		method: 'POST',
		headers: { origin, 'content-type': 'application/json' },
		body: JSON.stringify(body),
	})

const chainIdRequest = { jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }

/** The check a browser applies before it lets a page read a response. */
function pageCanRead(response: Response, origin: string) {
	const allowed = response.headers.get('access-control-allow-origin')
	return allowed === '*' || allowed === origin
}

/** The checks a browser applies to a preflight before it sends a JSON POST. */
function browserWouldPost(response: Response, origin: string) {
	const list = (name: string) => (response.headers.get(name) ?? '').toLowerCase().split(/\s*,\s*/)
	return (
		response.ok &&
		pageCanRead(response, origin) &&
		list('access-control-allow-methods').includes('post') &&
		list('access-control-allow-headers').includes('content-type')
	)
}

afterEach(async () => {
	await Promise.all(stops.splice(0).map((stop) => stop()))
})

describe('JSON-RPC server cross-origin access', () => {
	it('stays closed to browser pages unless an origin is allowed', async () => {
		const url = await startServer()
		const check = await preflight(url, appOrigin)
		expect(check.status).toBe(405)
		expect(check.headers.get('allow')).toBe('POST')
		expect(browserWouldPost(check, appOrigin)).toBe(false)

		const response = await post(url, appOrigin, chainIdRequest)
		expect(response.status).toBe(200)
		expect([...response.headers.keys()].filter((name) => name.startsWith('access-control'))).toEqual([])
	})

	it('lets the allowed origin call the server and read results', async () => {
		const url = await startServer(appOrigin)
		expect(browserWouldPost(await preflight(url, appOrigin), appOrigin)).toBe(true)

		const response = await post(url, appOrigin, chainIdRequest)
		expect(pageCanRead(response, appOrigin)).toBe(true)
		expect(await response.json()).toMatchObject({ id: 1, result: '0x384' })
	})

	it('lets the allowed origin read JSON-RPC and parse errors', async () => {
		const url = await startServer(appOrigin)
		const unknownMethod = await post(url, appOrigin, { ...chainIdRequest, method: 'eth_nope' })
		expect(pageCanRead(unknownMethod, appOrigin)).toBe(true)
		expect(await unknownMethod.json()).toMatchObject({ error: { code: -32601 } })

		const malformed = await fetch(url, { method: 'POST', headers: { origin: appOrigin }, body: '{' })
		expect(pageCanRead(malformed, appOrigin)).toBe(true)
		expect(await malformed.json()).toMatchObject({ error: { code: -32700 } })
	})

	it('keeps every other origin from reading replies', async () => {
		const url = await startServer(appOrigin)
		expect(browserWouldPost(await preflight(url, otherOrigin), otherOrigin)).toBe(false)
		expect(pageCanRead(await post(url, otherOrigin, chainIdRequest), otherOrigin)).toBe(false)
	})

	it('allows any origin with *', async () => {
		const url = await startServer('*')
		for (const origin of [appOrigin, otherOrigin]) {
			expect(browserWouldPost(await preflight(url, origin), origin)).toBe(true)
			expect(pageCanRead(await post(url, origin, chainIdRequest), origin)).toBe(true)
		}
	})

	it('refuses to start with a value that is not an origin', async () => {
		await expect(startServer('localhost:3000')).rejects.toThrow('Invalid --allow-origin "localhost:3000"')
	})

	it('still rejects methods other than POST and OPTIONS', async () => {
		const url = await startServer('*')
		expect((await fetch(url)).status).toBe(405)
	})
})

describe('parseAllowedOrigin', () => {
	it.each([
		['*', '*'],
		['http://localhost:3000', 'http://localhost:3000'],
		['http://localhost:3000/', 'http://localhost:3000'],
		['HTTPS://App.Example:443', 'https://app.example'],
		['http://[::1]:5173', 'http://[::1]:5173'],
		['http://127.0.0.1:3000', 'http://127.0.0.1:3000'],
		['http://my_app.local-dev.example', 'http://my_app.local-dev.example'],
		['https://münchen.example', 'https://xn--mnchen-3ya.example'],
	])('reduces %s to the origin a browser sends', (value, expected) => {
		expect(parseAllowedOrigin(value)).toBe(expected)
	})

	it.each([
		'',
		'localhost:3000',
		'null',
		'http://localhost:3000/app',
		'http://localhost:3000?x=1',
		'http://user@localhost:3000',
		'http://localhost:3000,http://localhost:4000',
		'http://a.example,b.example',
		'http://*.example.com',
		'http://*',
		'http://.example.com',
		'http://a.example;b.example',
		'http://$ORIGIN',
		'http://localhost:3000\r\nx-injected: 1',
		'file:///index.html',
	])('rejects %j', (value) => {
		expect(() => parseAllowedOrigin(value)).toThrow(/^Invalid --allow-origin/)
	})
})
