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

export function parseDisplayDate(value) {
  const match = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/)

  if (!match) {
    return null
  }

  const [, day, month, year] = match
  const parsedDate = new Date(`${year}-${month}-${day}T00:00:00`)

  if (
    parsedDate.getFullYear() !== Number(year)
    || parsedDate.getMonth() + 1 !== Number(month)
    || parsedDate.getDate() !== Number(day)
  ) {
    return null
  }

  return `${year}-${month}-${day}`
}

export function getNights(checkIn, checkOut) {
  const start = toDate(checkIn)
  const end = toDate(checkOut)

  if (!start || !end || end <= start) {
    return 0
  }

  return Math.round((end - start) / 86_400_000)
}

export function isRoomAvailable(roomId, checkIn, checkOut) {
  const nights = getNights(checkIn, checkOut)

  if (!nights) {
    return false
  }

  const start = toDate(checkIn)
  const isSaturday = start?.getDay() === 6

  return !(roomId === 'captains-suite' && isSaturday)
}

export function getRoomCapacity(rooms) {
  return rooms.reduce((total, room) => total + room.sleeps, 0)
}

export function getSelectedRooms(rooms, roomIds) {
  return roomIds
    .map((roomId) => rooms.find((room) => room.id === roomId))
    .filter(Boolean)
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
