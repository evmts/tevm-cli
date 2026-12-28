#!/usr/bin/env node
import { writeSync } from 'node:fs'
import { createRequire } from 'node:module'
import { stripVTControlCharacters } from 'node:util'
import Pastel from 'pastel'
import signalExit from 'signal-exit'
import { formatGlobalOptionsError, normalizeGlobalOptions } from './utils/global-options.js'

const packageJson = createRequire(import.meta.url)('../package.json') as { version: string }

const app = new Pastel({
	name: 'tevm',
	version: packageJson.version,
	description: 'Tevm CLI tool',
	importMeta: import.meta,
})

let argv: string[]
try {
	argv = normalizeGlobalOptions(process.argv).argv
} catch (error) {
	const { stream, text } = formatGlobalOptionsError(process.argv, error)
	process[stream].write(text)
	process.exit(1)
}
// Pastel exits synchronously on usage errors. Commander writes to stderr and
// Pastel renders schema errors to stdout. Capture only during command parsing.
function captureParserOutput(stream: NodeJS.WriteStream) {
	const original = stream.write
	let capturing = true
	let text = ''
	const write: typeof stream.write = (
		chunk: string | Uint8Array,
		encoding?: BufferEncoding | ((error?: Error | null) => void),
		callback?: (error?: Error | null) => void,
	) => {
		// Ink may bind a writer during mount and use it after parsing.
		if (!capturing) {
			const forward = original.bind(stream)
			return typeof encoding === 'function' ? forward(chunk, encoding) : forward(chunk, encoding, callback)
		}
		text += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString()
		const done = typeof encoding === 'function' ? encoding : callback
		if (done) process.nextTick(done)
		return true
	}
	stream.write = write
	return () => {
		capturing = false
		if (stream.write === write) stream.write = original
		const output = text
		text = ''
		return output
	}
}

async function runJson(args: string[]) {
	const stdout = captureParserOutput(process.stdout)
	const stderr = captureParserOutput(process.stderr)
	const finish = (code: number) => {
		const out = stdout()
		const err = stderr()
		if (code === 0) {
			if (out) writeSync(1, out)
			if (err) writeSync(2, err)
			return
		}
		const diagnostic = stripVTControlCharacters(err.trim() || out)
			.replace(/\s+/g, ' ')
			.trim()
			.replace(/^(?:error:|[✖✘×])\s*/u, '')
		const commandArgs =
			args[2] === 'action' && args[3] && !args[3].startsWith('-') ? [...args.slice(0, 2), ...args.slice(3)] : args
		const { text } = formatGlobalOptionsError(commandArgs, new Error(diagnostic || 'Invalid command arguments'))
		// Exit listeners cannot wait for an asynchronous pipe flush.
		writeSync(1, text)
	}
	// Ink flushes validation messages when it unmounts on exit.
	const remove = signalExit((code) => finish(code ?? 0), { alwaysLast: true })
	try {
		await app.run(args)
	} finally {
		remove()
		finish(0)
	}
}

if (process.env['TEVM_JSON'] === 'true') await runJson(argv)
else await app.run(argv)
