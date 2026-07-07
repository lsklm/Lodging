import { translations } from '../../../data/lodging'
import { addDays, getTodayDate } from '../../../utils/booking'

export const adminBookingsCopy = translations.et
export const emptyAdminBookingFilters = {
  dateFrom: '',
  dateTo: '',
  roomId: '',
  search: '',
  status: '',
}
export const adminBookingStatusOptions = [
  { label: 'Kõik olekud', value: '' },
  { label: 'Kinnitatud', value: 'confirmed' },
  { label: 'Ootel', value: 'pending' },
  { label: 'Makse ootel', value: 'payment_pending' },
  { label: 'Makstud', value: 'paid' },
  { label: 'Tühistatud', value: 'cancelled' },
  { label: 'Aegunud', value: 'expired' },
]

const blockingBookingStatuses = ['pending', 'payment_pending', 'paid', 'confirmed']

export function getInitialAdminBookingFilters() {
  const searchParams = new URLSearchParams(window.location.search)

  return {
    dateFrom: searchParams.get('dateFrom') ?? '',
    dateTo: searchParams.get('dateTo') ?? '',
    roomId: searchParams.get('roomId') ?? '',
    search: searchParams.get('search') ?? '',
    status: searchParams.get('status') ?? '',
  }
}

export function getAdminBookingsPath(filters) {
  const searchParams = new URLSearchParams()

  Object.entries(filters).forEach(([key, value]) => {
    if (value) {
      searchParams.set(key, value)
    }
  })

  const query = searchParams.toString()

  return `/api/admin/bookings${query ? `?${query}` : ''}`
}

export function getAdminBookingsCsvPath(filters) {
  return getAdminBookingsPath(filters).replace('/api/admin/bookings', '/api/admin/bookings.csv')
}

export function updateAdminBookingsUrl(filters) {
  const searchParams = new URLSearchParams()

  Object.entries(filters).forEach(([key, value]) => {
    if (value) {
      searchParams.set(key, value)
    }
  })

  const query = searchParams.toString()
  window.history.replaceState(null, '', `/admin${query ? `?${query}` : ''}`)
}

export function getAdminRoomName(roomId) {
  return adminBookingsCopy.rooms.items[roomId]?.name ?? roomId
}

export function getAdminTransportName(transportId) {
  if (transportId === 'none') {
    return null
  }

  return adminBookingsCopy.transport.options[transportId]?.name ?? transportId
}

export function getAdminSaunaText(booking) {
  if (booking.saunaId === 'none' || booking.saunaEvenings < 1) {
    return '-'
  }

  const eveningUnit = booking.saunaEvenings === 1
    ? adminBookingsCopy.sauna.eveningSummary.one
    : adminBookingsCopy.sauna.eveningSummary.other
  const hourUnit = booking.saunaHours === 1
    ? adminBookingsCopy.sauna.hourSummary.one
    : adminBookingsCopy.sauna.hourSummary.other

  return `${adminBookingsCopy.sauna.options[booking.saunaId] ?? booking.saunaId} (${booking.saunaEvenings} ${eveningUnit}, ${booking.saunaHours} ${hourUnit})`
}

export function getCalendarBookingRange(bookings) {
  const today = getTodayDate()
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

function getTodayBookingRange() {
  const checkIn = getTodayDate()

  return {
    checkIn,
    checkOut: addDays(checkIn, 1),
  }
}
