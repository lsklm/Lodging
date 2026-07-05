import { Box, Button, Card, Field, Flex, Grid, Input } from '@chakra-ui/react'
import { useEffect, useState } from 'react'
import { numberInputWidth } from './formSizing'
import { MobileNumberStepper } from './MobileNumberStepper'

export function SearchForm({ booking, copy, maxGuests, onBookingChange, onGuestChange }) {
  const [guestInput, setGuestInput] = useState(String(booking.guests))

  useEffect(() => {
    setGuestInput(String(booking.guests))
  }, [booking.guests])

  return (
    <Card.Root
      aria-label={copy.form.searchLabel}
      as="section"
      bg="white"
      borderColor="#dbeeee"
      borderRadius="2xl"
      boxShadow="0 16px 36px rgba(18, 74, 86, 0.08)"
      mt={{ base: 5, md: -8 }}
      position="relative"
      zIndex={2}
    >
      <Card.Body>
        <Grid gridTemplateColumns={{ base: '1fr', lg: 'repeat(4, 1fr) auto' }} gap={4}>
          <Field.Root>
            <Field.Label>{copy.form.checkIn}</Field.Label>
            <Input
              bg="#f8fcfc"
              borderRadius="2xl"
              type="date"
              value={booking.checkIn}
              onChange={(event) => onBookingChange('checkIn', event.target.value)}
            />
          </Field.Root>
          <Field.Root>
            <Field.Label>{copy.form.checkOut}</Field.Label>
            <Input
              bg="#f8fcfc"
              borderRadius="2xl"
              type="date"
              value={booking.checkOut}
              onChange={(event) => onBookingChange('checkOut', event.target.value)}
            />
          </Field.Root>
          <Field.Root>
            <Field.Label>{copy.form.guests}</Field.Label>
            <Flex align="center" gap={2}>
              <Input
                bg="#f8fcfc"
                borderRadius="2xl"
                max={maxGuests}
                min="1"
                type="number"
                value={guestInput}
                w={numberInputWidth}
                onBlur={() => setGuestInput(String(booking.guests))}
                onChange={(event) => {
                  const nextValue = event.target.value
                  setGuestInput(nextValue)

                  if (nextValue !== '') {
                    onGuestChange(Number(nextValue))
                  }
                }}
              />
              <MobileNumberStepper
                max={maxGuests}
                value={booking.guests}
                onChange={(value) => onGuestChange(value)}
              />
            </Flex>
          </Field.Root>
          <Box />
          <Button alignSelf="end" bg="#0f766e" borderRadius="2xl" color="white" type="button">
            {copy.form.checkAvailability}
          </Button>
        </Grid>
      </Card.Body>
    </Card.Root>
  )
}
