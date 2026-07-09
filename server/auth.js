import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const adminSessionHours = Number(process.env.ADMIN_SESSION_HOURS ?? 8)
const normalizedAdminSessionHours = (
  Number.isFinite(adminSessionHours) && adminSessionHours > 0 ? adminSessionHours : 8
)

export function requireAdmin(request, response, next) {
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

export function createAdminSessionToken({ user }) {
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

export function safeCompare(value, expectedValue) {
  const valueBuffer = Buffer.from(value)
  const expectedBuffer = Buffer.from(expectedValue)

  return (
    valueBuffer.length === expectedBuffer.length
    && timingSafeEqual(valueBuffer, expectedBuffer)
  )
}
