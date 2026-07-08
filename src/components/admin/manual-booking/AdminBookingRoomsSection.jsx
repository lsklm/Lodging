import { Flex, Grid, Heading, Stack, Text } from '@chakra-ui/react'
import { ui } from '../../../styles/ui'
import { AdminCard } from '../shared/AdminCard'
import { AdminField, AdminInput } from '../shared/AdminFields'
import { AdminSwitch } from '../shared/AdminSwitch'
import { MobileNumberStepper } from '../../shared/MobileNumberStepper'

export function AdminBookingRoomsSection({
  form,
  rooms,
  onRoomGuestsChange,
  onRoomToggle,
}) {
  return (
    <AdminCard>
      <AdminCard.Body>
        <Stack gap={4}>
          <Heading as="h2" color={ui.colors.primaryText} fontSize="xl">
            Toad
          </Heading>
          <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' }}>
            {rooms.map((room) => {
              const selected = form.roomIds.includes(room.id)

              return (
                <AdminCard
                  bg={selected ? ui.colors.selectedBg : 'white'}
                  borderColor={selected ? ui.colors.primary : ui.colors.border}
                  key={room.id}
                >
                  <AdminCard.Body>
                    <Stack gap={3}>
                      <Grid alignItems="center" gap={3} gridTemplateColumns="1fr auto">
                        <Text color={ui.colors.primaryText} fontWeight="900">{room.nameEt}</Text>
                        <AdminSwitch
                          active={selected}
                          activeLabel="Valitud"
                          ariaLabel="Muuda toa valikut"
                          inactiveLabel="Vali"
                          onChange={() => onRoomToggle(room)}
                        />
                      </Grid>
                      {selected && (
                        <AdminField label="Külalisi selles toas" maxW="180px">
                          <Flex align="center" gap={2}>
                            <AdminInput
                              max={room.sleeps}
                              min="1"
                              type="number"
                              value={form.roomGuestCounts[room.id] ?? 1}
                              onChange={(event) => onRoomGuestsChange(room, event.target.value)}
                            />
                            <MobileNumberStepper
                              max={room.sleeps}
                              value={form.roomGuestCounts[room.id] ?? 1}
                              onChange={(value) => onRoomGuestsChange(room, value)}
                            />
                          </Flex>
                        </AdminField>
                      )}
                    </Stack>
                  </AdminCard.Body>
                </AdminCard>
              )
            })}
          </Grid>
        </Stack>
      </AdminCard.Body>
    </AdminCard>
  )
}
