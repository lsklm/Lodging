import { useEffect, useMemo, useState } from 'react'
import {
  defaultRooms,
  translations,
} from '../data/lodging'
import {
  addDays,
  formatInputDate,
  getGuestAllocations,
  getNights,
  getRoomCapacity,
  getRoomNightPrice,
  getSelectedRooms,
  hasEnoughRoomCapacity,
  isRoomAvailable,
} from '../utils/booking'

const maxSaunaHours = 4
const smallGroupRoomOrder = ['captains-cabin']
const largeGroupRoomOrder = ['big-hotel-room', 'captains-cabin']
const initialGuestCount = 2

function getAutoRoomIdsForGuestCount(rooms, guestCount) {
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

function normalizeRoomIdsForGuestCount(rooms, guestCount, currentRoomIds) {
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

function addRoomsForGuestCount(rooms, guestCount, currentRoomIds, minRoomCount = 1) {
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

function getAutoRoomGuestCounts(rooms, roomIds, guests) {
  return getGuestAllocations(getSelectedRooms(rooms, roomIds), guests)
}

function getNormalizedRoomGuestCounts(rooms, roomIds, guests, preferredCounts = {}, priorityRoomId) {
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

function createInitialBooking(rooms) {
  const initialRoomIds = getAutoRoomIdsForGuestCount(rooms, initialGuestCount)

  const checkInDate = new Date()
  const checkIn = formatInputDate(checkInDate)
  const checkOutDate = new Date(checkInDate)
  checkOutDate.setDate(checkOutDate.getDate() + 1)
  const checkOut = formatInputDate(checkOutDate)

  return {
    checkIn,
    checkOut,
    guests: initialGuestCount,
    roomIds: initialRoomIds,
    roomGuestCounts: getAutoRoomGuestCounts(rooms, initialRoomIds, initialGuestCount),
    saunaId: 'none',
    saunaEvenings: 0,
    saunaHours: 0,
    transportId: 'none',
  }
}

function resolveAssetUrl(path, apiBaseUrl) {
  if (!path || path.startsWith('http') || path.startsWith('data:')) {
    return path
  }

  return `${apiBaseUrl}${path}`
}

function mergeRoomImages(rooms, apiBaseUrl) {
  return rooms.map((room) => {
    const defaultRoom = defaultRooms.find((candidate) => candidate.id === room.id)
    const images = (room.imagePaths ?? [])
      .map((imagePath) => resolveAssetUrl(imagePath, apiBaseUrl))
      .filter(Boolean)
    const roomImages = images.length > 0
      ? images
      : [resolveAssetUrl(room.imagePath, apiBaseUrl) || defaultRoom?.image].filter(Boolean)

    return {
      ...room,
      image: roomImages[0],
      images: roomImages,
    }
  })
}

function getDisplayRoomName(room, language, copy) {
  return (language === 'en' ? room.nameEn : room.nameEt) ?? copy.rooms.items[room.id]?.name
}

function getLocalizedServiceOptions(options, language) {
  return options.map((option) => ({
    ...option,
    description: language === 'en' ? option.descriptionEn : option.descriptionEt,
    name: language === 'en' ? option.nameEn : option.nameEt,
  }))
}

function mergeLanguageCopy(defaultCopy, siteContent) {
  if (!siteContent) {
    return defaultCopy
  }

  return {
    ...defaultCopy,
    footerEmail: siteContent.footerEmail ?? defaultCopy.footerEmail,
    footerOrganization: siteContent.footerOrganization ?? defaultCopy.footerOrganization,
    guesthouseName: siteContent.guesthouseName ?? defaultCopy.guesthouseName,
    hero: {
      ...defaultCopy.hero,
      ...siteContent.hero,
    },
  }
}

const initialBooking = {
  ...createInitialBooking(defaultRooms),
}

export function useBookingFlow(apiBaseUrl) {
  const [language, setLanguage] = useState('et')
  const [config, setConfig] = useState({
    rooms: defaultRooms,
    saunaOptions: [],
    siteContent: null,
    transportOptions: [],
  })
  const [configError, setConfigError] = useState('')
  const [roomAvailability, setRoomAvailability] = useState({})
  const [roomsTouched, setRoomsTouched] = useState(false)
  const [booking, setBooking] = useState(initialBooking)
  const [customer, setCustomer] = useState({
    name: '',
    email: '',
    phone: '',
    message: '',
  })
  const [contactFieldsVisible, setContactFieldsVisible] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitSuccess, setSubmitSuccess] = useState(false)

  const { rooms, saunaOptions, siteContent, transportOptions } = config
  const copy = useMemo(() => (
    mergeLanguageCopy(translations[language], siteContent?.[language])
  ), [language, siteContent])
  const localizedSaunaOptions = useMemo(() => (
    getLocalizedServiceOptions(saunaOptions, language)
  ), [language, saunaOptions])
  const localizedTransportOptions = useMemo(() => (
    getLocalizedServiceOptions(transportOptions, language)
  ), [language, transportOptions])
  const saunaEnabled = localizedSaunaOptions.some((option) => option.id !== 'none')
  const transportEnabled = localizedTransportOptions.some((option) => option.id !== 'none')
  const maxGuests = getRoomCapacity(rooms)
  const boatTransferOption = localizedTransportOptions.find((option) => (
    option.id === 'boat-trip-leppneeme'
  )) ?? null
  const nights = getNights(booking.checkIn, booking.checkOut)
  const selectedRooms = getSelectedRooms(rooms, booking.roomIds)
  const selectedSauna = localizedSaunaOptions.find((option) => option.id === booking.saunaId)
  const maxSaunaEvenings = Math.max(nights, 0)
  const saunaEvenings = booking.saunaId === 'evening'
    ? Math.min(Math.max(booking.saunaEvenings, 1), maxSaunaEvenings || 1)
    : 0
  const saunaHours = booking.saunaId === 'evening'
    ? Math.min(Math.max(booking.saunaHours, 1), maxSaunaHours)
    : 0
  const selectedTransportName = boatTransferOption && booking.transportId === boatTransferOption.id
    ? boatTransferOption.name ?? copy.transport.options[boatTransferOption.id].name
    : null

  function getEffectiveRoomAvailability(roomId) {
    return isRoomAvailable(roomId, booking.checkIn, booking.checkOut)
      && roomAvailability[roomId] !== false
  }

  const availableSelectedRooms = selectedRooms.filter((room) => (
    getEffectiveRoomAvailability(room.id)
  ))
  const selectedRoomNames = selectedRooms
    .filter((room) => getEffectiveRoomAvailability(room.id))
    .map((room) => getDisplayRoomName(room, language, copy))
    .filter(Boolean)
  const roomGuestAllocations = getNormalizedRoomGuestCounts(
    rooms,
    booking.roomIds,
    booking.guests,
    booking.roomGuestCounts,
  )
  const selectedSaunaLabel = selectedSauna
    ? selectedSauna.name ?? copy.sauna.options[selectedSauna.id]
    : null

  const roomsAvailable = selectedRooms.every((room) => getEffectiveRoomAvailability(room.id))
  const enoughRoomCapacity = hasEnoughRoomCapacity(selectedRooms, booking.guests)
  const customerComplete = customer.name.trim() && customer.email.trim()
  const canStartBooking = !configError && roomsAvailable && enoughRoomCapacity
  const canCheckout = canStartBooking && Boolean(customerComplete)

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    let cancelled = false

    async function loadConfig() {
      try {
        const response = await fetch(`${apiBaseUrl}/api/config`)

        if (!response.ok) {
          throw new Error('Config request failed.')
        }

        const nextConfig = await response.json()

        if (cancelled) {
          return
        }

        const mergedRooms = mergeRoomImages(nextConfig.rooms ?? [], apiBaseUrl)

        if (
          mergedRooms.length === 0
          || !nextConfig.saunaOptions?.length
          || !nextConfig.transportOptions?.length
        ) {
          throw new Error('Config response is incomplete.')
        }

        setConfigError('')
        setConfig({
          rooms: mergedRooms,
          saunaOptions: nextConfig.saunaOptions,
          siteContent: nextConfig.siteContent ?? null,
          transportOptions: nextConfig.transportOptions,
        })
        setBooking((current) => {
          const maxNextGuests = getRoomCapacity(mergedRooms)
          const guests = Math.min(current.guests, maxNextGuests)
          const roomIds = normalizeRoomIdsForGuestCount(mergedRooms, guests, current.roomIds)
          const saunaId = nextConfig.saunaOptions.some((option) => option.id === current.saunaId)
            ? current.saunaId
            : 'none'
          const transportId = nextConfig.transportOptions.some((option) => (
            option.id === current.transportId
          ))
            ? current.transportId
            : 'none'

          return {
            ...current,
            guests,
            roomIds,
            roomGuestCounts: getNormalizedRoomGuestCounts(
              mergedRooms,
              roomIds,
              guests,
              current.roomGuestCounts,
            ),
            saunaId,
            saunaEvenings: saunaId === 'evening' ? current.saunaEvenings : 0,
            saunaHours: saunaId === 'evening' ? current.saunaHours : 0,
            transportId,
          }
        })
      } catch {
        if (!cancelled) {
          setConfigError(copy.form.configError)
        }
      }
    }

    loadConfig()

    return () => {
      cancelled = true
    }
  }, [apiBaseUrl, copy.form.configError])

  useEffect(() => {
    let cancelled = false

    async function loadAvailability() {
      if (!booking.checkIn || !booking.checkOut || getNights(booking.checkIn, booking.checkOut) < 1) {
        setRoomAvailability({})
        return
      }

      try {
        setRoomAvailability({})
        const searchParams = new URLSearchParams({
          checkIn: booking.checkIn,
          checkOut: booking.checkOut,
        })
        const response = await fetch(`${apiBaseUrl}/api/availability?${searchParams}`)

        if (!response.ok) {
          return
        }

        const result = await response.json()

        if (cancelled) {
          return
        }

        setRoomAvailability(
          Object.fromEntries(
            (result.rooms ?? []).map((room) => [room.id, Boolean(room.available)]),
          ),
        )
      } catch {
        // Keep local availability rules if the backend is temporarily unavailable.
      }
    }

    loadAvailability()

    return () => {
      cancelled = true
    }
  }, [apiBaseUrl, booking.checkIn, booking.checkOut])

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
    const roomTotal = availableSelectedRooms.reduce((total, room) => (
      total + getRoomNightPrice(room, roomGuestAllocations[room.id]) * nights
    ), 0)
    const saunaTotal = (selectedSauna?.price ?? 0) * saunaEvenings * saunaHours
    const transportTotal = boatTransferOption && booking.transportId === boatTransferOption.id
      ? boatTransferOption.pricePerPerson * booking.guests
      : 0

    return {
      roomTotal,
      saunaTotal,
      total: roomTotal + saunaTotal + transportTotal,
      transportTotal,
    }
  }, [
    boatTransferOption,
    booking.guests,
    booking.transportId,
    nights,
    roomGuestAllocations,
    saunaEvenings,
    saunaHours,
    availableSelectedRooms,
    selectedSauna,
  ])

  function resetCheckoutState() {
    setSubmitSuccess(false)
    setSubmitError('')
    setContactFieldsVisible(false)
  }

  function updateBooking(key, value) {
    resetCheckoutState()
    setBooking((current) => {
      if (key === 'checkIn') {
        return {
          ...current,
          checkIn: value,
          checkOut: addDays(value, 1),
        }
      }

      return {
        ...current,
        [key]: value,
      }
    })
  }

  function updateGuestCount(value) {
    resetCheckoutState()
    const guests = Math.min(Math.max(value, 1), maxGuests)

    setBooking((current) => {
      const roomIds = roomsTouched
        ? normalizeRoomIdsForGuestCount(rooms, guests, current.roomIds)
        : getAutoRoomIdsForGuestCount(rooms, guests)
      const roomGuestCounts = roomsTouched
        ? getNormalizedRoomGuestCounts(rooms, roomIds, guests, current.roomGuestCounts)
        : getAutoRoomGuestCounts(rooms, roomIds, guests)

      return {
        ...current,
        guests,
        roomIds,
        roomGuestCounts,
      }
    })
  }

  function updateSauna(saunaId) {
    resetCheckoutState()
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
    resetCheckoutState()
    setRoomsTouched(true)
    setBooking((current) => {
      const roomSelected = current.roomIds.includes(roomId)
      const nextRoom = rooms.find((room) => room.id === roomId)

      if (!roomSelected && nextRoom?.sleeps >= current.guests) {
        return {
          ...current,
          roomIds: [roomId],
          roomGuestCounts: {
            [roomId]: current.guests,
          },
        }
      }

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
          rooms,
          selectedRoomIds,
          current.guests,
          current.roomGuestCounts,
        ),
      }
    })
  }

  function updateRoomGuestCount(roomId, value) {
    resetCheckoutState()
    const room = rooms.find((candidate) => candidate.id === roomId)

    if (!room) {
      return
    }

    setRoomsTouched(true)
    setBooking((current) => {
      const roomGuests = Math.min(Math.max(value, 1), room.sleeps, current.guests)
      const roomIds = roomGuests < current.guests
        ? addRoomsForGuestCount(rooms, current.guests, current.roomIds, 2)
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
          rooms,
          roomIds,
          current.guests,
          preferredCounts,
          roomId,
        ),
      }
    })
  }

  function updateTransport(transportId) {
    resetCheckoutState()
    setBooking((current) => ({
      ...current,
      transportId,
    }))
  }

  function updateCustomer(key, value) {
    setSubmitSuccess(false)
    setSubmitError('')
    setCustomer((current) => ({
      ...current,
      [key]: value,
    }))
  }

  async function submitBooking(event) {
    event.preventDefault()

    if (!contactFieldsVisible) {
      if (canStartBooking) {
        setContactFieldsVisible(true)
      }
      return
    }

    if (!canCheckout || isSubmitting) {
      return
    }

    setIsSubmitting(true)
    setSubmitError('')
    setSubmitSuccess(false)

    try {
      const response = await fetch(`${apiBaseUrl}/api/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          checkIn: booking.checkIn,
          checkOut: booking.checkOut,
          guests: booking.guests,
          roomIds: booking.roomIds,
          roomGuestCounts: roomGuestAllocations,
          saunaId: booking.saunaId,
          saunaEvenings,
          saunaHours,
          transportId: booking.transportId,
          customer: {
            name: customer.name.trim(),
            email: customer.email.trim(),
            phone: customer.phone.trim(),
            message: customer.message.trim(),
          },
        }),
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || result.errors?.join(' ') || copy.summary.checkoutError)
      }

      if (result.paymentUrl) {
        window.location.href = result.paymentUrl
        return
      }

      setSubmitSuccess(true)
    } catch (error) {
      setSubmitError(error.message || copy.summary.checkoutError)
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    booking,
    canCheckout,
    canStartBooking,
    configError,
    contactFieldsVisible,
    copy,
    customer,
    enoughRoomCapacity,
    estimate,
    isSubmitting,
    language,
    localizedSaunaOptions,
    localizedTransportOptions,
    maxGuests,
    maxSaunaEvenings,
    maxSaunaHours,
    nights,
    roomAvailability,
    roomGuestAllocations,
    rooms,
    roomsAvailable,
    saunaEnabled,
    saunaEvenings,
    saunaHours,
    selectedRoomNames,
    selectedSaunaLabel,
    selectedTransportName,
    setLanguage,
    submitBooking,
    submitError,
    submitSuccess,
    transportEnabled,
    toggleRoom,
    updateBooking,
    updateCustomer,
    updateGuestCount,
    updateRoomGuestCount,
    updateSauna,
    updateTransport,
  }
}
