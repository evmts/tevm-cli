import { Box, Text, useWindowSize } from 'ink'

export type StepProps = {
	isActive?: boolean
	activeContent: React.ReactNode
	nonActiveContent: React.ReactNode
	name: string
	prompt: string
	color: string
	hide?: boolean
}

const DEFAULT_DESIRED_WIDTH = 16

const formatName = (name: string, desiredWidth = DEFAULT_DESIRED_WIDTH) => {
	if (name.length >= desiredWidth) return name
	const leftWidth = Math.floor((desiredWidth - name.length) / 2)
	const rightWidth = Math.ceil((desiredWidth - name.length) / 2)
	return ' '.repeat(leftWidth) + name + ' '.repeat(rightWidth)
}

export const Step: React.FC<StepProps> = ({
	hide = false,
	isActive,
	activeContent,
	nonActiveContent,
	name,
	color,
	prompt,
}) => {
	const { columns } = useWindowSize()
	const compact = columns < 64
	if (hide) {
		return null
	}

	return (
		<Box minHeight={3} flexDirection="column">
			<Box flexDirection={compact ? 'column' : 'row'} gap={compact ? 0 : 2}>
				<Text bold color="black" backgroundColor={color}>
					{formatName(name)}
				</Text>
				<Text>{prompt}</Text>
			</Box>
			<Box paddingLeft={compact ? 0 : DEFAULT_DESIRED_WIDTH + 2}>{isActive ? activeContent : nonActiveContent}</Box>
		</Box>
	)
}
