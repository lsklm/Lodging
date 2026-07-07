import { Button, HStack } from '@chakra-ui/react'
import { ui } from '../../styles/ui'

export function MobileNumberStepper({ disabled = false, max, min = 1, value, onChange }) {
  const currentValue = Math.min(Math.max(value, min), max)

  function updateValue(nextValue) {
    onChange(Math.min(Math.max(nextValue, min), max))
  }

  return (
    <HStack
      flexShrink={0}
      gap={1}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <Button
        aria-label="Decrease"
        bg={ui.colors.selectedBg}
        border="1px solid #b9dddd"
        borderRadius={ui.radii.control}
        color={ui.colors.primaryText}
        disabled={disabled || currentValue <= min}
        h="44px"
        minW="44px"
        p={0}
        type="button"
        onClick={() => updateValue(currentValue - 1)}
      >
        -
      </Button>
      <Button
        aria-label="Increase"
        bg={ui.colors.primary}
        borderRadius={ui.radii.control}
        color="white"
        disabled={disabled || currentValue >= max}
        h="44px"
        minW="44px"
        p={0}
        type="button"
        onClick={() => updateValue(currentValue + 1)}
      >
        +
      </Button>
    </HStack>
  )
}
