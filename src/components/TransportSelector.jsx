import { Card, Heading, SimpleGrid, Stack, Text } from '@chakra-ui/react'
import { Eyebrow } from './Eyebrow'

export function TransportSelector({ booking, copy, transportOptions, onTransportChange }) {
  return (
    <>
      <Stack gap={1} mb={4} mt={8}>
        <Eyebrow>{copy.transport.eyebrow}</Eyebrow>
        <Heading as="h2" color="#0b3d4a" fontSize="3xl">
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
              bg={selected ? '#e8f6f6' : 'white'}
              borderColor={selected ? '#0f766e' : '#dbeeee'}
              borderRadius="2xl"
              key={option.id}
              minH="100px"
              textAlign="left"
              type="button"
              onClick={() => onTransportChange(option.id)}
            >
              <Card.Body>
                <Stack gap={2}>
                  <Text fontWeight="700">{optionCopy.name}</Text>
                  <Text color="#5d737b">{optionCopy.description}</Text>
                  {option.pricePerPerson > 0 ? (
                    <Text fontWeight="900">
                      {option.pricePerPerson} {copy.transport.perPerson}
                    </Text>
                  ) : (
                    <Text fontWeight="900">{copy.transport.noTransferPrice}</Text>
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
