import { Button, Card, Field, Flex, Grid, Input } from '@chakra-ui/react'
import { useEffect, useState } from 'react'
import { AvailabilityCalendarModal } from './AvailabilityCalendarModal'
import { numberInputWidth } from './formSizing'
import { MobileNumberStepper } from './MobileNumberStepper'

function getNextDate(dateValue) {
  const [year, month, day] = dateValue.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))

  if (!year || !month || !day || Number.isNaN(date.getTime())) {
    return undefined
  }

  date.setUTCDate(date.getUTCDate() + 1)

  return date.toISOString().slice(0, 10)
}

export function SearchForm({
  apiBaseUrl,
  booking,
  copy,
  language,
  maxGuests,
  onBookingChange,
  onGuestChange,
  rooms,
}) {
  const [guestInput, setGuestInput] = useState(String(booking.guests))
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [calendarStartDate, setCalendarStartDate] = useState('')
  const minimumCheckOut = getNextDate(booking.checkIn)

  function openCalendar() {
    setCalendarStartDate('')
    setCalendarOpen(true)
  }

  function selectCalendarDate(date) {
    if (!calendarStartDate || date <= calendarStartDate) {
      setCalendarStartDate(date)
      onBookingChange('checkIn', date)
      onBookingChange('checkOut', getNextDate(date))
      return
    }

    onBookingChange('checkOut', date)
    setCalendarOpen(false)
    setCalendarStartDate('')
  }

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
        <Grid
          gap={{ base: 4, lg: 12 }}
          gridTemplateColumns={{ base: '1fr', lg: 'repeat(3, minmax(180px, 220px)) auto' }}
          justifyContent="center"
          alignItems="end"
        >
          <Field.Root>
            <Field.Label>{copy.form.checkIn}</Field.Label>
            <Input
              bg="#f8fcfc"
              borderRadius="2xl"
              type="date"
              value={booking.checkIn}
              onFocus={openCalendar}
              onChange={(event) => onBookingChange('checkIn', event.target.value)}
            />
          </Field.Root>
          <Field.Root>
            <Field.Label>{copy.form.checkOut}</Field.Label>
            <Input
              bg="#f8fcfc"
              borderRadius="2xl"
              min={minimumCheckOut}
              type="date"
              value={booking.checkOut}
              onFocus={openCalendar}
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
          <Button
            bg="#0f766e"
            borderRadius="2xl"
            color="white"
            minW={{ base: '100%', lg: '132px' }}
            onClick={openCalendar}
          >
            {copy.calendar?.button ?? 'Kalender'}
          </Button>
        </Grid>
      </Card.Body>
      {calendarOpen && (
        <AvailabilityCalendarModal
          apiBaseUrl={apiBaseUrl}
          booking={booking}
          copy={copy}
          language={language}
          rooms={rooms}
          selectedRange={{
            checkIn: calendarStartDate || booking.checkIn,
            checkOut: booking.checkOut,
          }}
          onDateSelect={selectCalendarDate}
          onClose={() => setCalendarOpen(false)}
        />
      )}
    </Card.Root>
  )
}
