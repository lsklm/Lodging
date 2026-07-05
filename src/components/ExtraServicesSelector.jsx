import { Card, Heading, SimpleGrid, Stack, Text } from '@chakra-ui/react'
import { Eyebrow } from './Eyebrow'

export function ExtraServicesSelector({ booking, copy, extraServices, onExtraServiceToggle }) {
  const transferOptions = [
    { id: 'none', pricePerPerson: 0 },
    ...extraServices,
  ]

  return (
    <>
      <Stack gap={1} mb={4} mt={8}>
        <Eyebrow>{copy.extras.eyebrow}</Eyebrow>
        <Heading as="h2" color="#0b3d4a" fontSize="3xl">
          {copy.extras.title}
        </Heading>
      </Stack>

      <SimpleGrid columns={{ base: 1, md: 2 }} gap={3}>
        {transferOptions.map((service) => {
          const selected = service.id === 'none'
            ? booking.extraServiceIds.length === 0
            : booking.extraServiceIds.includes(service.id)
          const serviceCopy = copy.extras.options[service.id]

          return (
            <Card.Root
              as="button"
              bg={selected ? '#e8f6f6' : 'white'}
              borderColor={selected ? '#0f766e' : '#dbeeee'}
              borderRadius="2xl"
              key={service.id}
              minH="100px"
              textAlign="left"
              type="button"
              onClick={() => onExtraServiceToggle(service.id)}
            >
              <Card.Body>
                <Stack gap={2}>
                  <Text fontWeight="700">{serviceCopy.name}</Text>
                  <Text color="#5d737b">{serviceCopy.description}</Text>
                  {service.pricePerPerson > 0 ? (
                    <Text fontWeight="900">
                      {service.pricePerPerson} {copy.extras.perPerson}
                    </Text>
                  ) : (
                    <Text fontWeight="900">{copy.extras.noTransferPrice}</Text>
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
