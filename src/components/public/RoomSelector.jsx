import {
  Badge,
  Box,
  Card,
  Field,
  Flex,
  Heading,
  Input,
  Separator,
  Stack,
  Text,
} from '@chakra-ui/react'
import { useEffect, useState } from 'react'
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
  const [roomGuestInputs, setRoomGuestInputs] = useState({})

  useEffect(() => {
    setRoomGuestInputs(
      Object.fromEntries(
        Object.entries(roomGuestAllocations).map(([roomId, guests]) => [roomId, String(guests)]),
      ),
    )
  }, [roomGuestAllocations])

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
                    aria-label={roomName}
                    alignSelf="stretch"
                    aspectRatio={{ base: '3 / 2', sm: 'auto' }}
                    bgImage={`url(${room.image})`}
                    bgPosition="center"
                    bgSize="cover"
                    minH={{ sm: '126px' }}
                    opacity={available ? 1 : 0.58}
                    flexShrink={0}
                    role="img"
                    w={{ base: '100%', sm: '150px', md: '170px' }}
                  />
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
    </>
  )
}
