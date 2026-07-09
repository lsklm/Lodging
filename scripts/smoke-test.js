const baseUrl = (process.env.SMOKE_BASE_URL || 'https://hotel.keri.ee').replace(/\/$/, '')
const adminUser = process.env.SMOKE_ADMIN_USER || process.env.ADMIN_USER
const adminPassword = process.env.SMOKE_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD

async function requestJson(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  })
  const text = await response.text()
  const body = text ? JSON.parse(text) : null

  if (!response.ok) {
    throw new Error(`${path} returned ${response.status}: ${text}`)
  }

  return body
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

async function runStep(label, callback) {
  process.stdout.write(`${label} ... `)
  await callback()
  process.stdout.write('ok\n')
}

async function runSmokeTest() {
  console.log(`Smoke testing ${baseUrl}`)

  await runStep('health', async () => {
    const result = await requestJson('/api/health')

    assert(result.ok === true, 'Health check did not return ok=true.')
  })

  await runStep('version', async () => {
    const result = await requestJson('/api/version')

    assert(result.app === 'lodging', 'Version endpoint returned an unexpected app name.')
    assert(typeof result.version === 'string', 'Version endpoint must include version.')
  })

  await runStep('config', async () => {
    const result = await requestJson('/api/config')

    assert(Array.isArray(result.rooms), 'Config rooms must be an array.')
    assert(result.rooms.length > 0, 'Config must include at least one room.')
    assert(Array.isArray(result.saunaOptions), 'Config saunaOptions must be an array.')
    assert(Array.isArray(result.transportOptions), 'Config transportOptions must be an array.')
    assert(result.siteContent?.et?.guesthouseName, 'Config must include Estonian site content.')
  })

  await runStep('calendar', async () => {
    const today = new Date()
    const start = today.toISOString().slice(0, 10)
    const endDate = new Date(today)

    endDate.setUTCDate(endDate.getUTCDate() + 30)

    const result = await requestJson(`/api/calendar?start=${start}&end=${endDate.toISOString().slice(0, 10)}`)

    assert(Array.isArray(result.rooms), 'Calendar rooms must be an array.')
    assert(Array.isArray(result.ranges), 'Calendar ranges must be an array.')
  })

  if (!adminUser || !adminPassword) {
    console.log('admin ... skipped (set SMOKE_ADMIN_USER and SMOKE_ADMIN_PASSWORD)')
    return
  }

  let token = ''

  await runStep('admin login', async () => {
    const result = await requestJson('/api/admin/login', {
      body: JSON.stringify({
        password: adminPassword,
        user: adminUser,
      }),
      method: 'POST',
    })

    assert(typeof result.token === 'string' && result.token.length > 20, 'Admin login did not return a token.')
    token = result.token
  })

  await runStep('admin bookings', async () => {
    const result = await requestJson('/api/admin/bookings?limit=1', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    assert(Array.isArray(result.bookings), 'Admin bookings must be an array.')
    assert(Array.isArray(result.rooms), 'Admin rooms must be an array.')
  })
}

runSmokeTest().catch((error) => {
  console.error(`\nSmoke test failed: ${error.message}`)
  process.exit(1)
})
