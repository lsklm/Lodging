import {
  Box,
  Button,
  Grid,
  Heading,
  Stack,
} from '@chakra-ui/react'
import { useCallback, useState } from 'react'
import { useAdminResource } from '../../hooks/useAdminResource'
import { useAdminSave } from '../../hooks/useAdminSave'
import { ui } from '../../styles/ui'
import { AdminAlert } from './shared/AdminAlert'
import { AdminCard } from './shared/AdminCard'
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from './shared/AdminFields'
import { AdminLoginCard } from './shared/AdminLoginCard'
import { AdminPageShell } from './shared/AdminPageShell'
import { AdminSwitch } from './shared/AdminSwitch'

function normalizeRoom(room) {
  return {
    ...room,
    active: Boolean(room.active),
    descriptionEn: room.descriptionEn ?? '',
    descriptionEt: room.descriptionEt ?? '',
    sleeps: String(room.sleeps),
    sortOrder: String(room.sortOrder),
    tiers: room.priceUnit === 'room'
      ? [{ minGuests: '1', price: String(room.tiers[0]?.price ?? 0), active: true }]
      : room.tiers.map((tier) => ({
          minGuests: String(tier.minGuests),
          price: String(tier.price),
          active: tier.active,
        })),
  }
}

function getRoomPayload(room) {
  return {
    active: room.active,
    descriptionEn: room.descriptionEn,
    descriptionEt: room.descriptionEt,
    nameEn: room.nameEn,
    nameEt: room.nameEt,
    priceUnit: room.priceUnit,
    sleeps: Number(room.sleeps),
    sortOrder: Number(room.sortOrder),
    tiers: room.priceUnit === 'room'
      ? [{ minGuests: 1, price: Number(room.tiers[0]?.price ?? 0), active: true }]
      : room.tiers.map((tier) => ({
          minGuests: Number(tier.minGuests),
          price: Number(tier.price),
          active: tier.active !== false,
        })),
  }
}

export function AdminRooms({ apiBaseUrl }) {
  const [rooms, setRooms] = useState([])
  const [savingRoomId, setSavingRoomId] = useState(null)

  const handleRoomsLoaded = useCallback((result) => {
    setRooms((result.rooms ?? []).map(normalizeRoom))
  }, [])

  const clearRooms = useCallback(() => {
    setRooms([])
  }, [])

  const admin = useAdminResource({
    apiBaseUrl,
    loadErrorMessage: 'Tube ei õnnestunud laadida.',
    onLoad: handleRoomsLoaded,
    onLogout: clearRooms,
    path: '/api/admin/rooms',
  })
  const { isSaving, saveAdminData } = useAdminSave({
    admin,
    apiBaseUrl,
    fallbackError: 'Tuba ei õnnestunud salvestada.',
  })

  function updateRoom(roomId, key, value) {
    setRooms((current) => current.map((room) => (
      room.id === roomId ? { ...room, [key]: value } : room
    )))
  }

  function updateRoomStatus(room) {
    const nextRoom = {
      ...room,
      active: !room.active,
    }

    setRooms((current) => current.map((candidate) => (
      candidate.id === room.id ? nextRoom : candidate
    )))
    saveRoom(nextRoom)
  }

  function updateTier(roomId, tierIndex, key, value) {
    setRooms((current) => current.map((room) => {
      if (room.id !== roomId) {
        return room
      }

      return {
        ...room,
        tiers: room.tiers.map((tier, index) => (
          index === tierIndex ? { ...tier, [key]: value } : tier
        )),
      }
    }))
  }

  function addTier(roomId) {
    setRooms((current) => current.map((room) => {
      if (room.id !== roomId) {
        return room
      }

      const nextMinGuests = room.tiers.length + 1

      return {
        ...room,
        tiers: [...room.tiers, { minGuests: String(nextMinGuests), price: '0', active: true }],
      }
    }))
  }

  function removeTier(roomId, tierIndex) {
    setRooms((current) => current.map((room) => {
      if (room.id !== roomId || room.tiers.length <= 1) {
        return room
      }

      return {
        ...room,
        tiers: room.tiers.filter((_tier, index) => index !== tierIndex),
      }
    }))
  }

  async function saveRoom(room) {
    setSavingRoomId(room.id)
    await saveAdminData({
      body: getRoomPayload(room),
      pathOverride: `/api/admin/rooms/${room.id}`,
    })
    setSavingRoomId(null)
  }

  if (!admin.isAuthenticated) {
    return (
      <AdminLoginCard
        credentials={admin.credentials}
        error={admin.error}
        isLoading={admin.isLoading}
        onCredentialChange={admin.updateCredential}
        onSubmit={admin.submitLogin}
      />
    )
  }

  return (
    <AdminPageShell
      activePage="rooms"
      subtitle="Muuda tubade nimesid, mahutavust ja hindu"
      title="Toad"
      onLogout={admin.logout}
    >
      <Stack gap={4}>
        <AdminAlert>{admin.error}</AdminAlert>

              {rooms.map((room) => (
                <AdminCard key={room.id}>
                  <AdminCard.Body>
                    <Stack gap={6}>
                      <Grid alignItems="start" gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr auto' }}>
                        <Box>
                          <Heading as="h2" color={ui.colors.primaryText} fontSize="xl">
                            {room.nameEt || room.id}
                          </Heading>
                        </Box>
                        <Stack align={{ base: 'flex-start', md: 'flex-end' }} gap={2}>
                          <AdminSwitch
                            active={room.active}
                            ariaLabel="Muuda toa olekut"
                            disabled={savingRoomId === room.id}
                            onChange={() => updateRoomStatus(room)}
                          />
                        </Stack>
                      </Grid>

                      <Stack gap={3}>
                        <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                          Nimed ja kirjeldused
                        </Heading>
                        <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr 1fr' }}>
                          <AdminField label="Eestikeelne nimi" required>
                            <AdminInput
                              value={room.nameEt}
                              onChange={(event) => updateRoom(room.id, 'nameEt', event.target.value)}
                            />
                          </AdminField>
                          <AdminField label="Ingliskeelne nimi" required>
                            <AdminInput
                              value={room.nameEn}
                              onChange={(event) => updateRoom(room.id, 'nameEn', event.target.value)}
                            />
                          </AdminField>
                        </Grid>
                        <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr 1fr' }}>
                          <AdminField label="Eestikeelne kirjeldus">
                            <AdminTextarea
                              maxLength={255}
                              rows={3}
                              value={room.descriptionEt}
                              onChange={(event) => updateRoom(room.id, 'descriptionEt', event.target.value)}
                            />
                          </AdminField>
                          <AdminField label="Ingliskeelne kirjeldus">
                            <AdminTextarea
                              maxLength={255}
                              rows={3}
                              value={room.descriptionEn}
                              onChange={(event) => updateRoom(room.id, 'descriptionEn', event.target.value)}
                            />
                          </AdminField>
                        </Grid>
                      </Stack>

                      <Grid gap={8} gridTemplateColumns={{ base: '1fr', lg: '1fr 1fr' }}>
                        <Stack gap={3}>
                          <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                            Seaded
                          </Heading>
                          <Grid
                            alignItems="end"
                            gap={{ base: 3, md: 4 }}
                            gridTemplateColumns={{ base: '78px 70px 190px', md: '94px 88px 220px' }}
                          >
                            <AdminField label="Külalisi max" labelWhiteSpace="nowrap" required>
                              <AdminInput
                                min="1"
                                type="number"
                                value={room.sleeps}
                                onChange={(event) => updateRoom(room.id, 'sleeps', event.target.value)}
                              />
                            </AdminField>
                            <AdminField label="Järjekord" labelWhiteSpace="nowrap" required>
                              <AdminInput
                                min="0"
                                type="number"
                                value={room.sortOrder}
                                onChange={(event) => updateRoom(room.id, 'sortOrder', event.target.value)}
                              />
                            </AdminField>
                            <AdminField label="Hinnastamine" labelWhiteSpace="nowrap">
                              <AdminSelect
                                value={room.priceUnit}
                                onChange={(event) => updateRoom(room.id, 'priceUnit', event.target.value)}
                              >
                                <option value="guest">Külaliste arvu järgi</option>
                                <option value="room">Kogu tuba</option>
                              </AdminSelect>
                            </AdminField>
                          </Grid>
                        </Stack>

                        <Stack gap={3}>
                          <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                            Hinnad
                          </Heading>
                          {room.priceUnit === 'room' ? (
                            <AdminField label="Toa hind / öö" maxW="220px" required>
                              <AdminInput
                                min="0"
                                step="0.01"
                                type="number"
                                value={room.tiers[0]?.price ?? '0'}
                                onChange={(event) => updateTier(room.id, 0, 'price', event.target.value)}
                              />
                            </AdminField>
                          ) : (
                            <Stack gap={3}>
                              {room.tiers.map((tier, tierIndex) => (
                                <Grid
                                  alignItems="end"
                                  gap={3}
                                  gridTemplateColumns={{ base: '1fr', md: '150px 170px auto' }}
                                  key={`${room.id}-${tierIndex}`}
                                >
                                  <AdminField label="Alates külalistest" required>
                                    <AdminInput
                                      min="1"
                                      type="number"
                                      value={tier.minGuests}
                                      onChange={(event) => updateTier(room.id, tierIndex, 'minGuests', event.target.value)}
                                    />
                                  </AdminField>
                                  <AdminField label="Hind / öö" required>
                                    <AdminInput
                                      min="0"
                                      step="0.01"
                                      type="number"
                                      value={tier.price}
                                      onChange={(event) => updateTier(room.id, tierIndex, 'price', event.target.value)}
                                    />
                                  </AdminField>
                                  <Button
                                    borderRadius={ui.radii.control}
                                    disabled={room.tiers.length <= 1}
                                    variant="outline"
                                    onClick={() => removeTier(room.id, tierIndex)}
                                  >
                                    Eemalda
                                  </Button>
                                </Grid>
                              ))}
                              <Button
                                alignSelf="flex-start"
                                borderRadius={ui.radii.control}
                                variant="outline"
                                onClick={() => addTier(room.id)}
                              >
                                Lisa hinnatase
                              </Button>
                            </Stack>
                          )}
                        </Stack>
                      </Grid>

                      <Button
                        alignSelf="flex-start"
                        bg={ui.colors.primary}
                        borderRadius={ui.radii.control}
                        color="white"
                        loading={savingRoomId === room.id || isSaving}
                        onClick={() => saveRoom(room)}
                      >
                        Salvesta tuba
                      </Button>
                    </Stack>
                  </AdminCard.Body>
                </AdminCard>
              ))}
      </Stack>
    </AdminPageShell>
  )
}
