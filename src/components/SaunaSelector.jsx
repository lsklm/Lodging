import { Card, Field, Grid, Heading, Input, SimpleGrid, Stack, Text } from '@chakra-ui/react'
import { Eyebrow } from './Eyebrow'

export function SaunaSelector({
  booking,
  copy,
  maxSaunaEvenings,
  maxSaunaHours,
  saunaOptions,
  onBookingChange,
  onSaunaChange,
}) {
  return (
    <>
      <Stack gap={1} mb={4} mt={8}>
        <Eyebrow>{copy.sauna.eyebrow}</Eyebrow>
        <Heading as="h2" color="#0b3d4a" fontSize="3xl">
          {copy.sauna.title}
        </Heading>
      </Stack>

      <SimpleGrid columns={{ base: 1, md: 2 }} gap={3}>
        {saunaOptions.map((option) => (
          <Card.Root
            as="button"
            bg={option.id === booking.saunaId ? '#e8f6f6' : 'white'}
            borderColor={option.id === booking.saunaId ? '#0f766e' : '#dbeeee'}
            borderRadius="2xl"
            key={option.id}
            minH="90px"
            textAlign="left"
            type="button"
            onClick={() => onSaunaChange(option.id)}
          >
            <Card.Body>
              <Stack gap={2}>
                <Text fontWeight="700">{copy.sauna.options[option.id]}</Text>
                <Text fontWeight="900">
                  {option.price ? `${option.price} ${copy.sauna.perHour}` : copy.sauna.included}
                </Text>
                {option.id === 'evening' && booking.saunaId === 'evening' && (
                  <Grid gap={3} gridTemplateColumns={{ base: '1fr', sm: '1fr 1fr' }} pt={2}>
                    <Field.Root>
                      <Field.Label>{copy.sauna.evenings}</Field.Label>
                      <Input
                        bg="#f8fcfc"
                        borderRadius="2xl"
                        max={Math.max(maxSaunaEvenings, 1)}
                        min="1"
                        type="number"
                        value={booking.saunaEvenings}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) => {
                          const evenings = Number(event.target.value)
                          onBookingChange(
                            'saunaEvenings',
                            Math.min(Math.max(evenings, 1), Math.max(maxSaunaEvenings, 1)),
                          )
                        }}
                      />
                    </Field.Root>
                    <Field.Root>
                      <Field.Label>{copy.sauna.hours}</Field.Label>
                      <Input
                        bg="#f8fcfc"
                        borderRadius="2xl"
                        max={maxSaunaHours}
                        min="1"
                        type="number"
                        value={booking.saunaHours}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) => {
                          const hours = Number(event.target.value)
                          onBookingChange('saunaHours', Math.min(Math.max(hours, 1), maxSaunaHours))
                        }}
                      />
                    </Field.Root>
                  </Grid>
                )}
              </Stack>
            </Card.Body>
          </Card.Root>
        ))}
      </SimpleGrid>
    </>
  )
}
