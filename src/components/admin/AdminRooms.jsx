import {
  Box,
  Button,
  Grid,
  Heading,
  Stack,
  Text,
} from '@chakra-ui/react'
import { useCallback, useState } from 'react'
import { useAdminResource } from '../../hooks/useAdminResource'
import { useAdminSave } from '../../hooks/useAdminSave'
import { ui } from '../../styles/ui'
import { AdminAlert } from './shared/AdminAlert'
import { AdminCard } from './shared/AdminCard'
import { AdminField, AdminInput, AdminSelect, AdminTextarea } from './shared/AdminFields'
import { AdminLoginCard } from './shared/AdminLoginCard'
import { AdminPageShell } from './shared/AdminPageShell'
import { AdminSwitch } from './shared/AdminSwitch'
import { TrashIcon } from './shared/AdminIcons'

function resolveAssetUrl(path, apiBaseUrl) {
  if (!path || path.startsWith('http') || path.startsWith('data:')) {
    return path
  }

  return `${apiBaseUrl}${path}`
}

function normalizeRoom(room, apiBaseUrl) {
  const images = (room.images?.length ? room.images : [room.imagePath ? { imagePath: room.imagePath } : null])
    .filter(Boolean)
    .map((image) => ({
      ...image,
      file: null,
      isNew: false,
      localId: image.id ? `saved-${image.id}` : `saved-${image.imagePath}`,
      previewUrl: resolveAssetUrl(image.imagePath, apiBaseUrl),
    }))

  return {
    ...room,
    active: Boolean(room.active),
    descriptionEn: room.descriptionEn ?? '',
    descriptionEt: room.descriptionEt ?? '',
    canDelete: room.canDelete !== false,
    images,
    isNew: false,
    localId: room.id,
    sleeps: String(room.sleeps),
    sortOrder: String(room.sortOrder),
    tiers: room.priceUnit === 'room'
      ? [{ minGuests: '1', price: String(room.tiers[0]?.price ?? 0), active: true }]
      : room.tiers.map((tier) => ({
          minGuests: String(tier.minGuests),
          price: String(tier.price),
          active: tier.active,
        })),
  }
}

function createNewRoom(sortOrder) {
  return {
    active: true,
    descriptionEn: '',
    descriptionEt: '',
    id: '',
    images: [],
    isNew: true,
    localId: `new-room-${Date.now()}`,
    nameEn: '',
    nameEt: '',
    priceUnit: 'guest',
    sleeps: '2',
    sortOrder: String(sortOrder),
    tiers: [{ minGuests: '1', price: '0', active: true }],
  }
}

function getRoomIdFromName(room) {
  return (room.nameEt || room.nameEn)
    .trim()
    .toLowerCase()
    .replace(/õ/g, 'o')
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function getRoomPayload(room) {
  return {
    active: room.active,
    descriptionEn: room.descriptionEn,
    descriptionEt: room.descriptionEt,
    nameEn: room.nameEn,
    nameEt: room.nameEt,
    priceUnit: room.priceUnit,
    sleeps: Number(room.sleeps),
    sortOrder: Number(room.sortOrder),
    tiers: room.priceUnit === 'room'
      ? [{ minGuests: 1, price: Number(room.tiers[0]?.price ?? 0), active: true }]
      : room.tiers.map((tier) => ({
          minGuests: Number(tier.minGuests),
          price: Number(tier.price),
          active: tier.active !== false,
        })),
  }
}

export function AdminRooms({ apiBaseUrl }) {
  const [rooms, setRooms] = useState([])
  const [deleteRoom, setDeleteRoom] = useState(null)
  const [expandedRoomIds, setExpandedRoomIds] = useState([])
  const [notice, setNotice] = useState('')
  const [photoActionRoomId, setPhotoActionRoomId] = useState(null)
  const [savingRoomId, setSavingRoomId] = useState(null)

  const handleRoomsLoaded = useCallback((result) => {
    setRooms((result.rooms ?? []).map((room) => normalizeRoom(room, apiBaseUrl)))
  }, [apiBaseUrl])

  const clearRooms = useCallback(() => {
    setRooms([])
    setExpandedRoomIds([])
  }, [])

  const admin = useAdminResource({
    apiBaseUrl,
    loadErrorMessage: 'Tube ei õnnestunud laadida.',
    onLoad: handleRoomsLoaded,
    onLogout: clearRooms,
    path: '/api/admin/rooms',
  })
  const { isSaving, saveAdminData } = useAdminSave({
    admin,
    apiBaseUrl,
    fallbackError: 'Tuba ei õnnestunud salvestada.',
  })

  function updateRoom(roomLocalId, key, value) {
    setRooms((current) => current.map((room) => (
      room.localId === roomLocalId ? { ...room, [key]: value } : room
    )))
  }

  function toggleRoomExpanded(roomLocalId) {
    setExpandedRoomIds((current) => (
      current.includes(roomLocalId)
        ? current.filter((id) => id !== roomLocalId)
        : [...current, roomLocalId]
    ))
  }

  function updateRoomStatus(room) {
    const nextRoom = {
      ...room,
      active: !room.active,
    }

    setRooms((current) => current.map((candidate) => (
      candidate.localId === room.localId ? nextRoom : candidate
    )))

    if (room.isNew) {
      return
    }

    saveRoom(nextRoom)
  }

  function updateTier(roomLocalId, tierIndex, key, value) {
    setRooms((current) => current.map((room) => {
      if (room.localId !== roomLocalId) {
        return room
      }

      return {
        ...room,
        tiers: room.tiers.map((tier, index) => (
          index === tierIndex ? { ...tier, [key]: value } : tier
        )),
      }
    }))
  }

  function addRoomImage(roomLocalId, file) {
    if (!file) {
      return
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      admin.setError('Pilt peab olema JPG, PNG või WebP formaadis.')
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      admin.setError('Pilt võib olla kuni 5 MB.')
      return
    }

    const imagePreviewUrl = URL.createObjectURL(file)

    setRooms((current) => current.map((room) => {
      if (room.localId !== roomLocalId) {
        return room
      }

      return {
        ...room,
        images: [
          ...room.images,
          {
            file,
            imagePath: '',
            isNew: true,
            localId: `new-image-${Date.now()}-${file.name}`,
            previewUrl: imagePreviewUrl,
          },
        ],
      }
    }))
    setPhotoActionRoomId(null)
    admin.setError('')
  }

  function openRoomImagePicker(roomLocalId) {
    const input = document.getElementById(`room-image-${roomLocalId}`)

    if (input) {
      input.value = ''
      input.click()
    }

    setPhotoActionRoomId(null)
  }

  function handleRoomImageClick(room, image) {
    setPhotoActionRoomId(`${room.localId}:${image.localId}`)
  }

  async function deleteRoomImage(room, image) {
    setPhotoActionRoomId(null)

    if (image.previewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(image.previewUrl)
    }

    setRooms((current) => current.map((candidate) => (
      candidate.localId === room.localId
        ? {
          ...candidate,
          images: candidate.images.filter((candidateImage) => candidateImage.localId !== image.localId),
        }
        : candidate
    )))

    if (room.isNew || image.isNew) {
      return
    }

    setSavingRoomId(room.localId)
    const result = await saveAdminData({
      method: 'DELETE',
      pathOverride: image.id
        ? `/api/admin/rooms/${room.id}/images/${image.id}`
        : `/api/admin/rooms/${room.id}/image`,
    })

    if (result) {
      setNotice('Toa foto on kustutatud.')
    }

    setSavingRoomId(null)
  }

  function addTier(roomLocalId) {
    setRooms((current) => current.map((room) => {
      if (room.localId !== roomLocalId) {
        return room
      }

      const nextMinGuests = room.tiers.length + 1

      return {
        ...room,
        tiers: [...room.tiers, { minGuests: String(nextMinGuests), price: '0', active: true }],
      }
    }))
  }

  function removeTier(roomLocalId, tierIndex) {
    setRooms((current) => current.map((room) => {
      if (room.localId !== roomLocalId || room.tiers.length <= 1) {
        return room
      }

      return {
        ...room,
        tiers: room.tiers.filter((_tier, index) => index !== tierIndex),
      }
    }))
  }

  function addRoom() {
    if (rooms.some((room) => room.isNew)) {
      return
    }

    const nextSortOrder = rooms.reduce((maxSortOrder, room) => (
      Math.max(maxSortOrder, Number(room.sortOrder) || 0)
    ), 0) + 1

    setNotice('')
    const newRoom = createNewRoom(nextSortOrder)

    setExpandedRoomIds((current) => [...current, newRoom.localId])
    setRooms((current) => [newRoom, ...current])
  }

  function cancelNewRoom(roomLocalId) {
    setRooms((current) => current.filter((room) => room.localId !== roomLocalId))
  }

  async function saveRoom(room) {
    setNotice('')
    setSavingRoomId(room.localId)

    const generatedRoomId = getRoomIdFromName(room)
    const result = await saveAdminData({
      body: room.isNew ? { id: generatedRoomId, ...getRoomPayload(room) } : getRoomPayload(room),
      method: room.isNew ? 'POST' : 'PUT',
      pathOverride: room.isNew ? '/api/admin/rooms' : `/api/admin/rooms/${room.id}`,
      reload: false,
    })

    if (result) {
      const savedRoomId = room.isNew ? result.roomId : room.id

      const pendingImages = room.images.filter((image) => image.file)

      for (const image of pendingImages) {
        const uploadedImagePath = await uploadRoomImage(savedRoomId, image.file)

        if (!uploadedImagePath) {
          setSavingRoomId(null)
          return
        }
      }

      await admin.loadData(admin.credentials)
      setNotice(room.isNew ? 'Tuba on lisatud.' : 'Tuba on salvestatud.')
    }

    setSavingRoomId(null)
  }

  async function uploadRoomImage(roomId, file) {
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/rooms/${roomId}/image`, {
        body: file,
        headers: {
          Authorization: admin.authHeader,
          'Content-Type': file.type,
        },
        method: 'POST',
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || 'Pilti ei õnnestunud üles laadida.')
      }

      return result.imagePath
    } catch (uploadError) {
      admin.setError(uploadError.message)
      return false
    }
  }

  async function deleteExistingRoom() {
    if (!deleteRoom) {
      return
    }

    setNotice('')
    setSavingRoomId(deleteRoom.localId)

    const result = await saveAdminData({
      method: 'DELETE',
      pathOverride: `/api/admin/rooms/${deleteRoom.id}`,
    })

    if (result) {
      setNotice('Tuba on kustutatud.')
      setDeleteRoom(null)
    }

    setSavingRoomId(null)
  }

  if (!admin.isAuthenticated) {
    return (
      <AdminLoginCard
        credentials={admin.credentials}
        error={admin.error}
        isLoading={admin.isLoading}
        onCredentialChange={admin.updateCredential}
        onSubmit={admin.submitLogin}
      />
    )
  }

  return (
    <AdminPageShell
      activePage="rooms"
      subtitle="Muuda tubade nimesid, mahutavust ja hindu"
      title="Toad"
      onLogout={admin.logout}
    >
      <Stack gap={4}>
        <AdminAlert>{admin.error}</AdminAlert>
        <AdminAlert tone="success">{notice}</AdminAlert>

        <Button
          alignSelf="flex-start"
          bg={ui.colors.primary}
          borderRadius={ui.radii.control}
          color="white"
          disabled={rooms.some((room) => room.isNew)}
          onClick={addRoom}
        >
          Lisa tuba
        </Button>

              {rooms.map((room) => (
                <AdminCard key={room.localId}>
                  <AdminCard.Body>
                    <Stack gap={6}>
                      <Grid
                        alignItems="center"
                        as="button"
                        className="plain-clickable"
                        cursor="pointer"
                        gap={4}
                        gridTemplateColumns={{ base: '1fr', md: '1fr auto' }}
                        textAlign="left"
                        type="button"
                        onClick={() => toggleRoomExpanded(room.localId)}
                      >
                        <Box>
                          <Heading as="h2" color={ui.colors.primaryText} fontSize="xl">
                            {room.nameEt || room.id || 'Uus tuba'}
                          </Heading>
                          {room.isNew && (
                            <Text color={ui.colors.mutedText} fontSize="sm">
                              Sisesta toa andmed ja salvesta, et see andmebaasi lisada.
                            </Text>
                          )}
                        </Box>
                        <Stack
                          align={{ base: 'flex-start', md: 'flex-end' }}
                          direction={{ base: 'column', sm: 'row' }}
                          gap={2}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {room.isNew ? (
                            <Button borderRadius={ui.radii.control} variant="outline" onClick={() => cancelNewRoom(room.localId)}>
                              Tühista
                            </Button>
                          ) : room.canDelete ? (
                            <Button
                              aria-label="Kustuta tuba"
                              bg="white"
                              borderColor="#fecdd3"
                              borderRadius={ui.radii.smallControl}
                              color={ui.colors.danger}
                              disabled={savingRoomId === room.localId}
                              h="32px"
                              minW="32px"
                              px={0}
                              size="xs"
                              title="Kustuta tuba"
                              variant="outline"
                              onClick={() => setDeleteRoom(room)}
                            >
                              <TrashIcon />
                            </Button>
                          ) : null}
                          <AdminSwitch
                            active={room.active}
                            ariaLabel="Muuda toa olekut"
                            disabled={savingRoomId === room.localId}
                            onChange={() => updateRoomStatus(room)}
                          />
                        </Stack>
                      </Grid>

                      {expandedRoomIds.includes(room.localId) && (
                        <>
                          <Grid gap={6} gridTemplateColumns={{ base: '1fr', lg: 'minmax(0, 1fr) minmax(260px, 340px)' }}>
                            <Stack gap={8}>
                              <Stack gap={3}>
                                <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                                  Nimed ja kirjeldused
                                </Heading>
                                {room.isNew && (
                                  <Text color={ui.colors.mutedText} fontSize="sm">
                                    ID luuakse automaatselt nime järgi: {getRoomIdFromName(room) || '-'}
                                  </Text>
                                )}
                                <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr 1fr' }}>
                                  <AdminField label="Eestikeelne nimi" required>
                                    <AdminInput
                                      value={room.nameEt}
                                      onChange={(event) => updateRoom(room.localId, 'nameEt', event.target.value)}
                                    />
                                  </AdminField>
                                  <AdminField label="Ingliskeelne nimi" required>
                                    <AdminInput
                                      value={room.nameEn}
                                      onChange={(event) => updateRoom(room.localId, 'nameEn', event.target.value)}
                                    />
                                  </AdminField>
                                </Grid>
                                <Grid gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr 1fr' }}>
                                  <AdminField label="Eestikeelne kirjeldus">
                                    <AdminTextarea
                                      maxLength={255}
                                      rows={3}
                                      value={room.descriptionEt}
                                      onChange={(event) => updateRoom(room.localId, 'descriptionEt', event.target.value)}
                                    />
                                  </AdminField>
                                  <AdminField label="Ingliskeelne kirjeldus">
                                    <AdminTextarea
                                      maxLength={255}
                                      rows={3}
                                      value={room.descriptionEn}
                                      onChange={(event) => updateRoom(room.localId, 'descriptionEn', event.target.value)}
                                    />
                                  </AdminField>
                                </Grid>
                              </Stack>

                              <Grid gap={8} gridTemplateColumns={{ base: '1fr', xl: '1fr 1fr' }}>
                                <Stack gap={3}>
                                  <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                                    Seaded
                                  </Heading>
                                  <Grid
                                    alignItems="end"
                                    gap={{ base: 3, md: 4 }}
                                    gridTemplateColumns={{ base: '78px 70px', md: '94px 88px' }}
                                  >
                                    <AdminField label="Külalisi max" labelWhiteSpace="nowrap" required>
                                      <AdminInput
                                        min="1"
                                        type="number"
                                        value={room.sleeps}
                                        onChange={(event) => updateRoom(room.localId, 'sleeps', event.target.value)}
                                      />
                                    </AdminField>
                                    <AdminField label="Järjekord" labelWhiteSpace="nowrap" required>
                                      <AdminInput
                                        min="0"
                                        type="number"
                                        value={room.sortOrder}
                                        onChange={(event) => updateRoom(room.localId, 'sortOrder', event.target.value)}
                                      />
                                    </AdminField>
                                  </Grid>
                                  <AdminField label="Hinnastamine" labelWhiteSpace="nowrap" maxW="220px">
                                    <AdminSelect
                                      value={room.priceUnit}
                                      onChange={(event) => updateRoom(room.localId, 'priceUnit', event.target.value)}
                                    >
                                      <option value="guest">Külaliste arvu järgi</option>
                                      <option value="room">Kogu tuba</option>
                                    </AdminSelect>
                                  </AdminField>
                                </Stack>

                                <Stack gap={3}>
                                  <Heading as="h3" color={ui.colors.primaryText} fontSize="lg">
                                    Hinnad
                                  </Heading>
                                  {room.priceUnit === 'room' ? (
                                    <AdminField label="Toa hind / öö" maxW="220px" required>
                                      <AdminInput
                                        min="0"
                                        step="0.01"
                                        type="number"
                                        value={room.tiers[0]?.price ?? '0'}
                                        onChange={(event) => updateTier(room.localId, 0, 'price', event.target.value)}
                                      />
                                    </AdminField>
                                  ) : (
                                    <Stack gap={3}>
                                      {room.tiers.map((tier, tierIndex) => (
                                        <Grid
                                          alignItems="end"
                                          gap={3}
                                          gridTemplateColumns={{ base: 'minmax(132px, 1fr) minmax(96px, 1fr) 40px', md: '150px 120px 40px' }}
                                          key={`${room.localId}-${tierIndex}`}
                                        >
                                          <AdminField label="Alates külalistest" labelWhiteSpace="nowrap" required>
                                            <AdminInput
                                              min="1"
                                              type="number"
                                              value={tier.minGuests}
                                              onChange={(event) => updateTier(room.localId, tierIndex, 'minGuests', event.target.value)}
                                            />
                                          </AdminField>
                                          <AdminField label="Hind / öö" labelWhiteSpace="nowrap" required>
                                            <AdminInput
                                              min="0"
                                              step="0.01"
                                              type="number"
                                              value={tier.price}
                                              onChange={(event) => updateTier(room.localId, tierIndex, 'price', event.target.value)}
                                            />
                                          </AdminField>
                                          <Button
                                            aria-label="Eemalda hinnatase"
                                            alignSelf="end"
                                            bg="white"
                                            borderColor="#fecdd3"
                                            borderRadius={ui.radii.smallControl}
                                            color={ui.colors.danger}
                                            disabled={room.tiers.length <= 1}
                                            h="40px"
                                            minW="40px"
                                            px={0}
                                            title="Eemalda hinnatase"
                                            variant="outline"
                                            w="40px"
                                            onClick={() => removeTier(room.localId, tierIndex)}
                                          >
                                            <TrashIcon />
                                          </Button>
                                        </Grid>
                                      ))}
                                      <Button
                                        alignSelf="flex-start"
                                        borderRadius={ui.radii.control}
                                        variant="outline"
                                        onClick={() => addTier(room.localId)}
                                      >
                                        Lisa hinnatase
                                      </Button>
                                    </Stack>
                                  )}
                                </Stack>
                              </Grid>

                              <Button
                                alignSelf="flex-start"
                                bg={ui.colors.primary}
                                borderRadius={ui.radii.control}
                                color="white"
                                loading={savingRoomId === room.localId || isSaving}
                                onClick={() => saveRoom(room)}
                              >
                                {room.isNew ? 'Lisa tuba' : 'Salvesta tuba'}
                              </Button>
                            </Stack>

                            <Stack gap={2}>
                              <Text color={ui.colors.primaryText} fontSize="sm" fontWeight="700">
                                Toa fotod
                              </Text>
                              <Grid gap={2} gridTemplateColumns="repeat(2, minmax(0, 1fr))">
                                {room.images.map((image) => (
                                  <Box key={image.localId} position="relative">
                                    <Box
                                      aria-label="Muuda toa fotot"
                                      as="button"
                                      bg={ui.colors.primaryLight}
                                      bgImage={`url(${image.previewUrl})`}
                                      bgPosition="center"
                                      bgSize="cover"
                                      border={`1px solid ${ui.colors.border}`}
                                      borderRadius={ui.radii.card}
                                      cursor="pointer"
                                      h="120px"
                                      type="button"
                                      w="100%"
                                      onClick={() => handleRoomImageClick(room, image)}
                                    />
                                    {photoActionRoomId === `${room.localId}:${image.localId}` && (
                                      <>
                                        <Box
                                          inset={0}
                                          position="fixed"
                                          zIndex={1}
                                          onClick={() => setPhotoActionRoomId(null)}
                                        />
                                        <Stack
                                          bg="white"
                                          border={`1px solid ${ui.colors.border}`}
                                          borderRadius={ui.radii.card}
                                          boxShadow="0 14px 30px rgba(16, 42, 51, 0.14)"
                                          gap={2}
                                          p={2}
                                          position="absolute"
                                          right={1}
                                          top={1}
                                          zIndex={2}
                                          onClick={(event) => event.stopPropagation()}
                                        >
                                          <Button
                                            bg="white"
                                            borderColor="#fecdd3"
                                            borderRadius={ui.radii.smallControl}
                                            color={ui.colors.danger}
                                            size="xs"
                                            variant="outline"
                                            onClick={() => deleteRoomImage(room, image)}
                                          >
                                            Kustuta
                                          </Button>
                                        </Stack>
                                      </>
                                    )}
                                  </Box>
                                ))}
                                <Box
                                  alignItems="center"
                                  aria-label="Lisa toa foto"
                                  as="button"
                                  bg={ui.colors.primaryLight}
                                  border={`1px dashed ${ui.colors.primary}`}
                                  borderRadius={ui.radii.card}
                                  color={ui.colors.primaryText}
                                  display="flex"
                                  fontSize="sm"
                                  fontWeight="800"
                                  h="120px"
                                  justifyContent="center"
                                  type="button"
                                  onClick={() => openRoomImagePicker(room.localId)}
                                >
                                  Lisa foto
                                </Box>
                              </Grid>
                              <AdminInput
                                id={`room-image-${room.localId}`}
                                accept="image/jpeg,image/png,image/webp"
                                display="none"
                                type="file"
                                onChange={(event) => addRoomImage(room.localId, event.target.files?.[0])}
                              />
                              <Text color={ui.colors.mutedText} fontSize="xs">
                                JPG, PNG või WebP. Kuni 5 MB.
                              </Text>
                            </Stack>
                          </Grid>
                        </>
                      )}
                    </Stack>
                  </AdminCard.Body>
                </AdminCard>
              ))}
      </Stack>
      {deleteRoom && (
        <Box
          alignItems="center"
          bg="rgba(16, 42, 51, 0.35)"
          display="flex"
          inset={0}
          justifyContent="center"
          p={4}
          position="fixed"
          zIndex={40}
          onClick={() => setDeleteRoom(null)}
        >
          <AdminCard maxW="460px" w="100%" onClick={(event) => event.stopPropagation()}>
            <AdminCard.Body>
              <Stack gap={4}>
                <Box>
                  <Heading color={ui.colors.primaryText} fontSize="xl">
                    Kustuta tuba?
                  </Heading>
                  <Text color={ui.colors.mutedText}>
                    Tuba "{deleteRoom.nameEt || deleteRoom.id}" kustutatakse ainult siis, kui sellega pole seotud broneeringuid.
                  </Text>
                </Box>
                <Grid gap={3} gridTemplateColumns={{ base: '1fr', sm: '1fr 1fr' }}>
                  <Button borderRadius={ui.radii.control} variant="outline" onClick={() => setDeleteRoom(null)}>
                    Loobu
                  </Button>
                  <Button
                    bg={ui.colors.danger}
                    borderRadius={ui.radii.control}
                    color="white"
                    loading={savingRoomId === deleteRoom.localId || isSaving}
                    onClick={deleteExistingRoom}
                  >
                    Kustuta
                  </Button>
                </Grid>
              </Stack>
            </AdminCard.Body>
          </AdminCard>
        </Box>
      )}
    </AdminPageShell>
  )
}
