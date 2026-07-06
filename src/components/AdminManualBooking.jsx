import { Button, Flex, Grid, Heading, Stack, Text } from '@chakra-ui/react'
import { useCallback, useEffect, useState } from 'react'
import { useAdminResource } from '../hooks/useAdminResource'
import { useAdminSave } from '../hooks/useAdminSave'
import { getNights } from '../utils/booking'
import { AvailabilityCalendarModal } from './AvailabilityCalendarModal'
import { AdminAlert } from './AdminAlert'
import { AdminCard } from './AdminCard'
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from './AdminFields'
import { AdminLoginCard } from './AdminLoginCard'
import { AdminPageShell } from './AdminPageShell'
import { AdminSwitch } from './AdminSwitch'
import { MobileNumberStepper } from './MobileNumberStepper'

function addDays(dateValue, days) {
  const date = new Date(`${dateValue}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)

  return date.toISOString().slice(0, 10)
}

function getToday() {
  return new Date().toISOString().slice(0, 10)
}

function getInitialForm() {
  const checkIn = getToday()

  return {
    checkIn,
    checkOut: addDays(checkIn, 1),
    customer: {
      email: '',
      message: '',
      name: '',
      phone: '',
    },
    roomGuestCounts: {},
    roomIds: [],
    saunaEvenings: 0,
    saunaHours: 0,
    saunaId: 'none',
    status: 'confirmed',
    transportId: 'none',
  }
}

function getInitialFormWithRoom(rooms) {
  const form = getInitialForm()

  if (rooms.length === 0) {
    return form
  }

  return {
    ...form,
    roomGuestCounts: {
      [rooms[0].id]: 1,
    },
    roomIds: [rooms[0].id],
  }
}

function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function getInitialFormFromSearch() {
  const form = getInitialForm()
  const searchParams = new URLSearchParams(window.location.search)
  const checkIn = searchParams.get('checkIn')
  const checkOut = searchParams.get('checkOut')

  if (!isIsoDate(checkIn)) {
    return form
  }

  return {
    ...form,
    checkIn,
    checkOut: isIsoDate(checkOut) && getNights(checkIn, checkOut) > 0
      ? checkOut
      : addDays(checkIn, 1),
  }
}

function getFormFromBooking(booking) {
  return {
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    customer: {
      email: booking.customerEmail ?? '',
      message: booking.customerMessage ?? '',
      name: booking.customerName ?? '',
      phone: booking.customerPhone ?? '',
    },
    roomGuestCounts: Object.fromEntries(
      booking.rooms.map((room) => [room.roomId, Number(room.guests)]),
    ),
    roomIds: booking.rooms.map((room) => room.roomId),
    saunaEvenings: Number(booking.saunaEvenings ?? 0),
    saunaHours: Number(booking.saunaHours ?? 0),
    saunaId: booking.saunaId ?? 'none',
    status: booking.status ?? 'confirmed',
    transportId: booking.transportId ?? 'none',
  }
}

function getTotalGuests(roomGuestCounts) {
  return Object.values(roomGuestCounts).reduce((total, guests) => total + Number(guests || 0), 0)
}

function getSelectedRooms(rooms, roomIds) {
  return roomIds
    .map((roomId) => rooms.find((room) => room.id === roomId))
    .filter(Boolean)
}

function getSelectedRoomCapacity(rooms, roomIds) {
  return getSelectedRooms(rooms, roomIds).reduce((total, room) => total + room.sleeps, 0)
}

function getRoomGuestCountsForTotal({ currentCounts, roomIds, rooms, totalGuests }) {
  const selectedRooms = getSelectedRooms(rooms, roomIds)

  if (selectedRooms.length === 0) {
    return {}
  }

  const minGuests = selectedRooms.length
  const maxGuests = getSelectedRoomCapacity(rooms, roomIds)
  const targetGuests = Math.min(Math.max(Number(totalGuests || minGuests), minGuests), maxGuests)
  const counts = {}

  selectedRooms.forEach((room) => {
    counts[room.id] = Math.min(Math.max(Number(currentCounts[room.id] ?? 1), 1), room.sleeps)
  })

  function getCurrentTotal() {
    return Object.values(counts).reduce((total, guests) => total + guests, 0)
  }

  selectedRooms.slice().reverse().forEach((room) => {
    while (getCurrentTotal() > targetGuests && counts[room.id] > 1) {
      counts[room.id] -= 1
    }
  })

  selectedRooms.forEach((room) => {
    while (getCurrentTotal() < targetGuests && counts[room.id] < room.sleeps) {
      counts[room.id] += 1
    }
  })

  return counts
}

export function AdminManualBooking({ apiBaseUrl, bookingId }) {
  const isEditing = Boolean(bookingId)
  const [form, setForm] = useState(() => (
    isEditing ? getInitialForm() : getInitialFormFromSearch()
  ))
  const [rooms, setRooms] = useState([])
  const [saunaOptions, setSaunaOptions] = useState([])
  const [transportOptions, setTransportOptions] = useState([])
  const [savedMessage, setSavedMessage] = useState('')
  const [calendarBooking, setCalendarBooking] = useState(null)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [loadedBookingId, setLoadedBookingId] = useState(null)
  const [isLoadingBooking, setIsLoadingBooking] = useState(false)

  const handleOptionsLoaded = useCallback((result) => {
    const nextRooms = result.rooms ?? []

    setRooms(nextRooms)
    setSaunaOptions(result.saunaOptions ?? [])
    setTransportOptions(result.transportOptions ?? [])
    setCalendarBooking(result.calendarBooking ?? null)
    setForm((current) => {
      if (isEditing || current.roomIds.length > 0 || nextRooms.length === 0) {
        return current
      }

      return {
        ...current,
        roomGuestCounts: {
          [nextRooms[0].id]: 1,
        },
        roomIds: [nextRooms[0].id],
      }
    })
  }, [isEditing])

  const clearOptions = useCallback(() => {
    setRooms([])
    setSaunaOptions([])
    setTransportOptions([])
    setSavedMessage('')
    setCalendarBooking(null)
    setLoadedBookingId(null)
  }, [])

  const admin = useAdminResource({
    apiBaseUrl,
    loadErrorMessage: 'Broneeringu valikuid ei õnnestunud laadida.',
    onLoad: handleOptionsLoaded,
    onLogout: clearOptions,
    path: '/api/admin/booking-options',
  })
  const { isSaving, saveAdminData } = useAdminSave({
    admin,
    apiBaseUrl,
    fallbackError: isEditing
      ? 'Broneeringut ei õnnestunud salvestada.'
      : 'Broneeringut ei õnnestunud lisada.',
    path: '/api/admin/bookings',
  })
  const {
    authHeader,
    isAuthenticated,
    setError,
  } = admin

  useEffect(() => {
    if (!isEditing || !isAuthenticated || loadedBookingId === bookingId) {
      return undefined
    }

    let cancelled = false

    async function loadBooking() {
      setIsLoadingBooking(true)
      setSavedMessage('')
      setError('')

      try {
        const response = await fetch(`${apiBaseUrl}/api/admin/bookings/${bookingId}`, {
          headers: {
            Authorization: authHeader,
          },
        })
        const result = await response.json().catch(() => ({}))

        if (!response.ok) {
          throw new Error(result.error || 'Broneeringut ei õnnestunud laadida.')
        }

        if (!cancelled) {
          setForm(getFormFromBooking(result.booking))
          setLoadedBookingId(bookingId)
        }
      } catch (error) {
        if (!cancelled) {
          setError(error.message)
        }
      } finally {
        if (!cancelled) {
          setIsLoadingBooking(false)
        }
      }
    }

    loadBooking()

    return () => {
      cancelled = true
    }
  }, [apiBaseUrl, authHeader, bookingId, isAuthenticated, isEditing, loadedBookingId, setError])
  const totalGuests = getTotalGuests(form.roomGuestCounts)
  const selectedRoomCapacity = getSelectedRoomCapacity(rooms, form.roomIds)
  const maxSaunaEvenings = Math.max(getNights(form.checkIn, form.checkOut), 1)

  function updateForm(key, value) {
    setSavedMessage('')
    setForm((current) => {
      if (key === 'saunaId') {
        return {
          ...current,
          saunaEvenings: value === 'none'
            ? 0
            : Math.min(Math.max(current.saunaEvenings, 1), getNights(current.checkIn, current.checkOut) || 1),
          saunaHours: value === 'none' ? 0 : Math.max(current.saunaHours, 1),
          saunaId: value,
        }
      }

      if (key === 'checkIn') {
        return {
          ...current,
          checkIn: value,
          checkOut: current.checkOut > value ? current.checkOut : addDays(value, 1),
          saunaEvenings: current.saunaId === 'none'
            ? 0
            : Math.min(Math.max(current.saunaEvenings, 1), getNights(value, current.checkOut > value ? current.checkOut : addDays(value, 1)) || 1),
        }
      }

      if (key === 'checkOut') {
        return {
          ...current,
          checkOut: value,
          saunaEvenings: current.saunaId === 'none'
            ? 0
            : Math.min(Math.max(current.saunaEvenings, 1), getNights(current.checkIn, value) || 1),
        }
      }

      if (key === 'saunaEvenings') {
        return {
          ...current,
          saunaEvenings: current.saunaId === 'none'
            ? 0
            : Math.min(Math.max(Number(value || 1), 1), getNights(current.checkIn, current.checkOut) || 1),
        }
      }

      return {
        ...current,
        [key]: value,
      }
    })
  }

  function updateCustomer(key, value) {
    setSavedMessage('')
    setForm((current) => ({
      ...current,
      customer: {
        ...current.customer,
        [key]: value,
      },
    }))
  }

  function toggleRoom(room) {
    setSavedMessage('')
    setForm((current) => {
      const selected = current.roomIds.includes(room.id)
      const totalGuests = getTotalGuests(current.roomGuestCounts)
      const roomIds = selected
        ? current.roomIds.filter((roomId) => roomId !== room.id)
        : [...current.roomIds, room.id]
      const roomGuestCounts = { ...current.roomGuestCounts }

      if (selected) {
        delete roomGuestCounts[room.id]
      }

      return {
        ...current,
        roomGuestCounts: getRoomGuestCountsForTotal({
          currentCounts: roomGuestCounts,
          roomIds,
          rooms,
          totalGuests,
        }),
        roomIds,
      }
    })
  }

  function updateRoomGuests(room, value) {
    setSavedMessage('')
    const guests = Math.min(Math.max(Number(value || 1), 1), room.sleeps)

    setForm((current) => ({
      ...current,
      roomGuestCounts: {
        ...current.roomGuestCounts,
        [room.id]: guests,
      },
    }))
  }

  function updateTotalGuests(value) {
    setSavedMessage('')
    setForm((current) => {
      if (current.roomIds.length === 0) {
        return current
      }

      return {
        ...current,
        roomGuestCounts: getRoomGuestCountsForTotal({
          currentCounts: current.roomGuestCounts,
          roomIds: current.roomIds,
          rooms,
          totalGuests: value,
        }),
      }
    })
  }

  async function submitBooking(event) {
    event.preventDefault()
    setSavedMessage('')

    await saveAdminData({
      body: {
        ...form,
        customer: {
          email: form.customer.email.trim(),
          message: form.customer.message.trim(),
          name: form.customer.name.trim(),
          phone: form.customer.phone.trim(),
        },
        guests: totalGuests,
      },
      method: isEditing ? 'PUT' : 'POST',
      onSuccess: (result) => {
        if (isEditing) {
          setSavedMessage(`Broneering #${result.bookingId} salvestatud.`)
          return
        }

        setSavedMessage(`Broneering #${result.bookingId} lisatud.`)
        setForm(getInitialFormWithRoom(rooms))
      },
      pathOverride: isEditing ? `/api/admin/bookings/${bookingId}` : undefined,
      reload: false,
    })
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
      activePage={isEditing ? 'bookings' : 'new-booking'}
      subtitle={isEditing
        ? 'Muuda broneeringu andmeid. E-kirja ei saadeta.'
        : 'Lisa broneering käsitsi. E-kirja ei saadeta.'}
      title={isEditing ? `Muuda broneeringut #${bookingId}` : 'Lisa broneering'}
      onLogout={admin.logout}
    >
      <Stack as="form" gap={4} onSubmit={submitBooking}>
        <AdminAlert>{admin.error}</AdminAlert>
        <AdminAlert tone="success">{savedMessage}</AdminAlert>
        <AdminAlert tone="success">{isLoadingBooking ? 'Laadin broneeringut...' : ''}</AdminAlert>

        <Button
          alignSelf="flex-end"
          bg="#d9f0ee"
          border="1px solid #8fcfca"
          borderRadius="2xl"
          color="#0b3d4a"
          onClick={() => setCalendarOpen(true)}
        >
          Saadavuse kalender
        </Button>

        <AdminCard>
          <AdminCard.Body>
            <Stack gap={5}>
              <Heading as="h2" color="#0b3d4a" fontSize="xl">
                Põhiandmed
              </Heading>
              <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: 'repeat(4, 1fr)' }}>
                <AdminField label="Saabumine" required>
                  <AdminInput
                    type="date"
                    value={form.checkIn}
                    onChange={(event) => updateForm('checkIn', event.target.value)}
                  />
                </AdminField>
                <AdminField label="Lahkumine" required>
                  <AdminInput
                    min={addDays(form.checkIn, 1)}
                    type="date"
                    value={form.checkOut}
                    onChange={(event) => updateForm('checkOut', event.target.value)}
                  />
                </AdminField>
                <AdminField label="Külalisi kokku">
                  <Flex align="center" gap={2}>
                    <AdminInput
                      max={selectedRoomCapacity || 1}
                      min={Math.max(form.roomIds.length, 1)}
                      type="number"
                      value={totalGuests}
                      onChange={(event) => updateTotalGuests(event.target.value)}
                    />
                    <MobileNumberStepper
                      max={selectedRoomCapacity || 1}
                      min={Math.max(form.roomIds.length, 1)}
                      value={totalGuests}
                      onChange={updateTotalGuests}
                    />
                  </Flex>
                </AdminField>
                <AdminField label="Olek">
                  <AdminSelect value={form.status} onChange={(event) => updateForm('status', event.target.value)}>
                    <option value="confirmed">Kinnitatud</option>
                    <option value="pending">Ootel</option>
                    <option value="payment_pending">Makse ootel</option>
                    <option value="paid">Makstud</option>
                    <option value="cancelled">Tühistatud</option>
                    <option value="expired">Aegunud</option>
                  </AdminSelect>
                </AdminField>
              </Grid>
            </Stack>
          </AdminCard.Body>
        </AdminCard>

        <AdminCard>
          <AdminCard.Body>
            <Stack gap={4}>
              <Heading as="h2" color="#0b3d4a" fontSize="xl">
                Toad
              </Heading>
              <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: 'repeat(2, 1fr)' }}>
                {rooms.map((room) => {
                  const selected = form.roomIds.includes(room.id)

                  return (
                    <AdminCard
                      bg={selected ? '#e8f6f6' : 'white'}
                      borderColor={selected ? '#0f766e' : '#dbeeee'}
                      key={room.id}
                    >
                      <AdminCard.Body>
                        <Stack gap={3}>
                          <Grid alignItems="center" gap={3} gridTemplateColumns="1fr auto">
                            <Text color="#0b3d4a" fontWeight="900">{room.nameEt}</Text>
                            <AdminSwitch
                              active={selected}
                              activeLabel="Valitud"
                              ariaLabel="Muuda toa valikut"
                              inactiveLabel="Vali"
                              onChange={() => toggleRoom(room)}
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
                                  onChange={(event) => updateRoomGuests(room, event.target.value)}
                                />
                                <MobileNumberStepper
                                  max={room.sleeps}
                                  value={form.roomGuestCounts[room.id] ?? 1}
                                  onChange={(value) => updateRoomGuests(room, value)}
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

        <AdminCard>
          <AdminCard.Body>
            <Stack gap={5}>
              <Heading as="h2" color="#0b3d4a" fontSize="xl">
                Lisateenused
              </Heading>
              <Grid gap={4} gridTemplateColumns={{ base: '1fr', lg: '1fr 1fr' }}>
                <AdminCard>
                  <AdminCard.Body>
                    <Stack gap={4}>
                      <Heading as="h3" color="#0b3d4a" fontSize="lg">
                        Saun
                      </Heading>
                      <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }}>
                        <AdminField label="Valik">
                          <AdminSelect value={form.saunaId} onChange={(event) => updateForm('saunaId', event.target.value)}>
                            {saunaOptions.map((option) => (
                              <option key={option.id} value={option.id}>{option.nameEt}</option>
                            ))}
                          </AdminSelect>
                        </AdminField>
                        <AdminField label="Õhtuid">
                          <Flex align="center" gap={2}>
                            <AdminInput
                              disabled={form.saunaId === 'none'}
                              max={maxSaunaEvenings}
                              min={form.saunaId === 'none' ? '0' : '1'}
                              type="number"
                              value={form.saunaId === 'none' ? 0 : form.saunaEvenings}
                              onChange={(event) => updateForm('saunaEvenings', Number(event.target.value))}
                            />
                            <MobileNumberStepper
                              disabled={form.saunaId === 'none'}
                              max={maxSaunaEvenings}
                              min={form.saunaId === 'none' ? 0 : 1}
                              value={form.saunaId === 'none' ? 0 : form.saunaEvenings}
                              onChange={(value) => updateForm('saunaEvenings', value)}
                            />
                          </Flex>
                        </AdminField>
                        <AdminField label="Tunde">
                          <Flex align="center" gap={2}>
                            <AdminInput
                              disabled={form.saunaId === 'none'}
                              max="4"
                              min={form.saunaId === 'none' ? '0' : '1'}
                              type="number"
                              value={form.saunaId === 'none' ? 0 : form.saunaHours}
                              onChange={(event) => updateForm('saunaHours', Number(event.target.value))}
                            />
                            <MobileNumberStepper
                              disabled={form.saunaId === 'none'}
                              max={4}
                              min={form.saunaId === 'none' ? 0 : 1}
                              value={form.saunaId === 'none' ? 0 : form.saunaHours}
                              onChange={(value) => updateForm('saunaHours', value)}
                            />
                          </Flex>
                        </AdminField>
                      </Grid>
                    </Stack>
                  </AdminCard.Body>
                </AdminCard>

                <AdminCard>
                  <AdminCard.Body>
                    <Stack gap={4}>
                      <Heading as="h3" color="#0b3d4a" fontSize="lg">
                        Transport
                      </Heading>
                      <AdminField label="Valik">
                        <AdminSelect value={form.transportId} onChange={(event) => updateForm('transportId', event.target.value)}>
                          {transportOptions.map((option) => (
                            <option key={option.id} value={option.id}>{option.nameEt}</option>
                          ))}
                        </AdminSelect>
                      </AdminField>
                    </Stack>
                  </AdminCard.Body>
                </AdminCard>
              </Grid>
            </Stack>
          </AdminCard.Body>
        </AdminCard>

        <AdminCard>
          <AdminCard.Body>
            <Stack gap={5}>
              <Heading as="h2" color="#0b3d4a" fontSize="xl">
                Kontakt
              </Heading>
              <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }}>
                <AdminField label="Nimi">
                  <AdminInput value={form.customer.name} onChange={(event) => updateCustomer('name', event.target.value)} />
                </AdminField>
                <AdminField label="E-post">
                  <AdminInput type="email" value={form.customer.email} onChange={(event) => updateCustomer('email', event.target.value)} />
                </AdminField>
                <AdminField label="Telefon">
                  <AdminInput value={form.customer.phone} onChange={(event) => updateCustomer('phone', event.target.value)} />
                </AdminField>
              </Grid>
              <AdminField label="Märkus">
                <AdminTextarea rows={3} value={form.customer.message} onChange={(event) => updateCustomer('message', event.target.value)} />
              </AdminField>
            </Stack>
          </AdminCard.Body>
        </AdminCard>

        <Button
          alignSelf="flex-start"
          bg="#0f766e"
          borderRadius="2xl"
          color="white"
          disabled={totalGuests < 1 || form.roomIds.length < 1}
          loading={isSaving}
          type="submit"
        >
          {isEditing ? 'Salvesta broneering' : 'Lisa broneering'}
        </Button>
        {calendarOpen && (
          <AvailabilityCalendarModal
            adminMode
            apiBaseUrl={apiBaseUrl}
            booking={calendarBooking ?? {
              checkIn: form.checkIn,
              checkOut: form.checkOut,
            }}
            copy={{
              calendar: {
                button: 'Saadavuse kalender',
                close: 'Sulge',
                free: 'Vaba',
                next: 'Järgmine',
                previous: 'Eelmine',
                title: 'Saadavuse kalender',
              },
            }}
            language="et"
            rooms={rooms}
            onClose={() => setCalendarOpen(false)}
          />
        )}
      </Stack>
    </AdminPageShell>
  )
}
