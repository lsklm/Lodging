import { Button, HStack } from '@chakra-ui/react'

export function MobileNumberStepper({ max, min = 1, value, onChange }) {
  const currentValue = Math.min(Math.max(value, min), max)

  function updateValue(nextValue) {
    onChange(Math.min(Math.max(nextValue, min), max))
  }

  return (
    <HStack
      display={{ base: 'flex', md: 'none' }}
      flexShrink={0}
      gap={1}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <Button
        aria-label="Decrease"
        bg="#e8f6f6"
        border="1px solid #b9dddd"
        borderRadius="2xl"
        color="#0b3d4a"
        disabled={currentValue <= min}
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
        bg="#0f766e"
        borderRadius="2xl"
        color="white"
        disabled={currentValue >= max}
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
