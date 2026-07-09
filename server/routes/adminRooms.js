import express from 'express'
import { pool } from '../db.js'
import { getNights } from '../pricing.js'
import { requireAdmin } from '../auth.js'
import { deleteRoomImageFile, getRoomImagesByRoomId, saveRoomImage } from '../roomImages.js'

export function createAdminRoomRoutes({ roomUploadsDir }) {
  const router = express.Router()

router.get('/api/admin/room-blocks', requireAdmin, async (_request, response) => {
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

router.post('/api/admin/room-blocks', requireAdmin, async (request, response) => {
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

router.delete('/api/admin/room-blocks/:id', requireAdmin, async (request, response) => {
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

router.get('/api/admin/rooms', requireAdmin, async (_request, response) => {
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

router.post('/api/admin/rooms', requireAdmin, async (request, response) => {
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

router.put('/api/admin/rooms/:id', requireAdmin, async (request, response) => {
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

router.post(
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

      const imagePath = await saveRoomImage({
        imageBuffer: request.body,
        mimeType: request.headers['content-type'],
        roomId,
        roomUploadsDir,
      })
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

router.delete('/api/admin/rooms/:id/image', requireAdmin, async (request, response) => {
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
      deleteRoomImageFile({ imagePath: room.imagePath, roomUploadsDir }),
      ...images.map((image) => deleteRoomImageFile({ imagePath: image.imagePath, roomUploadsDir })),
    ])

    response.json({ ok: true })
  } catch (error) {
    response.status(500).json({
      error: 'Could not delete room image.',
      code: error.code,
    })
  }
})

router.delete('/api/admin/rooms/:roomId/images/:imageId', requireAdmin, async (request, response) => {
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
    await deleteRoomImageFile({ imagePath: image.imagePath, roomUploadsDir })

    response.json({ ok: true })
  } catch (error) {
    response.status(500).json({
      error: 'Could not delete room image.',
      code: error.code,
    })
  }
})

router.delete('/api/admin/rooms/:id', requireAdmin, async (request, response) => {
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


  return router
}

function isValidRoomId(roomId) {
  return typeof roomId === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(roomId)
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
