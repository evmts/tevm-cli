import { type ChildProcess, spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// JSON-RPC 2.0 behaviour of the built `tevm serve` binary, as seen by a wallet or a library on the other end of
// the socket. Expected ids and error codes come from the JSON-RPC 2.0 specification. Fully offline.

const cliPath = fileURLToPath(new URL('../../dist/cli.js', import.meta.url))
const chainId = '0x384'

let child: ChildProcess
let url: string

async function freePort() {
	const probe = createServer()
	await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
	const { port } = probe.address() as { port: number }
	await new Promise((resolve) => probe.close(resolve))
	return port
}

async function post(body: unknown) {
	const response = await fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: typeof body === 'string' ? body : JSON.stringify(body),
		signal: AbortSignal.timeout(20_000),
	})
	const text = await response.text()
	return { status: response.status, text, json: text ? JSON.parse(text) : undefined }
}

const request = (id: string | number, method: string, params: unknown[] = []) => ({
	jsonrpc: '2.0',
	id,
	method,
	params,
})
const notification = (method: string, params: unknown[] = []) => ({ jsonrpc: '2.0', method, params })

async function balanceOf(address: string) {
	return (await post(request(1, 'eth_getBalance', [address, 'latest']))).json.result
}

describe('tevm serve JSON-RPC protocol', { timeout: 30_000 }, () => {
	beforeAll(async () => {
		const port = await freePort()
		url = `http://127.0.0.1:${port}`
		const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('TEVM_')))
		child = spawn(
			process.execPath,
			[cliPath, 'serve', '--host', '127.0.0.1', '--port', String(port), '--chain-id', '900', '--json'],
			{ env, stdio: ['ignore', 'pipe', 'pipe'] },
		)
		// The success envelope is the documented signal that the server is ready for requests.
		await new Promise<void>((resolve, reject) => {
			let stdout = ''
			let stderr = ''
			child.stderr?.on('data', (chunk) => {
				stderr += chunk
			})
			child.stdout?.on('data', (chunk) => {
				stdout += chunk
				try {
					const envelope = JSON.parse(stdout)
					if (envelope.ok) resolve()
					else reject(new Error(stdout))
				} catch {
					// The envelope has not been fully written yet.
				}
			})
			child.once('error', reject)
			child.once('exit', (code) => reject(new Error(`tevm serve exited with ${code}: ${stdout}${stderr}`)))
		})
	}, 60_000)

	afterAll(async () => {
		if (!child || child.exitCode !== null) return
		const exited = new Promise((resolve) => child.once('exit', resolve))
		child.kill('SIGKILL')
		await exited
	})

	const invalid = { jsonrpc: '2.0', id: null, error: { code: -32600 } }

	it('reports an invalid batch entry in place without failing its siblings', async () => {
		const { status, json } = await post([
			request('a', 'eth_chainId'),
			{ jsonrpc: '2.0', id: 5 },
			request('b', 'eth_chainId'),
		])
		expect(status).toBe(200)
		expect(json).toHaveLength(3)
		expect(json[0]).toMatchObject({ id: 'a', result: chainId })
		expect(json[1]).toMatchObject(invalid)
		expect(json[2]).toMatchObject({ id: 'b', result: chainId })
	})

	it('returns one error per entry when every batch entry is invalid', async () => {
		const { status, json } = await post([1, null, 'x', []])
		expect(status).toBe(200)
		expect(json).toHaveLength(4)
		for (const item of json) expect(item).toMatchObject(invalid)
	})

	it('returns an array for a batch of one', async () => {
		const valid = (await post([request(1, 'eth_chainId')])).json
		expect(valid).toHaveLength(1)
		expect(valid[0]).toMatchObject({ id: 1, result: chainId })

		const rejected = (await post([1])).json
		expect(rejected).toHaveLength(1)
		expect(rejected[0]).toMatchObject(invalid)
	})

	it('executes a state change batched with an invalid entry', async () => {
		const address = '0x00000000000000000000000000000000000000b1'
		const { json } = await post([{}, request(1, 'anvil_setBalance', [address, '0x2a'])])
		expect(json).toHaveLength(2)
		expect(json[0]).toMatchObject(invalid)
		expect(json[1]).toMatchObject({ id: 1 })
		expect(json[1]).toHaveProperty('result')
		expect(await balanceOf(address)).toBe('0x2a')
	})

	it('answers only the invalid entry when it is batched with a notification', async () => {
		const address = '0x00000000000000000000000000000000000000b2'
		const { status, json } = await post([notification('anvil_setBalance', [address, '0x2b']), 42])
		expect(status).toBe(200)
		expect(json).toHaveLength(1)
		expect(json[0]).toMatchObject(invalid)
		expect(await balanceOf(address)).toBe('0x2b')
	})

	it('treats an explicit null id as a request', async () => {
		const call = { jsonrpc: '2.0', id: null, method: 'eth_chainId' }
		const single = await post(call)
		expect(single.status).toBe(200)
		expect(single.json).toMatchObject({ id: null, result: chainId })

		const batch = await post([call])
		expect(batch.json).toHaveLength(1)
		expect(batch.json[0]).toMatchObject({ id: null, result: chainId })
	})

	it('rejects non-scalar and boolean ids without executing the call', async () => {
		const address = '0x00000000000000000000000000000000000000b3'
		for (const id of [{}, [], true]) {
			const { status, json } = await post({ ...notification('anvil_setBalance', [address, '0x1']), id })
			expect(status).toBe(400)
			expect(json).toMatchObject(invalid)
		}
		expect(await balanceOf(address)).toBe('0x0')
	})

	it('rejects primitive params even when the id is missing', async () => {
		for (const params of ['x', 1, false]) {
			const { status, json } = await post({ jsonrpc: '2.0', method: 'eth_chainId', params })
			expect(status).toBe(400)
			expect(json).toMatchObject(invalid)
		}
	})

	it('rejects a wrong version but still accepts an omitted one', async () => {
		const wrong = await post({ ...request(1, 'eth_chainId'), jsonrpc: '1.0' })
		expect(wrong.status).toBe(400)
		expect(wrong.json).toMatchObject(invalid)

		const omitted = await post({ id: 1, method: 'eth_chainId' })
		expect(omitted.status).toBe(200)
		expect(omitted.json).toMatchObject({ id: 1, result: chainId })
	})

	it('keeps a failing batched notification silent', async () => {
		const { status, json } = await post([notification('tevm_noSuchMethod'), request('', 'eth_chainId')])
		expect(status).toBe(200)
		expect(json).toHaveLength(1)
		// An empty string is a valid id.
		expect(json[0]).toMatchObject({ id: '', result: chainId })
	})

	it('answers a batch in order with one response per id and none for notifications', async () => {
		const { status, json } = await post([
			request('first', 'eth_chainId'),
			notification('eth_chainId'),
			request(2, 'tevm_noSuchMethod'),
			// 0 is a valid id. Treating it as missing would leave the caller waiting forever.
			request(0, 'eth_chainId'),
		])
		expect(status).toBe(200)
		expect(json).toHaveLength(3)
		expect(json[0]).toMatchObject({ jsonrpc: '2.0', id: 'first', result: chainId })
		expect(json[1]).toMatchObject({ jsonrpc: '2.0', id: 2, error: { code: -32601 } })
		expect(json[1]).not.toHaveProperty('result')
		expect(json[2]).toMatchObject({ jsonrpc: '2.0', id: 0, result: chainId })
		expect(json[2]).not.toHaveProperty('error')
	})

	it('executes notifications but sends no response body', async () => {
		const single = '0x00000000000000000000000000000000000000a1'
		const batched = '0x00000000000000000000000000000000000000a2'
		expect(await balanceOf(single)).toBe('0x0')
		expect(await balanceOf(batched)).toBe('0x0')

		expect(await post(notification('anvil_setBalance', [single, '0x2a']))).toMatchObject({ status: 204, text: '' })
		expect(await post([notification('anvil_setBalance', [batched, '0x2b'])])).toMatchObject({ status: 204, text: '' })
		// A failing notification is silent too.
		expect(await post(notification('tevm_noSuchMethod'))).toMatchObject({ status: 204, text: '' })

		expect(await balanceOf(single)).toBe('0x2a')
		expect(await balanceOf(batched)).toBe('0x2b')
	})

	it('reports a failed call against its own id', async () => {
		const unknown = (await post(request('unknown', 'tevm_noSuchMethod'))).json
		expect(unknown).toMatchObject({ jsonrpc: '2.0', id: 'unknown', error: { code: -32601 } })
		expect(unknown.error.message).toContain('tevm_noSuchMethod')

		const invalid = (await post(request(7, 'eth_call', [{ to: 'not-an-address' }, 'latest']))).json
		expect(invalid).toMatchObject({ jsonrpc: '2.0', id: 7, error: { code: -32602 } })
		expect(invalid).not.toHaveProperty('result')
	})

	it.each([
		['truncated JSON', '{"jsonrpc":"2.0","id":1,', -32700],
		['an empty body', '', -32700],
		['an empty batch', '[]', -32600],
		['a null request', 'null', -32600],
		['a scalar request', '42', -32600],
		['a request without a method', '{"jsonrpc":"2.0","id":1}', -32600],
		['a non-string method', '{"jsonrpc":"2.0","id":1,"method":1}', -32600],
	])('rejects %s with a null id and keeps serving', async (_, body, code) => {
		expect((await post(body)).json).toMatchObject({ jsonrpc: '2.0', id: null, error: { code } })
		expect((await post(request(1, 'eth_chainId'))).json).toMatchObject({ id: 1, result: chainId })
	})

	it('only accepts POST', async () => {
		const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
		expect(response.status).toBe(405)
		expect(response.headers.get('allow')).toBe('POST')
		expect(await response.text()).toBe('')
	})

	it('refuses to execute a body over 1 MiB but accepts one under it', async () => {
		const address = '0x00000000000000000000000000000000000000a3'
		const padded = (value: string, bytes: number) =>
			JSON.stringify({ ...request(1, 'anvil_setBalance', [address, value]), padding: 'x'.repeat(bytes) })

		expect((await post(padded('0x1', 1024 * 1024 - 1024))).json).not.toHaveProperty('error')
		expect(await balanceOf(address)).toBe('0x1')

		// The server may answer with an error or drop the connection. Either way the call must not run.
		const rejected = await post(padded('0x2', 1024 * 1024)).then(
			({ json }) => 'error' in json,
			() => true,
		)
		expect(rejected).toBe(true)
		expect(await balanceOf(address)).toBe('0x1')
	})
})

describe('tevm serve output streams', { timeout: 60_000 }, () => {
	it.each(['flag', 'environment'])('keeps debug and verbose logs off JSON stdout via %s', async (mode) => {
		const port = await freePort()
		const args = [
			cliPath,
			'serve',
			'--host',
			'127.0.0.1',
			'--port',
			String(port),
			'--logging-level',
			'debug',
			'--verbose',
		]
		if (mode === 'flag') args.push('--json')
		const server = spawn(process.execPath, args, {
			env: { ...process.env, TEVM_JSON: String(mode === 'environment'), TEVM_SESSION: '' },
			stdio: ['ignore', 'pipe', 'pipe'],
		})
		let stdout = ''
		let stderr = ''
		server.stdout.setEncoding('utf8').on('data', (chunk) => {
			stdout += chunk
		})
		server.stderr.setEncoding('utf8').on('data', (chunk) => {
			stderr += chunk
		})
		const closed = new Promise((resolve) => server.once('close', resolve))
		const endpoint = `http://127.0.0.1:${port}`
		try {
			await expect.poll(() => stdout, { timeout: 30_000 }).toMatch(/"ok":\s*true/)
			const response = await fetch(endpoint, {
				method: 'POST',
				body: JSON.stringify(request(1, 'eth_chainId')),
				signal: AbortSignal.timeout(10_000),
			})
			expect(await response.json()).toMatchObject({ result: chainId })
		} finally {
			server.kill('SIGTERM')
			const timeout = setTimeout(() => server.kill('SIGKILL'), 5_000)
			await closed
			clearTimeout(timeout)
		}
		expect(JSON.parse(stdout)).toMatchObject({ ok: true, command: 'serve', result: { rpcUrl: endpoint } })
		const logs = stderr
			.trim()
			.split('\n')
			.map((line) => JSON.parse(line))
		expect(logs).toContainEqual(expect.objectContaining({ name: 'TevmClient', level: 20 }))
		expect(logs.filter((log) => log.event === 'tevm.rpc')).toEqual([
			{
				event: 'tevm.rpc',
				requestId: expect.any(Number),
				method: 'eth_chainId',
				type: 'response',
				durationMs: expect.any(Number),
			},
		])
	})
})

describe('serve startup', { timeout: 60_000 }, () => {
	const args = (port: number) => [cliPath, 'serve', '--host', '127.0.0.1', '--port', String(port), '--json']
	const env = { ...process.env, TEVM_JSON: 'false', TEVM_SESSION: '' }
	it('reports the bound port and canonical decimal chain ID', async () => {
		const server = spawn(process.execPath, [...args(0), '--chain-id', '00900'], {
			env,
			stdio: ['ignore', 'pipe', 'pipe'],
		})
		let stdout = ''
		server.stdout.on('data', (chunk) => {
			stdout += chunk
		})
		const closed = new Promise((resolve) => server.once('close', resolve))
		try {
			await expect.poll(() => stdout, { timeout: 30_000 }).toMatch(/"rpcUrl":\s*"http:[^"]+"/)
			const { result } = JSON.parse(stdout)
			expect(result.chainId).toBe('900')
			const endpoint = new URL(result.rpcUrl)
			expect(endpoint.hostname).toBe('127.0.0.1')
			expect(Number(endpoint.port)).toBeGreaterThan(0)
			const response = await fetch(endpoint, {
				method: 'POST',
				body: JSON.stringify(request(1, 'eth_chainId')),
				signal: AbortSignal.timeout(10000),
			})
			expect(await response.json()).toMatchObject({ id: 1, result: chainId })
		} finally {
			server.kill('SIGKILL')
			await closed
		}
	})
	it.each(['900abc', '900.5', '9e2', '0x384'])('rejects a non-decimal chain ID %s', async (id) => {
		const server = spawn(process.execPath, [...args(0), '--chain-id', id], {
			env,
			stdio: ['ignore', 'pipe', 'ignore'],
			timeout: 30_000,
			killSignal: 'SIGKILL',
		})
		let stdout = ''
		server.stdout.on('data', (chunk) => {
			stdout += chunk
		})
		expect(await new Promise((resolve) => server.once('close', resolve))).toBe(1)
		expect(JSON.parse(stdout)).toMatchObject({
			ok: false,
			command: 'serve',
			error: { message: expect.stringContaining(`Unknown chain id: ${id}`) },
		})
	})
	it('reports an occupied port as one JSON failure and exits', async () => {
		const listener = createServer()
		await new Promise<void>((resolve) => listener.listen(0, '127.0.0.1', resolve))
		try {
			const { port } = listener.address() as { port: number }
			const server = spawn(process.execPath, args(port), {
				env,
				stdio: ['ignore', 'pipe', 'pipe'],
				timeout: 30000,
				killSignal: 'SIGKILL',
			})
			let stdout = ''
			let stderr = ''
			server.stdout.on('data', (chunk) => {
				stdout += chunk
			})
			server.stderr.on('data', (chunk) => {
				stderr += chunk
			})
			expect(await new Promise((resolve) => server.once('close', resolve))).toBe(1)
			expect(stderr).not.toContain("Unhandled 'error' event")
			expect(JSON.parse(stdout)).toMatchObject({
				ok: false,
				command: 'serve',
				error: { message: expect.stringContaining('EADDRINUSE') },
			})
		} finally {
			listener.close()
		}
	})
})
