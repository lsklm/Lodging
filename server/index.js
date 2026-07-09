import express from 'express'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createAdminSessionToken, requireAdmin, safeCompare } from './auth.js'
import { createAdminRoomRoutes } from './routes/adminRooms.js'
import { createAdminSettingsRoutes } from './routes/adminSettings.js'
import {
  createShopifyDraftOrder,
  createShopifyRoutes,
  deleteShopifyDraftOrder,
} from './routes/shopifyRoutes.js'
import { pool } from './db.js'
import { getRoomImagesByRoomId } from './roomImages.js'
import {
  activeBookingStatusCondition,
  calculateBooking,
  getNights,
  validateBookingPayload,
} from './pricing.js'
import { getSiteContent } from './siteContent.js'

const app = express()
const port = Number(process.env.PORT ?? 3000)
const serverDir = dirname(fileURLToPath(import.meta.url))
const publicDir = join(serverDir, '..')
const indexHtmlPath = join(publicDir, 'index.html')
const roomUploadsDir = join(publicDir, 'uploads', 'rooms')
const bookingStatuses = ['pending', 'payment_pending', 'paid', 'confirmed', 'cancelled', 'expired']
const holdMinutes = Number(process.env.BOOKING_HOLD_MINUTES ?? 15)
const normalizedHoldMinutes = Number.isFinite(holdMinutes) && holdMinutes > 0 ? holdMinutes : 15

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

app.use(createAdminSettingsRoutes())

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

app.use(createAdminRoomRoutes({ roomUploadsDir }))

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

app.use(createShopifyRoutes())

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

