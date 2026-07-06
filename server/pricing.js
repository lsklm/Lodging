export const blockingStatuses = ['pending', 'payment_pending', 'paid', 'confirmed']
export const activeBookingStatusCondition = `(
  bookings.status IN ('pending', 'paid', 'confirmed')
  OR (
    bookings.status = 'payment_pending'
    AND (bookings.hold_expires_at IS NULL OR bookings.hold_expires_at > UTC_TIMESTAMP())
  )
)`
const maxSaunaHours = 4

export function getNights(checkIn, checkOut) {
  const start = new Date(`${checkIn}T00:00:00Z`)
  const end = new Date(`${checkOut}T00:00:00Z`)

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return 0
  }

  return Math.round((end - start) / 86_400_000)
}

export function validateBookingPayload(payload) {
  const errors = []

  if (!isIsoDate(payload.checkIn)) {
    errors.push('checkIn must be a date in yyyy-mm-dd format.')
  }

  if (!isIsoDate(payload.checkOut)) {
    errors.push('checkOut must be a date in yyyy-mm-dd format.')
  }

  if (getNights(payload.checkIn, payload.checkOut) < 1) {
    errors.push('checkOut must be after checkIn.')
  }

  if (!Number.isInteger(payload.guests) || payload.guests < 1) {
    errors.push('guests must be a positive integer.')
  }

  if (!Array.isArray(payload.roomIds) || payload.roomIds.length < 1) {
    errors.push('At least one room must be selected.')
  }

  if (!payload.roomGuestCounts || typeof payload.roomGuestCounts !== 'object') {
    errors.push('roomGuestCounts is required.')
  }

  return errors
}

export async function calculateBooking({ connection, excludeBookingId, payload }) {
  const nights = getNights(payload.checkIn, payload.checkOut)
  const rooms = await getRooms(connection, payload.roomIds)
  const saunaOption = await getOption(connection, 'sauna_options', payload.saunaId ?? 'none')
  const transportOption = await getOption(
    connection,
    'transport_options',
    payload.transportId ?? 'none',
  )

  validateRooms({ payload, rooms })
  await validateRoomAvailability({ connection, excludeBookingId, payload })

  const bookingRooms = await Promise.all(
    rooms.map(async (room) => {
      const guests = Number(payload.roomGuestCounts[room.id] ?? 0)
      const nightlyPrice = await getRoomNightPrice(connection, room, guests)

      return {
        nameEt: room.name_et,
        roomId: room.id,
        guests,
        nightlyPrice,
      }
    }),
  )

  const roomTotal = bookingRooms.reduce(
    (total, room) => total + room.nightlyPrice * nights,
    0,
  )
  const sauna = normalizeSauna(payload, saunaOption, nights)
  const saunaTotal = sauna.pricePerHour * sauna.evenings * sauna.hours
  const transportTotal = Number(transportOption.price_per_person) * payload.guests
  const total = roomTotal + saunaTotal + transportTotal

  return {
    bookingRooms,
    roomTotal,
    sauna,
    saunaOptionId: saunaOption.id,
    saunaOptionNameEt: saunaOption.name_et,
    saunaTotal,
    total,
    transportOptionId: transportOption.id,
    transportOptionNameEt: transportOption.name_et,
    transportTotal,
  }
}

function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

async function getRooms(connection, roomIds) {
  const placeholders = roomIds.map(() => '?').join(', ')
  const [rooms] = await connection.execute(
    `SELECT id, name_et, sleeps, price_unit
     FROM rooms
     WHERE active = 1 AND id IN (${placeholders})`,
    roomIds,
  )

  if (rooms.length !== roomIds.length) {
    throw new Error('One or more selected rooms are not available.')
  }

  return roomIds.map((roomId) => rooms.find((room) => room.id === roomId))
}

async function getOption(connection, tableName, optionId) {
  const [rows] = await connection.execute(
    `SELECT *
     FROM ${tableName}
     WHERE active = 1 AND id = ?
     LIMIT 1`,
    [optionId],
  )

  if (!rows[0]) {
    throw new Error(`Unknown option: ${optionId}`)
  }

  return rows[0]
}

function validateRooms({ payload, rooms }) {
  const allocatedGuests = rooms.reduce((total, room) => {
    const guests = Number(payload.roomGuestCounts[room.id] ?? 0)

    if (!Number.isInteger(guests) || guests < 1) {
      throw new Error('Each selected room must have at least one guest.')
    }

    if (guests > room.sleeps) {
      throw new Error(`${room.id} does not have enough capacity.`)
    }

    return total + guests
  }, 0)

  if (allocatedGuests !== payload.guests) {
    throw new Error('Room guest counts must add up to the total guest count.')
  }
}

async function validateRoomAvailability({ connection, excludeBookingId, payload }) {
  const placeholders = payload.roomIds.map(() => '?').join(', ')
  const excludeBookingClause = excludeBookingId ? 'AND bookings.id <> ?' : ''
  const excludeBookingParams = excludeBookingId ? [excludeBookingId] : []
  const [rows] = await connection.execute(
    `SELECT booking_rooms.room_id
     FROM booking_rooms
     INNER JOIN bookings ON bookings.id = booking_rooms.booking_id
     WHERE booking_rooms.room_id IN (${placeholders})
       AND bookings.check_in < ?
       AND bookings.check_out > ?
       ${excludeBookingClause}
       AND ${activeBookingStatusCondition}
     UNION
     SELECT room_id
     FROM room_blocks
     WHERE room_id IN (${placeholders})
       AND start_date < ?
       AND end_date > ?`,
    [
      ...payload.roomIds,
      payload.checkOut,
      payload.checkIn,
      ...excludeBookingParams,
      ...payload.roomIds,
      payload.checkOut,
      payload.checkIn,
    ],
  )

  if (rows.length > 0) {
    throw new Error('One or more selected rooms are already booked or blocked.')
  }
}

async function getRoomNightPrice(connection, room, guests) {
  const tierGuests = room.price_unit === 'room' ? 1 : guests
  const [tiers] = await connection.execute(
    `SELECT price_per_night
     FROM room_price_tiers
     WHERE active = 1 AND room_id = ? AND min_guests <= ?
     ORDER BY min_guests DESC
     LIMIT 1`,
    [room.id, tierGuests],
  )

  if (!tiers[0]) {
    throw new Error(`Missing price tier for room: ${room.id}`)
  }

  return Number(tiers[0].price_per_night)
}

function normalizeSauna(payload, saunaOption, nights) {
  if (saunaOption.id === 'none') {
    return {
      evenings: 0,
      hours: 0,
      pricePerHour: 0,
    }
  }

  const evenings = Math.min(Math.max(Number(payload.saunaEvenings ?? 1), 1), nights)
  const hours = Math.min(Math.max(Number(payload.saunaHours ?? 1), 1), maxSaunaHours)

  return {
    evenings,
    hours,
    pricePerHour: Number(saunaOption.price_per_hour),
  }
}
