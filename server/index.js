import express from 'express'
import { timingSafeEqual } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pool } from './db.js'
import { sendBookingNotification } from './mail.js'
import {
  blockingStatuses,
  calculateBooking,
  getNights,
  validateBookingPayload,
} from './pricing.js'

const app = express()
const port = Number(process.env.PORT ?? 3000)
const serverDir = dirname(fileURLToPath(import.meta.url))
const publicDir = join(serverDir, '..')
const indexHtmlPath = join(publicDir, 'index.html')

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
        `SELECT id, price_per_hour AS price
         FROM sauna_options
         WHERE active = 1
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT id, price_per_person AS pricePerPerson
         FROM transport_options
         WHERE active = 1
         ORDER BY sort_order, id`,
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
        price: Number(option.price),
      })),
      transportOptions: transportOptions.map((option) => ({
        id: option.id,
        pricePerPerson: Number(option.pricePerPerson),
      })),
    })
  } catch (error) {
    response.status(503).json({
      error: 'Could not load booking configuration.',
      code: error.code,
    })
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
           AND bookings.status IN (${blockingStatuses.map(() => '?').join(', ')})
         UNION
         SELECT DISTINCT room_id AS roomId
         FROM room_blocks
         WHERE start_date < ?
           AND end_date > ?`,
        [
          checkOut,
          checkIn,
          ...blockingStatuses,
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

app.get('/api/admin/bookings', requireAdmin, async (request, response) => {
  const limit = Math.min(Math.max(Number(request.query.limit ?? 50), 1), 100)

  try {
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

    response.json({
      bookings: bookings.map((booking) => ({
        ...booking,
        roomTotal: Number(booking.roomTotal),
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
      })),
    })
  } catch (error) {
    response.status(500).json({
      error: 'Could not load bookings.',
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

app.post('/api/bookings', async (request, response) => {
  const payload = request.body
  const errors = validateBookingPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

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
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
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
    let emailSent = false

    try {
      emailSent = await sendBookingNotification({
        bookingId: bookingResult.insertId,
        estimate,
        payload,
      })
    } catch (emailError) {
      console.error(`Booking ${bookingResult.insertId} notification failed`, emailError)
    }

    response.status(201).json({
      bookingId: bookingResult.insertId,
      emailSent,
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
