import {
  Badge,
  Box,
  Button,
  Card,
  Container,
  Field,
  Grid,
  Heading,
  Input,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react'
import { Fragment, useCallback, useEffect, useState } from 'react'
import { translations } from '../data/lodging'
import { formatDisplayDate } from '../utils/booking'
import { AdminMenu } from './AdminMenu'

function formatAdminDate(value) {
  if (typeof value === 'string' && value.includes('T')) {
    return formatDisplayDate(value.slice(0, 10))
  }

  return formatDisplayDate(value)
}

function formatAdminCreatedDate(value) {
  return new Intl.DateTimeFormat('et-EE', {
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    minute: '2-digit',
    month: '2-digit',
    second: '2-digit',
    timeZone: 'Europe/Tallinn',
    year: 'numeric',
  }).format(new Date(value))
}

const copy = translations.et

function getAdminAuthHeader(credentials) {
  return `Basic ${btoa(`${credentials.user}:${credentials.password}`)}`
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

function getAdminGuestUnit(guests) {
  return guests === 1 ? 'inimene' : 'inimest'
}

function EyeIcon() {
  return (
    <Box
      as="svg"
      aria-hidden="true"
      fill="none"
      h="16px"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      w="16px"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </Box>
  )
}

function TrashIcon() {
  return (
    <Box
      as="svg"
      aria-hidden="true"
      fill="none"
      h="16px"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      w="16px"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v5" />
      <path d="M14 11v5" />
    </Box>
  )
}

export function AdminBookings({ apiBaseUrl }) {
  const [credentials, setCredentials] = useState(() => ({
    user: sessionStorage.getItem('adminUser') ?? '',
    password: sessionStorage.getItem('adminPassword') ?? '',
  }))
  const [bookings, setBookings] = useState([])
  const [error, setError] = useState('')
  const [expandedBookingIds, setExpandedBookingIds] = useState([])
  const [bookingToDelete, setBookingToDelete] = useState(null)
  const [deletingBookingId, setDeletingBookingId] = useState(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const loadBookings = useCallback(async (nextCredentials) => {
    setIsLoading(true)
    setError('')

    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/bookings`, {
        headers: {
          Authorization: getAdminAuthHeader(nextCredentials),
        },
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || 'Broneeringuid ei õnnestunud laadida.')
      }

      sessionStorage.setItem('adminUser', nextCredentials.user)
      sessionStorage.setItem('adminPassword', nextCredentials.password)
      setIsAuthenticated(true)
      setBookings(result.bookings ?? [])
      setExpandedBookingIds([])
    } catch (loadError) {
      setBookings([])
      setIsAuthenticated(false)
      setError(loadError.message)
    } finally {
      setIsLoading(false)
    }
  }, [apiBaseUrl])

  useEffect(() => {
    const savedCredentials = {
      user: sessionStorage.getItem('adminUser') ?? '',
      password: sessionStorage.getItem('adminPassword') ?? '',
    }

    if (savedCredentials.user && savedCredentials.password) {
      loadBookings(savedCredentials)
    }
  }, [loadBookings])

  function updateCredential(key, value) {
    setCredentials((current) => ({
      ...current,
      [key]: value,
    }))
  }

  function submitLogin(event) {
    event.preventDefault()
    loadBookings(credentials)
  }

  function logout() {
    sessionStorage.removeItem('adminUser')
    sessionStorage.removeItem('adminPassword')
    setCredentials({ user: '', password: '' })
    setIsAuthenticated(false)
    setBookings([])
    setExpandedBookingIds([])
  }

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
    setError('')

    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/bookings/${bookingId}`, {
        headers: {
          Authorization: getAdminAuthHeader(credentials),
        },
        method: 'DELETE',
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || 'Broneeringut ei õnnestunud kustutada.')
      }

      setBookings((current) => current.filter((booking) => booking.id !== bookingId))
      setExpandedBookingIds((current) => (
        current.filter((currentBookingId) => currentBookingId !== bookingId)
      ))
      setBookingToDelete(null)
    } catch (deleteError) {
      setError(deleteError.message)
    } finally {
      setDeletingBookingId(null)
    }
  }

  return (
    <Box minH="100vh" bg="#f6fbfb" color="#102a33">
      <Container maxW="1180px" px={{ base: 4, md: 6 }} py={8}>
        <Stack gap={6}>
          <Grid alignItems="center" gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr auto' }}>
            <Box>
              <Heading color="#0b3d4a">Broneeringud</Heading>
              <Text color="#5d737b">Viimased broneeringusoovid</Text>
            </Box>
            <AdminMenu activePage="bookings" isAuthenticated={isAuthenticated} onLogout={logout} />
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

              <Card.Root bg="white" borderColor="#dbeeee" borderRadius="2xl" overflow="hidden">
                {bookings.length === 0 && (
                  <Card.Body>
                    <Text color="#5d737b">Broneeringuid veel ei ole.</Text>
                  </Card.Body>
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
                                    <Badge bg="#0f766e" color="white" variant="solid">
                                      {booking.status}
                                    </Badge>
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
              </Card.Root>
            </Stack>
          )}
        </Stack>
      </Container>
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
          <Card.Root
            aria-modal="true"
            bg="white"
            borderColor="#fecdd3"
            borderRadius="2xl"
            maxW="420px"
            role="dialog"
            w="100%"
            onClick={(event) => event.stopPropagation()}
          >
            <Card.Body>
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
            </Card.Body>
          </Card.Root>
        </Box>
      )}
    </Box>
  )
}
