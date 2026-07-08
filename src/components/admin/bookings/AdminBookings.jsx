import { Stack } from '@chakra-ui/react'
import { useCallback, useState } from 'react'
import { useAdminResource } from '../../../hooks/useAdminResource'
import { useAdminSave } from '../../../hooks/useAdminSave'
import { AdminAlert } from '../shared/AdminAlert'
import { AdminBookingsActions } from './AdminBookingsActions'
import { AdminBookingsFilters } from './AdminBookingsFilters'
import { AdminBookingsTable } from './AdminBookingsTable'
import {
  emptyAdminBookingFilters,
  getAdminBookingsCsvPath,
  getAdminBookingsPath,
  getCalendarBookingRange,
  getInitialAdminBookingFilters,
  updateAdminBookingsUrl,
} from './adminBookingsHelpers'
import { AdminDeleteBookingModal } from './AdminDeleteBookingModal'
import { AdminLoginCard } from '../shared/AdminLoginCard'
import { AdminPageShell } from '../shared/AdminPageShell'
import { AvailabilityCalendarModal } from '../../shared/AvailabilityCalendarModal'
import { addDays, getTodayDate } from '../../../utils/booking'

function getFilterCalendarRange(filters) {
  const checkIn = filters.dateFrom || getTodayDate()
  const checkOut = filters.dateTo && filters.dateTo > checkIn
    ? filters.dateTo
    : addDays(checkIn, 1)

  return {
    checkIn,
    checkOut,
  }
}

export function AdminBookings({ apiBaseUrl }) {
  const [filters, setFilters] = useState(getInitialAdminBookingFilters)
  const [bookingsPath, setBookingsPath] = useState(() => (
    getAdminBookingsPath(getInitialAdminBookingFilters())
  ))
  const [bookings, setBookings] = useState([])
  const [rooms, setRooms] = useState([])
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [calendarDateField, setCalendarDateField] = useState(null)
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
    setCalendarDateField(null)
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
    updateAdminBookingsUrl(filters)
    setBookingsPath(getAdminBookingsPath(filters))
  }

  function clearFilters() {
    setFilters(emptyAdminBookingFilters)
    updateAdminBookingsUrl(emptyAdminBookingFilters)
    setBookingsPath(getAdminBookingsPath(emptyAdminBookingFilters))
  }

  function openAvailabilityCalendar() {
    setCalendarDateField(null)
    setCalendarOpen(true)
  }

  function openFilterDateCalendar(field) {
    setCalendarDateField(field)
    setCalendarOpen(true)
  }

  function closeCalendar() {
    setCalendarDateField(null)
    setCalendarOpen(false)
  }

  function selectFilterCalendarDate(date) {
    if (calendarDateField === 'dateTo') {
      updateFilter('dateTo', date > filters.dateFrom ? date : addDays(filters.dateFrom || getTodayDate(), 1))
      closeCalendar()
      return
    }

    if (calendarDateField === 'dateFrom') {
      setFilters((current) => ({
        ...current,
        dateFrom: date,
        dateTo: current.dateTo > date ? current.dateTo : addDays(date, 1),
      }))
      setCalendarDateField('dateTo')
    }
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
      const response = await fetch(`${apiBaseUrl}${getAdminBookingsCsvPath(filters)}`, {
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

        <AdminBookingsActions onCalendarOpen={openAvailabilityCalendar} />

        <AdminBookingsFilters
          filters={filters}
          isExporting={isExporting}
          rooms={rooms}
          onApply={applyFilters}
          onClear={clearFilters}
          onDateFieldOpen={openFilterDateCalendar}
          onExport={exportCsv}
          onFilterChange={updateFilter}
        />

        <AdminBookingsTable
          bookings={bookings}
          deletingBookingId={deletingBookingId}
          expandedBookingIds={expandedBookingIds}
          onDeleteClick={setBookingToDelete}
          onToggleDetails={toggleBookingDetails}
          onToggleDetailsKeyDown={toggleBookingDetailsWithKeyboard}
        />
      </Stack>
      <AdminDeleteBookingModal
        booking={bookingToDelete}
        deletingBookingId={deletingBookingId}
        onClose={() => setBookingToDelete(null)}
        onDelete={deleteBooking}
      />
      {calendarOpen && (
        <AvailabilityCalendarModal
          adminMode
          adminDatePickerOnly={Boolean(calendarDateField)}
          apiBaseUrl={apiBaseUrl}
          booking={calendarDateField ? getFilterCalendarRange(filters) : getCalendarBookingRange(bookings)}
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
          isSelectingRangeEnd={calendarDateField === 'dateTo'}
          language="et"
          rooms={rooms}
          selectedRange={calendarDateField ? getFilterCalendarRange(filters) : undefined}
          onAdminDateSelect={calendarDateField ? selectFilterCalendarDate : undefined}
          onClose={closeCalendar}
        />
      )}
    </AdminPageShell>
  )
}
