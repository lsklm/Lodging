import express from 'express'
import { timingSafeEqual } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pool } from './db.js'
import { sendBookingNotification } from './mail.js'
import {
  activeBookingStatusCondition,
  calculateBooking,
  getNights,
  validateBookingPayload,
} from './pricing.js'

const app = express()
const port = Number(process.env.PORT ?? 3000)
const serverDir = dirname(fileURLToPath(import.meta.url))
const publicDir = join(serverDir, '..')
const indexHtmlPath = join(publicDir, 'index.html')
const siteContentFields = [
  'guesthouse_name',
  'footer_organization',
  'footer_email',
  'hero_eyebrow',
  'hero_title',
  'hero_description',
]
const bookingStatuses = ['pending', 'payment_pending', 'paid', 'confirmed', 'cancelled', 'expired']
const holdMinutes = Number(process.env.BOOKING_HOLD_MINUTES ?? 15)
const normalizedHoldMinutes = Number.isFinite(holdMinutes) && holdMinutes > 0 ? holdMinutes : 15

app.use(express.json({ limit: '64kb' }))
app.use((request, response, next) => {
  const allowedOrigins = (process.env.ALLOWED_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  const requestOrigin = request.headers.origin

  if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    response.setHeader('Access-Control-Allow-Origin', requestOrigin)
    response.setHeader('Vary', 'Origin')
  }

  response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')

  if (request.method === 'OPTIONS') {
    response.sendStatus(204)
    return
  }

  next()
})

app.get('/api/health', async (_request, response) => {
  try {
    await pool.query('SELECT 1')
    response.json({ ok: true })
  } catch (error) {
    response.status(503).json({
      ok: false,
      error: 'Database connection failed.',
      code: error.code,
    })
  }
})

app.get('/api/config', async (_request, response) => {
  try {
    const [
      [rooms],
      [roomPriceTiers],
      [saunaOptions],
      [transportOptions],
      [siteContentRows],
    ] = await Promise.all([
      pool.query(
        `SELECT
          id,
          name_en AS nameEn,
          name_et AS nameEt,
          description_en AS descriptionEn,
          description_et AS descriptionEt,
          sleeps,
          price_unit AS priceUnit
         FROM rooms
         WHERE active = 1
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT room_id AS roomId, min_guests AS minGuests, price_per_night AS price
         FROM room_price_tiers
         WHERE active = 1
         ORDER BY room_id, min_guests`,
      ),
      pool.query(
        `SELECT
          id,
          name_en AS nameEn,
          name_et AS nameEt,
          price_per_hour AS price
         FROM sauna_options
         WHERE active = 1
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT
          id,
          name_en AS nameEn,
          name_et AS nameEt,
          description_en AS descriptionEn,
          description_et AS descriptionEt,
          price_per_person AS pricePerPerson
         FROM transport_options
         WHERE active = 1
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT key_name AS keyName, value_en AS valueEn, value_et AS valueEt
         FROM site_content`,
      ),
    ])
    const tiersByRoom = roomPriceTiers.reduce((groups, tier) => {
      return {
        ...groups,
        [tier.roomId]: [
          ...(groups[tier.roomId] ?? []),
          {
            minGuests: Number(tier.minGuests),
            price: Number(tier.price),
          },
        ],
      }
    }, {})

    response.json({
      rooms: rooms.map((room) => {
        const tiers = tiersByRoom[room.id] ?? []

        if (room.priceUnit === 'room') {
          return {
            id: room.id,
            nameEn: room.nameEn,
            nameEt: room.nameEt,
            descriptionEn: room.descriptionEn,
            descriptionEt: room.descriptionEt,
            sleeps: Number(room.sleeps),
            priceUnit: 'room',
            price: tiers[0]?.price ?? 0,
          }
        }

        return {
          id: room.id,
          nameEn: room.nameEn,
          nameEt: room.nameEt,
          descriptionEn: room.descriptionEn,
          descriptionEt: room.descriptionEt,
          sleeps: Number(room.sleeps),
          pricing: {
            type: 'guest-tiers',
            tiers,
          },
        }
      }),
      saunaOptions: saunaOptions.map((option) => ({
        id: option.id,
        nameEn: option.nameEn,
        nameEt: option.nameEt,
        price: Number(option.price),
      })),
      transportOptions: transportOptions.map((option) => ({
        id: option.id,
        descriptionEn: option.descriptionEn,
        descriptionEt: option.descriptionEt,
        nameEn: option.nameEn,
        nameEt: option.nameEt,
        pricePerPerson: Number(option.pricePerPerson),
      })),
      siteContent: getSiteContent(siteContentRows),
    })
  } catch (error) {
    response.status(503).json({
      error: 'Could not load booking configuration.',
      code: error.code,
    })
  }
})

app.get('/api/admin/content', requireAdmin, async (_request, response) => {
  try {
    const [rows] = await pool.query(
      `SELECT key_name AS keyName, value_en AS valueEn, value_et AS valueEt
       FROM site_content`,
    )

    response.json({ siteContent: getSiteContent(rows) })
  } catch (error) {
    response.status(500).json({
      error: 'Could not load site content.',
      code: error.code,
    })
  }
})

app.put('/api/admin/content', requireAdmin, async (request, response) => {
  const payload = request.body
  const errors = validateSiteContentPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  try {
    await Promise.all(
      siteContentFields.map((field) => (
        pool.execute(
          `INSERT INTO site_content (key_name, value_en, value_et)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE
             value_en = VALUES(value_en),
             value_et = VALUES(value_et)`,
          [
            field,
            getSiteContentValue(payload, 'en', field).trim(),
            getSiteContentValue(payload, 'et', field).trim(),
          ],
        )
      )),
    )

    response.json({ ok: true })
  } catch (error) {
    response.status(500).json({
      error: 'Could not update site content.',
      code: error.code,
    })
  }
})

app.get('/api/admin/services', requireAdmin, async (_request, response) => {
  try {
    const [[saunaOptions], [transportOptions]] = await Promise.all([
      pool.query(
        `SELECT
          id,
          name_en AS nameEn,
          name_et AS nameEt,
          price_per_hour AS price,
          active,
          sort_order AS sortOrder
         FROM sauna_options
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT
          id,
          name_en AS nameEn,
          name_et AS nameEt,
          description_en AS descriptionEn,
          description_et AS descriptionEt,
          price_per_person AS pricePerPerson,
          active,
          sort_order AS sortOrder
         FROM transport_options
         ORDER BY sort_order, id`,
      ),
    ])

    response.json({
      saunaOptions: saunaOptions.map((option) => ({
        ...option,
        active: Boolean(option.active),
        price: Number(option.price),
        sortOrder: Number(option.sortOrder),
      })),
      transportOptions: transportOptions.map((option) => ({
        ...option,
        active: Boolean(option.active),
        pricePerPerson: Number(option.pricePerPerson),
        sortOrder: Number(option.sortOrder),
      })),
    })
  } catch (error) {
    response.status(500).json({
      error: 'Could not load services.',
      code: error.code,
    })
  }
})

app.put('/api/admin/services', requireAdmin, async (request, response) => {
  const payload = request.body
  const errors = validateAdminServicesPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    await Promise.all(
      payload.saunaOptions.map((option) => connection.execute(
        `UPDATE sauna_options
         SET name_en = ?,
             name_et = ?,
             price_per_hour = ?,
             active = ?,
             sort_order = ?
         WHERE id = ?`,
        [
          option.nameEn.trim(),
          option.nameEt.trim(),
          Number(option.price),
          option.id === 'none' || option.active ? 1 : 0,
          Number(option.sortOrder ?? 0),
          option.id,
        ],
      )),
    )

    await Promise.all(
      payload.transportOptions.map((option) => connection.execute(
        `UPDATE transport_options
         SET name_en = ?,
             name_et = ?,
             description_en = ?,
             description_et = ?,
             price_per_person = ?,
             active = ?,
             sort_order = ?
         WHERE id = ?`,
        [
          option.nameEn.trim(),
          option.nameEt.trim(),
          option.descriptionEn?.trim() || null,
          option.descriptionEt?.trim() || null,
          Number(option.pricePerPerson),
          option.id === 'none' || option.active ? 1 : 0,
          Number(option.sortOrder ?? 0),
          option.id,
        ],
      )),
    )

    await connection.commit()
    response.json({ ok: true })
  } catch (error) {
    await connection.rollback()
    response.status(500).json({
      error: 'Could not update services.',
      code: error.code,
    })
  } finally {
    connection.release()
  }
})

app.get('/api/availability', async (request, response) => {
  const { checkIn, checkOut } = request.query

  if (
    typeof checkIn !== 'string'
    || typeof checkOut !== 'string'
    || getNights(checkIn, checkOut) < 1
  ) {
    response.status(400).json({ error: 'Valid checkIn and checkOut dates are required.' })
    return
  }

  try {
    await expireBookingHolds()

    const [[rooms], [blockedRooms]] = await Promise.all([
      pool.query(
        `SELECT id
         FROM rooms
         WHERE active = 1
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT DISTINCT booking_rooms.room_id AS roomId
         FROM booking_rooms
         INNER JOIN bookings ON bookings.id = booking_rooms.booking_id
         WHERE bookings.check_in < ?
           AND bookings.check_out > ?
           AND ${activeBookingStatusCondition}
         UNION
         SELECT DISTINCT room_id AS roomId
         FROM room_blocks
         WHERE start_date < ?
           AND end_date > ?`,
        [
          checkOut,
          checkIn,
          checkOut,
          checkIn,
        ],
      ),
    ])
    const blockedRoomIds = new Set(blockedRooms.map((room) => room.roomId))

    response.json({
      rooms: rooms.map((room) => ({
        id: room.id,
        available: !blockedRoomIds.has(room.id),
      })),
    })
  } catch (error) {
    response.status(503).json({
      error: 'Could not load availability.',
      code: error.code,
    })
  }
})

app.get('/api/calendar', async (request, response) => {
  const { end, start } = request.query

  if (
    typeof start !== 'string'
    || typeof end !== 'string'
    || getNights(start, end) < 1
    || getNights(start, end) > 370
  ) {
    response.status(400).json({ error: 'Valid start and end dates are required.' })
    return
  }

  try {
    await expireBookingHolds()

    const [[rooms], [bookingRanges], [blockRanges]] = await Promise.all([
      pool.query(
        `SELECT
          id,
          name_en AS nameEn,
          name_et AS nameEt
         FROM rooms
         WHERE active = 1
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT
          bookings.id AS bookingId,
          'booking' AS type,
          booking_rooms.room_id AS roomId,
          bookings.customer_name AS customerName,
          DATE_FORMAT(bookings.check_in, '%Y-%m-%d') AS startDate,
          DATE_FORMAT(bookings.check_out, '%Y-%m-%d') AS endDate
         FROM booking_rooms
         INNER JOIN bookings ON bookings.id = booking_rooms.booking_id
         WHERE bookings.check_in < ?
           AND bookings.check_out > ?
           AND ${activeBookingStatusCondition}`,
        [end, start],
      ),
      pool.query(
        `SELECT
          id AS blockId,
          'block' AS type,
          room_id AS roomId,
          reason,
          DATE_FORMAT(start_date, '%Y-%m-%d') AS startDate,
          DATE_FORMAT(end_date, '%Y-%m-%d') AS endDate
         FROM room_blocks
         WHERE start_date < ?
           AND end_date > ?`,
        [end, start],
      ),
    ])

    response.json({
      ranges: [...bookingRanges, ...blockRanges],
      rooms,
    })
  } catch (error) {
    response.status(503).json({
      error: 'Could not load calendar availability.',
      code: error.code,
    })
  }
})

app.get('/api/admin/bookings', requireAdmin, async (request, response) => {
  const limit = Math.min(Math.max(Number(request.query.limit ?? 50), 1), 100)

  try {
    await expireBookingHolds()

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
        created_at AS createdAt
       FROM bookings
       ORDER BY created_at DESC, id DESC
       LIMIT ?`,
      [limit],
    )
    const bookingIds = bookings.map((booking) => booking.id)
    let roomRows = []

    if (bookingIds.length > 0) {
      const placeholders = bookingIds.map(() => '?').join(', ')
      ;[roomRows] = await pool.query(
        `SELECT
          booking_id AS bookingId,
          room_id AS roomId,
          guests,
          nightly_price AS nightlyPrice
         FROM booking_rooms
         WHERE booking_id IN (${placeholders})
         ORDER BY booking_id DESC, room_id`,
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
    response.status(500).json({
      error: 'Could not load bookings.',
      code: error.code,
    })
  }
})

app.get('/api/admin/bookings/:id', requireAdmin, async (request, response) => {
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
    response.status(500).json({
      error: 'Could not load booking.',
      code: error.code,
    })
  }
})

app.get('/api/admin/booking-options', requireAdmin, async (_request, response) => {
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

app.get('/api/admin/room-blocks', requireAdmin, async (_request, response) => {
  try {
    const [[rooms], [blocks]] = await Promise.all([
      pool.query(
        `SELECT
          id,
          name_et AS nameEt
         FROM rooms
         WHERE active = 1
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT
          room_blocks.id,
          room_blocks.room_id AS roomId,
          rooms.name_et AS roomNameEt,
          DATE_FORMAT(room_blocks.start_date, '%Y-%m-%d') AS startDate,
          DATE_FORMAT(room_blocks.end_date, '%Y-%m-%d') AS endDate,
          room_blocks.reason,
          room_blocks.created_at AS createdAt
         FROM room_blocks
         INNER JOIN rooms ON rooms.id = room_blocks.room_id
         ORDER BY room_blocks.start_date DESC, room_blocks.id DESC`,
      ),
    ])

    response.json({ blocks, rooms })
  } catch (error) {
    response.status(500).json({
      error: 'Could not load room blocks.',
      code: error.code,
    })
  }
})

app.post('/api/admin/room-blocks', requireAdmin, async (request, response) => {
  const payload = request.body
  const errors = validateRoomBlockPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  try {
    const [[room]] = await pool.query(
      'SELECT id FROM rooms WHERE active = 1 AND id = ? LIMIT 1',
      [payload.roomId],
    )

    if (!room) {
      response.status(400).json({ error: 'Room not found.' })
      return
    }

    const [result] = await pool.execute(
      `INSERT INTO room_blocks (room_id, start_date, end_date, reason)
       VALUES (?, ?, ?, ?)`,
      [
        payload.roomId,
        payload.startDate,
        payload.endDate,
        payload.reason?.trim() || null,
      ],
    )

    response.status(201).json({ blockId: result.insertId })
  } catch (error) {
    response.status(500).json({
      error: 'Could not create room block.',
      code: error.code,
    })
  }
})

app.delete('/api/admin/room-blocks/:id', requireAdmin, async (request, response) => {
  const blockId = Number(request.params.id)

  if (!Number.isInteger(blockId) || blockId < 1) {
    response.status(400).json({ error: 'Invalid room block ID.' })
    return
  }

  try {
    const [result] = await pool.execute('DELETE FROM room_blocks WHERE id = ?', [blockId])

    if (result.affectedRows === 0) {
      response.status(404).json({ error: 'Room block not found.' })
      return
    }

    response.json({ ok: true })
  } catch (error) {
    response.status(500).json({
      error: 'Could not delete room block.',
      code: error.code,
    })
  }
})

app.get('/api/admin/rooms', requireAdmin, async (_request, response) => {
  try {
    const [[rooms], [tiers]] = await Promise.all([
      pool.query(
        `SELECT
          id,
          name_en AS nameEn,
          name_et AS nameEt,
          description_en AS descriptionEn,
          description_et AS descriptionEt,
          sleeps,
          price_unit AS priceUnit,
          active,
          sort_order AS sortOrder
         FROM rooms
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT
          room_id AS roomId,
          min_guests AS minGuests,
          price_per_night AS price,
          active
         FROM room_price_tiers
         ORDER BY room_id, min_guests`,
      ),
    ])

    response.json({
      rooms: rooms.map((room) => ({
        ...room,
        active: Boolean(room.active),
        sleeps: Number(room.sleeps),
        sortOrder: Number(room.sortOrder),
        tiers: tiers
          .filter((tier) => tier.roomId === room.id)
          .map((tier) => ({
            minGuests: Number(tier.minGuests),
            price: Number(tier.price),
            active: Boolean(tier.active),
          })),
      })),
    })
  } catch (error) {
    response.status(500).json({
      error: 'Could not load rooms.',
      code: error.code,
    })
  }
})

app.put('/api/admin/rooms/:id', requireAdmin, async (request, response) => {
  const roomId = request.params.id
  const payload = request.body
  const errors = validateAdminRoomPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    const [roomResult] = await connection.execute(
      `UPDATE rooms
       SET name_en = ?,
           name_et = ?,
           description_en = ?,
           description_et = ?,
           sleeps = ?,
           price_unit = ?,
           active = ?,
           sort_order = ?
       WHERE id = ?`,
      [
        payload.nameEn.trim(),
        payload.nameEt.trim(),
        payload.descriptionEn?.trim() || null,
        payload.descriptionEt?.trim() || null,
        Number(payload.sleeps),
        payload.priceUnit,
        payload.active ? 1 : 0,
        Number(payload.sortOrder ?? 0),
        roomId,
      ],
    )

    if (roomResult.affectedRows === 0) {
      await connection.rollback()
      response.status(404).json({ error: 'Room not found.' })
      return
    }

    await connection.execute('DELETE FROM room_price_tiers WHERE room_id = ?', [roomId])
    await Promise.all(
      payload.tiers.map((tier) => (
        connection.execute(
          `INSERT INTO room_price_tiers (room_id, min_guests, price_per_night, active)
           VALUES (?, ?, ?, ?)`,
          [roomId, Number(tier.minGuests), Number(tier.price), tier.active === false ? 0 : 1],
        )
      )),
    )

    await connection.commit()
    response.json({ ok: true })
  } catch (error) {
    await connection.rollback()
    response.status(500).json({
      error: 'Could not update room.',
      code: error.code,
    })
  } finally {
    connection.release()
  }
})

app.delete('/api/admin/bookings/:id', requireAdmin, async (request, response) => {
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

    response.json({ ok: true })
  } catch (error) {
    response.status(500).json({
      error: 'Could not delete booking.',
      code: error.code,
    })
  }
})

app.put('/api/admin/bookings/:id', requireAdmin, async (request, response) => {
  const bookingId = Number(request.params.id)
  const payload = request.body
  const errors = validateBookingPayload(payload)
  const status = payload.status ?? 'confirmed'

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
           status = ?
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
        getHoldExpiresAt(status),
        status,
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
    response.status(400).json({ error: error.message })
  } finally {
    connection.release()
  }
})

app.post('/api/admin/bookings', requireAdmin, async (request, response) => {
  const payload = request.body
  const errors = validateBookingPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  try {
    const result = await createBooking({ payload, status: payload.status ?? 'confirmed' })

    response.status(201).json({
      bookingId: result.bookingId,
      emailSent: false,
      estimate: result.estimate,
    })
  } catch (error) {
    response.status(400).json({ error: error.message })
  }
})

app.post('/api/bookings', async (request, response) => {
  const payload = request.body
  const errors = validateBookingPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  try {
    const result = await createBooking({ payload, status: 'pending' })
    let emailSent = false

    try {
      emailSent = await sendBookingNotification({
        bookingId: result.bookingId,
        estimate: result.rawEstimate,
        payload,
      })
    } catch (emailError) {
      console.error(`Booking ${result.bookingId} notification failed`, emailError)
    }

    response.status(201).json({
      bookingId: result.bookingId,
      emailSent,
      estimate: result.estimate,
    })
  } catch (error) {
    response.status(400).json({ error: error.message })
  }
})

app.use(express.static(publicDir))

app.use('/api', (_request, response) => {
  response.status(404).json({ error: 'Not found' })
})

app.use((_request, response) => {
  response.sendFile(indexHtmlPath)
})

app.listen(port, () => {
  console.log(`Booking API listening on port ${port}`)
})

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
      booking_id AS bookingId,
      room_id AS roomId,
      guests,
      nightly_price AS nightlyPrice
     FROM booking_rooms
     WHERE booking_id = ?
     ORDER BY room_id`,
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
        guests: Number(room.guests),
        nightlyPrice: Number(room.nightlyPrice),
      })),
  }
}

function getHoldExpiresAt(status) {
  if (status !== 'payment_pending') {
    return null
  }

  return new Date(Date.now() + normalizedHoldMinutes * 60_000)
}

async function expireBookingHolds(connection = pool) {
  await connection.execute(
    `UPDATE bookings
     SET status = 'expired',
         payment_status = IF(payment_status = 'pending', 'failed', payment_status)
     WHERE status = 'payment_pending'
       AND hold_expires_at IS NOT NULL
       AND hold_expires_at <= UTC_TIMESTAMP()`,
  )
}

async function createBooking({ payload, status }) {
  if (!bookingStatuses.includes(status)) {
    throw new Error('Invalid booking status.')
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()
    await expireBookingHolds(connection)

    const estimate = await calculateBooking({ connection, payload })
    const customer = payload.customer ?? {}
    const [bookingResult] = await connection.execute(
      `INSERT INTO bookings (
        check_in,
        check_out,
        guests,
        sauna_option_id,
        sauna_evenings,
        sauna_hours,
        transport_option_id,
        room_total,
        sauna_total,
        transport_total,
        total_price,
        customer_name,
        customer_email,
        customer_phone,
        customer_message,
        hold_expires_at,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        getHoldExpiresAt(status),
        status,
      ],
    )

    await Promise.all(
      estimate.bookingRooms.map((room) => (
        connection.execute(
          `INSERT INTO booking_rooms (booking_id, room_id, guests, nightly_price)
           VALUES (?, ?, ?, ?)`,
          [bookingResult.insertId, room.roomId, room.guests, room.nightlyPrice],
        )
      )),
    )

    await connection.commit()

    return {
      bookingId: bookingResult.insertId,
      estimate: {
        roomTotal: estimate.roomTotal,
        saunaTotal: estimate.saunaTotal,
        transportTotal: estimate.transportTotal,
        total: estimate.total,
        currency: 'EUR',
      },
      rawEstimate: estimate,
    }
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

function validateAdminRoomPayload(payload) {
  const errors = []

  if (!payload || typeof payload !== 'object') {
    return ['Room details are required.']
  }

  if (!payload.nameEn?.trim()) {
    errors.push('English room name is required.')
  }

  if (!payload.nameEt?.trim()) {
    errors.push('Estonian room name is required.')
  }

  if (payload.descriptionEn && payload.descriptionEn.length > 255) {
    errors.push('English description must be 255 characters or less.')
  }

  if (payload.descriptionEt && payload.descriptionEt.length > 255) {
    errors.push('Estonian description must be 255 characters or less.')
  }

  if (!Number.isInteger(Number(payload.sleeps)) || Number(payload.sleeps) < 1) {
    errors.push('Room capacity must be at least 1.')
  }

  if (!['guest', 'room'].includes(payload.priceUnit)) {
    errors.push('Price unit must be guest or room.')
  }

  if (!Array.isArray(payload.tiers) || payload.tiers.length < 1) {
    errors.push('At least one price tier is required.')
    return errors
  }

  const seenMinGuests = new Set()

  payload.tiers.forEach((tier) => {
    const minGuests = Number(tier.minGuests)
    const price = Number(tier.price)

    if (!Number.isInteger(minGuests) || minGuests < 1) {
      errors.push('Each price tier must have a valid minimum guest count.')
    }

    if (!Number.isFinite(price) || price < 0) {
      errors.push('Each price tier must have a valid price.')
    }

    if (seenMinGuests.has(minGuests)) {
      errors.push('Price tier minimum guest counts must be unique.')
    }

    seenMinGuests.add(minGuests)
  })

  return errors
}

function validateRoomBlockPayload(payload) {
  const errors = []

  if (!payload || typeof payload !== 'object') {
    return ['Room block details are required.']
  }

  if (typeof payload.roomId !== 'string' || !payload.roomId.trim()) {
    errors.push('Room is required.')
  }

  if (!isIsoDate(payload.startDate)) {
    errors.push('Start date must be a date in yyyy-mm-dd format.')
  }

  if (!isIsoDate(payload.endDate)) {
    errors.push('End date must be a date in yyyy-mm-dd format.')
  }

  if (isIsoDate(payload.startDate) && isIsoDate(payload.endDate) && getNights(payload.startDate, payload.endDate) < 1) {
    errors.push('End date must be after start date.')
  }

  if (payload.reason && payload.reason.length > 255) {
    errors.push('Reason must be 255 characters or less.')
  }

  return errors
}

function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function getSiteContent(rows) {
  const values = Object.fromEntries(rows.map((row) => [row.keyName, row]))

  return {
    en: {
      footerEmail: values.footer_email?.valueEn,
      footerOrganization: values.footer_organization?.valueEn,
      guesthouseName: values.guesthouse_name?.valueEn,
      hero: {
        description: values.hero_description?.valueEn,
        eyebrow: values.hero_eyebrow?.valueEn,
        title: values.hero_title?.valueEn,
      },
    },
    et: {
      footerEmail: values.footer_email?.valueEt,
      footerOrganization: values.footer_organization?.valueEt,
      guesthouseName: values.guesthouse_name?.valueEt,
      hero: {
        description: values.hero_description?.valueEt,
        eyebrow: values.hero_eyebrow?.valueEt,
        title: values.hero_title?.valueEt,
      },
    },
  }
}

function getSiteContentValue(payload, language, field) {
  const languageContent = payload?.[language] ?? {}

  if (field.startsWith('hero_')) {
    return languageContent.hero?.[field.replace('hero_', '')] ?? ''
  }

  if (field === 'guesthouse_name') {
    return languageContent.guesthouseName ?? ''
  }

  if (field === 'footer_organization') {
    return languageContent.footerOrganization ?? ''
  }

  if (field === 'footer_email') {
    return languageContent.footerEmail ?? ''
  }

  return ''
}

function validateSiteContentPayload(payload) {
  const errors = []

  if (!payload || typeof payload !== 'object') {
    return ['Site content is required.']
  }

  ;['en', 'et'].forEach((language) => {
    siteContentFields.forEach((field) => {
      const value = getSiteContentValue(payload, language, field)

      if (!value.trim()) {
        errors.push(`${language}: ${field} is required.`)
      }

      if (value.length > 600) {
        errors.push(`${language}: ${field} must be 600 characters or less.`)
      }
    })

    const email = getSiteContentValue(payload, language, 'footer_email')

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.push(`${language}: footer email must be valid.`)
    }
  })

  return errors
}

function validateAdminServicesPayload(payload) {
  const errors = []

  if (!payload || typeof payload !== 'object') {
    return ['Services are required.']
  }

  if (!Array.isArray(payload.saunaOptions)) {
    errors.push('Sauna options are required.')
  } else {
    payload.saunaOptions.forEach((option) => {
      validateServiceOption({
        errors,
        option,
        priceKey: 'price',
        serviceName: 'Sauna option',
      })
    })

    if (!payload.saunaOptions.some((option) => option.id === 'none')) {
      errors.push('No sauna option is required.')
    }
  }

  if (!Array.isArray(payload.transportOptions)) {
    errors.push('Transport options are required.')
  } else {
    payload.transportOptions.forEach((option) => {
      validateServiceOption({
        errors,
        option,
        priceKey: 'pricePerPerson',
        serviceName: 'Transport option',
      })

      if (option.descriptionEn && option.descriptionEn.length > 255) {
        errors.push('English transport description must be 255 characters or less.')
      }

      if (option.descriptionEt && option.descriptionEt.length > 255) {
        errors.push('Estonian transport description must be 255 characters or less.')
      }
    })

    if (!payload.transportOptions.some((option) => option.id === 'none')) {
      errors.push('No transport option is required.')
    }
  }

  return errors
}

function validateServiceOption({ errors, option, priceKey, serviceName }) {
  if (!option?.id) {
    errors.push(`${serviceName} ID is required.`)
  }

  if (!option?.nameEn?.trim()) {
    errors.push(`${serviceName} English name is required.`)
  }

  if (!option?.nameEt?.trim()) {
    errors.push(`${serviceName} Estonian name is required.`)
  }

  const price = Number(option?.[priceKey])

  if (!Number.isFinite(price) || price < 0) {
    errors.push(`${serviceName} price must be 0 or more.`)
  }
}

function requireAdmin(request, response, next) {
  const expectedUser = process.env.ADMIN_USER
  const expectedPassword = process.env.ADMIN_PASSWORD

  if (!expectedUser || !expectedPassword) {
    response.status(503).json({ error: 'Admin access is not configured.' })
    return
  }

  const credentials = parseBasicAuth(request.headers.authorization)

  if (
    !credentials
    || !safeCompare(credentials.user, expectedUser)
    || !safeCompare(credentials.password, expectedPassword)
  ) {
    response.setHeader('WWW-Authenticate', 'Basic realm="Keri admin"')
    response.status(401).json({ error: 'Unauthorized' })
    return
  }

  next()
}

function parseBasicAuth(authorization) {
  if (!authorization?.startsWith('Basic ')) {
    return null
  }

  const decoded = Buffer.from(authorization.slice(6), 'base64').toString('utf8')
  const separatorIndex = decoded.indexOf(':')

  if (separatorIndex === -1) {
    return null
  }

  return {
    user: decoded.slice(0, separatorIndex),
    password: decoded.slice(separatorIndex + 1),
  }
}

function safeCompare(value, expectedValue) {
  const valueBuffer = Buffer.from(value)
  const expectedBuffer = Buffer.from(expectedValue)

  return (
    valueBuffer.length === expectedBuffer.length
    && timingSafeEqual(valueBuffer, expectedBuffer)
  )
}
