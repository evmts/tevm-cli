import { useApp } from 'ink'
import { useEffect, useRef } from 'react'

type Props = {
	value: string
	exitCode?: number
	exitOnWrite?: boolean
	write?: (text: string) => void
}

/**
 * Write machine-readable output without Ink line wrapping.
 *
 * @example
 * ```tsx
 * <RawOutput value='{"ok":true}' />
 * ```
 */
export default function RawOutput({ value, exitCode, exitOnWrite = true, write }: Props) {
	const { exit } = useApp()
	const written = useRef(false)

	useEffect(() => {
		if (written.current) {
			return
		}
		written.current = true
		if (exitCode !== undefined) {
			process.exitCode = exitCode
		}
		if (write) write(`${value}\n`)
		else process.stdout.write(`${value}\n`)
		if (exitOnWrite) {
			exit()
		}
	}, [exit, exitCode, exitOnWrite, value, write])

	return null
}
