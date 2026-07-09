import { randomBytes } from 'node:crypto'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'

export function getRoomImagesByRoomId(roomImages) {
  return roomImages.reduce((groups, image) => {
    return {
      ...groups,
      [image.roomId]: [
        ...(groups[image.roomId] ?? []),
        {
          id: image.id ? Number(image.id) : undefined,
          imagePath: image.imagePath,
          sortOrder: Number(image.sortOrder ?? 0),
        },
      ],
    }
  }, {})
}

export async function saveRoomImage({ imageBuffer, mimeType, roomId, roomUploadsDir }) {
  const extension = getRoomImageExtension(mimeType)

  if (!extension || imageBuffer.length === 0 || imageBuffer.length > 5 * 1024 * 1024) {
    throw new Error('Room image must be a JPG, PNG, or WebP file up to 5 MB.')
  }

  const fileName = `${roomId}-${Date.now()}-${randomBytes(4).toString('hex')}.${extension}`

  await mkdir(roomUploadsDir, { recursive: true })
  await writeFile(join(roomUploadsDir, fileName), imageBuffer)

  return `/uploads/rooms/${fileName}`
}

export async function deleteRoomImageFile({ imagePath, roomUploadsDir }) {
  if (!imagePath?.startsWith('/uploads/rooms/')) {
    return
  }

  try {
    await unlink(join(roomUploadsDir, basename(imagePath)))
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error
    }
  }
}

function getRoomImageExtension(mimeType) {
  if (mimeType === 'image/jpeg') {
    return 'jpg'
  }

  if (mimeType === 'image/png') {
    return 'png'
  }

  if (mimeType === 'image/webp') {
    return 'webp'
  }

  return ''
}
