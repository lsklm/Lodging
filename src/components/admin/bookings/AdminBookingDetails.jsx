import { Grid, Heading, Stack, Text } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'
import { getAdminGuestUnit } from '../../../utils/adminFormatting'
import {
  getAdminRoomName,
  getAdminSaunaText,
  getAdminTransportName,
} from './adminBookingsHelpers'

export function AdminBookingDetails({ booking }) {
  return (
    <Grid
      gap={6}
      gridTemplateColumns={{ base: '1fr', lg: 'repeat(3, 1fr)' }}
      p={5}
    >
      <Stack gap={3}>
        <Heading color={ui.colors.primaryText} fontSize="md">
          Toad
        </Heading>
        <Stack gap={1}>
          {booking.rooms.map((room) => (
            <Text key={room.roomId}>
              {getAdminRoomName(room.roomId)} ({room.guests} {getAdminGuestUnit(room.guests)}) - {room.nightlyPrice} EUR / öö
            </Text>
          ))}
          <Text color={ui.colors.text} fontWeight="900">
            Kokku: {booking.roomTotal} EUR
          </Text>
        </Stack>
      </Stack>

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

      <Stack gap={3}>
        <Heading color={ui.colors.primaryText} fontSize="md">
          Transport
        </Heading>
        <Stack gap={1}>
          <Text>{getAdminTransportName(booking.transportId) ?? '-'}</Text>
          <Text color={ui.colors.text} fontWeight="900">
            Kokku: {booking.transportTotal} EUR
          </Text>
        </Stack>
      </Stack>
    </Grid>
  )
}
