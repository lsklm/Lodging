import express from 'express'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { stringify } from 'node:querystring'
import { fileURLToPath } from 'node:url'
import { pool } from './db.js'
import { sendBookingConfirmation } from './mail.js'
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
const roomUploadsDir = join(publicDir, 'uploads', 'rooms')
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
const shopifyScopes = 'write_draft_orders,read_draft_orders,read_orders'
const shopifyCallbackPath = '/api/shopify/callback'
const shopifyApiVersion = process.env.SHOPIFY_API_VERSION ?? '2026-07'
const adminSessionHours = Number(process.env.ADMIN_SESSION_HOURS ?? 8)
const normalizedAdminSessionHours = (
  Number.isFinite(adminSessionHours) && adminSessionHours > 0 ? adminSessionHours : 8
)

app.set('trust proxy', true)
app.use('/api/shopify/webhooks', express.raw({ type: 'application/json' }))
app.use(express.json({ limit: '8mb' }))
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
      [roomImages],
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
          image_path AS imagePath,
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
        `SELECT room_id AS roomId, image_path AS imagePath
         FROM room_images
         ORDER BY room_id, sort_order, id`,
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
    const imagesByRoom = getRoomImagesByRoomId(roomImages)

    response.json({
      rooms: rooms.map((room) => {
        const tiers = tiersByRoom[room.id] ?? []
        const imagePaths = imagesByRoom[room.id]?.map((image) => image.imagePath) ?? []
        const roomImagePaths = imagePaths.length > 0
          ? imagePaths
          : [room.imagePath].filter(Boolean)

        if (room.priceUnit === 'room') {
          return {
            id: room.id,
            nameEn: room.nameEn,
            nameEt: room.nameEt,
            descriptionEn: room.descriptionEn,
            descriptionEt: room.descriptionEt,
            imagePath: roomImagePaths[0] ?? null,
            imagePaths: roomImagePaths,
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
          imagePath: roomImagePaths[0] ?? null,
          imagePaths: roomImagePaths,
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

app.post('/api/admin/login', async (request, response) => {
  const expectedUser = process.env.ADMIN_USER
  const expectedPassword = process.env.ADMIN_PASSWORD

  if (!expectedUser || !expectedPassword) {
    response.status(503).json({ error: 'Admin access is not configured.' })
    return
  }

  const user = typeof request.body?.user === 'string' ? request.body.user : ''
  const password = typeof request.body?.password === 'string' ? request.body.password : ''

  if (
    !user
    || !password
    || !safeCompare(user, expectedUser)
    || !safeCompare(password, expectedPassword)
  ) {
    response.status(401).json({ error: 'Vale kasutajanimi või parool.' })
    return
  }

  response.json({
    token: createAdminSessionToken({ user }),
  })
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

app.get('/api/admin/bookings.csv', requireAdmin, async (request, response) => {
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
    response.status(500).json({
      error: 'Could not export bookings.',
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
    const [[rooms], [tiers], [roomReferences], [roomImages]] = await Promise.all([
      pool.query(
        `SELECT
          id,
          name_en AS nameEn,
          name_et AS nameEt,
          description_en AS descriptionEn,
          description_et AS descriptionEt,
          image_path AS imagePath,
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
      pool.query(
        `SELECT room_id AS roomId, COUNT(*) AS bookingCount
         FROM booking_rooms
         GROUP BY room_id`,
      ),
      pool.query(
        `SELECT id, room_id AS roomId, image_path AS imagePath, sort_order AS sortOrder
         FROM room_images
         ORDER BY room_id, sort_order, id`,
      ),
    ])
    const bookingCountsByRoomId = Object.fromEntries(
      roomReferences.map((reference) => [reference.roomId, Number(reference.bookingCount)]),
    )
    const imagesByRoom = getRoomImagesByRoomId(roomImages)

    response.json({
      rooms: rooms.map((room) => {
        const images = imagesByRoom[room.id] ?? []

        return {
          ...room,
          active: Boolean(room.active),
          canDelete: !bookingCountsByRoomId[room.id],
          images,
          sleeps: Number(room.sleeps),
          sortOrder: Number(room.sortOrder),
          tiers: tiers
            .filter((tier) => tier.roomId === room.id)
            .map((tier) => ({
              minGuests: Number(tier.minGuests),
              price: Number(tier.price),
              active: Boolean(tier.active),
            })),
        }
      }),
    })
  } catch (error) {
    response.status(500).json({
      error: 'Could not load rooms.',
      code: error.code,
    })
  }
})

app.post('/api/admin/rooms', requireAdmin, async (request, response) => {
  const payload = request.body
  const roomId = payload?.id?.trim()
  const errors = validateAdminRoomPayload(payload, { requireId: true })

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    await connection.execute(
      `INSERT INTO rooms (
        id,
        name_en,
        name_et,
        description_en,
        description_et,
        sleeps,
        price_unit,
        active,
        sort_order
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        roomId,
        payload.nameEn.trim(),
        payload.nameEt.trim(),
        payload.descriptionEn?.trim() || null,
        payload.descriptionEt?.trim() || null,
        Number(payload.sleeps),
        payload.priceUnit,
        payload.active ? 1 : 0,
        Number(payload.sortOrder ?? 0),
      ],
    )

    await saveRoomPriceTiers(connection, roomId, payload.tiers)
    await connection.commit()
    response.status(201).json({ ok: true, roomId })
  } catch (error) {
    await connection.rollback()

    response.status(error.code === 'ER_DUP_ENTRY' ? 409 : 500).json({
      error: error.code === 'ER_DUP_ENTRY'
        ? 'Room ID already exists.'
        : 'Could not create room.',
      code: error.code,
    })
  } finally {
    connection.release()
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

    await saveRoomPriceTiers(connection, roomId, payload.tiers)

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

app.post(
  '/api/admin/rooms/:id/image',
  requireAdmin,
  express.raw({ limit: '5mb', type: ['image/jpeg', 'image/png', 'image/webp'] }),
  async (request, response) => {
    const roomId = request.params.id

    if (!isValidRoomId(roomId)) {
      response.status(400).json({ error: 'Invalid room ID.' })
      return
    }

    try {
      const [[room]] = await pool.query('SELECT image_path AS imagePath FROM rooms WHERE id = ? LIMIT 1', [roomId])

      if (!room) {
        response.status(404).json({ error: 'Room not found.' })
        return
      }

      const imagePath = await saveRoomImage(roomId, request.headers['content-type'], request.body)
      const [[sortOrderRow]] = await pool.query(
        'SELECT COALESCE(MAX(sort_order), -1) + 1 AS nextSortOrder FROM room_images WHERE room_id = ?',
        [roomId],
      )
      const [imageResult] = await pool.execute(
        `INSERT INTO room_images (room_id, image_path, sort_order)
         VALUES (?, ?, ?)`,
        [roomId, imagePath, Number(sortOrderRow.nextSortOrder) || 0],
      )

      if (!room.imagePath) {
        await pool.execute('UPDATE rooms SET image_path = ? WHERE id = ?', [imagePath, roomId])
      }

      response.json({
        image: {
          id: Number(imageResult.insertId),
          imagePath,
          sortOrder: Number(sortOrderRow.nextSortOrder) || 0,
        },
        imagePath,
      })
    } catch (error) {
      response.status(400).json({
        error: error.message || 'Could not upload room image.',
        code: error.code,
      })
    }
  },
)

app.delete('/api/admin/rooms/:id/image', requireAdmin, async (request, response) => {
  const roomId = request.params.id

  if (!isValidRoomId(roomId)) {
    response.status(400).json({ error: 'Invalid room ID.' })
    return
  }

  try {
    const [[room]] = await pool.query('SELECT image_path AS imagePath FROM rooms WHERE id = ? LIMIT 1', [roomId])
    const [images] = await pool.query(
      'SELECT image_path AS imagePath FROM room_images WHERE room_id = ?',
      [roomId],
    )

    if (!room) {
      response.status(404).json({ error: 'Room not found.' })
      return
    }

    await pool.execute('UPDATE rooms SET image_path = NULL WHERE id = ?', [roomId])
    await pool.execute('DELETE FROM room_images WHERE room_id = ?', [roomId])
    await Promise.all([
      deleteRoomImageFile(room.imagePath),
      ...images.map((image) => deleteRoomImageFile(image.imagePath)),
    ])

    response.json({ ok: true })
  } catch (error) {
    response.status(500).json({
      error: 'Could not delete room image.',
      code: error.code,
    })
  }
})

app.delete('/api/admin/rooms/:roomId/images/:imageId', requireAdmin, async (request, response) => {
  const roomId = request.params.roomId
  const imageId = Number(request.params.imageId)

  if (!isValidRoomId(roomId) || !Number.isInteger(imageId) || imageId < 1) {
    response.status(400).json({ error: 'Invalid room image.' })
    return
  }

  try {
    const [[image]] = await pool.query(
      `SELECT id, image_path AS imagePath
       FROM room_images
       WHERE id = ? AND room_id = ?
       LIMIT 1`,
      [imageId, roomId],
    )

    if (!image) {
      response.status(404).json({ error: 'Room image not found.' })
      return
    }

    await pool.execute('DELETE FROM room_images WHERE id = ? AND room_id = ?', [imageId, roomId])
    await pool.execute(
      `UPDATE rooms
       SET image_path = (
         SELECT image_path
         FROM room_images
         WHERE room_id = ?
         ORDER BY sort_order, id
         LIMIT 1
       )
       WHERE id = ?`,
      [roomId, roomId],
    )
    await deleteRoomImageFile(image.imagePath)

    response.json({ ok: true })
  } catch (error) {
    response.status(500).json({
      error: 'Could not delete room image.',
      code: error.code,
    })
  }
})

app.delete('/api/admin/rooms/:id', requireAdmin, async (request, response) => {
  const roomId = request.params.id

  if (!isValidRoomId(roomId)) {
    response.status(400).json({ error: 'Invalid room ID.' })
    return
  }

  try {
    const [[bookingReference]] = await pool.query(
      'SELECT COUNT(*) AS count FROM booking_rooms WHERE room_id = ?',
      [roomId],
    )

    if (Number(bookingReference.count) > 0) {
      response.status(409).json({
        error: 'Room has bookings and cannot be deleted. Disable it instead.',
      })
      return
    }

    const [result] = await pool.execute('DELETE FROM rooms WHERE id = ?', [roomId])

    if (result.affectedRows === 0) {
      response.status(404).json({ error: 'Room not found.' })
      return
    }

    response.json({ ok: true })
  } catch (error) {
    response.status(500).json({
      error: 'Could not delete room.',
      code: error.code,
    })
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
    const result = await createBooking({ payload, status: 'payment_pending' })
    const shopifyDraftOrder = await createShopifyDraftOrder({
      bookingId: result.bookingId,
      estimate: result.rawEstimate,
      payload,
    })

    await pool.execute(
      `UPDATE bookings
       SET shopify_draft_order_id = ?,
           shopify_invoice_url = ?,
           payment_status = 'pending'
       WHERE id = ?`,
      [
        shopifyDraftOrder.draftOrderId,
        shopifyDraftOrder.invoiceUrl,
        result.bookingId,
      ],
    )

    response.status(201).json({
      bookingId: result.bookingId,
      estimate: result.estimate,
      paymentUrl: shopifyDraftOrder.invoiceUrl,
    })
  } catch (error) {
    response.status(400).json({ error: error.message })
  }
})

app.get('/api/shopify/install', (request, response) => {
  const shop = normalizeShopifyShop(request.query.shop ?? process.env.SHOPIFY_SHOP)

  if (!shop) {
    response.status(400).send('Missing Shopify shop domain.')
    return
  }

  if (!process.env.SHOPIFY_CLIENT_ID || !process.env.SHOPIFY_CLIENT_SECRET) {
    response.status(503).send('Shopify OAuth is not configured.')
    return
  }

  const state = randomBytes(16).toString('hex')
  const host = `${request.protocol}://${request.get('host')}`
  const redirectUri = `${host}${shopifyCallbackPath}`
  const installUrl = new URL(`https://${shop}/admin/oauth/authorize`)

  installUrl.searchParams.set('client_id', process.env.SHOPIFY_CLIENT_ID)
  installUrl.searchParams.set('scope', shopifyScopes)
  installUrl.searchParams.set('redirect_uri', redirectUri)
  installUrl.searchParams.set('state', state)

  response.cookie('shopify_oauth_state', state, {
    httpOnly: true,
    maxAge: 10 * 60 * 1000,
    sameSite: 'lax',
    secure: request.protocol === 'https',
  })
  response.redirect(installUrl.toString())
})

app.get(shopifyCallbackPath, async (request, response) => {
  const shop = normalizeShopifyShop(request.query.shop)
  const { code, hmac, state } = request.query

  if (!shop || typeof code !== 'string' || typeof hmac !== 'string') {
    response.status(400).send('Missing Shopify OAuth callback parameters.')
    return
  }

  if (state !== getRequestCookies(request).shopify_oauth_state) {
    response.status(400).send('Invalid Shopify OAuth state.')
    return
  }

  if (!isValidShopifyHmac(request.query, process.env.SHOPIFY_CLIENT_SECRET)) {
    response.status(400).send('Invalid Shopify OAuth HMAC.')
    return
  }

  try {
    const tokenResponse = await fetch(`https://${shop}/admin/oauth/access_token`, {
      body: JSON.stringify({
        client_id: process.env.SHOPIFY_CLIENT_ID,
        client_secret: process.env.SHOPIFY_CLIENT_SECRET,
        code,
      }),
      headers: {
        'Content-Type': 'application/json',
      },
      method: 'POST',
    })
    const tokenResult = await tokenResponse.json().catch(() => ({}))

    if (!tokenResponse.ok || !tokenResult.access_token) {
      response.status(502).send('Could not exchange Shopify OAuth code for access token.')
      return
    }

    response.clearCookie('shopify_oauth_state')
    response
      .type('html')
      .send(`
        <!doctype html>
        <html lang="en">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>Shopify connected</title>
            <style>
              body { font-family: system-ui, sans-serif; margin: 40px; line-height: 1.5; }
              code { background: #f3f4f6; border-radius: 8px; display: block; padding: 12px; word-break: break-all; }
            </style>
          </head>
          <body>
            <h1>Shopify connected</h1>
            <p>Copy this token into <code>server/.env</code> as <strong>SHOPIFY_ADMIN_ACCESS_TOKEN</strong>. Shopify only shows this through our callback once.</p>
            <code>${escapeHtml(tokenResult.access_token)}</code>
            <p>Shop: <strong>${escapeHtml(shop)}</strong></p>
          </body>
        </html>
      `)
  } catch (error) {
    response.status(502).send(`Shopify OAuth failed: ${escapeHtml(error.message)}`)
  }
})

app.post('/api/shopify/webhooks/orders-paid', async (request, response) => {
  if (!isValidShopifyWebhookHmac(request)) {
    response.status(401).send('Invalid Shopify webhook HMAC.')
    return
  }

  let order

  try {
    order = JSON.parse(request.body.toString('utf8'))
  } catch {
    response.status(400).send('Invalid Shopify webhook payload.')
    return
  }

  const bookingId = getBookingIdFromShopifyOrder(order)
  const draftOrderId = order.draft_order_id
    ? `gid://shopify/DraftOrder/${order.draft_order_id}`
    : null
  const shopifyOrderId = order.admin_graphql_api_id ?? (order.id ? String(order.id) : null)

  if (!bookingId && !draftOrderId) {
    response.status(200).send('No related booking.')
    return
  }

  try {
    const params = []
    const whereParts = []

    if (bookingId) {
      whereParts.push('id = ?')
      params.push(bookingId)
    }

    if (draftOrderId) {
      whereParts.push('shopify_draft_order_id = ?')
      params.push(draftOrderId)
    }

    const [result] = await pool.execute(
      `UPDATE bookings
       SET status = 'paid',
           payment_status = 'paid',
           hold_expires_at = NULL,
           shopify_order_id = ?
       WHERE (${whereParts.join(' OR ')})
         AND status IN ('payment_pending', 'pending', 'confirmed')`,
      [shopifyOrderId, ...params],
    )

    if (result.affectedRows === 0) {
      response.status(200).send('Booking already updated or not found.')
      return
    }

    const paidBooking = await getPaidBookingForConfirmation({ bookingId, draftOrderId })

    if (paidBooking && !paidBooking.confirmationSentAt) {
      try {
        const emailSent = await sendBookingConfirmation({ booking: paidBooking })

        if (emailSent) {
          await pool.execute(
            'UPDATE bookings SET confirmation_sent_at = UTC_TIMESTAMP() WHERE id = ? AND confirmation_sent_at IS NULL',
            [paidBooking.id],
          )
        }
      } catch (emailError) {
        console.error(`Booking ${paidBooking.id} confirmation email failed`, emailError)
      }
    }

    response.status(200).send('OK')
  } catch (error) {
    console.error('Shopify paid webhook failed', error)
    response.status(500).send('Webhook processing failed.')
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

async function getPaidBookingForConfirmation({ bookingId, draftOrderId }) {
  const whereClauses = []
  const params = []

  if (bookingId) {
    whereClauses.push('bookings.id = ?')
    params.push(bookingId)
  }

  if (draftOrderId) {
    whereClauses.push('bookings.shopify_draft_order_id = ?')
    params.push(draftOrderId)
  }

  if (whereClauses.length === 0) {
    return null
  }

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
      bookings.confirmation_sent_at AS confirmationSentAt
     FROM bookings
     INNER JOIN sauna_options ON sauna_options.id = bookings.sauna_option_id
     INNER JOIN transport_options ON transport_options.id = bookings.transport_option_id
     WHERE (${whereClauses.join(' OR ')})
     LIMIT 1`,
    params,
  )

  if (!bookings[0]) {
    return null
  }

  const [rooms] = await pool.query(
    `SELECT
      booking_rooms.room_id AS roomId,
      rooms.name_et AS nameEt,
      booking_rooms.guests,
      booking_rooms.nightly_price AS nightlyPrice
     FROM booking_rooms
     INNER JOIN rooms ON rooms.id = booking_rooms.room_id
     WHERE booking_rooms.booking_id = ?
     ORDER BY rooms.sort_order, rooms.id`,
    [bookings[0].id],
  )

  return {
    ...bookings[0],
    guests: Number(bookings[0].guests),
    roomTotal: Number(bookings[0].roomTotal),
    rooms: rooms.map((room) => ({
      ...room,
      guests: Number(room.guests),
      nightlyPrice: Number(room.nightlyPrice),
    })),
    saunaEvenings: Number(bookings[0].saunaEvenings),
    saunaHours: Number(bookings[0].saunaHours),
    saunaTotal: Number(bookings[0].saunaTotal),
    totalPrice: Number(bookings[0].totalPrice),
    transportTotal: Number(bookings[0].transportTotal),
  }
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

function getAdminBookingFilters(query) {
  return {
    dateFrom: isIsoDate(query.dateFrom) ? query.dateFrom : '',
    dateTo: isIsoDate(query.dateTo) ? query.dateTo : '',
    roomId: typeof query.roomId === 'string' ? query.roomId.trim() : '',
    search: typeof query.search === 'string' ? query.search.trim().slice(0, 120) : '',
    status: bookingStatuses.includes(query.status) ? query.status : '',
  }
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

function normalizeShopifyShop(value) {
  if (typeof value !== 'string') {
    return ''
  }

  const shop = value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')

  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop) ? shop : ''
}

function isValidShopifyHmac(query, secret) {
  if (!secret || typeof query.hmac !== 'string') {
    return false
  }

  const sortedQuery = Object.keys(query)
    .filter((key) => key !== 'hmac' && key !== 'signature')
    .sort()
    .reduce((params, key) => ({
      ...params,
      [key]: query[key],
    }), {})
  const message = stringify(sortedQuery)
  const digest = createHmac('sha256', secret).update(message).digest('hex')

  return safeCompare(query.hmac, digest)
}

function isValidShopifyWebhookHmac(request) {
  const hmac = request.get('x-shopify-hmac-sha256')
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET || process.env.SHOPIFY_CLIENT_SECRET

  if (!hmac || !secret || !Buffer.isBuffer(request.body)) {
    return false
  }

  const digest = createHmac('sha256', secret).update(request.body).digest('base64')

  return safeCompare(hmac, digest)
}

function getBookingIdFromShopifyOrder(order) {
  const tags = typeof order.tags === 'string' ? order.tags.split(',').map((tag) => tag.trim()) : []
  const bookingTag = tags.find((tag) => /^booking-\d+$/.test(tag))

  if (bookingTag) {
    return Number(bookingTag.replace('booking-', ''))
  }

  const noteMatch = typeof order.note === 'string'
    ? order.note.match(/broneering #(\d+)/i)
    : null

  return noteMatch ? Number(noteMatch[1]) : null
}

function getRequestCookies(request) {
  const cookieHeader = request.headers.cookie

  if (!cookieHeader) {
    return {}
  }

  return Object.fromEntries(cookieHeader.split(';').map((cookie) => {
    const [key, ...valueParts] = cookie.trim().split('=')

    return [key, decodeURIComponent(valueParts.join('='))]
  }))
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function getHoldExpiresAt(status) {
  if (status !== 'payment_pending') {
    return null
  }

  return new Date(Date.now() + normalizedHoldMinutes * 60_000)
}

async function expireBookingHolds(connection = pool) {
  const [expiredBookings] = await connection.execute(
    `SELECT id, shopify_draft_order_id AS shopifyDraftOrderId
     FROM bookings
     WHERE status = 'payment_pending'
       AND hold_expires_at IS NOT NULL
       AND hold_expires_at <= UTC_TIMESTAMP()`,
  )

  await connection.execute(
    `UPDATE bookings
     SET status = 'expired',
         payment_status = IF(payment_status = 'pending', 'failed', payment_status)
     WHERE status = 'payment_pending'
       AND hold_expires_at IS NOT NULL
       AND hold_expires_at <= UTC_TIMESTAMP()`,
  )

  await Promise.all(
    expiredBookings
      .filter((booking) => booking.shopifyDraftOrderId)
      .map((booking) => deleteShopifyDraftOrder({
        bookingId: booking.id,
        draftOrderId: booking.shopifyDraftOrderId,
      })),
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

async function createShopifyDraftOrder({ bookingId, estimate, payload }) {
  const shop = normalizeShopifyShop(process.env.SHOPIFY_SHOP)
  const accessToken = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN

  if (!shop || !accessToken) {
    throw new Error('Shopify payments are not configured.')
  }

  const customer = payload.customer ?? {}
  const mutation = `
    mutation CreateDraftOrder($input: DraftOrderInput!) {
      draftOrderCreate(input: $input) {
        draftOrder {
          id
          invoiceUrl
        }
        userErrors {
          field
          message
        }
      }
    }
  `
  const variables = {
    input: {
      email: customer.email || undefined,
      lineItems: getShopifyLineItems({ estimate, payload }),
      note: getShopifyDraftOrderNote({ bookingId, estimate, payload }),
      tags: ['hotel-booking', `booking-${bookingId}`],
      visibleToCustomer: true,
    },
  }
  const result = await callShopifyAdminGraphql({ mutation, shop, variables })
  const draftOrderResult = result.data?.draftOrderCreate
  const userErrors = draftOrderResult?.userErrors ?? []

  if (userErrors.length > 0) {
    throw new Error(userErrors.map((error) => error.message).join(' '))
  }

  const draftOrder = draftOrderResult?.draftOrder

  if (!draftOrder?.id || !draftOrder?.invoiceUrl) {
    throw new Error('Shopify did not return a draft order payment URL.')
  }

  return {
    draftOrderId: draftOrder.id,
    invoiceUrl: draftOrder.invoiceUrl,
  }
}

async function callShopifyAdminGraphql({ mutation, shop, variables }) {
  const response = await fetch(`https://${shop}/admin/api/${shopifyApiVersion}/graphql.json`, {
    body: JSON.stringify({
      query: mutation,
      variables,
    }),
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': process.env.SHOPIFY_ADMIN_ACCESS_TOKEN,
    },
    method: 'POST',
  })
  const result = await response.json().catch(() => ({}))

  if (!response.ok || result.errors) {
    throw new Error(result.errors?.[0]?.message || 'Shopify request failed.')
  }

  return result
}

async function deleteShopifyDraftOrder({ bookingId, draftOrderId }) {
  const shop = normalizeShopifyShop(process.env.SHOPIFY_SHOP)
  const numericDraftOrderId = getShopifyNumericId(draftOrderId)

  if (!shop || !process.env.SHOPIFY_ADMIN_ACCESS_TOKEN || !numericDraftOrderId) {
    return false
  }

  try {
    const response = await fetch(
      `https://${shop}/admin/api/${shopifyApiVersion}/draft_orders/${numericDraftOrderId}.json`,
      {
        headers: {
          'X-Shopify-Access-Token': process.env.SHOPIFY_ADMIN_ACCESS_TOKEN,
        },
        method: 'DELETE',
      },
    )

    if (!response.ok && response.status !== 404) {
      const result = await response.json().catch(() => ({}))

      console.error(`Could not delete Shopify draft order for booking ${bookingId}:`, result)
      return false
    }

    return true
  } catch (error) {
    console.error(`Could not delete Shopify draft order for booking ${bookingId}:`, error)
    return false
  }
}

function getShopifyNumericId(gid) {
  if (typeof gid !== 'string') {
    return ''
  }

  return gid.split('/').at(-1) ?? ''
}

function getShopifyLineItems({ estimate, payload }) {
  const nights = getNights(payload.checkIn, payload.checkOut)
  const lineItems = estimate.bookingRooms.map((room) => ({
    originalUnitPrice: String(room.nightlyPrice * Math.max(nights, 1)),
    quantity: 1,
    requiresShipping: false,
    title: [
      room.nameEt,
      `${room.guests} ${room.guests === 1 ? 'inimene' : 'inimest'}`,
      `${nights} ${nights === 1 ? 'öö' : 'ööd'}`,
      `${room.nightlyPrice} EUR / öö`,
    ].join(' - '),
  }))

  if (estimate.saunaTotal > 0) {
    lineItems.push({
      originalUnitPrice: String(estimate.saunaTotal),
      quantity: 1,
      requiresShipping: false,
      title: [
        'Saun',
        `${estimate.sauna.evenings} ${estimate.sauna.evenings === 1 ? 'õhtu' : 'õhtut'}`,
        `${estimate.sauna.hours} ${estimate.sauna.hours === 1 ? 'tund' : 'tundi'} / õhtu`,
      ].join(' - '),
    })
  }

  if (estimate.transportTotal > 0) {
    lineItems.push({
      originalUnitPrice: String(estimate.transportTotal),
      quantity: 1,
      requiresShipping: false,
      title: `Transport - ${payload.guests} ${payload.guests === 1 ? 'inimene' : 'inimest'}`,
    })
  }

  return lineItems
}

function getShopifyDraftOrderNote({ bookingId, estimate, payload }) {
  const customer = payload.customer ?? {}

  return [
    `Keri Magama broneering #${bookingId}`,
    `Kuupäevad: ${payload.checkIn} - ${payload.checkOut}`,
    `Külalisi: ${payload.guests}`,
    `Toad: ${estimate.bookingRooms.map((room) => `${room.nameEt} (${room.guests})`).join(', ')}`,
    `Saun: ${estimate.saunaOptionNameEt}`,
    `Transport: ${estimate.transportOptionNameEt}`,
    `Nimi: ${customer.name ?? ''}`,
    `Telefon: ${customer.phone ?? ''}`,
    `Märkus: ${customer.message ?? ''}`,
  ].filter(Boolean).join('\n')
}

function isValidRoomId(roomId) {
  return typeof roomId === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(roomId)
}

function getRoomImagesByRoomId(roomImages) {
  return roomImages.reduce((groups, image) => {
    return {
      ...groups,
      [image.roomId]: [
        ...(groups[image.roomId] ?? []),
        {
          id: image.id ? Number(image.id) : undefined,
          imagePath: image.imagePath,
          sortOrder: Number(image.sortOrder ?? 0),
        },
      ],
    }
  }, {})
}

function getRoomImageExtension(mimeType) {
  if (mimeType === 'image/jpeg') {
    return 'jpg'
  }

  if (mimeType === 'image/png') {
    return 'png'
  }

  if (mimeType === 'image/webp') {
    return 'webp'
  }

  return ''
}

async function saveRoomImage(roomId, mimeType, imageBuffer) {
  const extension = getRoomImageExtension(mimeType)

  if (!extension || imageBuffer.length === 0 || imageBuffer.length > 5 * 1024 * 1024) {
    throw new Error('Room image must be a JPG, PNG, or WebP file up to 5 MB.')
  }

  const fileName = `${roomId}-${Date.now()}-${randomBytes(4).toString('hex')}.${extension}`

  await mkdir(roomUploadsDir, { recursive: true })
  await writeFile(join(roomUploadsDir, fileName), imageBuffer)

  return `/uploads/rooms/${fileName}`
}

async function deleteRoomImageFile(imagePath) {
  if (!imagePath?.startsWith('/uploads/rooms/')) {
    return
  }

  try {
    await unlink(join(roomUploadsDir, basename(imagePath)))
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error
    }
  }
}

async function saveRoomPriceTiers(connection, roomId, tiers) {
  await connection.execute('DELETE FROM room_price_tiers WHERE room_id = ?', [roomId])
  await Promise.all(
    tiers.map((tier) => (
      connection.execute(
        `INSERT INTO room_price_tiers (room_id, min_guests, price_per_night, active)
         VALUES (?, ?, ?, ?)`,
        [roomId, Number(tier.minGuests), Number(tier.price), tier.active === false ? 0 : 1],
      )
    )),
  )
}

function validateAdminRoomPayload(payload, options = {}) {
  const errors = []

  if (!payload || typeof payload !== 'object') {
    return ['Room details are required.']
  }

  if (options.requireId && !isValidRoomId(payload.id?.trim())) {
    errors.push('Room ID must use lowercase letters, numbers, and hyphens.')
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
  if (!process.env.ADMIN_USER || !process.env.ADMIN_PASSWORD) {
    response.status(503).json({ error: 'Admin access is not configured.' })
    return
  }

  const session = parseAdminSessionToken(request.headers.authorization)

  if (!session) {
    response.status(401).json({ error: 'Unauthorized' })
    return
  }

  next()
}

function createAdminSessionToken({ user }) {
  const payload = {
    exp: Math.floor(Date.now() / 1000) + normalizedAdminSessionHours * 60 * 60,
    nonce: randomBytes(12).toString('hex'),
    user,
  }
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = signAdminSessionPayload(encodedPayload)

  return `${encodedPayload}.${signature}`
}

function parseAdminSessionToken(authorization) {
  if (!authorization?.startsWith('Bearer ')) {
    return null
  }

  const [encodedPayload, signature] = authorization.slice(7).split('.')

  if (!encodedPayload || !signature) {
    return null
  }

  const expectedSignature = signAdminSessionPayload(encodedPayload)

  if (!safeCompare(signature, expectedSignature)) {
    return null
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'))
    const expectedUser = process.env.ADMIN_USER

    if (
      typeof payload.user !== 'string'
      || !expectedUser
      || !safeCompare(payload.user, expectedUser)
      || typeof payload.exp !== 'number'
      || payload.exp < Math.floor(Date.now() / 1000)
    ) {
      return null
    }

    return payload
  } catch {
    return null
  }
}

function signAdminSessionPayload(encodedPayload) {
  return createHmac('sha256', getAdminSessionSecret()).update(encodedPayload).digest('base64url')
}

function getAdminSessionSecret() {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD || ''
}

function safeCompare(value, expectedValue) {
  const valueBuffer = Buffer.from(value)
  const expectedBuffer = Buffer.from(expectedValue)

  return (
    valueBuffer.length === expectedBuffer.length
    && timingSafeEqual(valueBuffer, expectedBuffer)
  )
}
