import express from 'express'
import { createBooking } from '../bookings.js'
import { pool } from '../db.js'
import { logger } from '../logger.js'
import { validateBookingPayload } from '../pricing.js'
import { createShopifyDraftOrder } from './shopifyRoutes.js'

export function createPublicBookingRoutes() {
  const router = express.Router()

router.post('/api/bookings', async (request, response) => {
  const payload = request.body
  const errors = validateBookingPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  try {
    const result = await createBooking({
      payload: {
        ...payload,
        paymentStatus: 'pending',
      },
      status: 'pending',
    })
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

    logger.info('Public booking created with Shopify draft order', {
      bookingId: result.bookingId,
      checkIn: payload.checkIn,
      checkOut: payload.checkOut,
      guests: payload.guests,
      request,
      roomIds: payload.roomIds,
      total: result.estimate.total,
    })

    response.status(201).json({
      bookingId: result.bookingId,
      estimate: result.estimate,
      paymentUrl: shopifyDraftOrder.invoiceUrl,
    })
  } catch (error) {
    logger.error('Could not create public booking', {
      checkIn: payload.checkIn,
      checkOut: payload.checkOut,
      error,
      guests: payload.guests,
      request,
      roomIds: payload.roomIds,
    })
    response.status(400).json({ error: error.message })
  }
})

  return router
}
