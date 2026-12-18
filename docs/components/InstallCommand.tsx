'use client'

import { useEffect, useState } from 'react'

const MANAGERS = {
	npm: 'npm install --global @tevm/cli',
	pnpm: 'pnpm add --global @tevm/cli',
	yarn: 'yarn global add @tevm/cli',
	bun: 'bun install --global @tevm/cli',
} as const

type Manager = keyof typeof MANAGERS

export function InstallCommand() {
	const [manager, setManager] = useState<Manager>('npm')

	return (
		<span className="tevm-install">
			<span className="tevm-install-tabs" role="group" aria-label="Package manager">
				{(Object.keys(MANAGERS) as Manager[]).map((m) => (
					<button
						key={m}
						type="button"
						className="tevm-install-tab"
						aria-pressed={m === manager}
						onClick={() => setManager(m)}
					>
						{m}
					</button>
				))}
			</span>
			<span className="tevm-install-code">{MANAGERS[manager]}</span>
			<CopyCommand key={manager} command={MANAGERS[manager]} />
		</span>
	)
}

function CopyCommand({ command }: { command: string }) {
	const [status, setStatus] = useState<'Copy' | 'Copied' | 'Retry'>('Copy')

	useEffect(() => {
		if (status !== 'Copied') return
		const timer = setTimeout(() => setStatus('Copy'), 1800)
		return () => clearTimeout(timer)
	}, [status])

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(command)
			setStatus('Copied')
		} catch {
			setStatus('Retry')
		}
	}

	return (
		<button type="button" className="tevm-install-copy" onClick={copy} aria-live="polite">
			{status}
		</button>
	)
}
