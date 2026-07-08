import { Box, Button, Flex, Grid, Heading, Stack, Text, useBreakpointValue } from '@chakra-ui/react'
import { useEffect, useMemo, useState } from 'react'
import { addDays, formatDisplayDate, getTodayDate } from '../../utils/booking'

const roomColors = ['#065f46', '#84cc16', '#b45309', '#7c3aed']
const weekdayLabels = {
  en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
  et: ['E', 'T', 'K', 'N', 'R', 'L', 'P'],
}

function addMonths(dateValue, months) {
  const date = new Date(`${dateValue}T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + months)
  date.setUTCDate(1)

  return date.toISOString().slice(0, 10)
}

function getMonthStart(dateValue) {
  const date = new Date(`${dateValue}T00:00:00Z`)
  date.setUTCDate(1)

  return date.toISOString().slice(0, 10)
}

function getCalendarDays(monthStart) {
  const monthDate = new Date(`${monthStart}T00:00:00Z`)
  const gridStart = new Date(monthDate)
  const weekday = gridStart.getUTCDay() || 7

  gridStart.setUTCDate(gridStart.getUTCDate() - weekday + 1)

  return Array.from({ length: 42 }, (_item, index) => {
    const date = new Date(gridStart)
    date.setUTCDate(gridStart.getUTCDate() + index)

    return {
      date: date.toISOString().slice(0, 10),
      inMonth: date.getUTCMonth() === monthDate.getUTCMonth(),
    }
  })
}

function getRoomName(room, language) {
  return language === 'en' ? room.nameEn : room.nameEt
}

function getLegendRoomLabel(room, language) {
  const roomName = getRoomName(room, language)

  return language === 'en' ? `${roomName} occupied` : `${roomName} hõivatud`
}

function getMonthLabel(monthStart, language) {
  return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'et-EE', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${monthStart}T00:00:00Z`))
}

function isDateInRange(date, range) {
  return date >= range.startDate && date < range.endDate
}

function getDateSelectionState(date, selectedRange) {
  if (!selectedRange?.checkIn || !selectedRange?.checkOut) {
    return 'none'
  }

  if (date === selectedRange.checkIn) {
    return 'start'
  }

  if (date === selectedRange.checkOut) {
    return 'end'
  }

  return date > selectedRange.checkIn && date < selectedRange.checkOut ? 'inside' : 'none'
}

function getDayBackground({ occupiedRooms, selectionState }) {
  if (selectionState === 'start' || selectionState === 'end') {
    return '#0f766e'
  }

  if (selectionState === 'inside') {
    return '#d9f0ee'
  }

  return occupiedRooms.length > 0 ? '#fff7ed' : '#f8fcfc'
}

function getDayColor({ day, selectionState }) {
  if (selectionState === 'start' || selectionState === 'end') {
    return 'white'
  }

  return day.inMonth ? '#102a33' : '#9db0b7'
}

function getRangeLabel(range, room, language) {
  if (range.type === 'block') {
    return language === 'en'
      ? `Unavailable period - ${getRoomName(room, language)}`
      : `Kinnipanek - ${getRoomName(room, language)}`
  }

  const customerName = range.customerName || (language === 'en' ? 'No name' : 'Nimi puudub')

  return `#${range.bookingId} - ${customerName} - ${getRoomName(room, language)}`
}

export function AvailabilityCalendarModal({
  adminMode = false,
  adminDatePickerOnly = false,
  apiBaseUrl,
  booking,
  copy,
  language,
  onClose,
  onAdminDateSelect,
  onDateSelect,
  isSelectingRangeEnd = false,
  rooms,
  selectedRange,
}) {
  const [monthStart, setMonthStart] = useState(getMonthStart(booking.checkIn))
  const [ranges, setRanges] = useState([])
  const [calendarRooms, setCalendarRooms] = useState([])
  const [selectedDay, setSelectedDay] = useState(null)
  const [hoverDate, setHoverDate] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const minSelectableDate = !adminMode && onDateSelect ? getTodayDate() : ''
  const visibleMonthCount = useBreakpointValue({ base: 1, md: 3 }) ?? 1
  const effectiveRooms = rooms.length > 0 ? rooms : calendarRooms
  const visibleMonths = useMemo(() => (
    Array.from({ length: visibleMonthCount }, (_item, monthOffset) => (
      addMonths(monthStart, monthOffset)
    ))
  ), [monthStart, visibleMonthCount])
  const roomsById = useMemo(() => (
    Object.fromEntries(effectiveRooms.map((room, index) => [
      room.id,
      {
        ...room,
        color: roomColors[index % roomColors.length],
      },
    ]))
  ), [effectiveRooms])
  const previewRange = useMemo(() => {
    if (!adminMode && onDateSelect && !isSelectingRangeEnd) {
      return selectedRange
    }

    if (
      !(onDateSelect || onAdminDateSelect)
      || !isSelectingRangeEnd
      || !selectedRange?.checkIn
      || !hoverDate
      || hoverDate <= selectedRange.checkIn
    ) {
      return selectedRange
    }

    return {
      checkIn: selectedRange.checkIn,
      checkOut: hoverDate,
    }
  }, [adminMode, hoverDate, isSelectingRangeEnd, onAdminDateSelect, onDateSelect, selectedRange])

  function openNewBooking(date) {
    window.location.href = `/admin/new-booking?checkIn=${date}&checkOut=${addDays(date, 1)}`
  }

  function handleAdminDayClick(day, occupiedRanges) {
    if (!adminMode || !day.inMonth) {
      return
    }

    const bookingRanges = occupiedRanges.filter((range) => range.bookingId)
    const occupiedRoomIds = new Set(occupiedRanges.map((range) => range.roomId))
    const hasFreeRooms = occupiedRoomIds.size < effectiveRooms.length

    if (onAdminDateSelect && adminDatePickerOnly) {
      onAdminDateSelect(day.date)
      return
    }

    if (onAdminDateSelect && isSelectingRangeEnd) {
      onAdminDateSelect(day.date)
      return
    }

    if (occupiedRanges.length === 0) {
      if (onAdminDateSelect) {
        onAdminDateSelect(day.date)
        return
      }

      openNewBooking(day.date)
      return
    }

    if (!onAdminDateSelect && bookingRanges.length === 1 && occupiedRanges.length === 1) {
      window.location.href = `/admin/bookings/${bookingRanges[0].bookingId}/edit`
      return
    }

    setSelectedDay({
      canCreateBooking: hasFreeRooms,
      date: day.date,
      ranges: occupiedRanges,
    })
  }

  useEffect(() => {
    let cancelled = false
    const start = visibleMonths[0]
    const end = addMonths(start, visibleMonths.length)

    async function loadCalendar() {
      setIsLoading(true)
      setError('')

      try {
        const searchParams = new URLSearchParams({ end, start })
        const response = await fetch(`${apiBaseUrl}/api/calendar?${searchParams}`)
        const result = await response.json().catch(() => ({}))

        if (!response.ok) {
          throw new Error(result.error || 'Kalendrit ei õnnestunud laadida.')
        }

        if (!cancelled) {
          setRanges(result.ranges ?? [])
          setCalendarRooms(result.rooms ?? [])
        }
      } catch (loadError) {
        if (!cancelled) {
          setRanges([])
          setCalendarRooms([])
          setError(loadError.message)
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    loadCalendar()

    return () => {
      cancelled = true
    }
  }, [apiBaseUrl, visibleMonths])

  return (
    <Box
      alignItems="center"
      bg="rgba(16, 42, 51, 0.35)"
      display="flex"
      inset={0}
      justifyContent="center"
      p={4}
      position="fixed"
      zIndex={30}
      onClick={onClose}
    >
      <Box
        aria-modal="true"
        bg="white"
        border="1px solid #dbeeee"
        borderRadius="2xl"
        maxH="90vh"
        maxW="1040px"
        overflow="auto"
        p={{ base: 4, md: 6 }}
        role="dialog"
        w="100%"
        onClick={(event) => event.stopPropagation()}
      >
        <Stack gap={5}>
          <Grid alignItems="center" gap={4} gridTemplateColumns={{ base: '1fr', md: '1fr auto' }}>
            <Box>
              <Heading color="#0b3d4a" fontSize="2xl">
                {copy.calendar?.title ?? 'Saadavuse kalender'}
              </Heading>
              <Text color="#5d737b">
                {formatDisplayDate(visibleMonths[0])} - {formatDisplayDate(addDays(addMonths(visibleMonths[0], visibleMonths.length), -1))}
              </Text>
            </Box>
            <Stack direction="row" gap={2}>
              <Button borderRadius="xl" variant="outline" onClick={() => setMonthStart(addMonths(monthStart, -1))}>
                {copy.calendar?.previous ?? 'Eelmine'}
              </Button>
              <Button borderRadius="xl" variant="outline" onClick={() => setMonthStart(addMonths(monthStart, 1))}>
                {copy.calendar?.next ?? 'Järgmine'}
              </Button>
              <Button bg="#0f766e" borderRadius="xl" color="white" onClick={onClose}>
                {copy.calendar?.close ?? 'Sulge'}
              </Button>
            </Stack>
          </Grid>

          <Flex align="center" columnGap={4} rowGap={2} wrap="wrap">
            <Stack align="center" direction="row" flexShrink={0} gap={2}>
              <Box bg="#f8fcfc" border="1px solid #dbeeee" borderRadius="full" h="10px" w="10px" />
              <Text color="#4a6570" fontSize="sm" whiteSpace="nowrap">
                {copy.calendar?.free ?? 'Vaba'}
              </Text>
            </Stack>
            {effectiveRooms.map((room, index) => (
              <Stack align="center" direction="row" flexShrink={0} gap={2} key={room.id}>
                <Box bg={roomColors[index % roomColors.length]} borderRadius="full" h="10px" w="10px" />
                <Text color="#4a6570" fontSize="sm" whiteSpace="nowrap">
                  {getLegendRoomLabel(room, language)}
                </Text>
              </Stack>
            ))}
          </Flex>

          {error && (
            <Box bg="#fff1f2" borderRadius="2xl" color="#9f1239" p={3}>
              <Text fontSize="sm">{error}</Text>
            </Box>
          )}

          <Grid gap={5} gridTemplateColumns={{ base: '1fr', md: 'repeat(3, 1fr)' }}>
            {visibleMonths.map((month) => (
              <MonthCalendar
                key={month}
                isLoading={isLoading}
                adminMode={adminMode}
                adminDatePickerOnly={adminDatePickerOnly}
                language={language}
                minSelectableDate={minSelectableDate}
                monthStart={month}
                canHoverDates={Boolean((!adminMode && onDateSelect) || (adminMode && onAdminDateSelect))}
                onDateSelect={onDateSelect}
                ranges={ranges}
                roomsById={roomsById}
                selectedRange={previewRange}
                hoverDate={!adminMode && !isSelectingRangeEnd ? hoverDate : ''}
                onAdminDayClick={handleAdminDayClick}
                onDateHover={setHoverDate}
              />
            ))}
          </Grid>
        </Stack>
        {selectedDay && (
          <Box
            alignItems="center"
            bg="rgba(16, 42, 51, 0.25)"
            display="flex"
            inset={0}
            justifyContent="center"
            p={4}
            position="fixed"
            zIndex={31}
            onClick={() => setSelectedDay(null)}
          >
            <Box
              bg="white"
              border="1px solid #dbeeee"
              borderRadius="2xl"
              maxW="520px"
              p={5}
              w="100%"
              onClick={(event) => event.stopPropagation()}
            >
              <Stack gap={4}>
                <Box>
                  <Heading color="#0b3d4a" fontSize="xl">
                    {formatDisplayDate(selectedDay.date)}
                  </Heading>
                  <Text color="#5d737b" fontSize="sm">
                    Vali tegevus
                  </Text>
                </Box>

                <Stack gap={3}>
                  {selectedDay.ranges.map((range) => {
                    const room = roomsById[range.roomId]

                    if (!room) {
                      return null
                    }

                    return (
                      <Grid
                        alignItems="center"
                        gap={3}
                        gridTemplateColumns={{ base: '1fr', sm: '1fr auto' }}
                        key={`${range.type}-${range.bookingId ?? range.blockId}-${range.roomId}`}
                      >
                        <Box>
                          <Text color="#0b3d4a" fontWeight="800">
                            {getRangeLabel(range, room, language)}
                          </Text>
                          <Text color="#5d737b" fontSize="sm">
                            {formatDisplayDate(range.startDate)} - {formatDisplayDate(range.endDate)}
                            {range.reason ? `, ${range.reason}` : ''}
                          </Text>
                        </Box>
                        {range.bookingId ? (
                          <Button
                            bg="#0f766e"
                            borderRadius="xl"
                            color="white"
                            asChild
                          >
                            <a href={`/admin/bookings/${range.bookingId}/edit`}>Muuda</a>
                          </Button>
                        ) : (
                          <Button
                            bg="#d9f0ee"
                            border="1px solid #8fcfca"
                            borderRadius="xl"
                            color="#0b3d4a"
                            asChild
                          >
                            <a href="/admin/blocks">Vaata</a>
                          </Button>
                        )}
                      </Grid>
                    )
                  })}
                </Stack>

                <Stack direction={{ base: 'column', sm: 'row' }} gap={3} justify="space-between">
                  {selectedDay.canCreateBooking && (
                    <Button
                      bg="#0f766e"
                      borderRadius="xl"
                      color="white"
                      onClick={() => {
                        if (onAdminDateSelect) {
                          onAdminDateSelect(selectedDay.date)
                          setSelectedDay(null)
                          return
                        }

                        openNewBooking(selectedDay.date)
                      }}
                    >
                      Lisa broneering
                    </Button>
                  )}
                  <Button borderRadius="xl" variant="outline" onClick={() => setSelectedDay(null)}>
                    Sulge
                  </Button>
                </Stack>
              </Stack>
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  )
}

function MonthCalendar({
  adminMode,
  adminDatePickerOnly,
  canHoverDates,
  isLoading,
  language,
  minSelectableDate,
  monthStart,
  onAdminDayClick,
  onDateSelect,
  onDateHover,
  hoverDate,
  ranges,
  roomsById,
  selectedRange,
}) {
  const days = getCalendarDays(monthStart)

  return (
    <Stack gap={3}>
      <Heading as="h3" color="#0b3d4a" fontSize="lg" textTransform="capitalize">
        {getMonthLabel(monthStart, language)}
      </Heading>
      <Grid
        gap={1}
        gridTemplateColumns="repeat(7, minmax(0, 1fr))"
        onMouseLeave={canHoverDates ? () => onDateHover('') : undefined}
      >
        {(weekdayLabels[language] ?? weekdayLabels.et).map((weekday) => (
          <Text color="#5d737b" fontSize="xs" fontWeight="800" key={weekday} textAlign="center">
            {weekday}
          </Text>
        ))}
        {days.map((day) => {
          const occupiedRanges = day.inMonth
            ? ranges.filter((range) => isDateInRange(day.date, range))
            : []
          const occupiedRooms = occupiedRanges
            .map((range) => {
              const room = roomsById[range.roomId]

              return room ? { ...room, range } : null
            })
            .filter(Boolean)
          const selectionState = day.inMonth
            ? getDateSelectionState(day.date, selectedRange)
            : 'none'
          const isDisabled = Boolean(day.inMonth && minSelectableDate && day.date < minSelectableDate)
          const isActionable = day.inMonth && !isDisabled && (adminMode || onDateSelect)
          const isHoverTarget = Boolean(day.inMonth && !isDisabled && hoverDate && day.date === hoverDate)

          return (
            <Box
              bg={getDayBackground({ occupiedRooms, selectionState })}
              border="1px solid"
              borderColor={isHoverTarget ? '#0f766e' : day.inMonth ? '#dbeeee' : '#edf5f5'}
              borderRadius="lg"
              boxShadow={isHoverTarget ? '0 0 0 2px rgba(15, 118, 110, 0.22)' : undefined}
              color={getDayColor({ day, selectionState })}
              key={day.date}
              minH="46px"
              opacity={isLoading || isDisabled ? 0.55 : 1}
              p={1}
              role={isActionable ? 'button' : undefined}
              tabIndex={isActionable ? 0 : undefined}
              title={
                !day.inMonth
                  ? undefined
                  : adminMode && adminDatePickerOnly
                    ? 'Vali kuupäev'
                  : adminMode && occupiedRanges.length === 0
                  ? 'Lisa broneering'
                  : occupiedRooms.length
                    ? occupiedRooms.map((room) => getRoomName(room, language)).join(', ')
                    : 'Vaba'
              }
              cursor={isActionable ? 'pointer' : isDisabled ? 'not-allowed' : 'default'}
              onMouseEnter={canHoverDates && day.inMonth && !isDisabled
                ? () => onDateHover(day.date)
                : undefined}
              onClick={isActionable ? () => {
                if (adminMode) {
                  onAdminDayClick(day, occupiedRanges)
                  return
                }

                onDateSelect(day.date)
              } : undefined}
              onKeyDown={(event) => {
                if (!isActionable || (event.key !== 'Enter' && event.key !== ' ')) {
                  return
                }

                event.preventDefault()
                if (adminMode) {
                  onAdminDayClick(day, occupiedRanges)
                  return
                }

                onDateSelect(day.date)
              }}
            >
              {day.inMonth && (
                <>
                  <Text fontSize="sm" fontWeight="700">{Number(day.date.slice(8, 10))}</Text>
                  <Stack direction="row" gap="2px" mt={1}>
                    {occupiedRooms.map((room) => (
                      <Box bg={room.color} borderRadius="full" h="5px" key={`${room.id}-${room.range.type}-${room.range.bookingId ?? room.range.blockId}`} flex="1" />
                    ))}
                  </Stack>
                </>
              )}
            </Box>
          )
        })}
      </Grid>
    </Stack>
  )
}
