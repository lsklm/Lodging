import { Grid, Heading, Stack, Text } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'
import {
  formatAdminCreatedDate,
  getAdminGuestUnit,
} from '../../../utils/adminFormatting'
import { AdminPaymentStatusBadge } from '../shared/AdminStatusBadge'
import {
  getAdminRoomName,
  getAdminSaunaText,
  getAdminTransportName,
} from './adminBookingsHelpers'

function getConfirmationText(booking) {
  if (!booking.confirmationSentAt) {
    return 'Kinnituskiri saatmata'
  }

  return `Kinnituskiri saadetud: ${formatAdminCreatedDate(booking.confirmationSentAt)}`
}

export function AdminBookingDetails({ booking }) {
  const hasSauna = booking.saunaId !== 'none' && booking.saunaEvenings > 0
  const hasTransport = booking.transportId !== 'none'

  return (
    <Grid
      gap={6}
      gridTemplateColumns={{ base: '1fr', lg: 'repeat(4, 1fr)' }}
      p={5}
    >
      <Stack gap={3}>
        <Heading color={ui.colors.primaryText} fontSize="md">
          Toad
        </Heading>
        <Stack gap={1}>
          {booking.rooms.map((room) => (
            <Text key={room.roomId}>
              {getAdminRoomName(room)} ({room.guests} {getAdminGuestUnit(room.guests)}) - {room.nightlyPrice} EUR / öö
            </Text>
          ))}
          <Text color={ui.colors.text} fontWeight="900">
            Kokku: {booking.roomTotal} EUR
          </Text>
        </Stack>
      </Stack>

      {hasSauna && (
        <Stack gap={3}>
          <Heading color={ui.colors.primaryText} fontSize="md">
            Saun
          </Heading>
          <Stack gap={1}>
            <Text>{getAdminSaunaText(booking)}</Text>
            <Text color={ui.colors.text} fontWeight="900">
              Kokku: {booking.saunaTotal} EUR
            </Text>
          </Stack>
        </Stack>
      )}

      {hasTransport && (
        <Stack gap={3}>
          <Heading color={ui.colors.primaryText} fontSize="md">
            Transport
          </Heading>
          <Stack gap={1}>
            <Text>{getAdminTransportName(booking.transportId)}</Text>
            <Text color={ui.colors.text} fontWeight="900">
              Kokku: {booking.transportTotal} EUR
            </Text>
          </Stack>
        </Stack>
      )}

      <Stack gap={3}>
        <Heading color={ui.colors.primaryText} fontSize="md">
          Makse
        </Heading>
        <Stack align="flex-start" gap={2}>
          <AdminPaymentStatusBadge paymentStatus={booking.paymentStatus ?? 'none'} />
          {booking.holdExpiresAt && (
            <Text>
              Makse broneering aegub: {formatAdminCreatedDate(booking.holdExpiresAt)}
            </Text>
          )}
          <Text>{getConfirmationText(booking)}</Text>
          <Text color={ui.colors.text} fontWeight="900">
            Kokku: {booking.totalPrice} {booking.currency}
          </Text>
        </Stack>
      </Stack>
    </Grid>
  )
}
