import express from 'express'
import { requireAdmin } from '../auth.js'
import { pool } from '../db.js'
import {
  getSiteContent,
  getSiteContentValue,
  siteContentFields,
  validateSiteContentPayload,
} from '../siteContent.js'

export function createAdminSettingsRoutes() {
  const router = express.Router()

router.get('/api/admin/content', requireAdmin, async (_request, response) => {
  try {
    const [rows] = await pool.query(
      `SELECT key_name AS keyName, value_en AS valueEn, value_et AS valueEt
       FROM site_content`,
    )

    response.json({ siteContent: getSiteContent(rows) })
  } catch (error) {
    response.status(500).json({
      error: 'Could not load site content.',
      code: error.code,
    })
  }
})

router.put('/api/admin/content', requireAdmin, async (request, response) => {
  const payload = request.body
  const errors = validateSiteContentPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  try {
    await Promise.all(
      siteContentFields.map((field) => (
        pool.execute(
          `INSERT INTO site_content (key_name, value_en, value_et)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE
             value_en = VALUES(value_en),
             value_et = VALUES(value_et)`,
          [
            field,
            getSiteContentValue(payload, 'en', field).trim(),
            getSiteContentValue(payload, 'et', field).trim(),
          ],
        )
      )),
    )

    response.json({ ok: true })
  } catch (error) {
    response.status(500).json({
      error: 'Could not update site content.',
      code: error.code,
    })
  }
})

router.get('/api/admin/services', requireAdmin, async (_request, response) => {
  try {
    const [[saunaOptions], [transportOptions]] = await Promise.all([
      pool.query(
        `SELECT
          id,
          name_en AS nameEn,
          name_et AS nameEt,
          price_per_hour AS price,
          active,
          sort_order AS sortOrder
         FROM sauna_options
         ORDER BY sort_order, id`,
      ),
      pool.query(
        `SELECT
          id,
          name_en AS nameEn,
          name_et AS nameEt,
          description_en AS descriptionEn,
          description_et AS descriptionEt,
          price_per_person AS pricePerPerson,
          active,
          sort_order AS sortOrder
         FROM transport_options
         ORDER BY sort_order, id`,
      ),
    ])

    response.json({
      saunaOptions: saunaOptions.map((option) => ({
        ...option,
        active: Boolean(option.active),
        price: Number(option.price),
        sortOrder: Number(option.sortOrder),
      })),
      transportOptions: transportOptions.map((option) => ({
        ...option,
        active: Boolean(option.active),
        pricePerPerson: Number(option.pricePerPerson),
        sortOrder: Number(option.sortOrder),
      })),
    })
  } catch (error) {
    response.status(500).json({
      error: 'Could not load services.',
      code: error.code,
    })
  }
})

router.put('/api/admin/services', requireAdmin, async (request, response) => {
  const payload = request.body
  const errors = validateAdminServicesPayload(payload)

  if (errors.length > 0) {
    response.status(400).json({ errors })
    return
  }

  const connection = await pool.getConnection()

  try {
    await connection.beginTransaction()

    await Promise.all(
      payload.saunaOptions.map((option) => connection.execute(
        `UPDATE sauna_options
         SET name_en = ?,
             name_et = ?,
             price_per_hour = ?,
             active = ?,
             sort_order = ?
         WHERE id = ?`,
        [
          option.nameEn.trim(),
          option.nameEt.trim(),
          Number(option.price),
          option.id === 'none' || option.active ? 1 : 0,
          Number(option.sortOrder ?? 0),
          option.id,
        ],
      )),
    )

    await Promise.all(
      payload.transportOptions.map((option) => connection.execute(
        `UPDATE transport_options
         SET name_en = ?,
             name_et = ?,
             description_en = ?,
             description_et = ?,
             price_per_person = ?,
             active = ?,
             sort_order = ?
         WHERE id = ?`,
        [
          option.nameEn.trim(),
          option.nameEt.trim(),
          option.descriptionEn?.trim() || null,
          option.descriptionEt?.trim() || null,
          Number(option.pricePerPerson),
          option.id === 'none' || option.active ? 1 : 0,
          Number(option.sortOrder ?? 0),
          option.id,
        ],
      )),
    )

    await connection.commit()
    response.json({ ok: true })
  } catch (error) {
    await connection.rollback()
    response.status(500).json({
      error: 'Could not update services.',
      code: error.code,
    })
  } finally {
    connection.release()
  }
})


  return router
}

function validateAdminServicesPayload(payload) {
  const errors = []

  if (!payload || typeof payload !== 'object') {
    return ['Services are required.']
  }

  if (!Array.isArray(payload.saunaOptions)) {
    errors.push('Sauna options are required.')
  } else {
    payload.saunaOptions.forEach((option) => {
      validateServiceOption({
        errors,
        option,
        priceKey: 'price',
        serviceName: 'Sauna option',
      })
    })

    if (!payload.saunaOptions.some((option) => option.id === 'none')) {
      errors.push('No sauna option is required.')
    }
  }

  if (!Array.isArray(payload.transportOptions)) {
    errors.push('Transport options are required.')
  } else {
    payload.transportOptions.forEach((option) => {
      validateServiceOption({
        errors,
        option,
        priceKey: 'pricePerPerson',
        serviceName: 'Transport option',
      })

      if (option.descriptionEn && option.descriptionEn.length > 255) {
        errors.push('English transport description must be 255 characters or less.')
      }

      if (option.descriptionEt && option.descriptionEt.length > 255) {
        errors.push('Estonian transport description must be 255 characters or less.')
      }
    })

    if (!payload.transportOptions.some((option) => option.id === 'none')) {
      errors.push('No transport option is required.')
    }
  }

  return errors
}

function validateServiceOption({ errors, option, priceKey, serviceName }) {
  if (!option?.id) {
    errors.push(`${serviceName} ID is required.`)
  }

  if (!option?.nameEn?.trim()) {
    errors.push(`${serviceName} English name is required.`)
  }

  if (!option?.nameEt?.trim()) {
    errors.push(`${serviceName} Estonian name is required.`)
  }

  const price = Number(option?.[priceKey])

  if (!Number.isFinite(price) || price < 0) {
    errors.push(`${serviceName} price must be 0 or more.`)
  }
}
