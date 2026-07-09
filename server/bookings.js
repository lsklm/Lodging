import { pool } from './db.js'
import { logger } from './logger.js'
import { calculateBooking } from './pricing.js'
import { deleteShopifyDraftOrder } from './routes/shopifyRoutes.js'

export const bookingStatuses = ['pending', 'confirmed', 'cancelled', 'expired']
export const paymentStatuses = ['none', 'pending', 'paid', 'failed', 'refunded']

const holdMinutes = Number(process.env.BOOKING_HOLD_MINUTES ?? 15)
const normalizedHoldMinutes = Number.isFinite(holdMinutes) && holdMinutes > 0 ? holdMinutes : 15

export function getHoldExpiresAt({ paymentStatus, status }) {
  if (paymentStatus !== 'pending' || ['cancelled', 'expired'].includes(status)) {
    return null
  }

  return new Date(Date.now() + normalizedHoldMinutes * 60_000)
}

export async function expireBookingHolds(connection = pool) {
  const [expiredBookings] = await connection.execute(
    `SELECT id, shopify_draft_order_id AS shopifyDraftOrderId
     FROM bookings
     WHERE payment_status = 'pending'
       AND hold_expires_at IS NOT NULL
       AND hold_expires_at <= UTC_TIMESTAMP()`,
  )

  await connection.execute(
    `UPDATE bookings
     SET status = 'expired',
         payment_status = 'failed'
     WHERE payment_status = 'pending'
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

  if (expiredBookings.length > 0) {
    logger.info('Expired booking holds', {
      bookingIds: expiredBookings.map((booking) => booking.id),
      count: expiredBookings.length,
    })
  }
}

export async function createBooking({ payload, status }) {
  if (!bookingStatuses.includes(status)) {
    throw new Error('Invalid booking status.')
  }

  const paymentStatus = payload.paymentStatus ?? 'none'

  if (!paymentStatuses.includes(paymentStatus)) {
    throw new Error('Invalid payment status.')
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
        status,
        payment_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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

    logger.info('Booking created', {
      bookingId: bookingResult.insertId,
      checkIn: payload.checkIn,
      checkOut: payload.checkOut,
      guests: payload.guests,
      status,
      total: estimate.total,
    })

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
