import express from 'express'
import { createHmac, randomBytes } from 'node:crypto'
import { stringify } from 'node:querystring'
import { pool } from '../db.js'
import { logger } from '../logger.js'
import { sendBookingConfirmation } from '../mail.js'
import { getNights } from '../pricing.js'
import { safeCompare } from '../auth.js'

const shopifyScopes = 'write_draft_orders,read_draft_orders,read_orders'
const shopifyCallbackPath = '/api/shopify/callback'
const shopifyApiVersion = process.env.SHOPIFY_API_VERSION ?? '2026-07'

export function createShopifyRoutes() {
  const router = express.Router()

router.get('/api/shopify/install', (request, response) => {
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

router.get(shopifyCallbackPath, async (request, response) => {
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

router.post('/api/shopify/webhooks/orders-paid', async (request, response) => {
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
      logger.warn('Shopify paid webhook did not update a booking', {
        bookingId,
        draftOrderId,
        request,
        shopifyOrderId,
      })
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
        logger.error('Booking confirmation email failed after Shopify payment', {
          bookingId: paidBooking.id,
          error: emailError,
        })
      }
    }

    logger.info('Shopify paid webhook confirmed booking', {
      bookingId: paidBooking?.id ?? bookingId,
      draftOrderId,
      request,
      shopifyOrderId,
    })

    response.status(200).send('OK')
  } catch (error) {
    logger.error('Shopify paid webhook failed', {
      bookingId,
      draftOrderId,
      error,
      request,
      shopifyOrderId,
    })
    response.status(500).send('Webhook processing failed.')
  }
})


  return router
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

export async function createShopifyDraftOrder({ bookingId, estimate, payload }) {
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

export async function deleteShopifyDraftOrder({ bookingId, draftOrderId }) {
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

      logger.warn('Could not delete Shopify draft order', {
        bookingId,
        draftOrderId,
        result,
        status: response.status,
      })
      return false
    }

    logger.info('Deleted Shopify draft order', {
      bookingId,
      draftOrderId,
    })
    return true
  } catch (error) {
    logger.error('Could not delete Shopify draft order', {
      bookingId,
      draftOrderId,
      error,
    })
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
