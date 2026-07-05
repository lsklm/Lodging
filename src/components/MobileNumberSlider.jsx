import { Box } from '@chakra-ui/react'

export function MobileNumberSlider({ max, min = 1, value, onChange }) {
  const currentValue = Math.min(Math.max(value, min), max)
  const range = max - min
  const progress = range > 0 ? ((currentValue - min) / range) * 100 : 0

  return (
    <Box
      accentColor="#0f766e"
      as="input"
      bg={`linear-gradient(to right, #0f766e 0%, #0f766e ${progress}%, #dbeeee ${progress}%, #dbeeee 100%)`}
      borderRadius="full"
      display={{ base: 'block', md: 'none' }}
      h="8px"
      max={max}
      min={min}
      mt={4}
      step="1"
      type="range"
      value={currentValue}
      w="100%"
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => onChange(Number(event.target.value))}
      onPointerDown={(event) => event.stopPropagation()}
    />
  )
}
