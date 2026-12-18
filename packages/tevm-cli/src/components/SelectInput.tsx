import { mainSymbols } from 'figures'
import { Box, Text } from 'ink'
import InkSelectInput from 'ink-select-input'

export type Item = {
	key?: string
	label: string
	value: string
}

type Props = {
	items: Array<Item>
	onSelect: (item: Item) => void
}

type IndicatorProps = {
	isSelected: boolean
}

type ItemProps = {
	label: string
	isSelected: boolean
}

const IndicatorComponent = ({ isSelected }: IndicatorProps) => {
	return (
		<Box marginRight={1}>
			{isSelected ? (
				<Text bold color="cyan">
					{mainSymbols.pointer}
				</Text>
			) : (
				<Text> </Text>
			)}
		</Box>
	)
}

const ItemComponent = ({ label, isSelected }: ItemProps) => {
	return (
		<Text bold={isSelected} color={isSelected ? 'cyan' : undefined}>
			{label}
		</Text>
	)
}

export const SelectInput = ({ items, onSelect }: Props) => {
	const initialIndex = items.findIndex((item) => item.label.includes('(recommended)'))

	return (
		<InkSelectInput
			// @ts-expect-error - Types are incompatible but the component works as expected
			itemComponent={ItemComponent}
			// @ts-expect-error - Types are incompatible but the component works as expected
			indicatorComponent={IndicatorComponent}
			initialIndex={initialIndex > -1 ? initialIndex : 0}
			items={items}
			onSelect={onSelect}
		/>
	)
}
