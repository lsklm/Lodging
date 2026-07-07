import { Card, Heading, SimpleGrid, Stack, Text } from '@chakra-ui/react'
import { ui } from '../../styles/ui'
import { Eyebrow } from '../shared/Eyebrow'

export function TransportSelector({ booking, copy, transportOptions, onTransportChange }) {
  return (
    <>
      <Stack gap={1} mb={4} mt={8}>
        <Eyebrow>{copy.transport.eyebrow}</Eyebrow>
        <Heading as="h2" color={ui.colors.primaryText} fontSize="3xl">
          {copy.transport.title}
        </Heading>
      </Stack>

      <SimpleGrid columns={{ base: 1, md: 2 }} gap={3}>
        {transportOptions.map((option) => {
          const selected = booking.transportId === option.id
          const optionCopy = copy.transport.options[option.id]

          return (
            <Card.Root
              as="button"
              bg={selected ? ui.colors.selectedBg : 'white'}
              borderColor={selected ? ui.colors.primary : ui.colors.border}
              borderRadius={ui.radii.card}
              key={option.id}
              minH="100px"
              textAlign="left"
              type="button"
              onClick={() => onTransportChange(option.id)}
            >
              <Card.Body>
                <Stack gap={2}>
                  <Text fontWeight="700">{option.name ?? optionCopy.name}</Text>
                  <Text color={ui.colors.mutedText}>{option.description ?? optionCopy.description}</Text>
                  {option.pricePerPerson > 0 && (
                    <Text fontWeight="900">
                      {option.pricePerPerson} {copy.transport.perPerson}
                    </Text>
                  )}
                </Stack>
              </Card.Body>
            </Card.Root>
          )
        })}
      </SimpleGrid>
    </>
  )
}
