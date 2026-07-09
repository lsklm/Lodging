import express from 'express'
import { expireBookingHolds } from '../bookings.js'
import { pool } from '../db.js'
import { logger } from '../logger.js'
import { activeBookingStatusCondition, getNights } from '../pricing.js'

export function createAvailabilityRoutes() {
  const router = express.Router()

router.get('/api/availability', async (request, response) => {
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
    logger.error('Could not load availability', {
      checkIn,
      checkOut,
      error,
      request,
    })
    response.status(503).json({
      error: 'Could not load availability.',
      code: error.code,
    })
  }
})

router.get('/api/calendar', async (request, response) => {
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
    logger.error('Could not load calendar availability', {
      end,
      error,
      request,
      start,
    })
    response.status(503).json({
      error: 'Could not load calendar availability.',
      code: error.code,
    })
  }
})

  return router
}
