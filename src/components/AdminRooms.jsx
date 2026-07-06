import {
  Box,
  Button,
  Card,
  Container,
  Field,
  Grid,
  Heading,
  Input,
  Stack,
  Text,
  Textarea,
} from '@chakra-ui/react'
import { useCallback, useEffect, useState } from 'react'
import { AdminMenu } from './AdminMenu'

function getInitialCredentials() {
  return {
    user: sessionStorage.getItem('adminUser') ?? '',
    password: sessionStorage.getItem('adminPassword') ?? '',
  }
}

function getAdminAuthHeader(credentials) {
  return `Basic ${btoa(`${credentials.user}:${credentials.password}`)}`
}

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
  const [credentials, setCredentials] = useState(getInitialCredentials)
  const [rooms, setRooms] = useState([])
  const [error, setError] = useState('')
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [savingRoomId, setSavingRoomId] = useState(null)

  const loadRooms = useCallback(async (nextCredentials) => {
    setIsLoading(true)
    setError('')

    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/rooms`, {
        headers: {
          Authorization: getAdminAuthHeader(nextCredentials),
        },
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || 'Tube ei õnnestunud laadida.')
      }

      sessionStorage.setItem('adminUser', nextCredentials.user)
      sessionStorage.setItem('adminPassword', nextCredentials.password)
      setCredentials(nextCredentials)
      setIsAuthenticated(true)
      setRooms((result.rooms ?? []).map(normalizeRoom))
    } catch (loadError) {
      setIsAuthenticated(false)
      setRooms([])
      setError(loadError.message)
    } finally {
      setIsLoading(false)
    }
  }, [apiBaseUrl])

  useEffect(() => {
    const savedCredentials = getInitialCredentials()

    if (savedCredentials.user && savedCredentials.password) {
      loadRooms(savedCredentials)
    }
  }, [loadRooms])

  function submitLogin(event) {
    event.preventDefault()
    loadRooms(credentials)
  }

  function updateCredential(key, value) {
    setCredentials((current) => ({
      ...current,
      [key]: value,
    }))
  }

  function logout() {
    sessionStorage.removeItem('adminUser')
    sessionStorage.removeItem('adminPassword')
    setCredentials({ user: '', password: '' })
    setIsAuthenticated(false)
    setRooms([])
  }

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
    setError('')

    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/rooms/${room.id}`, {
        body: JSON.stringify(getRoomPayload(room)),
        headers: {
          Authorization: getAdminAuthHeader(credentials),
          'Content-Type': 'application/json',
        },
        method: 'PUT',
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || result.errors?.join(' ') || 'Tuba ei õnnestunud salvestada.')
      }

      await loadRooms(credentials)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSavingRoomId(null)
    }
  }

  return (
    <Box minH="100vh" bg="#f6fbfb" color="#102a33">
      <Container maxW="1180px" px={{ base: 4, md: 6 }} py={8}>
        <Stack gap={6}>
          <Grid alignItems="center" gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr auto' }}>
            <Box>
              <Heading color="#0b3d4a">Toad</Heading>
              <Text color="#5d737b">Muuda tubade nimesid, mahutavust ja hindu</Text>
            </Box>
            <AdminMenu activePage="rooms" isAuthenticated={isAuthenticated} onLogout={logout} />
          </Grid>

          {!isAuthenticated && (
            <Card.Root bg="white" borderColor="#dbeeee" borderRadius="2xl" maxW="420px">
              <Card.Body>
                <Stack as="form" gap={4} onSubmit={submitLogin}>
                  <Field.Root required>
                    <Field.Label>Kasutajanimi</Field.Label>
                    <Input
                      bg="#f8fcfc"
                      borderRadius="2xl"
                      value={credentials.user}
                      onChange={(event) => updateCredential('user', event.target.value)}
                    />
                  </Field.Root>
                  <Field.Root required>
                    <Field.Label>Parool</Field.Label>
                    <Input
                      bg="#f8fcfc"
                      borderRadius="2xl"
                      type="password"
                      value={credentials.password}
                      onChange={(event) => updateCredential('password', event.target.value)}
                    />
                  </Field.Root>
                  {error && (
                    <Box bg="#fff1f2" borderRadius="2xl" color="#9f1239" p={3}>
                      <Text fontSize="sm">{error}</Text>
                    </Box>
                  )}
                  <Button
                    bg="#0f766e"
                    borderRadius="2xl"
                    color="white"
                    loading={isLoading}
                    type="submit"
                  >
                    Logi sisse
                  </Button>
                </Stack>
              </Card.Body>
            </Card.Root>
          )}

          {isAuthenticated && (
            <Stack gap={4}>
              {error && (
                <Box bg="#fff1f2" borderRadius="2xl" color="#9f1239" p={3}>
                  <Text fontSize="sm">{error}</Text>
                </Box>
              )}

              {rooms.map((room) => (
                <Card.Root bg="white" borderColor="#dbeeee" borderRadius="2xl" key={room.id}>
                  <Card.Body>
                    <Stack gap={6}>
                      <Grid alignItems="start" gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr auto' }}>
                        <Box>
                          <Heading as="h2" color="#0b3d4a" fontSize="xl">
                            {room.nameEt || room.id}
                          </Heading>
                        </Box>
                        <Stack align={{ base: 'flex-start', md: 'flex-end' }} gap={2}>
                          <Button
                            aria-checked={room.active}
                            aria-label="Muuda toa olekut"
                            bg={room.active ? '#d9f0ee' : '#fff1f2'}
                            borderColor={room.active ? '#8fcfca' : '#fecdd3'}
                            borderRadius="full"
                            color={room.active ? '#0b3d4a' : '#be123c'}
                            gap={2}
                            minW="132px"
                            role="switch"
                            size="sm"
                            variant="outline"
                            disabled={savingRoomId === room.id}
                            onClick={() => updateRoomStatus(room)}
                          >
                            <Box
                              bg={room.active ? '#0f766e' : '#be123c'}
                              borderRadius="full"
                              h="16px"
                              position="relative"
                              w="32px"
                            >
                              <Box
                                bg="white"
                                borderRadius="full"
                                h="12px"
                                left={room.active ? '17px' : '3px'}
                                position="absolute"
                                top="2px"
                                transition="left 0.15s ease"
                                w="12px"
                              />
                            </Box>
                            {room.active ? 'Aktiivne' : 'Peidetud'}
                          </Button>
                        </Stack>
                      </Grid>

                      <Stack gap={3}>
                        <Heading as="h3" color="#0b3d4a" fontSize="lg">
                          Nimed ja kirjeldused
                        </Heading>
                        <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr 1fr' }}>
                          <Field.Root required>
                            <Field.Label>Eestikeelne nimi</Field.Label>
                            <Input
                              bg="#f8fcfc"
                              borderRadius="2xl"
                              value={room.nameEt}
                              onChange={(event) => updateRoom(room.id, 'nameEt', event.target.value)}
                            />
                          </Field.Root>
                          <Field.Root required>
                            <Field.Label>Ingliskeelne nimi</Field.Label>
                            <Input
                              bg="#f8fcfc"
                              borderRadius="2xl"
                              value={room.nameEn}
                              onChange={(event) => updateRoom(room.id, 'nameEn', event.target.value)}
                            />
                          </Field.Root>
                        </Grid>
                        <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr 1fr' }}>
                          <Field.Root>
                            <Field.Label>Eestikeelne kirjeldus</Field.Label>
                            <Textarea
                              bg="#f8fcfc"
                              borderRadius="2xl"
                              maxLength={255}
                              rows={3}
                              value={room.descriptionEt}
                              onChange={(event) => updateRoom(room.id, 'descriptionEt', event.target.value)}
                            />
                          </Field.Root>
                          <Field.Root>
                            <Field.Label>Ingliskeelne kirjeldus</Field.Label>
                            <Textarea
                              bg="#f8fcfc"
                              borderRadius="2xl"
                              maxLength={255}
                              rows={3}
                              value={room.descriptionEn}
                              onChange={(event) => updateRoom(room.id, 'descriptionEn', event.target.value)}
                            />
                          </Field.Root>
                        </Grid>
                      </Stack>

                      <Grid gap={8} gridTemplateColumns={{ base: '1fr', lg: '1fr 1fr' }}>
                        <Stack gap={3}>
                          <Heading as="h3" color="#0b3d4a" fontSize="lg">
                            Seaded
                          </Heading>
                          <Grid
                            alignItems="end"
                            gap={{ base: 3, md: 4 }}
                            gridTemplateColumns={{ base: '78px 70px 190px', md: '94px 88px 220px' }}
                          >
                            <Field.Root required>
                              <Field.Label whiteSpace="nowrap">Külalisi max</Field.Label>
                              <Input
                                bg="#f8fcfc"
                                borderRadius="2xl"
                                min="1"
                                type="number"
                                value={room.sleeps}
                                onChange={(event) => updateRoom(room.id, 'sleeps', event.target.value)}
                              />
                            </Field.Root>
                            <Field.Root required>
                              <Field.Label whiteSpace="nowrap">Järjekord</Field.Label>
                              <Input
                                bg="#f8fcfc"
                                borderRadius="2xl"
                                min="0"
                                type="number"
                                value={room.sortOrder}
                                onChange={(event) => updateRoom(room.id, 'sortOrder', event.target.value)}
                              />
                            </Field.Root>
                            <Field.Root>
                              <Field.Label whiteSpace="nowrap">Hinnastamine</Field.Label>
                              <Box
                                as="select"
                                bg="#f8fcfc"
                                border="1px solid #dbeeee"
                                borderRadius="2xl"
                                h="40px"
                                px={3}
                                value={room.priceUnit}
                                onChange={(event) => updateRoom(room.id, 'priceUnit', event.target.value)}
                              >
                                <option value="guest">Külaliste arvu järgi</option>
                                <option value="room">Kogu tuba</option>
                              </Box>
                            </Field.Root>
                          </Grid>
                        </Stack>

                        <Stack gap={3}>
                          <Heading as="h3" color="#0b3d4a" fontSize="lg">
                            Hinnad
                          </Heading>
                          {room.priceUnit === 'room' ? (
                            <Field.Root required maxW="220px">
                              <Field.Label>Toa hind / öö</Field.Label>
                              <Input
                                bg="#f8fcfc"
                                borderRadius="2xl"
                                min="0"
                                step="0.01"
                                type="number"
                                value={room.tiers[0]?.price ?? '0'}
                                onChange={(event) => updateTier(room.id, 0, 'price', event.target.value)}
                              />
                            </Field.Root>
                          ) : (
                            <Stack gap={3}>
                              {room.tiers.map((tier, tierIndex) => (
                                <Grid
                                  alignItems="end"
                                  gap={3}
                                  gridTemplateColumns={{ base: '1fr', md: '150px 170px auto' }}
                                  key={`${room.id}-${tierIndex}`}
                                >
                                  <Field.Root required>
                                    <Field.Label>Alates külalistest</Field.Label>
                                    <Input
                                      bg="#f8fcfc"
                                      borderRadius="2xl"
                                      min="1"
                                      type="number"
                                      value={tier.minGuests}
                                      onChange={(event) => updateTier(room.id, tierIndex, 'minGuests', event.target.value)}
                                    />
                                  </Field.Root>
                                  <Field.Root required>
                                    <Field.Label>Hind / öö</Field.Label>
                                    <Input
                                      bg="#f8fcfc"
                                      borderRadius="2xl"
                                      min="0"
                                      step="0.01"
                                      type="number"
                                      value={tier.price}
                                      onChange={(event) => updateTier(room.id, tierIndex, 'price', event.target.value)}
                                    />
                                  </Field.Root>
                                  <Button
                                    borderRadius="2xl"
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
                                borderRadius="2xl"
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
                        bg="#0f766e"
                        borderRadius="2xl"
                        color="white"
                        loading={savingRoomId === room.id}
                        onClick={() => saveRoom(room)}
                      >
                        Salvesta tuba
                      </Button>
                    </Stack>
                  </Card.Body>
                </Card.Root>
              ))}
            </Stack>
          )}
        </Stack>
      </Container>
    </Box>
  )
}
