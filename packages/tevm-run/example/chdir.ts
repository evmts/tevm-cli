// Changes directory before its first Solidity import, for end-to-end tests.
process.chdir(process.argv[2] ?? '.')
const { SimpleContract } = await import('./SimpleContract.s.sol')
console.log(SimpleContract.name, process.cwd())
