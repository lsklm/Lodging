import {
  Box,
  Button,
  Grid,
  Heading,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react'
import { Fragment, useCallback, useState } from 'react'
import { translations } from '../data/lodging'
import { useAdminResource } from '../hooks/useAdminResource'
import { useAdminSave } from '../hooks/useAdminSave'
import {
  formatAdminCreatedDate,
  formatAdminDate,
  getAdminGuestUnit,
} from '../utils/adminFormatting'
import { AdminAlert } from './AdminAlert'
import { AdminCard } from './AdminCard'
import { AdminField, AdminInput, AdminSelect } from './AdminFields'
import { EditIcon, EyeIcon, TrashIcon } from './AdminIcons'
import { AdminLoginCard } from './AdminLoginCard'
import { AdminPageShell } from './AdminPageShell'
import { AdminStatusBadge } from './AdminStatusBadge'
import { AvailabilityCalendarModal } from './AvailabilityCalendarModal'

const copy = translations.et
const blockingBookingStatuses = ['pending', 'payment_pending', 'paid', 'confirmed']
const emptyFilters = {
  dateFrom: '',
  dateTo: '',
  roomId: '',
  search: '',
  status: '',
}
const statusOptions = [
  { label: 'Kõik olekud', value: '' },
  { label: 'Kinnitatud', value: 'confirmed' },
  { label: 'Ootel', value: 'pending' },
  { label: 'Makse ootel', value: 'payment_pending' },
  { label: 'Makstud', value: 'paid' },
  { label: 'Tühistatud', value: 'cancelled' },
  { label: 'Aegunud', value: 'expired' },
]

function getInitialFilters() {
  const searchParams = new URLSearchParams(window.location.search)

  return {
    dateFrom: searchParams.get('dateFrom') ?? '',
    dateTo: searchParams.get('dateTo') ?? '',
    roomId: searchParams.get('roomId') ?? '',
    search: searchParams.get('search') ?? '',
    status: searchParams.get('status') ?? '',
  }
}

function getBookingsPath(filters) {
  const searchParams = new URLSearchParams()

  Object.entries(filters).forEach(([key, value]) => {
    if (value) {
      searchParams.set(key, value)
    }
  })

  const query = searchParams.toString()

  return `/api/admin/bookings${query ? `?${query}` : ''}`
}

function getBookingsCsvPath(filters) {
  const path = getBookingsPath(filters).replace('/api/admin/bookings', '/api/admin/bookings.csv')

  return path
}

function updateBookingsUrl(filters) {
  const searchParams = new URLSearchParams()

  Object.entries(filters).forEach(([key, value]) => {
    if (value) {
      searchParams.set(key, value)
    }
  })

  const query = searchParams.toString()
  window.history.replaceState(null, '', `/admin${query ? `?${query}` : ''}`)
}

function getAdminRoomName(roomId) {
  return copy.rooms.items[roomId]?.name ?? roomId
}

function getAdminTransportName(transportId) {
  if (transportId === 'none') {
    return null
  }

  return copy.transport.options[transportId]?.name ?? transportId
}

function getAdminSaunaText(booking) {
  if (booking.saunaId === 'none' || booking.saunaEvenings < 1) {
    return '-'
  }

  const eveningUnit = booking.saunaEvenings === 1
    ? copy.sauna.eveningSummary.one
    : copy.sauna.eveningSummary.other
  const hourUnit = booking.saunaHours === 1
    ? copy.sauna.hourSummary.one
    : copy.sauna.hourSummary.other

  return `${copy.sauna.options[booking.saunaId] ?? booking.saunaId} (${booking.saunaEvenings} ${eveningUnit}, ${booking.saunaHours} ${hourUnit})`
}

function getTodayBookingRange() {
  const checkInDate = new Date()
  const checkOutDate = new Date(checkInDate)
  checkOutDate.setDate(checkOutDate.getDate() + 1)

  return {
    checkIn: formatInputDate(checkInDate),
    checkOut: formatInputDate(checkOutDate),
  }
}

function getCalendarBookingRange(bookings) {
  const today = formatInputDate(new Date())
  const upcomingBookings = bookings
    .filter((booking) => (
      blockingBookingStatuses.includes(booking.status)
      && booking.checkOut >= today
    ))
    .sort((firstBooking, secondBooking) => firstBooking.checkIn.localeCompare(secondBooking.checkIn))
  const selectedBooking = upcomingBookings[0]

  if (!selectedBooking) {
    return getTodayBookingRange()
  }

  return {
    checkIn: selectedBooking.checkIn,
    checkOut: selectedBooking.checkOut,
  }
}

function formatInputDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

export function AdminBookings({ apiBaseUrl }) {
  const [filters, setFilters] = useState(getInitialFilters)
  const [bookingsPath, setBookingsPath] = useState(() => getBookingsPath(getInitialFilters()))
  const [bookings, setBookings] = useState([])
  const [rooms, setRooms] = useState([])
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [expandedBookingIds, setExpandedBookingIds] = useState([])
  const [bookingToDelete, setBookingToDelete] = useState(null)
  const [deletingBookingId, setDeletingBookingId] = useState(null)
  const [isExporting, setIsExporting] = useState(false)

  const handleBookingsLoaded = useCallback((result) => {
    setBookings(result.bookings ?? [])
    setRooms(result.rooms ?? [])
    setExpandedBookingIds([])
  }, [])

  const clearBookings = useCallback(() => {
    setBookings([])
    setRooms([])
    setCalendarOpen(false)
    setExpandedBookingIds([])
  }, [])

  function updateFilter(key, value) {
    setFilters((current) => ({
      ...current,
      [key]: value,
    }))
  }

  function applyFilters(event) {
    event.preventDefault()
    updateBookingsUrl(filters)
    setBookingsPath(getBookingsPath(filters))
  }

  function clearFilters() {
    setFilters(emptyFilters)
    updateBookingsUrl(emptyFilters)
    setBookingsPath(getBookingsPath(emptyFilters))
  }

  const admin = useAdminResource({
    apiBaseUrl,
    loadErrorMessage: 'Broneeringuid ei õnnestunud laadida.',
    onLoad: handleBookingsLoaded,
    onLogout: clearBookings,
    path: bookingsPath,
  })
  const { saveAdminData } = useAdminSave({
    admin,
    apiBaseUrl,
    fallbackError: 'Broneeringut ei õnnestunud kustutada.',
  })

  function toggleBookingDetails(bookingId) {
    setExpandedBookingIds((current) => (
      current.includes(bookingId)
        ? current.filter((currentBookingId) => currentBookingId !== bookingId)
        : [...current, bookingId]
    ))
  }

  function toggleBookingDetailsWithKeyboard(event, bookingId) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggleBookingDetails(bookingId)
    }
  }

  async function deleteBooking(bookingId) {
    setDeletingBookingId(bookingId)
    await saveAdminData({
      method: 'DELETE',
      onSuccess: () => {
        setBookings((current) => current.filter((booking) => booking.id !== bookingId))
        setExpandedBookingIds((current) => (
          current.filter((currentBookingId) => currentBookingId !== bookingId)
        ))
        setBookingToDelete(null)
      },
      pathOverride: `/api/admin/bookings/${bookingId}`,
      reload: false,
    })
    setDeletingBookingId(null)
  }

  async function exportCsv() {
    setIsExporting(true)
    admin.setError('')

    try {
      const response = await fetch(`${apiBaseUrl}${getBookingsCsvPath(filters)}`, {
        headers: {
          Authorization: admin.authHeader,
        },
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))

        throw new Error(result.error || 'CSV eksport ebaõnnestus.')
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = 'keri-bookings.csv'
      document.body.append(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      admin.setError(error.message)
    } finally {
      setIsExporting(false)
    }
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
      activePage="bookings"
      subtitle="Viimased broneeringusoovid"
      title="Broneeringud"
      onLogout={admin.logout}
    >
      <Stack gap={4}>
        <AdminAlert>{admin.error}</AdminAlert>

        <Grid alignItems="center" gap={3} gridTemplateColumns={{ base: '1fr', sm: 'auto auto 1fr auto' }}>
          <Button
            bg="#0f766e"
            borderRadius="2xl"
            color="white"
            asChild
          >
            <a href="/admin/new-booking">Lisa broneering</a>
          </Button>
          <Button
            bg="#0f766e"
            borderRadius="2xl"
            color="white"
            asChild
          >
            <a href="/admin/blocks">Lisa kinnipanek</a>
          </Button>
          <Box display={{ base: 'none', sm: 'block' }} />
          <Button
            bg="#d9f0ee"
            border="1px solid #8fcfca"
            borderRadius="2xl"
            color="#0b3d4a"
            justifySelf={{ base: 'stretch', sm: 'end' }}
            onClick={() => setCalendarOpen(true)}
          >
            Saadavuse kalender
          </Button>
        </Grid>

        <AdminCard>
          <AdminCard.Body>
            <Stack as="form" gap={4} onSubmit={applyFilters}>
              <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: '1.4fr repeat(4, 1fr)' }}>
                <AdminField label="Otsi">
                  <AdminInput
                    placeholder="Klient, e-post, telefon või #"
                    value={filters.search}
                    onChange={(event) => updateFilter('search', event.target.value)}
                  />
                </AdminField>
                <AdminField label="Olek">
                  <AdminSelect value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}>
                    {statusOptions.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </AdminSelect>
                </AdminField>
                <AdminField label="Tuba">
                  <AdminSelect value={filters.roomId} onChange={(event) => updateFilter('roomId', event.target.value)}>
                    <option value="">Kõik toad</option>
                    {rooms.map((room) => (
                      <option key={room.id} value={room.id}>{room.nameEt}</option>
                    ))}
                  </AdminSelect>
                </AdminField>
                <AdminField label="Alates">
                  <AdminInput
                    type="date"
                    value={filters.dateFrom}
                    onChange={(event) => updateFilter('dateFrom', event.target.value)}
                  />
                </AdminField>
                <AdminField label="Kuni">
                  <AdminInput
                    type="date"
                    value={filters.dateTo}
                    onChange={(event) => updateFilter('dateTo', event.target.value)}
                  />
                </AdminField>
              </Grid>
              <Grid gap={3} gridTemplateColumns={{ base: '1fr', sm: 'auto auto 1fr auto' }}>
                <Button bg="#0f766e" borderRadius="2xl" color="white" type="submit">
                  Filtreeri
                </Button>
                <Button borderRadius="2xl" variant="outline" onClick={clearFilters}>
                  Tühjenda filtrid
                </Button>
                <Box display={{ base: 'none', sm: 'block' }} />
                <Button
                  bg="#d9f0ee"
                  border="1px solid #8fcfca"
                  borderRadius="2xl"
                  color="#0b3d4a"
                  justifySelf={{ base: 'stretch', sm: 'end' }}
                  loading={isExporting}
                  onClick={exportCsv}
                >
                  Ekspordi CSV
                </Button>
              </Grid>
            </Stack>
          </AdminCard.Body>
        </AdminCard>

        <AdminCard overflow="hidden">
                {bookings.length === 0 && (
                  <AdminCard.Body>
                    <Text color="#5d737b">Broneeringuid veel ei ole.</Text>
                  </AdminCard.Body>
                )}
                {bookings.length > 0 && (
                  <Box overflowX="auto" px={{ base: 3, md: 5 }} py={2}>
                    <Table.Root minW="980px" size="sm">
                      <Table.Header bg="#f8fcfc">
                        <Table.Row>
                          <Table.ColumnHeader>Broneering</Table.ColumnHeader>
                          <Table.ColumnHeader>Klient</Table.ColumnHeader>
                          <Table.ColumnHeader>Kuupäevad</Table.ColumnHeader>
                          <Table.ColumnHeader>Külalised</Table.ColumnHeader>
                          <Table.ColumnHeader textAlign="end">Kokku</Table.ColumnHeader>
                          <Table.ColumnHeader>Loodud</Table.ColumnHeader>
                          <Table.ColumnHeader textAlign="end">Tegevused</Table.ColumnHeader>
                        </Table.Row>
                      </Table.Header>
                      <Table.Body>
                        {bookings.map((booking) => {
                          const isExpanded = expandedBookingIds.includes(booking.id)

                          return (
                            <Fragment key={booking.id}>
                              <Table.Row
                                aria-expanded={isExpanded}
                                cursor="pointer"
                                role="button"
                                tabIndex={0}
                                onClick={() => toggleBookingDetails(booking.id)}
                                onKeyDown={(event) => toggleBookingDetailsWithKeyboard(event, booking.id)}
                              >
                                <Table.Cell verticalAlign="middle">
                                  <Stack align="center" direction="row" gap={2}>
                                    <Text fontWeight="900">#{booking.id}</Text>
                                    <AdminStatusBadge status={booking.status} />
                                  </Stack>
                                </Table.Cell>
                                <Table.Cell maxW="220px" verticalAlign="middle">
                                  <Text fontWeight="700">{booking.customerName}</Text>
                                </Table.Cell>
                                <Table.Cell verticalAlign="middle" whiteSpace="nowrap">
                                  {formatAdminDate(booking.checkIn)} {copy.summary.dateRangeConnector}{' '}
                                  {formatAdminDate(booking.checkOut)}
                                </Table.Cell>
                                <Table.Cell verticalAlign="middle">{booking.guests}</Table.Cell>
                                <Table.Cell textAlign="end" verticalAlign="middle" whiteSpace="nowrap">
                                  <Text fontWeight="900">
                                    {booking.totalPrice} {booking.currency}
                                  </Text>
                                </Table.Cell>
                                <Table.Cell verticalAlign="middle" whiteSpace="nowrap">
                                  {formatAdminCreatedDate(booking.createdAt)}
                                </Table.Cell>
                                <Table.Cell textAlign="end" verticalAlign="middle">
                                  <Stack direction="row" gap={2} justify="flex-end">
                                    <Button
                                      aria-label="Muuda broneeringut"
                                      bg="white"
                                      borderColor="#dbeeee"
                                      borderRadius="xl"
                                      color="#0b3d4a"
                                      h="32px"
                                      minW="32px"
                                      px={0}
                                      size="xs"
                                      title="Muuda broneeringut"
                                      variant="outline"
                                      asChild
                                      onClick={(event) => event.stopPropagation()}
                                    >
                                      <a href={`/admin/bookings/${booking.id}/edit`}>
                                        <EditIcon />
                                      </a>
                                    </Button>
                                    <Button
                                      aria-label={isExpanded ? 'Peida detailid' : 'Vaata detaile'}
                                      bg={isExpanded ? '#d9f0ee' : 'white'}
                                      borderColor={isExpanded ? '#8fcfca' : '#dbeeee'}
                                      borderRadius="xl"
                                      color="#0b3d4a"
                                      h="32px"
                                      minW="32px"
                                      px={0}
                                      size="xs"
                                      title={isExpanded ? 'Peida detailid' : 'Vaata detaile'}
                                      variant="outline"
                                      onClick={(event) => {
                                        event.stopPropagation()
                                        toggleBookingDetails(booking.id)
                                      }}
                                    >
                                      <EyeIcon />
                                    </Button>
                                    <Button
                                      aria-label="Kustuta broneering"
                                      bg="white"
                                      borderColor="#fecdd3"
                                      borderRadius="xl"
                                      color="#be123c"
                                      h="32px"
                                      loading={deletingBookingId === booking.id}
                                      minW="32px"
                                      px={0}
                                      size="xs"
                                      title="Kustuta broneering"
                                      variant="outline"
                                      onClick={(event) => {
                                        event.stopPropagation()
                                        setBookingToDelete(booking)
                                      }}
                                    >
                                      <TrashIcon />
                                    </Button>
                                  </Stack>
                                </Table.Cell>
                              </Table.Row>
                              {isExpanded && (
                                <Table.Row>
                                  <Table.Cell bg="#f8fcfc" colSpan={7} p={0}>
                                    <Grid
                                      gap={6}
                                      gridTemplateColumns={{ base: '1fr', lg: 'repeat(3, 1fr)' }}
                                      p={5}
                                    >
                                      <Stack gap={3}>
                                        <Heading color="#0b3d4a" fontSize="md">
                                          Toad
                                        </Heading>
                                        <Stack gap={1}>
                                          {booking.rooms.map((room) => (
                                            <Text key={room.roomId}>
                                              {getAdminRoomName(room.roomId)} ({room.guests} {getAdminGuestUnit(room.guests)}) - {room.nightlyPrice} EUR / öö
                                            </Text>
                                          ))}
                                          <Text color="#102a33" fontWeight="900">
                                            Kokku: {booking.roomTotal} EUR
                                          </Text>
                                        </Stack>
                                      </Stack>

                                      <Stack gap={3}>
                                        <Heading color="#0b3d4a" fontSize="md">
                                          Saun
                                        </Heading>
                                        <Stack gap={1}>
                                          <Text>{getAdminSaunaText(booking)}</Text>
                                          <Text color="#102a33" fontWeight="900">
                                            Kokku: {booking.saunaTotal} EUR
                                          </Text>
                                        </Stack>
                                      </Stack>

                                      <Stack gap={3}>
                                        <Heading color="#0b3d4a" fontSize="md">
                                          Transport
                                        </Heading>
                                        <Stack gap={1}>
                                          <Text>{getAdminTransportName(booking.transportId) ?? '-'}</Text>
                                          <Text color="#102a33" fontWeight="900">
                                            Kokku: {booking.transportTotal} EUR
                                          </Text>
                                        </Stack>
                                      </Stack>
                                    </Grid>
                                  </Table.Cell>
                                </Table.Row>
                              )}
                            </Fragment>
                          )
                        })}
                      </Table.Body>
                    </Table.Root>
                  </Box>
                )}
        </AdminCard>
      </Stack>
      {bookingToDelete && (
        <Box
          alignItems="center"
          bg="rgba(16, 42, 51, 0.35)"
          display="flex"
          inset={0}
          justifyContent="center"
          p={4}
          position="fixed"
          role="presentation"
          zIndex={20}
          onClick={() => setBookingToDelete(null)}
        >
          <AdminCard
            aria-modal="true"
            borderColor="#fecdd3"
            maxW="420px"
            role="dialog"
            w="100%"
            onClick={(event) => event.stopPropagation()}
          >
            <AdminCard.Body>
              <Stack gap={4}>
                <Stack gap={1}>
                  <Heading color="#0b3d4a" fontSize="xl">
                    Kustuta broneering?
                  </Heading>
                  <Text color="#5d737b">
                    Broneering #{bookingToDelete.id} kustutatakse jäädavalt.
                  </Text>
                </Stack>
                <Stack direction={{ base: 'column', sm: 'row' }} gap={3} justify="flex-end">
                  <Button
                    borderRadius="xl"
                    variant="outline"
                    onClick={() => setBookingToDelete(null)}
                  >
                    Tühista
                  </Button>
                  <Button
                    bg="#be123c"
                    borderRadius="xl"
                    color="white"
                    loading={deletingBookingId === bookingToDelete.id}
                    onClick={() => deleteBooking(bookingToDelete.id)}
                  >
                    Kustuta
                  </Button>
                </Stack>
              </Stack>
            </AdminCard.Body>
          </AdminCard>
        </Box>
      )}
      {calendarOpen && (
        <AvailabilityCalendarModal
          adminMode
          apiBaseUrl={apiBaseUrl}
          booking={getCalendarBookingRange(bookings)}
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
    </AdminPageShell>
  )
}
