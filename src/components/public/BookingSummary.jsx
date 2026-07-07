import {
  Box,
  Button,
  Card,
  Field,
  Flex,
  Heading,
  Input,
  Separator,
  Stack,
  Text,
  Textarea,
} from '@chakra-ui/react'
import { ui } from '../../styles/ui'
import { formatDisplayDate } from '../../utils/booking'
import { Eyebrow } from '../shared/Eyebrow'
import { SummaryLine } from './SummaryLine'

export function BookingSummary({
  booking,
  canCheckout,
  canStartBooking,
  contactFieldsVisible,
  copy,
  customer,
  enoughRoomCapacity,
  estimate,
  isSubmitting,
  nights,
  onCustomerChange,
  onSubmit,
  roomsAvailable,
  selectedRoomNames,
  selectedSaunaLabel,
  selectedTransportName,
  saunaEvenings,
  saunaHours,
  submitError,
  submitSuccess,
}) {
  const roomLabel = selectedRoomNames.length === 1 ? copy.summary.room : copy.summary.rooms
  const eveningUnit = saunaEvenings === 1
    ? copy.sauna.eveningSummary.one
    : copy.sauna.eveningSummary.other
  const hourUnit = saunaHours === 1
    ? copy.sauna.hourSummary.one
    : copy.sauna.hourSummary.other
  const saunaLabel = saunaEvenings > 0
    ? (
        <>
          <Text as="span" display="block">
            {selectedSaunaLabel}
          </Text>
          <Text as="span" display="block">
            ({saunaEvenings} {eveningUnit}, {saunaHours} {hourUnit})
          </Text>
        </>
      )
    : selectedSaunaLabel

  return (
    <Card.Root
      as="form"
      alignSelf="start"
      bg="white"
      borderColor={ui.colors.border}
      borderRadius={ui.radii.card}
      id="summary"
      position={{ base: 'static', lg: 'sticky' }}
      top="18px"
      onSubmit={onSubmit}
    >
      <Card.Body>
        <Stack gap={5}>
          <Stack gap={1}>
            <Eyebrow>{copy.summary.eyebrow}</Eyebrow>
            <Heading as="h2" color={ui.colors.primaryText} fontSize="3xl" whiteSpace="nowrap">
              {copy.summary.title}
            </Heading>
          </Stack>

          <Stack gap={3}>
            <SummaryLine
              label={copy.summary.dates}
              nowrap
              value={`${formatDisplayDate(booking.checkIn)} ${copy.summary.dateRangeConnector} ${formatDisplayDate(booking.checkOut)}`}
            />
            <SummaryLine label={copy.summary.nights} value={nights || copy.summary.invalidDates} />
            <SummaryLine label={copy.form.guests} value={booking.guests} />
            {selectedRoomNames.length > 0 && (
              <SummaryLine
                label={roomLabel}
                value={selectedRoomNames.map((roomName) => (
                  <Text as="span" display="block" key={roomName}>
                    {roomName}
                  </Text>
                ))}
              />
            )}
            {saunaEvenings > 0 && <SummaryLine label={copy.summary.sauna} value={saunaLabel} />}
            {selectedTransportName && (
              <SummaryLine
                label={copy.summary.transport}
                value={selectedTransportName}
              />
            )}
          </Stack>

          <Separator borderColor={ui.colors.border} />

          <Stack gap={2}>
            {selectedRoomNames.length > 0 && (
              <SummaryLine label={roomLabel} nowrap value={`${estimate.roomTotal} EUR`} />
            )}
            {saunaEvenings > 0 && (
              <SummaryLine label={copy.summary.sauna} nowrap value={`${estimate.saunaTotal} EUR`} />
            )}
            {estimate.transportTotal > 0 && (
              <SummaryLine
                label={copy.summary.transport}
                nowrap
                value={`${estimate.transportTotal} EUR`}
              />
            )}
            <Flex justify="space-between" gap={4} fontSize="2xl" fontWeight="900">
              <Text>{copy.summary.total}</Text>
              <Text>{estimate.total} EUR</Text>
            </Flex>
          </Stack>

          {contactFieldsVisible && (
            <>
              <Separator borderColor={ui.colors.border} />

              <Stack gap={3}>
                <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                  {copy.summary.customerTitle}
                </Heading>
                <Field.Root required>
                  <Field.Label>{copy.summary.customerName}</Field.Label>
                  <Input
                    bg={ui.colors.inputBg}
                    borderRadius={ui.radii.control}
                    name="name"
                    value={customer.name}
                    onChange={(event) => onCustomerChange('name', event.target.value)}
                  />
                </Field.Root>
                <Field.Root required>
                  <Field.Label>{copy.summary.customerEmail}</Field.Label>
                  <Input
                    bg={ui.colors.inputBg}
                    borderRadius={ui.radii.control}
                    name="email"
                    type="email"
                    value={customer.email}
                    onChange={(event) => onCustomerChange('email', event.target.value)}
                  />
                </Field.Root>
                <Field.Root>
                  <Field.Label>{copy.summary.customerPhone}</Field.Label>
                  <Input
                    bg={ui.colors.inputBg}
                    borderRadius={ui.radii.control}
                    name="phone"
                    type="tel"
                    value={customer.phone}
                    onChange={(event) => onCustomerChange('phone', event.target.value)}
                  />
                </Field.Root>
                <Field.Root>
                  <Field.Label>{copy.summary.customerMessage}</Field.Label>
                  <Textarea
                    bg={ui.colors.inputBg}
                    borderRadius={ui.radii.control}
                    name="message"
                    rows={3}
                    value={customer.message}
                    onChange={(event) => onCustomerChange('message', event.target.value)}
                  />
                </Field.Root>
              </Stack>
            </>
          )}

          {!roomsAvailable && (
            <Box bg={ui.colors.dangerBg} borderRadius={ui.radii.card} color={ui.colors.dangerText} p={3}>
              <Text fontSize="sm">{copy.summary.unavailableMessage}</Text>
            </Box>
          )}

          {!enoughRoomCapacity && (
            <Box bg={ui.colors.warningBg} borderRadius={ui.radii.card} color={ui.colors.warningText} p={3}>
              <Text fontSize="sm">{copy.summary.capacityMessage}</Text>
            </Box>
          )}

          {submitError && (
            <Box bg={ui.colors.dangerBg} borderRadius={ui.radii.card} color={ui.colors.dangerText} p={3}>
              <Text fontSize="sm">{submitError}</Text>
            </Box>
          )}

          {submitSuccess && (
            <Box bg={ui.colors.successBg} borderRadius={ui.radii.card} color={ui.colors.successText} p={3}>
              <Text fontSize="sm">{copy.summary.checkoutSuccess}</Text>
            </Box>
          )}

          <Button
            bg={ui.colors.primary}
            borderRadius={ui.radii.control}
            color="white"
            disabled={!canStartBooking || (contactFieldsVisible && !canCheckout) || isSubmitting}
            type="submit"
            w="100%"
          >
            {isSubmitting
              ? copy.summary.checkoutSubmitting
              : contactFieldsVisible
                ? copy.summary.checkout
                : copy.summary.book}
          </Button>
          <Text color={ui.colors.mutedText} fontSize="sm">
            {copy.summary.checkoutNote}
          </Text>
        </Stack>
      </Card.Body>
    </Card.Root>
  )
}
