import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const { main } = JSON.parse(readFileSync('packages/tevm-run/package.json', 'utf8'))
if (main !== './src/index.js' && main !== 'src/index.js') {
	throw new Error(`tevm-run main entry drifted: ${main}`)
}

// Ask the workspace's pnpm to resolve overrides before dependencies are installed.
const viem = JSON.parse(execFileSync('pnpm', ['config', 'get', 'overrides.viem', '--json'], { encoding: 'utf8' }))
if (typeof viem !== 'string' || !viem.trim()) {
	throw new Error('Missing viem override in pnpm-workspace.yaml')
}
console.log('viem override =', viem, 'tevm-run main =', main)
