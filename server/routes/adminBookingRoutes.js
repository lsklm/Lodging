import express from 'express'
import { requireAdmin } from '../auth.js'
import {
  bookingStatuses,
  createBooking,
  expireBookingHolds,
  getHoldExpiresAt,
  paymentStatuses,
} from '../bookings.js'
import { pool } from '../db.js'
import { logger } from '../logger.js'
import { activeBookingStatusCondition, calculateBooking, validateBookingPayload } from '../pricing.js'

export function createAdminBookingRoutes() {
  const router = express.Router()

router.get('/api/admin/bookings', requireAdmin, async (request, response) => {
  const limit = Math.min(Math.max(Number(request.query.limit ?? 50), 1), 100)
  const filters = getAdminBookingFilters(request.query)

  try {
    await expireBookingHolds()

    const { whereParams, whereSql } = getAdminBookingWhere(filters)
    const [bookings] = await pool.query(
      `SELECT
        bookings.id,
        DATE_FORMAT(bookings.check_in, '%Y-%m-%d') AS checkIn,
        DATE_FORMAT(bookings.check_out, '%Y-%m-%d') AS checkOut,
        bookings.guests,
        bookings.sauna_option_id AS saunaId,
        bookings.sauna_evenings AS saunaEvenings,
        bookings.sauna_hours AS saunaHours,
        bookings.transport_option_id AS transportId,
        bookings.room_total AS roomTotal,
        bookings.sauna_total AS saunaTotal,
        bookings.transport_total AS transportTotal,
        bookings.total_price AS totalPrice,
        bookings.currency,
        bookings.customer_name AS customerName,
        bookings.customer_email AS customerEmail,
        bookings.customer_phone AS customerPhone,
        bookings.customer_message AS customerMessage,
        bookings.status,
        bookings.payment_status AS paymentStatus,
        bookings.hold_expires_at AS holdExpiresAt,
        bookings.confirmation_sent_at AS confirmationSentAt,
        bookings.created_at AS createdAt
       FROM bookings
       ${whereSql}
       ORDER BY bookings.created_at DESC, bookings.id DESC
       LIMIT ?`,
      [...whereParams, limit],
    )
    const bookingIds = bookings.map((booking) => booking.id)
    let roomRows = []

    if (bookingIds.length > 0) {
      const placeholders = bookingIds.map(() => '?').join(', ')
      ;[roomRows] = await pool.query(
        `SELECT
          booking_rooms.booking_id AS bookingId,
          booking_rooms.room_id AS roomId,
          rooms.name_et AS roomNameEt,
          booking_rooms.guests,
          booking_rooms.nightly_price AS nightlyPrice
         FROM booking_rooms
         INNER JOIN rooms ON rooms.id = booking_rooms.room_id
         WHERE booking_rooms.booking_id IN (${placeholders})
         ORDER BY booking_rooms.booking_id DESC, rooms.sort_order, rooms.id`,
        bookingIds,
      )
    }

    const [rooms] = await pool.query(
      `SELECT
        id,
        name_en AS nameEn,
        name_et AS nameEt
       FROM rooms
       WHERE active = 1
       ORDER BY sort_order, id`,
    )

    response.json({
      bookings: bookings.map((booking) => formatAdminBooking(booking, roomRows)),
      rooms,
    })
  } catch (error) {
    logger.error('Could not load admin bookings', {
      error,
      request,
    })
    response.status(500).json({
      error: 'Could not load bookings.',
      code: error.code,
    })
  }
})

router.get('/api/admin/bookings.csv', requireAdmin, async (request, response) => {
  const filters = getAdminBookingFilters(request.query)

  try {
    await expireBookingHolds()

    const { whereParams, whereSql } = getAdminBookingWhere(filters)
    const [bookings] = await pool.query(
      `SELECT
        bookings.id,
        DATE_FORMAT(bookings.check_in, '%Y-%m-%d') AS checkIn,
        DATE_FORMAT(bookings.check_out, '%Y-%m-%d') AS checkOut,
        bookings.guests,
        bookings.sauna_option_id AS saunaId,
        sauna_options.name_et AS saunaNameEt,
        bookings.sauna_evenings AS saunaEvenings,
        bookings.sauna_hours AS saunaHours,
        bookings.transport_option_id AS transportId,
        transport_options.name_et AS transportNameEt,
        bookings.room_total AS roomTotal,
        bookings.sauna_total AS saunaTotal,
        bookings.transport_total AS transportTotal,
        bookings.total_price AS totalPrice,
        bookings.currency,
        bookings.customer_name AS customerName,
        bookings.customer_email AS customerEmail,
        bookings.customer_phone AS customerPhone,
        bookings.customer_message AS customerMessage,
        bookings.status,
        bookings.payment_status AS paymentStatus,
        bookings.created_at AS createdAt
       FROM bookings
       INNER JOIN sauna_options ON sauna_options.id = bookings.sauna_option_id
       INNER JOIN transport_options ON transport_options.id = bookings.transport_option_id
       ${whereSql}
       ORDER BY bookings.created_at DESC, bookings.id DESC
       LIMIT 1000`,
      whereParams,
    )
    const bookingIds = bookings.map((booking) => booking.id)
    let roomRows = []

    if (bookingIds.length > 0) {
      const placeholders = bookingIds.map(() => '?').join(', ')
      ;[roomRows] = await pool.query(
        `SELECT
          booking_rooms.booking_id AS bookingId,
          rooms.name_et AS roomNameEt,
          booking_rooms.guests,
          booking_rooms.nightly_price AS nightlyPrice
         FROM booking_rooms
         INNER JOIN rooms ON rooms.id = booking_rooms.room_id
         WHERE booking_rooms.booking_id IN (${placeholders})
         ORDER BY booking_rooms.booking_id DESC, rooms.sort_order, rooms.id`,
        bookingIds,
      )
    }

    response
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader('Content-Disposition', 'attachment; filename="keri-bookings.csv"')
      .send(getBookingsCsv({ bookings, roomRows }))
  } catch (error) {
    logger.error('Could not export admin bookings CSV', {
      error,
      request,
    })
    response.status(500).json({
      error: 'Could not export bookings.',
      code: error.code,
    })
  }
})

router.get('/api/admin/bookings/:id', requireAdmin, async (request, response) => {
  const bookingId = Number(request.params.id)

  if (!Number.isInteger(bookingId) || bookingId < 1) {
    response.status(400).json({ error: 'Invalid booking ID.' })
    return
  }

  try {
    const booking = await getAdminBooking(bookingId)

    if (!booking) {
      response.status(404).json({ error: 'Booking not found.' })
      return
    }

    response.json({ booking })
  } catch (error) {
    logger.error('Could not load admin booking', {
      bookingId,
      error,
      request,
    })
    response.status(500).json({
      error: 'Could not load booking.',
      code: error.code,
    })
  }
})

router.get('/api/admin/booking-options', requireAdmin, async (_request, response) => {
  try {
    await expireBookingHolds()

    const [[rooms], [saunaOptions], [transportOptions], [calendarBookings]] = await Promise.all([
      pool.query(
        `SELECT
          id,
          name_et AS nameEt,
          sleeps
         FROM rooms
         WHERE active = 1
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT
          id,
          name_et AS nameEt
         FROM sauna_options
         WHERE active = 1
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT
          id,
          name_et AS nameEt
         FROM transport_options
         WHERE active = 1
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT
          DATE_FORMAT(check_in, '%Y-%m-%d') AS checkIn,
          DATE_FORMAT(check_out, '%Y-%m-%d') AS checkOut
         FROM bookings
         WHERE check_out >= CURDATE()
           AND ${activeBookingStatusCondition}
         ORDER BY check_in, id
         LIMIT 1`,
      ),
    ])

    response.json({
      calendarBooking: calendarBookings[0] ?? null,
      rooms: rooms.map((room) => ({
        ...room,
        sleeps: Number(room.sleeps),
      })),
      saunaOptions,
      transportOptions,
    })
  } catch (error) {
    response.status(500).json({
      error: 'Could not load booking options.',
      code: error.code,
    })
  }
})

router.delete('/api/admin/bookings/:id', requireAdmin, async (request, response) => {
  const bookingId = Number(request.params.id)

  if (!Number.isInteger(bookingId) || bookingId < 1) {
    response.status(400).json({ error: 'Invalid booking ID.' })
    return
  }

  try {
    const [result] = await pool.execute('DELETE FROM bookings WHERE id = ?', [bookingId])

    if (result.affectedRows === 0) {
      response.status(404).json({ error: 'Booking not found.' })
      return
    }

    logger.info('Admin booking deleted', { bookingId, request })
    response.json({ ok: true })
  } catch (error) {
    logger.error('Could not delete admin booking', {
      bookingId,
      error,
      request,
    })
    response.status(500).json({
      error: 'Could not delete booking.',
      code: error.code,
    })
  }
})

router.put('/api/admin/bookings/:id', requireAdmin, async (request, response) => {
  const bookingId = Number(request.params.id)
  const payload = request.body
  const errors = validateBookingPayload(payload)
  const status = payload.status ?? 'confirmed'
  const paymentStatus = payload.paymentStatus ?? 'none'

  if (!Number.isInteger(bookingId) || bookingId < 1) {
    response.status(400).json({ error: 'Invalid booking ID.' })
    return
  }

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  if (!bookingStatuses.includes(status)) {
    response.status(400).json({ error: 'Invalid booking status.' })
    return
  }

  if (!paymentStatuses.includes(paymentStatus)) {
    response.status(400).json({ error: 'Invalid payment status.' })
    return
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    const [[existingBooking]] = await connection.query(
      'SELECT id FROM bookings WHERE id = ? LIMIT 1',
      [bookingId],
    )

    if (!existingBooking) {
      await connection.rollback()
      response.status(404).json({ error: 'Booking not found.' })
      return
    }

    const estimate = await calculateBooking({ connection, excludeBookingId: bookingId, payload })
    const customer = payload.customer ?? {}

    await connection.execute(
      `UPDATE bookings
       SET check_in = ?,
           check_out = ?,
           guests = ?,
           sauna_option_id = ?,
           sauna_evenings = ?,
           sauna_hours = ?,
           transport_option_id = ?,
           room_total = ?,
           sauna_total = ?,
           transport_total = ?,
           total_price = ?,
           customer_name = ?,
           customer_email = ?,
           customer_phone = ?,
           customer_message = ?,
           hold_expires_at = ?,
           status = ?,
           payment_status = ?
       WHERE id = ?`,
      [
        payload.checkIn,
        payload.checkOut,
        payload.guests,
        estimate.saunaOptionId,
        estimate.sauna.evenings,
        estimate.sauna.hours,
        estimate.transportOptionId,
        estimate.roomTotal,
        estimate.saunaTotal,
        estimate.transportTotal,
        estimate.total,
        customer.name ?? null,
        customer.email ?? null,
        customer.phone ?? null,
        customer.message ?? null,
        getHoldExpiresAt({ paymentStatus, status }),
        status,
        paymentStatus,
        bookingId,
      ],
    )

    await connection.execute('DELETE FROM booking_rooms WHERE booking_id = ?', [bookingId])
    await Promise.all(
      estimate.bookingRooms.map((room) => (
        connection.execute(
          `INSERT INTO booking_rooms (booking_id, room_id, guests, nightly_price)
           VALUES (?, ?, ?, ?)`,
          [bookingId, room.roomId, room.guests, room.nightlyPrice],
        )
      )),
    )

    await connection.commit()

    logger.info('Admin booking updated', {
      bookingId,
      checkIn: payload.checkIn,
      checkOut: payload.checkOut,
      guests: payload.guests,
      request,
      status,
      paymentStatus,
      total: estimate.total,
    })

    response.json({
      bookingId,
      estimate: {
        roomTotal: estimate.roomTotal,
        saunaTotal: estimate.saunaTotal,
        transportTotal: estimate.transportTotal,
        total: estimate.total,
        currency: 'EUR',
      },
    })
  } catch (error) {
    await connection.rollback()
    logger.error('Could not update admin booking', {
      bookingId,
      checkIn: payload.checkIn,
      checkOut: payload.checkOut,
      error,
      guests: payload.guests,
      request,
      status,
      paymentStatus,
    })
    response.status(400).json({ error: error.message })
  } finally {
    connection.release()
  }
})

router.post('/api/admin/bookings', requireAdmin, async (request, response) => {
  const payload = request.body
  const errors = validateBookingPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  try {
    const result = await createBooking({ payload, status: payload.status ?? 'confirmed' })

    logger.info('Admin booking created', {
      bookingId: result.bookingId,
      checkIn: payload.checkIn,
      checkOut: payload.checkOut,
      guests: payload.guests,
      request,
      status: payload.status ?? 'confirmed',
      total: result.estimate.total,
    })

    response.status(201).json({
      bookingId: result.bookingId,
      emailSent: false,
      estimate: result.estimate,
    })
  } catch (error) {
    logger.error('Could not create admin booking', {
      checkIn: payload.checkIn,
      checkOut: payload.checkOut,
      error,
      guests: payload.guests,
      request,
      status: payload.status ?? 'confirmed',
    })
    response.status(400).json({ error: error.message })
  }
})

  return router
}

async function getAdminBooking(bookingId) {
  const [bookings] = await pool.query(
    `SELECT
      id,
      DATE_FORMAT(check_in, '%Y-%m-%d') AS checkIn,
      DATE_FORMAT(check_out, '%Y-%m-%d') AS checkOut,
      guests,
      sauna_option_id AS saunaId,
      sauna_evenings AS saunaEvenings,
      sauna_hours AS saunaHours,
      transport_option_id AS transportId,
      room_total AS roomTotal,
      sauna_total AS saunaTotal,
      transport_total AS transportTotal,
      total_price AS totalPrice,
      currency,
      customer_name AS customerName,
      customer_email AS customerEmail,
      customer_phone AS customerPhone,
      customer_message AS customerMessage,
      status,
      payment_status AS paymentStatus,
      hold_expires_at AS holdExpiresAt,
      confirmation_sent_at AS confirmationSentAt,
      created_at AS createdAt
     FROM bookings
     WHERE id = ?
     LIMIT 1`,
    [bookingId],
  )

  if (!bookings[0]) {
    return null
  }

  const [roomRows] = await pool.query(
    `SELECT
      booking_rooms.booking_id AS bookingId,
      booking_rooms.room_id AS roomId,
      rooms.name_et AS roomNameEt,
      booking_rooms.guests,
      booking_rooms.nightly_price AS nightlyPrice
     FROM booking_rooms
     INNER JOIN rooms ON rooms.id = booking_rooms.room_id
     WHERE booking_rooms.booking_id = ?
     ORDER BY rooms.sort_order, rooms.id`,
    [bookingId],
  )

  return formatAdminBooking(bookings[0], roomRows)
}

function formatAdminBooking(booking, roomRows) {
  return {
    ...booking,
    guests: Number(booking.guests),
    roomTotal: Number(booking.roomTotal),
    saunaEvenings: Number(booking.saunaEvenings),
    saunaHours: Number(booking.saunaHours),
    saunaTotal: Number(booking.saunaTotal),
    transportTotal: Number(booking.transportTotal),
    totalPrice: Number(booking.totalPrice),
    rooms: roomRows
      .filter((room) => room.bookingId === booking.id)
      .map((room) => ({
        roomId: room.roomId,
        roomNameEt: room.roomNameEt,
        guests: Number(room.guests),
        nightlyPrice: Number(room.nightlyPrice),
      })),
  }
}

function getAdminBookingFilters(query) {
  return {
    dateFrom: isIsoDate(query.dateFrom) ? query.dateFrom : '',
    dateTo: isIsoDate(query.dateTo) ? query.dateTo : '',
    roomId: typeof query.roomId === 'string' ? query.roomId.trim() : '',
    search: typeof query.search === 'string' ? query.search.trim().slice(0, 120) : '',
    status: bookingStatuses.includes(query.status) ? query.status : '',
  }
}

function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function getAdminBookingWhere(filters) {
  const whereClauses = []
  const whereParams = []

  if (filters.search) {
    whereClauses.push(`(
      CAST(bookings.id AS CHAR) LIKE ?
      OR bookings.customer_name LIKE ?
      OR bookings.customer_email LIKE ?
      OR bookings.customer_phone LIKE ?
    )`)
    whereParams.push(...Array.from({ length: 4 }, () => `%${filters.search}%`))
  }

  if (filters.status) {
    whereClauses.push('bookings.status = ?')
    whereParams.push(filters.status)
  }

  if (filters.roomId) {
    whereClauses.push(
      `EXISTS (
        SELECT 1
        FROM booking_rooms
        WHERE booking_rooms.booking_id = bookings.id
          AND booking_rooms.room_id = ?
      )`,
    )
    whereParams.push(filters.roomId)
  }

  if (filters.dateFrom) {
    whereClauses.push('bookings.check_out > ?')
    whereParams.push(filters.dateFrom)
  }

  if (filters.dateTo) {
    whereClauses.push('bookings.check_in <= ?')
    whereParams.push(filters.dateTo)
  }

  return {
    whereParams,
    whereSql: whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '',
  }
}

function getBookingsCsv({ bookings, roomRows }) {
  const header = [
    'Broneering',
    'Olek',
    'Makse olek',
    'Klient',
    'E-post',
    'Telefon',
    'Saabumine',
    'Lahkumine',
    'Külalisi',
    'Toad',
    'Saun',
    'Transport',
    'Kokku',
    'Valuuta',
    'Loodud',
  ]
  const rows = bookings.map((booking) => {
    const bookingRooms = roomRows.filter((room) => room.bookingId === booking.id)

    return [
      booking.id,
      booking.status,
      booking.paymentStatus,
      booking.customerName,
      booking.customerEmail,
      booking.customerPhone,
      booking.checkIn,
      booking.checkOut,
      booking.guests,
      bookingRooms.map((room) => (
        `${room.roomNameEt}: ${room.guests} inimest (${Number(room.nightlyPrice)} EUR / öö)`
      )).join('; '),
      getCsvSaunaText(booking),
      getCsvTransportText(booking),
      Number(booking.totalPrice),
      booking.currency,
      formatCsvCreatedDate(booking.createdAt),
    ]
  })

  return [header, ...rows].map((row) => row.map(escapeCsvValue).join(',')).join('\n')
}

function formatCsvCreatedDate(value) {
  if (!value) {
    return ''
  }

  const date = value instanceof Date ? value : new Date(value)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat('et-EE', {
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    minute: '2-digit',
    month: '2-digit',
    second: '2-digit',
    timeZone: 'Europe/Tallinn',
    year: 'numeric',
  }).format(date)
}

function getCsvSaunaText(booking) {
  if (booking.saunaId === 'none' || Number(booking.saunaEvenings) < 1) {
    return 'Ilma saunata'
  }

  return `${booking.saunaNameEt}: ${booking.saunaEvenings} õhtut, ${booking.saunaHours} tundi`
}

function getCsvTransportText(booking) {
  return booking.transportId === 'none' ? 'Ilma transpordita' : booking.transportNameEt
}

function escapeCsvValue(value) {
  const stringValue = value === null || value === undefined ? '' : String(value)

  return `"${stringValue.replaceAll('"', '""')}"`
}
