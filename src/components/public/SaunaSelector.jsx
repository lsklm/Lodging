import { Card, Field, Flex, Grid, Heading, Input, SimpleGrid, Stack, Text } from '@chakra-ui/react'
import { useEffect, useState } from 'react'
import { ui } from '../../styles/ui'
import { Eyebrow } from '../shared/Eyebrow'
import { MobileNumberStepper } from '../shared/MobileNumberStepper'

export function SaunaSelector({
  booking,
  copy,
  maxSaunaEvenings,
  maxSaunaHours,
  saunaOptions,
  onBookingChange,
  onSaunaChange,
}) {
  const [eveningInput, setEveningInput] = useState(String(booking.saunaEvenings))
  const [hourInput, setHourInput] = useState(String(booking.saunaHours))

  useEffect(() => {
    setEveningInput(String(booking.saunaEvenings))
  }, [booking.saunaEvenings])

  useEffect(() => {
    setHourInput(String(booking.saunaHours))
  }, [booking.saunaHours])

  return (
    <>
      <Stack gap={1} mb={4} mt={8}>
        <Eyebrow>{copy.sauna.eyebrow}</Eyebrow>
        <Heading as="h2" color={ui.colors.primaryText} fontSize="3xl">
          {copy.sauna.title}
        </Heading>
      </Stack>

      <SimpleGrid columns={{ base: 1, md: 2 }} gap={3}>
        {saunaOptions.map((option) => (
          <Card.Root
            as="button"
            bg={option.id === booking.saunaId ? ui.colors.selectedBg : 'white'}
            borderColor={option.id === booking.saunaId ? ui.colors.primary : ui.colors.border}
            borderRadius={ui.radii.card}
            key={option.id}
            minH="90px"
            textAlign="left"
            type="button"
            onClick={() => onSaunaChange(option.id)}
          >
            <Card.Body>
              <Stack gap={2}>
                <Text fontWeight="700">{option.name ?? copy.sauna.options[option.id]}</Text>
                {option.price > 0 && (
                  <Text fontWeight="900">
                    {option.price} {copy.sauna.perHour}
                  </Text>
                )}
                {option.id === 'evening' && booking.saunaId === 'evening' && (
                  <Grid
                    gap={2}
                    gridTemplateColumns="repeat(auto-fit, minmax(170px, 1fr))"
                    pt={2}
                  >
                    <Field.Root>
                      <Field.Label>{copy.sauna.evenings}</Field.Label>
                      <Flex align="center" gap={2}>
                        <Input
                          bg={ui.colors.inputBg}
                          borderRadius={ui.radii.control}
                          max={Math.max(maxSaunaEvenings, 1)}
                          min="1"
                          type="number"
                          value={eveningInput}
                          w={ui.sizes.numberInput}
                          onBlur={() => setEveningInput(String(booking.saunaEvenings))}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => {
                            const nextValue = event.target.value
                            setEveningInput(nextValue)

                            if (nextValue === '') {
                              return
                            }

                            const evenings = Number(nextValue)
                            onBookingChange(
                              'saunaEvenings',
                              Math.min(Math.max(evenings, 1), Math.max(maxSaunaEvenings, 1)),
                            )
                          }}
                        />
                        <MobileNumberStepper
                          max={Math.max(maxSaunaEvenings, 1)}
                          value={booking.saunaEvenings}
                          onChange={(value) => onBookingChange('saunaEvenings', value)}
                        />
                      </Flex>
                    </Field.Root>
                    <Field.Root>
                      <Field.Label>{copy.sauna.hours}</Field.Label>
                      <Flex align="center" gap={2}>
                        <Input
                          bg={ui.colors.inputBg}
                          borderRadius={ui.radii.control}
                          max={maxSaunaHours}
                          min="1"
                          type="number"
                          value={hourInput}
                          w={ui.sizes.numberInput}
                          onBlur={() => setHourInput(String(booking.saunaHours))}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => {
                            const nextValue = event.target.value
                            setHourInput(nextValue)

                            if (nextValue === '') {
                              return
                            }

                            const hours = Number(nextValue)
                            onBookingChange(
                              'saunaHours',
                              Math.min(Math.max(hours, 1), maxSaunaHours),
                            )
                          }}
                        />
                        <MobileNumberStepper
                          max={maxSaunaHours}
                          value={booking.saunaHours}
                          onChange={(value) => onBookingChange('saunaHours', value)}
                        />
                      </Flex>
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
