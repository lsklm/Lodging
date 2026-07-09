import express from 'express'
import { pool } from '../db.js'
import { logger } from '../logger.js'
import { getRoomImagesByRoomId } from '../roomImages.js'
import { getSiteContent } from '../siteContent.js'

export function createPublicConfigRoutes() {
  const router = express.Router()

router.get('/api/config', async (_request, response) => {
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
    logger.error('Could not load booking configuration', {
      error,
      request: _request,
    })
    response.status(503).json({
      error: 'Could not load booking configuration.',
      code: error.code,
    })
  }
})

  return router
}
