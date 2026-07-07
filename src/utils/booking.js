export function toDate(value) {
  return value ? new Date(`${value}T00:00:00`) : null
}

export function formatDisplayDate(value) {
  if (!value) {
    return ''
  }

  const [year, month, day] = value.split('-')

  if (!year || !month || !day) {
    return value
  }

  return `${day}.${month}.${year}`
}

export function formatInputDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

export function getTodayDate() {
  return formatInputDate(new Date())
}

export function addDays(dateValue, days) {
  const [year, month, day] = dateValue.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))

  if (!year || !month || !day || Number.isNaN(date.getTime())) {
    return dateValue
  }

  date.setUTCDate(date.getUTCDate() + days)

  return date.toISOString().slice(0, 10)
}

export function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

export function getNights(checkIn, checkOut) {
  const start = toDate(checkIn)
  const end = toDate(checkOut)

  if (!start || !end || end <= start) {
    return 0
  }

  return Math.round((end - start) / 86_400_000)
}

export function isRoomAvailable(_roomId, checkIn, checkOut) {
  return getNights(checkIn, checkOut) > 0
}

export function getRoomCapacity(rooms) {
  return rooms.reduce((total, room) => total + room.sleeps, 0)
}

export function getSelectedRooms(rooms, roomIds) {
  return roomIds
    .map((roomId) => rooms.find((room) => room.id === roomId))
    .filter(Boolean)
}

export function getSelectedRoomCapacity(rooms, roomIds) {
  return getRoomCapacity(getSelectedRooms(rooms, roomIds))
}

export function getTotalGuests(roomGuestCounts) {
  return Object.values(roomGuestCounts).reduce((total, guests) => total + Number(guests || 0), 0)
}

export function getGuestAllocations(selectedRooms, guests) {
  let remainingGuests = guests
  const allocations = {}

  selectedRooms.forEach((room) => {
    if (remainingGuests > 0) {
      allocations[room.id] = 1
      remainingGuests -= 1
    } else {
      allocations[room.id] = 0
    }
  })

  selectedRooms.forEach((room) => {
    if (remainingGuests <= 0) {
      return
    }

    const availableBeds = room.sleeps - allocations[room.id]
    const guestsForRoom = Math.min(availableBeds, remainingGuests)
    allocations[room.id] += guestsForRoom
    remainingGuests -= guestsForRoom
  })

  return allocations
}

export function getRoomGuestCountsForTotal({ currentCounts, roomIds, rooms, totalGuests }) {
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
    return getTotalGuests(counts)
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

export function hasEnoughRoomCapacity(selectedRooms, guests) {
  return getRoomCapacity(selectedRooms) >= guests
}

export function getRoomNightPrice(room, guests = 1) {
  if (!room) {
    return 0
  }

  if (room.pricing?.type === 'guest-tiers') {
    const chargedGuests = Math.max(guests, 1)
    const matchingTier = room.pricing.tiers
      .filter((tier) => chargedGuests >= tier.minGuests)
      .at(-1)

    return matchingTier?.price ?? 0
  }

  return room.price
}
