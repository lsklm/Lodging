import { Box, Container, Grid } from '@chakra-ui/react'
import { useEffect, useMemo, useState } from 'react'
import { BookingSummary } from './components/BookingSummary'
import { ExtraServicesSelector } from './components/ExtraServicesSelector'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { RoomSelector } from './components/RoomSelector'
import { SaunaSelector } from './components/SaunaSelector'
import { SearchForm } from './components/SearchForm'
import { extraServices, rooms, saunaOptions, translations } from './data/lodging'
import {
  getGuestAllocations,
  getNights,
  getRoomCapacity,
  getRoomNightPrice,
  getSelectedRooms,
  hasEnoughRoomCapacity,
  isRoomAvailable,
} from './utils/booking'

const maxGuests = getRoomCapacity(rooms)
const maxSaunaHours = 4
const smallGroupRoomOrder = ['captains-suite']
const largeGroupRoomOrder = ['big-hotel-room', 'captains-suite']
const initialGuestCount = 2

function getAutoRoomIdsForGuestCount(guestCount) {
  const roomOrder = guestCount <= 2 ? smallGroupRoomOrder : largeGroupRoomOrder
  const selectedRoomIds = []
  let selectedRooms = []

  roomOrder.forEach((roomId) => {
    if (getRoomCapacity(selectedRooms) >= guestCount) {
      return
    }

    selectedRoomIds.push(roomId)
    selectedRooms = getSelectedRooms(rooms, selectedRoomIds)
  })

  return selectedRoomIds
}

function normalizeRoomIdsForGuestCount(guestCount, currentRoomIds) {
  const maxSelectableRooms = Math.max(guestCount, 1)
  const selectedRoomIds = currentRoomIds.slice(0, maxSelectableRooms)
  let selectedRooms = getSelectedRooms(rooms, selectedRoomIds)

  largeGroupRoomOrder.forEach((roomId) => {
    if (getRoomCapacity(selectedRooms) >= guestCount || selectedRoomIds.includes(roomId)) {
      return
    }

    selectedRoomIds.push(roomId)
    selectedRooms = getSelectedRooms(rooms, selectedRoomIds)
  })

  return selectedRoomIds.slice(0, maxSelectableRooms)
}

function addRoomsForGuestCount(guestCount, currentRoomIds, minRoomCount = 1) {
  const selectedRoomIds = [...currentRoomIds]
  let selectedRooms = getSelectedRooms(rooms, selectedRoomIds)

  largeGroupRoomOrder.forEach((roomId) => {
    const hasEnoughRooms = selectedRoomIds.length >= minRoomCount
    const hasEnoughCapacity = getRoomCapacity(selectedRooms) >= guestCount

    if ((hasEnoughRooms && hasEnoughCapacity) || selectedRoomIds.includes(roomId)) {
      return
    }

    selectedRoomIds.push(roomId)
    selectedRooms = getSelectedRooms(rooms, selectedRoomIds)
  })

  return selectedRoomIds
}

function getAutoRoomGuestCounts(roomIds, guests) {
  return getGuestAllocations(getSelectedRooms(rooms, roomIds), guests)
}

function getNormalizedRoomGuestCounts(roomIds, guests, preferredCounts = {}, priorityRoomId) {
  const selectedRooms = getSelectedRooms(rooms, roomIds)
  const counts = {}

  selectedRooms.forEach((room) => {
    counts[room.id] = Math.min(Math.max(preferredCounts[room.id] ?? 1, 1), room.sleeps)
  })

  function getAllocatedGuests() {
    return Object.values(counts).reduce((total, count) => total + count, 0)
  }

  const reductionOrder = [
    ...selectedRooms.filter((room) => room.id !== priorityRoomId).slice().reverse(),
    ...selectedRooms.filter((room) => room.id === priorityRoomId),
  ]

  reductionOrder.forEach((room) => {
    while (getAllocatedGuests() > guests && counts[room.id] > 1) {
      counts[room.id] -= 1
    }
  })

  const fillOrder = [
    ...selectedRooms.filter((room) => room.id !== priorityRoomId),
    ...selectedRooms.filter((room) => room.id === priorityRoomId),
  ]

  fillOrder.forEach((room) => {
    while (getAllocatedGuests() < guests && counts[room.id] < room.sleeps) {
      counts[room.id] += 1
    }
  })

  return counts
}

const initialRoomIds = getAutoRoomIdsForGuestCount(initialGuestCount)
const initialBooking = {
  checkIn: '2026-08-14',
  checkOut: '2026-08-16',
  guests: initialGuestCount,
  roomIds: initialRoomIds,
  roomGuestCounts: getAutoRoomGuestCounts(initialRoomIds, initialGuestCount),
  saunaId: 'none',
  saunaEvenings: 0,
  saunaHours: 0,
  extraServiceIds: [],
}

function App() {
  const [language, setLanguage] = useState('et')
  const [roomsTouched, setRoomsTouched] = useState(false)
  const [booking, setBooking] = useState(initialBooking)

  const copy = translations[language]
  const nights = getNights(booking.checkIn, booking.checkOut)
  const selectedRooms = getSelectedRooms(rooms, booking.roomIds)
  const selectedSauna = saunaOptions.find((option) => option.id === booking.saunaId)
  const maxSaunaEvenings = Math.max(nights, 0)
  const saunaEvenings = booking.saunaId === 'evening'
    ? Math.min(Math.max(booking.saunaEvenings, 1), maxSaunaEvenings || 1)
    : 0
  const saunaHours = booking.saunaId === 'evening'
    ? Math.min(Math.max(booking.saunaHours, 1), maxSaunaHours)
    : 0
  const selectedExtraServices = extraServices.filter((service) =>
    booking.extraServiceIds.includes(service.id),
  )
  const selectedExtraServiceNames = selectedExtraServices.map(
    (service) => copy.extras.options[service.id].name,
  )
  const selectedRoomNames = selectedRooms
    .map((room) => copy.rooms.items[room.id]?.name)
    .filter(Boolean)
  const roomGuestAllocations = getNormalizedRoomGuestCounts(
    booking.roomIds,
    booking.guests,
    booking.roomGuestCounts,
  )
  const selectedSaunaLabel = selectedSauna
    ? copy.sauna.options[selectedSauna.id]
    : null
  const roomsAvailable = selectedRooms.every((room) =>
    isRoomAvailable(room.id, booking.checkIn, booking.checkOut),
  )
  const enoughRoomCapacity = hasEnoughRoomCapacity(selectedRooms, booking.guests)
  const canCheckout = roomsAvailable && enoughRoomCapacity

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    if (booking.saunaId !== 'evening') {
      return
    }

    setBooking((current) => {
      const clampedSaunaEvenings = Math.min(
        Math.max(current.saunaEvenings, 1),
        maxSaunaEvenings || 1,
      )
      const clampedSaunaHours = Math.min(Math.max(current.saunaHours, 1), maxSaunaHours)

      if (
        current.saunaEvenings === clampedSaunaEvenings
        && current.saunaHours === clampedSaunaHours
      ) {
        return current
      }

      return {
        ...current,
        saunaEvenings: clampedSaunaEvenings,
        saunaHours: clampedSaunaHours,
      }
    })
  }, [booking.saunaHours, booking.saunaId, booking.saunaEvenings, maxSaunaEvenings])

  const estimate = useMemo(() => {
    const roomTotal = selectedRooms.reduce((total, room) => (
      total + getRoomNightPrice(room, roomGuestAllocations[room.id]) * nights
    ), 0)
    const saunaTotal = (selectedSauna?.price ?? 0) * saunaEvenings * saunaHours
    const extraServicesTotal = selectedExtraServices.reduce((total, service) => (
      total + service.pricePerPerson * booking.guests
    ), 0)

    return {
      extraServicesTotal,
      roomTotal,
      saunaTotal,
      total: roomTotal + saunaTotal + extraServicesTotal,
    }
  }, [
    booking.guests,
    nights,
    roomGuestAllocations,
    saunaEvenings,
    saunaHours,
    selectedExtraServices,
    selectedRooms,
    selectedSauna,
  ])

  function updateBooking(key, value) {
    setBooking((current) => ({
      ...current,
      [key]: value,
    }))
  }

  function updateGuestCount(value) {
    const guests = Math.min(Math.max(value, 1), maxGuests)

    setBooking((current) => {
      const roomIds = roomsTouched
        ? normalizeRoomIdsForGuestCount(guests, current.roomIds)
        : getAutoRoomIdsForGuestCount(guests)
      const roomGuestCounts = roomsTouched
        ? getNormalizedRoomGuestCounts(roomIds, guests, current.roomGuestCounts)
        : getAutoRoomGuestCounts(roomIds, guests)

      return {
        ...current,
        guests,
        roomIds,
        roomGuestCounts,
      }
    })
  }

  function updateSauna(saunaId) {
    setBooking((current) => ({
      ...current,
      saunaId,
      saunaEvenings: saunaId === 'evening'
        ? Math.min(Math.max(current.saunaEvenings, 1), maxSaunaEvenings || 1)
        : 0,
      saunaHours: saunaId === 'evening'
        ? Math.min(Math.max(current.saunaHours, 1), maxSaunaHours)
        : 0,
    }))
  }

  function toggleRoom(roomId) {
    setRoomsTouched(true)
    setBooking((current) => {
      const roomSelected = current.roomIds.includes(roomId)
      const roomIds = roomSelected
        ? current.roomIds.filter((selectedRoomId) => selectedRoomId !== roomId)
        : [...current.roomIds, roomId]
      const selectedRoomIds = roomIds.length ? roomIds : current.roomIds

      if (!roomSelected && current.roomIds.length >= current.guests) {
        return current
      }

      if (getRoomCapacity(getSelectedRooms(rooms, selectedRoomIds)) < current.guests) {
        return current
      }

      return {
        ...current,
        roomIds: selectedRoomIds,
        roomGuestCounts: getNormalizedRoomGuestCounts(
          selectedRoomIds,
          current.guests,
          current.roomGuestCounts,
        ),
      }
    })
  }

  function updateRoomGuestCount(roomId, value) {
    const room = rooms.find((candidate) => candidate.id === roomId)

    if (!room) {
      return
    }

    setRoomsTouched(true)
    setBooking((current) => {
      const roomGuests = Math.min(Math.max(value, 1), room.sleeps, current.guests)
      const roomIds = roomGuests < current.guests
        ? addRoomsForGuestCount(current.guests, current.roomIds, 2)
        : current.roomIds

      if (roomGuests === current.guests && room.sleeps >= current.guests) {
        return {
          ...current,
          roomIds: [roomId],
          roomGuestCounts: {
            [roomId]: current.guests,
          },
        }
      }

      const preferredCounts = {
        ...current.roomGuestCounts,
        [roomId]: roomGuests,
      }

      return {
        ...current,
        roomIds,
        roomGuestCounts: getNormalizedRoomGuestCounts(
          roomIds,
          current.guests,
          preferredCounts,
          roomId,
        ),
      }
    })
  }

  function toggleExtraService(serviceId) {
    if (serviceId === 'none') {
      setBooking((current) => ({
        ...current,
        extraServiceIds: [],
      }))
      return
    }

    setBooking((current) => ({
      ...current,
      extraServiceIds: current.extraServiceIds.includes(serviceId)
        ? current.extraServiceIds.filter((selectedServiceId) => selectedServiceId !== serviceId)
        : [...current.extraServiceIds, serviceId],
    }))
  }

  return (
    <Box minH="100vh" bg="#f6fbfb" color="#102a33">
      <Box as="header" bg="white" borderBottom="1px solid #dbeeee" color="#102a33">
        <Container maxW="1180px" px={{ base: 4, md: 6 }}>
          <Header copy={copy} language={language} onLanguageChange={setLanguage} />
          <Hero copy={copy} />
        </Container>
      </Box>

      <Container maxW="1120px" px={{ base: 4, md: 6 }}>
        <SearchForm
          booking={booking}
          copy={copy}
          maxGuests={maxGuests}
          onBookingChange={updateBooking}
          onGuestChange={updateGuestCount}
        />

        <Grid
          as="section"
          gap={8}
          gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) 390px' }}
          my={12}
        >
          <Box>
            <RoomSelector
              booking={booking}
              copy={copy}
              maxSelectableRooms={booking.guests}
              roomGuestAllocations={roomGuestAllocations}
              rooms={rooms}
              onRoomGuestChange={updateRoomGuestCount}
              onRoomToggle={toggleRoom}
            />
            <SaunaSelector
              booking={booking}
              copy={copy}
              maxSaunaEvenings={maxSaunaEvenings}
              maxSaunaHours={maxSaunaHours}
              saunaOptions={saunaOptions}
              onBookingChange={updateBooking}
              onSaunaChange={updateSauna}
            />
            <ExtraServicesSelector
              booking={booking}
              copy={copy}
              extraServices={extraServices}
              onExtraServiceToggle={toggleExtraService}
            />
          </Box>

          <BookingSummary
            booking={booking}
            copy={copy}
            estimate={estimate}
            nights={nights}
            canCheckout={canCheckout}
            enoughRoomCapacity={enoughRoomCapacity}
            roomsAvailable={roomsAvailable}
            selectedExtraServiceNames={selectedExtraServiceNames}
            selectedRoomNames={selectedRoomNames}
            selectedSaunaLabel={selectedSaunaLabel}
            saunaEvenings={saunaEvenings}
            saunaHours={saunaHours}
          />
        </Grid>

        <Footer copy={copy} />
      </Container>
    </Box>
  )
}

export default App
