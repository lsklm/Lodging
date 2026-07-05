import { Box, Button, Card, Flex, Heading, Separator, Stack, Text } from '@chakra-ui/react'
import { formatDisplayDate } from '../utils/booking'
import { Eyebrow } from './Eyebrow'
import { SummaryLine } from './SummaryLine'

export function BookingSummary({
  booking,
  canCheckout,
  copy,
  enoughRoomCapacity,
  estimate,
  nights,
  roomsAvailable,
  selectedExtraServiceNames,
  selectedRoomNames,
  selectedSaunaLabel,
  saunaEvenings,
  saunaHours,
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
      alignSelf="start"
      bg="white"
      borderColor="#dbeeee"
      borderRadius="2xl"
      id="summary"
      position={{ base: 'static', lg: 'sticky' }}
      top="18px"
    >
      <Card.Body>
        <Stack gap={5}>
          <Stack gap={1}>
            <Eyebrow>{copy.summary.eyebrow}</Eyebrow>
            <Heading as="h2" color="#0b3d4a" fontSize="3xl" whiteSpace="nowrap">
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
            <SummaryLine
              label={roomLabel}
              value={selectedRoomNames.map((roomName) => (
                <Text as="span" display="block" key={roomName}>
                  {roomName}
                </Text>
              ))}
            />
            {saunaEvenings > 0 && <SummaryLine label={copy.summary.sauna} value={saunaLabel} />}
            {selectedExtraServiceNames.length > 0 && (
              <SummaryLine
                label={copy.summary.extras}
                value={selectedExtraServiceNames.map((serviceName) => (
                  <Text as="span" display="block" key={serviceName}>
                    {serviceName}
                  </Text>
                ))}
              />
            )}
          </Stack>

          <Separator borderColor="#dbeeee" />

          <Stack gap={2}>
            <SummaryLine label={roomLabel} nowrap value={`${estimate.roomTotal} EUR`} />
            {saunaEvenings > 0 && (
              <SummaryLine label={copy.summary.sauna} nowrap value={`${estimate.saunaTotal} EUR`} />
            )}
            {estimate.extraServicesTotal > 0 && (
              <SummaryLine
                label={copy.summary.extras}
                nowrap
                value={`${estimate.extraServicesTotal} EUR`}
              />
            )}
            <Flex justify="space-between" gap={4} fontSize="2xl" fontWeight="900">
              <Text>{copy.summary.total}</Text>
              <Text>{estimate.total} EUR</Text>
            </Flex>
          </Stack>

          {!roomsAvailable && (
            <Box bg="#fff1f2" borderRadius="2xl" color="#9f1239" p={3}>
              <Text fontSize="sm">{copy.summary.unavailableMessage}</Text>
            </Box>
          )}

          {!enoughRoomCapacity && (
            <Box bg="#fff7ed" borderRadius="2xl" color="#9a3412" p={3}>
              <Text fontSize="sm">{copy.summary.capacityMessage}</Text>
            </Box>
          )}

          <Button bg="#0f766e" borderRadius="2xl" color="white" disabled={!canCheckout} w="100%">
            {copy.summary.checkout}
          </Button>
          <Text color="#5d737b" fontSize="sm">
            {copy.summary.checkoutNote}
          </Text>
        </Stack>
      </Card.Body>
    </Card.Root>
  )
}
