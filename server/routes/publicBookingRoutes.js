import express from 'express'
import { createBooking } from '../bookings.js'
import { pool } from '../db.js'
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

  return router
}
