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
  Link,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react'
import { Fragment, useState } from 'react'
import { translations } from '../data/lodging'
import { formatDisplayDate } from '../utils/booking'

function formatAdminDate(value) {
  if (typeof value === 'string' && value.includes('T')) {
    return formatDisplayDate(value.slice(0, 10))
  }

  return formatDisplayDate(value)
}

function formatAdminCreatedDate(value) {
  return new Intl.DateTimeFormat('et-EE', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Europe/Tallinn',
    year: 'numeric',
  }).format(new Date(value))
}

const copy = translations.et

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

export function AdminBookings({ apiBaseUrl }) {
  const [credentials, setCredentials] = useState(() => ({
    user: sessionStorage.getItem('adminUser') ?? '',
    password: sessionStorage.getItem('adminPassword') ?? '',
  }))
  const [bookings, setBookings] = useState([])
  const [error, setError] = useState('')
  const [expandedBookingIds, setExpandedBookingIds] = useState([])
  const [deletingBookingId, setDeletingBookingId] = useState(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  function getAuthHeader(nextCredentials = credentials) {
    return `Basic ${btoa(`${nextCredentials.user}:${nextCredentials.password}`)}`
  }

  async function loadBookings(nextCredentials = credentials) {
    setIsLoading(true)
    setError('')

    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/bookings`, {
        headers: {
          Authorization: getAuthHeader(nextCredentials),
        },
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || 'Could not load bookings.')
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
  }

  function updateCredential(key, value) {
    setCredentials((current) => ({
      ...current,
      [key]: value,
    }))
  }

  function submitLogin(event) {
    event.preventDefault()
    loadBookings()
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

  async function deleteBooking(bookingId) {
    if (!window.confirm(`Kustuta broneering #${bookingId}?`)) {
      return
    }

    setDeletingBookingId(bookingId)
    setError('')

    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/bookings/${bookingId}`, {
        headers: {
          Authorization: getAuthHeader(),
        },
        method: 'DELETE',
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || 'Could not delete booking.')
      }

      setBookings((current) => current.filter((booking) => booking.id !== bookingId))
      setExpandedBookingIds((current) => (
        current.filter((currentBookingId) => currentBookingId !== bookingId)
      ))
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
              <Heading color="#0b3d4a">Booking admin</Heading>
              <Text color="#5d737b">Recent booking requests</Text>
            </Box>
            <Link color="#0f766e" href="/">
              Back to site
            </Link>
          </Grid>

          {!isAuthenticated && (
            <Card.Root bg="white" borderColor="#dbeeee" borderRadius="2xl" maxW="420px">
              <Card.Body>
                <Stack as="form" gap={4} onSubmit={submitLogin}>
                  <Field.Root required>
                    <Field.Label>Username</Field.Label>
                    <Input
                      bg="#f8fcfc"
                      borderRadius="2xl"
                      value={credentials.user}
                      onChange={(event) => updateCredential('user', event.target.value)}
                    />
                  </Field.Root>
                  <Field.Root required>
                    <Field.Label>Password</Field.Label>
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
                    Log in
                  </Button>
                </Stack>
              </Card.Body>
            </Card.Root>
          )}

          {isAuthenticated && (
            <Stack gap={4}>
              <Grid alignItems="center" gap={3} gridTemplateColumns={{ base: '1fr', md: 'auto auto' }}>
                <Button
                  bg="#0f766e"
                  borderRadius="2xl"
                  color="white"
                  loading={isLoading}
                  onClick={() => loadBookings()}
                >
                  Refresh
                </Button>
                <Button borderRadius="2xl" variant="outline" onClick={logout}>
                  Log out
                </Button>
              </Grid>

              {error && (
                <Box bg="#fff1f2" borderRadius="2xl" color="#9f1239" p={3}>
                  <Text fontSize="sm">{error}</Text>
                </Box>
              )}

              <Card.Root bg="white" borderColor="#dbeeee" borderRadius="2xl" overflow="hidden">
                {bookings.length === 0 && (
                  <Card.Body>
                    <Text color="#5d737b">No bookings yet.</Text>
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
                              <Table.Row>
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
                                      bg={isExpanded ? '#d9f0ee' : '#0f766e'}
                                      borderRadius="xl"
                                      color={isExpanded ? '#0b3d4a' : 'white'}
                                      size="xs"
                                      onClick={() => toggleBookingDetails(booking.id)}
                                    >
                                      {isExpanded ? 'Peida' : 'Vaata'}
                                    </Button>
                                    <Button
                                      bg="white"
                                      borderColor="#fecdd3"
                                      borderRadius="xl"
                                      color="#be123c"
                                      loading={deletingBookingId === booking.id}
                                      size="xs"
                                      variant="outline"
                                      onClick={() => deleteBooking(booking.id)}
                                    >
                                      Kustuta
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
    </Box>
  )
}
