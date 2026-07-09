import express from 'express'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createAdminSessionToken, safeCompare } from './auth.js'
import { createAdminBookingRoutes } from './routes/adminBookingRoutes.js'
import { createAvailabilityRoutes } from './routes/availabilityRoutes.js'
import { createAdminRoomRoutes } from './routes/adminRooms.js'
import { createAdminSettingsRoutes } from './routes/adminSettings.js'
import { createPublicBookingRoutes } from './routes/publicBookingRoutes.js'
import { createPublicConfigRoutes } from './routes/publicConfigRoutes.js'
import { createShopifyRoutes } from './routes/shopifyRoutes.js'
import { pool } from './db.js'
import { logger } from './logger.js'
import packageJson from '../package.json' with { type: 'json' }

const app = express()
const port = Number(process.env.PORT ?? 3000)
const serverDir = dirname(fileURLToPath(import.meta.url))
const publicDir = join(serverDir, '..')
const indexHtmlPath = join(publicDir, 'index.html')
const roomUploadsDir = join(publicDir, 'uploads', 'rooms')

app.set('trust proxy', true)
app.use((request, response, next) => {
  const incomingRequestId = request.get('x-request-id')
  const requestId = typeof incomingRequestId === 'string' && incomingRequestId.trim()
    ? incomingRequestId.trim().slice(0, 120)
    : randomUUID()

  request.requestId = requestId
  response.setHeader('X-Request-ID', requestId)
  next()
})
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

app.get('/api/version', (_request, response) => {
  response.json({
    app: packageJson.name,
    build: process.env.DEPLOY_VERSION || null,
    deployedAt: process.env.DEPLOYED_AT || null,
    environment: process.env.APP_ENV || process.env.NODE_ENV || 'development',
    version: packageJson.version,
  })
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

app.use(createPublicConfigRoutes())
app.use(createAvailabilityRoutes())
app.use(createAdminSettingsRoutes())

app.use(createAdminBookingRoutes())
app.use(createAdminRoomRoutes({ roomUploadsDir }))

app.use(createPublicBookingRoutes())
app.use(createShopifyRoutes())

app.use(express.static(publicDir))

app.use('/api', (_request, response) => {
  response.status(404).json({ error: 'Not found' })
})

app.use((_request, response) => {
  response.sendFile(indexHtmlPath)
})

app.listen(port, () => {
  logger.info('Booking API listening', { port })
})
