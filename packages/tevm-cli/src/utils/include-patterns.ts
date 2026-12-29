// A leading ] can be literal. The ] in a POSIX class like [:alpha:]
// belongs to the inner expression. Neither closes the outer class.
function classEnd(input: string, start: number): number {
	const posix = /\[:[a-z]+:\]/y
	let i = start + 1
	if (input[i] === '!' || input[i] === '^') i++
	if (input[i] === ']') i++
	for (; i < input.length && input[i] !== ']' && input[i] !== '/'; i++) {
		posix.lastIndex = i
		if (input[i] === '\\') i++
		else if (posix.test(input)) i = posix.lastIndex - 1
	}
	return i
}

/** Split --include on top-level commas, retaining glob escapes and spaces. */
export function splitIncludePatterns(input: string): string[] {
	const commas: number[] = []
	const braces: number[] = []
	const extglobs: number[] = []
	let noClassBefore = 0

	// Defer removing commas until a group closes. An unmatched opening
	// character in a file name must not swallow the remaining patterns.
	const close = (stack: number[]) => {
		const mark = stack.pop()
		if (mark !== undefined && mark < commas.length) commas.length = mark
	}
	for (let i = 0; i < input.length; i++) {
		const c = input[i]!
		if (c === '\\') {
			i++
		} else if (c === '[' && i >= noClassBefore) {
			const end = classEnd(input, i)
			if (input[end] === ']') i = end
			// Avoid rescanning an unterminated class for each subsequent [.
			else noClassBefore = end
		} else if (c === '{') braces.push(commas.length)
		else if (c === '}') close(braces)
		else if ('@?!+*'.includes(c) && input[i + 1] === '(') {
			extglobs.push(commas.length)
			i++
		} else if (c === ')') close(extglobs)
		else if (c === '/') extglobs.length = 0
		else if (c === ',') commas.push(i)
	}

	let start = 0
	commas.push(input.length)
	return commas.map((end) => {
		const pattern = input.slice(start, end)
		start = end + 1
		return pattern
	})
}
