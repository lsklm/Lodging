import {
  Badge,
  Box,
  Button,
  Card,
  Field,
  Flex,
  Heading,
  Input,
  Separator,
  Stack,
  Text,
} from '@chakra-ui/react'
import { useEffect, useRef, useState } from 'react'
import { ui } from '../../styles/ui'
import { getRoomNightPrice, isRoomAvailable } from '../../utils/booking'
import { Eyebrow } from '../shared/Eyebrow'
import { MobileNumberStepper } from '../shared/MobileNumberStepper'

export function RoomSelector({
  booking,
  copy,
  maxSelectableRooms,
  roomAvailability,
  roomGuestAllocations,
  rooms,
  language,
  onRoomGuestChange,
  onRoomToggle,
}) {
  const [previewRoom, setPreviewRoom] = useState(null)
  const [roomGuestInputs, setRoomGuestInputs] = useState({})
  const previewDialogRef = useRef(null)
  const previewTouchStart = useRef(null)

  useEffect(() => {
    setRoomGuestInputs(
      Object.fromEntries(
        Object.entries(roomGuestAllocations).map(([roomId, guests]) => [roomId, String(guests)]),
      ),
    )
  }, [roomGuestAllocations])

  useEffect(() => {
    if (!previewRoom) {
      return undefined
    }

    previewDialogRef.current?.focus()

    function handlePreviewKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setPreviewRoom(null)
        return
      }

      if (previewRoom.images.length < 2) {
        return
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        showPreviousPreviewImage()
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault()
        showNextPreviewImage()
      }
    }

    window.addEventListener('keydown', handlePreviewKeyDown)

    return () => {
      window.removeEventListener('keydown', handlePreviewKeyDown)
    }
  }, [previewRoom])

  function getPriceGuestText(guests) {
    if (guests === 1) {
      return copy.rooms.priceForGuests.one
    }

    return copy.rooms.priceForGuests.other.replace('{guests}', guests)
  }

  function getPriceUnitText(room, guests) {
    if (room.priceUnit === 'room') {
      return copy.rooms.priceForRoom
    }

    return getPriceGuestText(guests)
  }

  function selectRoomWithKeyboard(event, roomId, canAddRoom) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (canAddRoom) {
        onRoomToggle(roomId)
      }
    }
  }

  function showPreviousPreviewImage() {
    setPreviewRoom((current) => {
      if (!current) {
        return current
      }

      return {
        ...current,
        index: current.index === 0 ? current.images.length - 1 : current.index - 1,
      }
    })
  }

  function showNextPreviewImage() {
    setPreviewRoom((current) => {
      if (!current) {
        return current
      }

      return {
        ...current,
        index: current.index === current.images.length - 1 ? 0 : current.index + 1,
      }
    })
  }

  function handlePreviewTouchStart(event) {
    const touch = event.touches[0]
    previewTouchStart.current = {
      x: touch.clientX,
      y: touch.clientY,
    }
  }

  function handlePreviewTouchEnd(event) {
    if (!previewTouchStart.current || !previewRoom || previewRoom.images.length < 2) {
      previewTouchStart.current = null
      return
    }

    const touch = event.changedTouches[0]
    const deltaX = touch.clientX - previewTouchStart.current.x
    const deltaY = touch.clientY - previewTouchStart.current.y

    previewTouchStart.current = null

    if (Math.abs(deltaX) < 45 || Math.abs(deltaX) < Math.abs(deltaY)) {
      return
    }

    if (deltaX > 0) {
      showPreviousPreviewImage()
    } else {
      showNextPreviewImage()
    }
  }

  return (
    <>
      <Stack gap={1} mb={4} id="rooms">
        <Eyebrow>{copy.rooms.eyebrow}</Eyebrow>
        <Heading as="h2" color={ui.colors.primaryText} fontSize="3xl">
          {copy.rooms.title}
        </Heading>
      </Stack>

      <Stack gap={4}>
        {rooms.map((room) => {
          const available = isRoomAvailable(room.id, booking.checkIn, booking.checkOut)
            && roomAvailability[room.id] !== false
          const selected = booking.roomIds.includes(room.id)
          const selectedAndAvailable = selected && available
          const canAddRoom = selected || (available && booking.roomIds.length < maxSelectableRooms)
          const roomCopy = copy.rooms.items[room.id]
          const roomName = (language === 'en' ? room.nameEn : room.nameEt) ?? roomCopy.name
          const roomDescription = (language === 'en' ? room.descriptionEn : room.descriptionEt)
            ?? roomCopy.description
          const roomGuests = selected
            ? Math.max(roomGuestAllocations[room.id] ?? 0, 1)
            : Math.min(booking.guests, room.sleeps)
          const roomGuestInput = roomGuestInputs[room.id] ?? String(roomGuests)
          const nightPrice = getRoomNightPrice(room, roomGuests)

          return (
            <Card.Root
              as="article"
              bg={selectedAndAvailable ? ui.colors.selectedBg : 'white'}
              borderColor={selectedAndAvailable ? ui.colors.primary : ui.colors.border}
              borderRadius={ui.radii.card}
              boxShadow={selectedAndAvailable ? '0 12px 30px rgba(18, 74, 86, 0.1)' : 'none'}
              cursor={canAddRoom ? 'pointer' : 'not-allowed'}
              key={room.id}
              minH="126px"
              overflow="hidden"
              aria-disabled={!canAddRoom}
              role="button"
              tabIndex={0}
              textAlign="left"
              userSelect="text"
              onClick={() => {
                if (canAddRoom) {
                  onRoomToggle(room.id)
                }
              }}
              onKeyDown={(event) => selectRoomWithKeyboard(event, room.id, canAddRoom)}
            >
              <Card.Body p={0}>
                <Flex align="stretch" direction={{ base: 'column', sm: 'row' }}>
                  <Box
                    aria-label={room.image ? `${roomName} foto` : roomName}
                    alignSelf="stretch"
                    as={room.image ? 'button' : 'div'}
                    aspectRatio={{ base: '3 / 2', sm: 'auto' }}
                    bg={room.image ? undefined : ui.colors.primaryLight}
                    bgImage={room.image ? `url(${room.image})` : undefined}
                    bgPosition="center"
                    bgSize="cover"
                    className={room.image ? 'flush-image-button' : undefined}
                    cursor={room.image ? 'zoom-in' : undefined}
                    flexShrink={0}
                    minH={{ sm: '126px' }}
                    opacity={available ? 1 : 0.58}
                    position="relative"
                    role={room.image ? undefined : 'img'}
                    type={room.image ? 'button' : undefined}
                    w={{ base: '100%', sm: '150px', md: '170px' }}
                    onClick={room.image ? (event) => {
                      event.stopPropagation()
                      setPreviewRoom({
                        images: room.images?.length ? room.images : [room.image],
                        index: 0,
                        name: roomName,
                      })
                    } : undefined}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    {room.images?.length > 1 && (
                      <Flex
                        bg="rgba(16, 42, 51, 0.28)"
                        borderRadius={ui.radii.pill}
                        bottom={2}
                        gap={1}
                        left="50%"
                        px={2}
                        py={1}
                        position="absolute"
                        transform="translateX(-50%)"
                      >
                        {room.images.map((image) => (
                          <Box
                            bg="white"
                            borderRadius={ui.radii.pill}
                            boxShadow="0 1px 4px rgba(16, 42, 51, 0.25)"
                            h="6px"
                            key={image}
                            opacity={image === room.image ? 1 : 0.62}
                            w="6px"
                          />
                        ))}
                      </Flex>
                    )}
                  </Box>
                  <Box flex="1">
                    <Flex
                      align="stretch"
                      direction={{ base: 'column', md: 'row' }}
                      justify="space-between"
                    >
                      <Stack flex="1" gap={2} p={5} w="100%">
                        <Flex align="center" gap="15px" wrap="wrap">
                          <Heading as="h3" color={ui.colors.text} fontSize="xl">
                            {roomName}
                          </Heading>
                          <Badge
                            bg={selectedAndAvailable ? ui.colors.primary : undefined}
                            color={selectedAndAvailable ? 'white' : undefined}
                            colorPalette={available ? 'teal' : 'red'}
                            opacity={1}
                            variant={selectedAndAvailable ? 'solid' : 'subtle'}
                          >
                            {!available
                              ? copy.rooms.unavailable
                              : selected
                                ? copy.rooms.selected
                                : copy.rooms.available}
                          </Badge>
                        </Flex>
                        <Text color={ui.colors.mutedText} opacity={available ? 1 : 0.58}>
                          {roomDescription}
                        </Text>
                      </Stack>
                      <Stack
                        align={{ base: 'flex-start', md: 'flex-end' }}
                        color="#4a6570"
                        gap={1}
                        minW="135px"
                        opacity={available ? 1 : 0.58}
                        pb={5}
                        pl={5}
                        pr={5}
                        pt={{ base: 0, md: 5 }}
                      >
                        <Text whiteSpace="nowrap">
                          {copy.rooms.maxGuests.replace('{guests}', room.sleeps)}
                        </Text>
                        <Text fontWeight="900" whiteSpace="nowrap">
                          {nightPrice} {copy.rooms.perNight}
                        </Text>
                        <Text fontSize="sm">
                          {getPriceUnitText(room, roomGuests)}
                        </Text>
                      </Stack>
                    </Flex>
                    {selectedAndAvailable && (
                      <>
                        <Separator borderColor={ui.colors.border} />
                        <Box px={5} py={4}>
                          <Field.Root
                            alignItems="center"
                            display="grid"
                            gap="10px"
                            gridTemplateColumns={{ base: 'minmax(0, 1fr) auto', md: 'auto auto' }}
                            justifyContent="start"
                            w="100%"
                          >
                            <Field.Label textAlign="left">{copy.rooms.guestsInRoom}</Field.Label>
                            <Flex align="center" gap={2}>
                              <Input
                                bg={ui.colors.inputBg}
                                borderRadius={ui.radii.control}
                                max={Math.min(room.sleeps, booking.guests)}
                                min="1"
                                type="number"
                                value={roomGuestInput}
                                w={ui.sizes.numberInput}
                                onBlur={() => {
                                  setRoomGuestInputs((current) => ({
                                    ...current,
                                    [room.id]: String(roomGuests),
                                  }))
                                }}
                                onClick={(event) => event.stopPropagation()}
                                onChange={(event) => {
                                  const nextValue = event.target.value
                                  setRoomGuestInputs((current) => ({
                                    ...current,
                                    [room.id]: nextValue,
                                  }))

                                  if (nextValue !== '') {
                                    onRoomGuestChange(room.id, Number(nextValue))
                                  }
                                }}
                                onKeyDown={(event) => event.stopPropagation()}
                              />
                              <MobileNumberStepper
                                max={Math.min(room.sleeps, booking.guests)}
                                value={roomGuests}
                                onChange={(value) => onRoomGuestChange(room.id, value)}
                              />
                            </Flex>
                          </Field.Root>
                        </Box>
                      </>
                    )}
                  </Box>
                </Flex>
              </Card.Body>
            </Card.Root>
          )
        })}
      </Stack>
      {previewRoom && (
        <Box
          alignItems="center"
          bg="rgba(16, 42, 51, 0.78)"
          display="flex"
          inset={0}
          justifyContent="center"
          p={{ base: 3, md: 6 }}
          position="fixed"
          zIndex={50}
          onClick={() => setPreviewRoom(null)}
        >
          <Box
            ref={previewDialogRef}
            maxH="92vh"
            maxW="1100px"
            onClick={(event) => event.stopPropagation()}
            onTouchEnd={handlePreviewTouchEnd}
            onTouchStart={handlePreviewTouchStart}
            position="relative"
            tabIndex={-1}
            w="100%"
            _focus={{ outline: 'none' }}
            _focusVisible={{ outline: 'none' }}
          >
            <Box
              display="block"
              maxW="100%"
              mx="auto"
              position="relative"
              w="fit-content"
            >
              <Box
                alt={previewRoom.name}
                as="img"
                borderRadius={ui.radii.card}
                display="block"
                maxH="82vh"
                maxW="100%"
                objectFit="contain"
                src={previewRoom.images[previewRoom.index]}
                w="auto"
              />
              <Button
                aria-label="Sulge fotovaade"
                bg="white"
                borderRadius={ui.radii.pill}
                color={ui.colors.primaryText}
                minW="40px"
                opacity={0.82}
                position="absolute"
                right={{ base: 2, md: 3 }}
                top={{ base: 2, md: 3 }}
                zIndex={1}
                _hover={{ opacity: 1 }}
                onClick={() => setPreviewRoom(null)}
              >
                ×
              </Button>
              {previewRoom.images.length > 1 && (
                <>
                  <Button
                    aria-label="Eelmine foto"
                    bg="white"
                    borderRadius={ui.radii.pill}
                    className="lightbox-arrow-button"
                    color={ui.colors.primaryText}
                    left={3}
                    minW="42px"
                    opacity={0.58}
                    position="absolute"
                    top="50%"
                    transform="translateY(-50%)"
                    _active={{ transform: 'translateY(-50%)' }}
                    _hover={{
                      boxShadow: 'none',
                      filter: 'none',
                      opacity: 0.92,
                      transform: 'translateY(-50%)',
                    }}
                    onClick={showPreviousPreviewImage}
                  >
                    ‹
                  </Button>
                  <Button
                    aria-label="Järgmine foto"
                    bg="white"
                    borderRadius={ui.radii.pill}
                    className="lightbox-arrow-button"
                    color={ui.colors.primaryText}
                    minW="42px"
                    opacity={0.58}
                    position="absolute"
                    right={3}
                    top="50%"
                    transform="translateY(-50%)"
                    _active={{ transform: 'translateY(-50%)' }}
                    _hover={{
                      boxShadow: 'none',
                      filter: 'none',
                      opacity: 0.92,
                      transform: 'translateY(-50%)',
                    }}
                    onClick={showNextPreviewImage}
                  >
                    ›
                  </Button>
                  <Flex
                    bg="rgba(16, 42, 51, 0.28)"
                    borderRadius={ui.radii.pill}
                    bottom={3}
                    gap={1}
                    left="50%"
                    px={2}
                    py={1}
                    position="absolute"
                    transform="translateX(-50%)"
                  >
                    {previewRoom.images.map((image, imageIndex) => (
                      <Box
                        bg="white"
                        borderRadius={ui.radii.pill}
                        boxShadow="0 1px 4px rgba(16, 42, 51, 0.25)"
                        h="7px"
                        key={image}
                        opacity={imageIndex === previewRoom.index ? 1 : 0.46}
                        w="7px"
                      />
                    ))}
                  </Flex>
                </>
              )}
            </Box>
            <Text color="white" fontWeight="800" mt={3} textAlign="center">
              {previewRoom.name}
              {previewRoom.images.length > 1 ? ` (${previewRoom.index + 1}/${previewRoom.images.length})` : ''}
            </Text>
          </Box>
        </Box>
      )}
    </>
  )
}
