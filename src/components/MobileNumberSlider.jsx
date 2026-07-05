import { Box, Slider } from '@chakra-ui/react'

export function MobileNumberSlider({ max, min = 1, value, onChange }) {
  return (
    <Box display={{ base: 'block', md: 'none' }} pt={3} onClick={(event) => event.stopPropagation()}>
      <Slider.Root
        colorPalette="teal"
        max={max}
        min={min}
        step={1}
        value={[value]}
        onValueChange={(details) => onChange(details.value[0])}
      >
        <Slider.Control>
          <Slider.Track>
            <Slider.Range />
          </Slider.Track>
          <Slider.Thumb index={0} />
        </Slider.Control>
      </Slider.Root>
    </Box>
  )
}
