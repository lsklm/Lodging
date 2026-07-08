import { Stack } from '@chakra-ui/react'
import { useCallback, useEffect, useState } from 'react'
import { useAdminResource } from '../../../hooks/useAdminResource'
import { useAdminSave } from '../../../hooks/useAdminSave'
import {
  addDays,
  getNights,
  getRoomCapacity,
  getRoomGuestCountsForTotal,
  getSelectedRoomCapacity,
  getTotalGuests,
  getTodayDate,
  isIsoDate,
} from '../../../utils/booking'
import { AvailabilityCalendarModal } from '../../shared/AvailabilityCalendarModal'
import { AdminAlert } from '../shared/AdminAlert'
import { AdminBookingBasicsSection } from './AdminBookingBasicsSection'
import { AdminBookingContactSection } from './AdminBookingContactSection'
import { AdminBookingRoomsSection } from './AdminBookingRoomsSection'
import { AdminBookingServicesSection } from './AdminBookingServicesSection'
import { AdminBookingSubmitBar } from './AdminBookingSubmitBar'
import { AdminLoginCard } from '../shared/AdminLoginCard'
import { AdminPageShell } from '../shared/AdminPageShell'

function getInitialForm() {
  const checkIn = getTodayDate()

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

function getRoomIdsForGuestCount({ rooms, selectedRoomIds, totalGuests }) {
  const nextRoomIds = [...selectedRoomIds]

  rooms.forEach((room) => {
    if (
      getSelectedRoomCapacity(rooms, nextRoomIds) >= totalGuests
      || nextRoomIds.includes(room.id)
    ) {
      return
    }

    nextRoomIds.push(room.id)
  })

  return nextRoomIds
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
  const [calendarDateField, setCalendarDateField] = useState(null)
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
  const totalRoomCapacity = getRoomCapacity(rooms)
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
      const roomIds = getRoomIdsForGuestCount({
        rooms,
        selectedRoomIds: current.roomIds,
        totalGuests: Number(value || 1),
      })

      return {
        ...current,
        roomGuestCounts: getRoomGuestCountsForTotal({
          currentCounts: current.roomGuestCounts,
          roomIds,
          rooms,
          totalGuests: value,
        }),
        roomIds,
      }
    })
  }

  function openDateFieldCalendar(field) {
    setCalendarDateField(field)
    setCalendarOpen(true)
  }

  function closeCalendar() {
    setCalendarDateField(null)
    setCalendarOpen(false)
  }

  function selectCalendarDate(date) {
    if (calendarDateField === 'checkOut') {
      updateForm('checkOut', date > form.checkIn ? date : addDays(form.checkIn, 1))
      closeCalendar()
      return
    }

    if (calendarDateField === 'checkIn') {
      setSavedMessage('')
      setForm((current) => ({
        ...current,
        checkIn: date,
        checkOut: current.checkOut > date ? current.checkOut : addDays(date, 1),
      }))
      setCalendarDateField('checkOut')
    } else {
      updateForm('checkIn', date)
    }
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

        <AdminBookingBasicsSection
          form={form}
          maxGuestCapacity={totalRoomCapacity}
          selectedRoomCapacity={selectedRoomCapacity}
          totalGuests={totalGuests}
          onCalendarOpen={() => {
            setCalendarDateField(null)
            setCalendarOpen(true)
          }}
          onDateFieldOpen={openDateFieldCalendar}
          onFormChange={updateForm}
          onTotalGuestsChange={updateTotalGuests}
        />

        <AdminBookingRoomsSection
          form={form}
          rooms={rooms}
          onRoomGuestsChange={updateRoomGuests}
          onRoomToggle={toggleRoom}
        />

        <AdminBookingServicesSection
          form={form}
          maxSaunaEvenings={maxSaunaEvenings}
          saunaOptions={saunaOptions}
          transportOptions={transportOptions}
          onFormChange={updateForm}
        />

        <AdminBookingContactSection
          customer={form.customer}
          onCustomerChange={updateCustomer}
        />

        <AdminBookingSubmitBar
          disabled={totalGuests < 1 || form.roomIds.length < 1}
          isEditing={isEditing}
          isSaving={isSaving}
        />
        {calendarOpen && (
          <AvailabilityCalendarModal
            adminMode
            apiBaseUrl={apiBaseUrl}
            booking={calendarDateField ? {
              checkIn: form.checkIn,
              checkOut: form.checkOut,
            } : calendarBooking ?? {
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
            isSelectingRangeEnd={calendarDateField === 'checkOut'}
            language="et"
            rooms={rooms}
            selectedRange={{
              checkIn: form.checkIn,
              checkOut: form.checkOut,
            }}
            onAdminDateSelect={calendarDateField ? selectCalendarDate : undefined}
            onClose={closeCalendar}
          />
        )}
      </Stack>
    </AdminPageShell>
  )
}
